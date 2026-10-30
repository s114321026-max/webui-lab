from datetime import datetime
import secrets
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Event, Registration, User
from app.auth import get_current_user, require_organizer

router = APIRouter(prefix="/api/events", tags=["events"])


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
    invite_code: str


class EventCreate(BaseModel):
    """新增活動時，前端要送來的資料"""
    name: str = Field(min_length=1, max_length=100)
    location_name: str = Field(default="", max_length=100)
    description: str = Field(default="", max_length=500)
    start_time: datetime
    end_time: datetime
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    radius_m: int = Field(default=100, gt=0, le=1000)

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
