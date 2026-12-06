import os

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker

from app.models import Base

# 資料庫位置：優先讀 .env 的設定，沒有就用專案根目錄的 checkin.db
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./checkin.db")

# check_same_thread=False：讓 FastAPI 的多個請求可以共用 SQLite 連線
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

# Session 工廠：每次要存取資料庫時，從這裡拿一個連線
SessionLocal = sessionmaker(bind=engine)


def init_db():
    """依照 models.py 的定義建立所有資料表（已存在的不會重建）"""
    Base.metadata.create_all(bind=engine)
    add_missing_columns()


def add_missing_columns():
    """create_all 只會建「不存在的資料表」，不會幫舊資料表加新欄位，所以手動補上

    之後 models.py 再加欄位，就在這裡多加一行 ALTER TABLE。
    """
    columns = {c["name"] for c in inspect(engine).get_columns("events")}
    with engine.begin() as conn:
        if "qr_period" not in columns:
            conn.execute(text("ALTER TABLE events ADD COLUMN qr_period INTEGER NOT NULL DEFAULT 30"))
        if "announcement" not in columns:
            conn.execute(text("ALTER TABLE events ADD COLUMN announcement VARCHAR(300) NOT NULL DEFAULT ''"))
        if "links" not in columns:
            conn.execute(text("ALTER TABLE events ADD COLUMN links JSON NOT NULL DEFAULT '[]'"))
        if "agenda" not in columns:
            conn.execute(text("ALTER TABLE events ADD COLUMN agenda JSON NOT NULL DEFAULT '[]'"))
        if "max_participants" not in columns:
            conn.execute(text("ALTER TABLE events ADD COLUMN max_participants INTEGER NOT NULL DEFAULT 0"))

    user_columns = {c["name"] for c in inspect(engine).get_columns("users")}
    with engine.begin() as conn:
        if "role_note" not in user_columns:
            conn.execute(text("ALTER TABLE users ADD COLUMN role_note VARCHAR(100) NOT NULL DEFAULT ''"))
        if "role_requested_at" not in user_columns:
            conn.execute(text("ALTER TABLE users ADD COLUMN role_requested_at DATETIME"))

    reg_columns = {c["name"] for c in inspect(engine).get_columns("registrations")}
    with engine.begin() as conn:
        if "reminded_at" not in reg_columns:
            conn.execute(text("ALTER TABLE registrations ADD COLUMN reminded_at DATETIME"))


def get_db():
    """給 API 用：請求開始時開連線，結束時自動關閉"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()