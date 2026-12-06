from datetime import datetime
import secrets
from urllib.parse import urlparse
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Checkin, Event, Registration, User
from app.auth import get_current_user, require_organizer
from app.services.line_api import multicast_text

router = APIRouter(prefix="/api/events", tags=["events"])


# ---------- 宣傳內容：連結、活動流程 ----------

class EventLink(BaseModel):
    """主辦人自訂的連結，例如官方帳號、報名表單、Instagram"""
    label: str = Field(min_length=1, max_length=30)
    url: str = Field(min_length=1, max_length=300)

    @field_validator("url")
    @classmethod
    def check_url(cls, v: str) -> str:
        # 資安：只接受 https://，擋掉 javascript:、data: 這類可以執行程式的網址，也擋掉沒加密的 http://
        v = v.strip()
        parsed = urlparse(v)
        if parsed.scheme != "https" or not parsed.netloc or any(ch.isspace() for ch in v):
            raise ValueError("連結只接受 https:// 開頭的完整網址")
        return v


class AgendaItem(BaseModel):
    """活動流程的一項，例如 14:00 開場"""
    time: str = Field(default="", max_length=20)
    title: str = Field(min_length=1, max_length=50)


class EventOut(BaseModel):
    """回傳給前端的活動資料（只放前端需要的欄位）"""
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    location_name: str
    description: str
    start_time: datetime
    end_time: datetime
    latitude: float
    longitude: float
    radius_m: int
    qr_period: int
    max_participants: int
    invite_code: str
    announcement: str
    links: list[EventLink]
    agenda: list[AgendaItem]


class EventCreate(BaseModel):
    """新增活動時，前端要送來的資料"""
    name: str = Field(min_length=1, max_length=100)
    location_name: str = Field(default="", max_length=100)
    description: str = Field(default="", max_length=500)
    start_time: datetime
    end_time: datetime
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    # 簽到範圍半徑（公尺）：0 = 不限距離（只檢查 QR Code 和時間，不檢查 GPS 範圍）
    radius_m: int = Field(default=100, ge=0, le=1000)
    # QR Code 幾秒換一次：0 = 固定不更換，其他要在 10～600 秒之間
    qr_period: int = Field(default=30, ge=0, le=600)
    # 報名人數上限：0 = 不限制，最多 10000 人
    max_participants: int = Field(default=0, ge=0, le=10000)
    # 宣傳內容：限制長度和數量，避免被塞超長內容
    announcement: str = Field(default="", max_length=300)
    links: list[EventLink] = Field(default_factory=list, max_length=5)
    agenda: list[AgendaItem] = Field(default_factory=list, max_length=20)

    @field_validator("qr_period")
    @classmethod
    def check_qr_period(cls, v: int) -> int:
        # 太短的話，參加者掃描＋定位＋送出還沒完成就過期了；也避免有人設 1 秒灌爆伺服器
        if 0 < v < 10:
            raise ValueError("QR Code 更新秒數要在 10～600 秒之間，或選擇固定不更換")
        return v

    @model_validator(mode="after")
    def check_time(self):
        if self.end_time <= self.start_time:
            raise ValueError("結束時間必須晚於開始時間")
        return self


class RegistrationOut(BaseModel):
    """報名名單的一筆資料"""
    model_config = ConfigDict(from_attributes=True)

    user_id: str
    display_name: str
    created_at: datetime


@router.get("", response_model=list[EventOut])
def list_events(
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    """主辦人查看自己建立的活動"""
    stmt = (
        select(Event)
        .where(Event.owner_user_id == user.user_id)
        .order_by(Event.start_time)
    )
    return db.scalars(stmt).all()


@router.get("/{event_id}", response_model=EventOut)
def get_event(
    event_id: int,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    """主辦人查看自己建立的單一活動"""
    event = db.get(Event, event_id)
    if event is None or event.owner_user_id != user.user_id:
        raise HTTPException(status_code=404, detail="找不到這個活動")
    return event


@router.get("/{event_id}/registrations", response_model=list[RegistrationOut])
def list_registrations(
    event_id: int,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    """主辦人查看活動的報名名單"""
    # 1. 確認活動存在，而且是自己建立的
    event = db.get(Event, event_id)
    if event is None or event.owner_user_id != user.user_id:
        raise HTTPException(status_code=404, detail="找不到這個活動")

    # 2. 查報名名單（接上 User 表拿名字）
    stmt = (
        select(Registration.user_id, User.display_name, Registration.created_at)
        .join(User, User.user_id == Registration.user_id)
        .where(Registration.event_id == event_id)
        .order_by(Registration.created_at)
    )
    return db.execute(stmt).all()


@router.delete("/{event_id}/registrations/{user_id}", status_code=204)
def remove_registration(
    event_id: int,
    user_id: str,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    """主辦人把某位參加者從活動中移除"""
    # 1. 跟報名名單一樣：活動要存在，而且是自己建立的
    event = db.get(Event, event_id)
    if event is None or event.owner_user_id != user.user_id:
        raise HTTPException(status_code=404, detail="找不到這個活動")

    # 2. 找到這個人的報名紀錄
    reg = db.scalar(
        select(Registration).where(
            Registration.event_id == event_id,
            Registration.user_id == user_id,
        )
    )
    if reg is None:
        raise HTTPException(status_code=404, detail="這個人沒有報名這個活動")

    # 3. 已經簽到的不能移除（保留出席紀錄，跟參加者自己退出的規則一樣）
    checked_in = db.scalar(
        select(Checkin).where(
            Checkin.event_id == event_id,
            Checkin.user_id == user_id,
        )
    )
    if checked_in:
        raise HTTPException(status_code=400, detail="這位參加者已經簽到，無法移除")

    db.delete(reg)
    db.commit()


class BroadcastIn(BaseModel):
    """主辦人要發給所有報名者的公告"""
    text: str = Field(min_length=1, max_length=500)


@router.post("/{event_id}/broadcast")
def broadcast(
    event_id: int,
    data: BroadcastIn,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    """發公告給這場活動所有報名的人（主辦人只送文字，收件人的 ID 由後端自己查，不會傳到前端）"""
    event = db.get(Event, event_id)
    if event is None or event.owner_user_id != user.user_id:
        raise HTTPException(status_code=404, detail="找不到這個活動")

    user_ids = db.scalars(
        select(Registration.user_id).where(
            Registration.event_id == event_id,
            Registration.user_id.not_like("dev-%"),  # 測試帳號不是真的 LINE 使用者
        )
    ).all()
    if not user_ids:
        raise HTTPException(status_code=400, detail="目前沒有可以收到公告的報名者")

    # 開頭固定加上活動名稱，收到的人才知道是哪個活動；主辦人改不掉
    text = f"📢【{event.name}】公告\n{data.text.strip()}"
    try:
        multicast_text(list(user_ids), text)
    except RuntimeError as err:
        print("公告發送失敗：", err)
        raise HTTPException(status_code=502, detail="LINE 發送失敗，請稍後再試") from None
    return {"sent": len(user_ids)}


# 排除容易看錯的 0/O、1/I/L
INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_invite_code(db: Session, length: int = 6) -> str:
    """產生不重複的邀請碼"""
    while True:
        code = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(length))
        exists = db.scalar(select(Event).where(Event.invite_code == code))
        if exists is None:
            return code


@router.post("", response_model=EventOut, status_code=201)
def create_event(
    data: EventCreate,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    event = Event(
        **data.model_dump(),
        owner_user_id=user.user_id,
        invite_code=generate_invite_code(db),
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.put("/{event_id}", response_model=EventOut)
def update_event(
    event_id: int,
    data: EventCreate,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="找不到這個活動")

    if event.owner_user_id != user.user_id:
        raise HTTPException(status_code=403, detail="只能編輯自己建立的活動")

    for field, value in data.model_dump().items():
        setattr(event, field, value)

    db.commit()
    db.refresh(event)
    return event


@router.delete("/{event_id}", status_code=204)
def delete_event(
    event_id: int,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    """刪除活動：連同它的報名和簽到紀錄一起刪掉（無法復原）"""
    event = db.get(Event, event_id)
    if event is None or event.owner_user_id != user.user_id:
        raise HTTPException(status_code=404, detail="找不到這個活動")

    # 先刪「依附」在活動上的資料，最後才刪活動本身
    db.execute(delete(Checkin).where(Checkin.event_id == event_id))
    db.execute(delete(Registration).where(Registration.event_id == event_id))
    db.delete(event)
    db.commit()
