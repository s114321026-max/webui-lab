import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from app import config
from app.db import init_db
from app.routers import admin, checkin, events, registrations, users, webhook
from app.services.reminder import reminder_loop


# public/ 在 app/ 的上一層：main.py → app/ → line-checkin/ → public/
PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()  # 伺服器啟動時建立資料表
    if config.DEV_MODE:
        print("⚠️  模擬模式已開啟（DEV_MODE=1）：正式上線前請改成 0")
    task = asyncio.create_task(reminder_loop())  # 背景每分鐘檢查一次要不要發行前提醒
    yield
    task.cancel()  # 伺服器關閉時一起停掉


app = FastAPI(lifespan=lifespan, root_path=config.ROOT_PATH)

# 1. API 先註冊
app.include_router(events.router)
app.include_router(users.router)
app.include_router(registrations.router)
app.include_router(webhook.router)
app.include_router(checkin.router)
app.include_router(admin.router)

# 每次都先問伺服器檔案有沒有更新（沒更新會回 304，很快）
# LINE 內建瀏覽器很愛用快取，不加這個的話，改了 JS 手機上常常還是舊版
@app.middleware("http")
async def no_cache(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    return response


# 打開網站根目錄（例如 https://xxxx.trycloudflare.com/）時，自動轉到主介面
# 用相對路徑 "app/"，學校網址的 /s114321026/ 前綴也會自動帶上
@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("app/")


# 2. 靜態檔案放最後
app.mount("/", StaticFiles(directory=PUBLIC_DIR, html=True), name="public")