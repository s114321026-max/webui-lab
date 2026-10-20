from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Event, User

router = APIRouter(prefix="/api/events", tags=["events"])


class EventOut(BaseModel):
    """回傳給前端的活動資料（只放前端需要的欄位）"""
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    start_time: datetime
    end_time: datetime
    latitude: float
    longitude: float
    radius_m: int

class EventCreate(BaseModel):
    """新增活動時，前端要送來的資料"""
    name: str = Field(min_length=1, max_length=100)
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


@router.get("", response_model=list[EventOut])
def list_events(db: Session = Depends(get_db)):
    stmt = select(Event).order_by(Event.start_time)
    return db.scalars(stmt).all()

@router.get("/{event_id}", response_model=EventOut)
def get_event(event_id: int, db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="找不到這個活動")
    return event

# TODO：管理員登入完成後，改成「目前登入者」的 LINE User ID
TEMP_OWNER_ID = "dev-owner"


@router.post("", response_model=EventOut, status_code=201)
def create_event(data: EventCreate, db: Session = Depends(get_db)):
    if db.get(User, TEMP_OWNER_ID) is None:
        db.add(User(user_id=TEMP_OWNER_ID, display_name="開發測試", role="organizer"))

    event = Event(**data.model_dump(), owner_user_id=TEMP_OWNER_ID)
    db.add(event)
    db.commit()
    db.refresh(event)
    return event