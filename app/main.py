from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.db import init_db
from app.routers import events, registrations, users


# public/ 在 app/ 的上一層：main.py → app/ → line-checkin/ → public/
PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()  # 伺服器啟動時建立資料表
    yield


app = FastAPI(lifespan=lifespan)

# 1. API 先註冊
app.include_router(events.router)
app.include_router(events.router, prefix="/s114321026")  # 本機模擬 IIS 路徑
app.include_router(users.router)
app.include_router(users.router, prefix="/s114321026")
app.include_router(registrations.router)
app.include_router(registrations.router, prefix="/s114321026")

# 2. 靜態檔案放最後
app.mount("/s114321026", StaticFiles(directory=PUBLIC_DIR, html=True), name="student_prefix")
app.mount("/", StaticFiles(directory=PUBLIC_DIR, html=True), name="public")