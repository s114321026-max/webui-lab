from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    """所有資料表的共同父類別"""
    pass


class User(Base):
    """使用者：每個加 LINE Bot 好友的人"""
    __tablename__ = "users"

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(100), default="")
    # 角色：user（一般）/ pending（申請中）/ organizer（主辦人）
    role: Mapped[str] = mapped_column(String(20), default="user")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)


class Event(Base):
    """活動：由主辦人建立"""
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    location_name: Mapped[str] = mapped_column(String(100), default="")
    description: Mapped[str] = mapped_column(String(500), default="")
    start_time: Mapped[datetime] = mapped_column(DateTime)
    end_time: Mapped[datetime] = mapped_column(DateTime)
    # GPS 地理圍欄：活動地點座標 + 允許簽到的半徑（公尺）
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    radius_m: Mapped[int] = mapped_column(Integer, default=100)
    # 邀請碼：參加者輸入它來加入活動，建立活動時由後端自動產生
    invite_code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    # 建立者：連到 users 表，權限檢查就靠這一欄
    owner_user_id: Mapped[str] = mapped_column(ForeignKey("users.user_id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

class Registration(Base):
    """報名：誰報名了哪個活動"""
    __tablename__ = "registrations"
    # 同一個人對同一個活動只能報名一次
    __table_args__ = (UniqueConstraint("event_id", "user_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.user_id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)


class Checkin(Base):
    """簽到：誰在何時、從哪裡完成簽到"""
    __tablename__ = "checkins"
    # 同一個人對同一個活動只能簽到一次
    __table_args__ = (UniqueConstraint("event_id", "user_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.user_id"))
    # 簽到當下的 GPS 位置，以及離活動地點的距離（之後查紀錄、除錯用）
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    distance_m: Mapped[float] = mapped_column(Float)
    checked_in_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)