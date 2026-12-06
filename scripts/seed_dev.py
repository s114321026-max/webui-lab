"""模擬模式測試資料：建立一組固定情境，方便用 ?as=dev-xxx 切換身分測試

用法（在專案根目錄執行，建議先停掉 uvicorn）：
    python scripts/seed_dev.py           → 清掉舊的測試資料，重新建立一份
    python scripts/seed_dev.py --clear   → 只清掉測試資料，不重建

規則：
- 只有 .env 的 DEV_MODE=1 才能執行，避免在正式環境誤用
- 只會動到「名稱以 [測試] 開頭、而且由 dev- 帳號建立」的活動，
  你的真實帳號、真實活動，以及以前手動建立的測試活動都不會被刪
- 時間都以「現在」為基準，所以每次重跑，進行中／即將開始／已結束的狀態都會是對的
"""
import json
import secrets
import sqlite3
import sys
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PREFIX = "[測試] "

# 跟 app/auth.py 的 DEV_USERS 一致：每次執行都把角色重設成這張表
DEV_USERS = {
    "dev-admin":   ("測試管理員", "admin"),
    "dev-owner":   ("測試主辦人", "organizer"),
    "dev-owner2":  ("測試主辦人2", "organizer"),
    "dev-user":    ("測試參加者", "user"),
    "dev-user2":   ("測試參加者2", "user"),
    "dev-user3":   ("測試參加者3", "user"),
}

# 名單用的假參加者：不能登入（不在 app/auth.py 的 DEV_USERS），只是讓報名名單、出席統計比較像真的
# 一樣用 dev- 開頭：行前提醒、換選單都會跳過它們
FAKE_PARTICIPANTS = {
    "dev-p01": "王小明", "dev-p02": "陳怡君", "dev-p03": "林志豪", "dev-p04": "張雅婷",
    "dev-p05": "李冠宇", "dev-p06": "黃詩涵", "dev-p07": "吳承恩", "dev-p08": "劉佳穎",
    "dev-p09": "蔡宗翰", "dev-p10": "楊欣怡", "dev-p11": "許家豪", "dev-p12": "鄭宇婕",
    "dev-p13": "Kevin", "dev-p14": "🐱貓貓",
    "dev-p15": "=1+1",   # 測 CSV 公式注入：Excel 打開應該顯示「=1+1」，不是 2
}

# 活動地點：暨大附近；簽到位置用「往北偏移幾公尺」模擬
BASE_LAT, BASE_LNG = 23.9516, 120.9289
METER_TO_LAT = 1 / 111_320  # 緯度 1 度約 111.32 公里

INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def read_dev_mode() -> bool:
    """直接讀 .env 的 DEV_MODE（跟 app/config.py 一樣，沒寫就當作關閉）"""
    env = ROOT / ".env"
    if not env.exists():
        return False
    for line in env.read_text(encoding="utf-8").splitlines():
        key, _, value = line.partition("=")
        if key.strip() == "DEV_MODE":
            return value.strip() == "1"
    return False


def ts(dt: datetime) -> str:
    """轉成 SQLAlchemy 存 SQLite 時用的時間格式"""
    return dt.strftime("%Y-%m-%d %H:%M:%S.%f")


def new_invite_code(db: sqlite3.Connection) -> str:
    while True:
        code = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(6))
        if db.execute("SELECT 1 FROM events WHERE invite_code = ?", (code,)).fetchone() is None:
            return code


def clear(db: sqlite3.Connection) -> int:
    """刪掉這支腳本建立的活動，以及它們底下的報名、簽到"""
    ids = [r[0] for r in db.execute(
        "SELECT id FROM events WHERE name LIKE ? AND owner_user_id LIKE 'dev-%'", (PREFIX + "%",)
    )]
    for event_id in ids:
        db.execute("DELETE FROM checkins WHERE event_id = ?", (event_id,))
        db.execute("DELETE FROM registrations WHERE event_id = ?", (event_id,))
        db.execute("DELETE FROM events WHERE id = ?", (event_id,))
    return len(ids)


def upsert_users(db: sqlite3.Connection, now: datetime) -> None:
    """建立或重設測試帳號"""
    for user_id, (name, role) in DEV_USERS.items():
        note, requested = "", None  # 舊欄位，已停用，填空值
        exists = db.execute("SELECT 1 FROM users WHERE user_id = ?", (user_id,)).fetchone()
        if exists:
            db.execute(
                "UPDATE users SET display_name=?, role=?, role_note=?, role_requested_at=? WHERE user_id=?",
                (name, role, note, requested, user_id),
            )
        else:
            db.execute(
                "INSERT INTO users (user_id, display_name, role, role_note, role_requested_at, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (user_id, name, role, note, requested, ts(now)),
            )


def upsert_fake_participants(db: sqlite3.Connection, now: datetime) -> None:
    for user_id, name in FAKE_PARTICIPANTS.items():
        db.execute(
            "INSERT INTO users (user_id, display_name, role, role_note, role_requested_at, created_at)"
            " VALUES (?, ?, 'user', '', NULL, ?)"
            " ON CONFLICT(user_id) DO UPDATE SET display_name = excluded.display_name, role = 'user'",
            (user_id, name, ts(now)),
        )


def add_event(db, now, *, owner, name, start, hours, qr_period=30, location="暨大管理學院",
              description="", announcement="", links=(), agenda=(), max_participants=0) -> int:
    cur = db.execute(
        "INSERT INTO events (name, location_name, description, start_time, end_time, latitude, longitude,"
        " radius_m, qr_period, max_participants, announcement, links, agenda, invite_code, owner_user_id,"
        " created_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, 100, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            PREFIX + name, location, description, ts(start), ts(start + timedelta(hours=hours)),
            BASE_LAT, BASE_LNG, qr_period, max_participants, announcement,
            json.dumps(list(links), ensure_ascii=False), json.dumps(list(agenda), ensure_ascii=False),
            new_invite_code(db), owner, ts(now),
        ),
    )
    return cur.lastrowid


def register(db, event_id, user_ids, at):
    for uid in user_ids:
        db.execute(
            "INSERT INTO registrations (event_id, user_id, created_at) VALUES (?, ?, ?)",
            (event_id, uid, ts(at)),
        )


def check_in(db, event_id, user_id, at, meters):
    db.execute(
        "INSERT INTO checkins (event_id, user_id, latitude, longitude, distance_m, checked_in_at)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        (event_id, user_id, BASE_LAT + meters * METER_TO_LAT, BASE_LNG, float(meters), ts(at)),
    )


def seed(db: sqlite3.Connection, now: datetime) -> list[tuple[str, str]]:
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    # 1. 進行中：現場簽到（固定 QR Code，可以直接用同一個碼測）
    e1 = add_event(db, now, owner="dev-owner", name="期末成果展",
                   start=now - timedelta(hours=1), hours=4, qr_period=0,
                   description="各組展示期末專題，歡迎自由參觀。")
    register(db, e1, ["dev-user", "dev-user2", "dev-owner2"], now - timedelta(days=3))
    check_in(db, e1, "dev-user", now - timedelta(minutes=40), meters=12)
    # 假參加者 p01～p12 都報名，前 8 位已簽到（距離各不相同）
    fakes = list(FAKE_PARTICIPANTS)
    for i, uid in enumerate(fakes[:12]):
        register(db, e1, [uid], now - timedelta(days=3, hours=-i))
    for i, uid in enumerate(fakes[:8]):
        check_in(db, e1, uid, now - timedelta(minutes=55 - i * 5), meters=5 + i * 11)

    # 2. 20 分鐘後開始：測「開始前 30 分鐘開放簽到」
    e2 = add_event(db, now, owner="dev-owner", name="社課：Git 入門",
                   start=now + timedelta(minutes=20), hours=2, qr_period=30,
                   location="科一館 205")
    register(db, e2, ["dev-user", "dev-user2"], now - timedelta(days=1))

    # 3. 3 天後：有公告、連結、議程，測活動資訊與退出活動
    e3 = add_event(db, now, owner="dev-owner", name="耶誕交換禮物",
                   start=today + timedelta(days=3, hours=18), hours=3, qr_period=60,
                   location="學活中心 2F",
                   description="禮物預算 200 元以內，記得包裝好。",
                   announcement="當天請準時到場，遲到的人最後抽禮物！",
                   links=[{"label": "報名表單", "url": "https://example.com/form"}],
                   agenda=[{"time": "18:00", "title": "報到"},
                           {"time": "18:30", "title": "交換禮物"},
                           {"time": "20:00", "title": "合照、散場"}])
    register(db, e3, ["dev-user"], now - timedelta(hours=5))
    for i, uid in enumerate(fakes[5:15]):
        register(db, e3, [uid], now - timedelta(hours=4 - i * 0.3))

    # 4. 已結束：出席統計（dev-user、dev-owner2 有到；dev-user2 缺席）
    past = today - timedelta(days=7, hours=-18)
    e4 = add_event(db, now, owner="dev-owner", name="期中聚餐",
                   start=past, hours=3, location="埔里市區餐廳")
    register(db, e4, ["dev-user", "dev-user2", "dev-owner2"], past - timedelta(days=5))
    check_in(db, e4, "dev-user", past + timedelta(minutes=5), meters=8)
    check_in(db, e4, "dev-owner2", past + timedelta(minutes=25), meters=45)
    # 已結束活動：p01～p15 都報名，奇數號有到、偶數號缺席；p15（=1+1）有到，用來測 CSV
    for i, uid in enumerate(fakes):
        register(db, e4, [uid], past - timedelta(days=4, hours=i))
        if i % 2 == 0:
            check_in(db, e4, uid, past + timedelta(minutes=i * 2), meters=10 + i * 3)

    # 5. 別的主辦人的活動：dev-owner 不能編輯、看不到 QR Code
    e5 = add_event(db, now, owner="dev-owner2", name="主辦人2 的講座",
                   start=today + timedelta(days=5, hours=14), hours=2, location="圖書館演講廳")
    register(db, e5, ["dev-user"], now - timedelta(hours=2))

    # 6. 人數已滿：上限 5 人已報滿，測「報名人數已滿」（dev-user3 用邀請碼加入會被擋）
    e6 = add_event(db, now, owner="dev-owner", name="小班桌遊",
                   start=today + timedelta(days=2, hours=19), hours=2, location="宿舍交誼廳",
                   max_participants=5)
    register(db, e6, ["dev-user"] + fakes[:4], now - timedelta(hours=6))

    return [(row[0], row[1]) for row in db.execute(
        "SELECT name, invite_code FROM events WHERE id IN (?, ?, ?, ?, ?, ?) ORDER BY id",
        (e1, e2, e3, e4, e5, e6),
    )]


def main() -> None:
    if not read_dev_mode():
        sys.exit("只有 .env 的 DEV_MODE=1 才能建立測試資料")

    db_path = ROOT / "checkin.db"
    if not db_path.exists():
        sys.exit("找不到 checkin.db，請先啟動一次 uvicorn 建立資料庫")

    db = sqlite3.connect(db_path)
    now = datetime.now().replace(second=0, microsecond=0)
    try:
        removed = clear(db)
        if "--clear" in sys.argv:
            db.commit()
            print(f"已清除 {removed} 個測試活動")
            return
        upsert_users(db, now)
        upsert_fake_participants(db, now)
        events = seed(db, now)
        db.commit()
    except sqlite3.OperationalError as e:
        db.rollback()
        sys.exit(f"寫入失敗：{e}（如果是 database is locked，先停掉 uvicorn 再執行）")
    finally:
        db.close()

    print(f"已清除舊的測試活動 {removed} 個，重新建立：")
    for name, code in events:
        print(f"  {name:<16} 邀請碼 {code}")
    print("測試帳號：" + "、".join(DEV_USERS))
    print(f"另有 {len(FAKE_PARTICIPANTS)} 位名單用假參加者（dev-p01～dev-p{len(FAKE_PARTICIPANTS):02d}，不能登入）")


if __name__ == "__main__":
    main()
