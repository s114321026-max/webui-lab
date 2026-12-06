"""行前提醒：活動開始前 REMINDER_MINUTES 分鐘，推播提醒給報名的人

伺服器啟動時，main.py 會開一個背景工作 reminder_loop()，每分鐘檢查一次。
每個人每場活動只發一次（發完記在 Registration.reminded_at），
所以伺服器重開、或同一分鐘檢查兩次，都不會重複推播。
"""
import asyncio
from datetime import datetime, timedelta

from sqlalchemy import select

from app import config
from app.db import SessionLocal
from app.models import Event, Registration
from app.services.line_api import push_text

CHECK_SECONDS = 60


def send_due_reminders() -> int:
    """找出「快開始、還沒提醒過」的報名，逐一推播；回傳這次發了幾則"""
    now = datetime.now()
    soon = now + timedelta(minutes=config.REMINDER_MINUTES)
    sent = 0
    with SessionLocal() as db:
        rows = db.execute(
            select(Registration, Event)
            .join(Event, Event.id == Registration.event_id)
            .where(
                Registration.reminded_at.is_(None),
                Event.start_time > now,      # 已經開始的就不提醒了
                Event.start_time <= soon,    # 再 REMINDER_MINUTES 分鐘內開始
                Registration.user_id.not_like("dev-%"),  # 測試帳號不是真的 LINE 使用者
            )
        ).all()
        for reg, event in rows:
            text = f"⏰ 活動提醒\n「{event.name}」將在 {event.start_time:%m/%d %H:%M} 開始"
            if event.location_name:
                text += f"\n📍 {event.location_name}"
            text += "\n到現場後，請按下方選單的「現場簽到」。"
            try:
                push_text(reg.user_id, text)
                sent += 1
            except Exception as err:  # 對方沒加好友、封鎖、額度用完…都只記錄，不重試
                print(f"⚠️ 行前提醒發送失敗（{reg.user_id[:10]}…，活動 {event.id}）：{err}")
            # 成功或失敗都記下來：失敗的重試也多半會再失敗，不要每分鐘一直打 LINE
            reg.reminded_at = now
        db.commit()
    return sent


async def reminder_loop() -> None:
    """背景工作：每分鐘呼叫一次 send_due_reminders()"""
    while True:
        try:
            # 查資料庫、呼叫 LINE 都是會卡住的同步程式，丟到另一個執行緒跑，不影響 API 回應
            n = await asyncio.to_thread(send_due_reminders)
            if n:
                print(f"已發送 {n} 則行前提醒")
        except Exception as err:
            print("行前提醒檢查失敗：", err)
        await asyncio.sleep(CHECK_SECONDS)
