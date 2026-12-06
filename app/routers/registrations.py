from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.models import Checkin, Event, Registration, User
from app.routers.events import AgendaItem, EventLink, EventOut


router = APIRouter(prefix="/api/registrations", tags=["registrations"])


class JoinRequest(BaseModel):
    """加入活動時，前端送來的資料"""
    code: str = Field(min_length=4, max_length=12)


@router.post("/join", response_model=EventOut, status_code=201)
def join_event(
    data: JoinRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    code = data.code.strip().upper()

    # 1. 用邀請碼找活動
    event = db.scalar(select(Event).where(Event.invite_code == code))
    if event is None:
        raise HTTPException(status_code=404, detail="邀請碼不正確")

    # 2. 活動已經結束就不能加入
    if event.end_time < datetime.now():
        raise HTTPException(status_code=400, detail="這個活動已經結束")

    # 3. 不能重複加入
    exists = db.scalar(
        select(Registration).where(
            Registration.event_id == event.id,
            Registration.user_id == user.user_id,
        )
    )
    if exists:
        raise HTTPException(status_code=409, detail="你已經加入這個活動")

    # 4. 報名人數已滿（max_participants 是 0 代表不限制）
    if event.max_participants:
        count = db.scalar(select(func.count(Registration.id)).where(Registration.event_id == event.id))
        if count >= event.max_participants:
            raise HTTPException(status_code=409, detail=f"報名人數已滿（上限 {event.max_participants} 人）")

    db.add(Registration(event_id=event.id, user_id=user.user_id))
    db.commit()
    return event

@router.get("/me", response_model=list[EventOut])
def my_events(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """目前使用者加入的所有活動"""
    stmt = (
        select(Event)
        .join(Registration, Registration.event_id == Event.id)
        .where(Registration.user_id == user.user_id)
        .order_by(Event.start_time)
    )
    return db.scalars(stmt).all()


class MyEventOut(BaseModel):
    """參加者看到的活動資訊（含邀請碼，方便分享給朋友）＋自己的簽到狀態"""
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
    announcement: str
    links: list[EventLink]
    agenda: list[AgendaItem]
    checked_in_at: datetime | None   # None = 還沒簽到
    distance_m: float | None


@router.get("/{event_id}", response_model=MyEventOut)
def my_event_detail(
    event_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """參加者查看自己加入的活動（沒加入就看不到，跟「我的活動」規則一樣）"""
    reg = db.scalar(
        select(Registration).where(
            Registration.event_id == event_id,
            Registration.user_id == user.user_id,
        )
    )
    event = db.get(Event, event_id)
    if reg is None or event is None:
        raise HTTPException(status_code=404, detail="找不到這個活動，或你沒有加入")

    checkin = db.scalar(
        select(Checkin).where(
            Checkin.event_id == event_id,
            Checkin.user_id == user.user_id,
        )
    )
    return {
        "id": event.id,
        "name": event.name,
        "location_name": event.location_name,
        "description": event.description,
        "start_time": event.start_time,
        "end_time": event.end_time,
        "latitude": event.latitude,
        "longitude": event.longitude,
        "radius_m": event.radius_m,
        "invite_code": event.invite_code,
        "announcement": event.announcement,
        "links": event.links,
        "agenda": event.agenda,
        "checked_in_at": checkin.checked_in_at if checkin else None,
        "distance_m": checkin.distance_m if checkin else None,
    }


@router.delete("/{event_id}", status_code=204)
def leave_event(
    event_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """退出活動（刪除自己的報名紀錄）"""
    reg = db.scalar(
        select(Registration).where(
            Registration.event_id == event_id,
            Registration.user_id == user.user_id,
        )
    )
    if reg is None:
        raise HTTPException(status_code=404, detail="你沒有加入這個活動")

    checked_in = db.scalar(
        select(Checkin).where(
            Checkin.event_id == event_id,
            Checkin.user_id == user.user_id,
        )
    )
    if checked_in:
        raise HTTPException(status_code=400, detail="已經簽到，無法退出")

    event = db.get(Event, event_id)
    if event and event.start_time <= datetime.now():
        raise HTTPException(status_code=400, detail="活動已經開始，無法退出")

    db.delete(reg)
    db.commit()