"""簽到：主辦人顯示動態 QR Code、參加者掃碼簽到、主辦人查看出席紀錄"""
import csv
import io
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app import config
from app.auth import get_current_user, require_organizer
from app.db import get_db
from app.models import Checkin, Event, Registration, User
from app.services.geo import haversine_m
from app.services.qr_token import make_short_code, make_token, parse_token, verify_short_code, verify_token

router = APIRouter(tags=["checkin"])


def get_own_event(db: Session, event_id: int, user: User) -> Event:
    """活動要存在，而且是這位主辦人建立的（跟 events.py 一樣的檢查）"""
    event = db.get(Event, event_id)
    if event is None or event.owner_user_id != user.user_id:
        raise HTTPException(status_code=404, detail="找不到這個活動")
    return event


# ---------- 1. 主辦人：取得目前的簽到 QR Code ----------

class CheckinTokenOut(BaseModel):
    token: str               # 放進 QR Code 的內容
    code: str                # 6 位數簽到碼（給手動輸入用）
    expires_in: int | None   # 還剩幾秒換下一個（前端倒數用）；固定 QR Code 是 None
    period: int              # 多久換一次；0 = 固定不換


@router.get("/api/events/{event_id}/checkin-token", response_model=CheckinTokenOut)
def get_checkin_token(
    event_id: int,
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    event = get_own_event(db, event_id, user)
    token, expires_in = make_token(event_id, event.qr_period)
    code = make_short_code(event_id, event.qr_period)
    return {"token": token, "code": code, "expires_in": expires_in, "period": event.qr_period}


# ---------- 2. 參加者：簽到 ----------

class CheckinIn(BaseModel):
    # 兩種簽到方式擇一：掃 QR Code（token）或手動輸入 6 位數簽到碼（code）
    token: str | None = Field(default=None, max_length=100)
    code: str | None = Field(default=None, max_length=10)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

    @model_validator(mode="after")
    def need_token_or_code(self):
        if not self.token and not self.code:
            raise ValueError("請掃描 QR Code 或輸入簽到碼")
        return self


class CheckinOut(BaseModel):
    event_id: int
    event_name: str
    checked_in_at: datetime
    distance_m: float


def find_event_by_token(db: Session, token: str) -> Event:
    """掃 QR Code：token 裡有活動 id → 查活動的更新秒數 → 用那個秒數驗證"""
    invalid = HTTPException(status_code=400, detail="QR Code 無效或已過期，請重新掃描")
    parsed = parse_token(token)
    if parsed is None:
        raise invalid
    event_id, window, signature = parsed

    event = db.get(Event, event_id)
    if event is None or not verify_token(event_id, window, signature, event.qr_period):
        raise invalid
    return event


def find_event_by_code(db: Session, code: str, user: User) -> Event:
    """手動輸入：6 位數字裡沒有活動 id，所以拿「我加入的活動」逐一比對"""
    digits = "".join(ch for ch in code if ch.isdigit())  # 容許中間有空白
    if len(digits) != 6:
        raise HTTPException(status_code=400, detail="簽到碼是 6 位數字")

    my_events = db.scalars(
        select(Event)
        .join(Registration, Registration.event_id == Event.id)
        .where(Registration.user_id == user.user_id)
    ).all()
    for event in my_events:
        if verify_short_code(event.id, digits, event.qr_period):
            return event
    raise HTTPException(status_code=400, detail="簽到碼錯誤或已過期，請看主辦人螢幕上最新的簽到碼")


@router.post("/api/checkins", response_model=CheckinOut, status_code=201)
def check_in(
    data: CheckinIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # ① QR Code／簽到碼有效（沒過期、不是偽造），並找出是哪個活動
    if data.token:
        event = find_event_by_token(db, data.token)
    else:
        event = find_event_by_code(db, data.code, user)
    event_id = event.id

    # ② 有報名這個活動
    registered = db.scalar(
        select(Registration).where(
            Registration.event_id == event_id,
            Registration.user_id == user.user_id,
        )
    )
    if registered is None:
        raise HTTPException(status_code=403, detail="你沒有加入這個活動")

    # ③ 在簽到時間內（活動開始前 CHECKIN_EARLY_MINUTES 分鐘開放，到活動結束為止）
    now = datetime.now()
    opens_at = event.start_time - timedelta(minutes=config.CHECKIN_EARLY_MINUTES)
    if now < opens_at:
        raise HTTPException(
            status_code=400,
            detail=f"還沒開放簽到（活動開始前 {config.CHECKIN_EARLY_MINUTES} 分鐘開放）",
        )
    if now > event.end_time:
        raise HTTPException(status_code=400, detail="活動已經結束，無法簽到")

    # ④ 還沒簽到過
    already = db.scalar(
        select(Checkin).where(
            Checkin.event_id == event_id,
            Checkin.user_id == user.user_id,
        )
    )
    if already:
        raise HTTPException(status_code=409, detail="你已經簽到過了")

    # ⑤ GPS 在活動範圍內
    distance = haversine_m(data.latitude, data.longitude, event.latitude, event.longitude)
    if event.radius_m and distance > event.radius_m:   # radius_m 是 0 代表不限距離
        raise HTTPException(
            status_code=400,
            detail=f"你距離活動地點約 {distance:.0f} 公尺，超出 {event.radius_m} 公尺的簽到範圍",
        )

    # 全部通過：寫入簽到紀錄
    checkin = Checkin(
        event_id=event_id,
        user_id=user.user_id,
        latitude=data.latitude,
        longitude=data.longitude,
        distance_m=round(distance, 1),
    )
    db.add(checkin)
    db.commit()
    db.refresh(checkin)
    return {
        "event_id": event_id,
        "event_name": event.name,
        "checked_in_at": checkin.checked_in_at,
        "distance_m": checkin.distance_m,
    }


# ---------- 3. 主辦人：出席紀錄（可匯出 CSV） ----------

class AttendanceOut(BaseModel):
    user_id: str
    display_name: str
    registered_at: datetime
    checked_in_at: datetime | None   # None = 沒簽到
    distance_m: float | None


def csv_safe(text: str) -> str:
    """資安：防止 CSV 公式注入

    名字是參加者自己在 LINE 取的。如果開頭是 = + - @，Excel 會當成公式執行，
    例如 =HYPERLINK(...) 會變成可以點的連結。前面加一個 ' 讓 Excel 當成純文字。
    """
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


@router.get("/api/events/{event_id}/checkins", response_model=list[AttendanceOut])
def list_checkins(
    event_id: int,
    format: str = "json",   # ?format=csv 下載成 CSV 檔
    user: User = Depends(require_organizer),
    db: Session = Depends(get_db),
):
    event = get_own_event(db, event_id, user)

    # 以「報名名單」為主，接上簽到紀錄：沒簽到的人也會列出來（簽到欄位是空的）
    stmt = (
        select(
            Registration.user_id,
            User.display_name,
            Registration.created_at.label("registered_at"),
            Checkin.checked_in_at,
            Checkin.distance_m,
        )
        .join(User, User.user_id == Registration.user_id)
        .outerjoin(
            Checkin,
            and_(Checkin.event_id == Registration.event_id, Checkin.user_id == Registration.user_id),
        )
        .where(Registration.event_id == event_id)
        .order_by(Registration.created_at)
    )
    rows = db.execute(stmt).all()

    if format != "csv":
        return rows

    # CSV：加上 BOM（utf-8-sig），Excel 打開中文才不會亂碼
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["名字", "報名時間", "簽到時間", "距離（公尺）", "狀態"])
    for r in rows:
        writer.writerow([
            csv_safe(r.display_name or r.user_id),
            r.registered_at.strftime("%Y-%m-%d %H:%M"),
            r.checked_in_at.strftime("%Y-%m-%d %H:%M") if r.checked_in_at else "",
            r.distance_m if r.distance_m is not None else "",
            "已簽到" if r.checked_in_at else "未簽到",
        ])
    filename = f"checkins-{event.id}.csv"
    return Response(
        content=buf.getvalue().encode("utf-8-sig"),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
