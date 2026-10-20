import os

from sqlalchemy import create_engine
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


def get_db():
    """給 API 用：請求開始時開連線，結束時自動關閉"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()