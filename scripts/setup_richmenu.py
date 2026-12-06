"""建立（或重建）兩套 Rich Menu，並幫現有的主辦人綁上主辦人選單

用法（在專案根目錄執行）：
    python scripts/setup_richmenu.py

會做的事：
  1. 刪掉舊的兩套選單（用名稱認，所以可以重複執行）
  2. 建立參加者選單、主辦人選單，上傳 scripts/richmenu/ 裡的圖片
  3. 把參加者選單設成「預設」：所有人沒特別綁定時看到的都是它
  4. 資料庫裡的主辦人、系統管理員，綁上主辦人選單
改了按鈕或圖片，重新執行一次就好。
"""
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))  # 讓 python scripts/xxx.py 也找得到 app 套件

from app import config  # noqa: E402
from app.services.line_api import (  # noqa: E402
    BOT_API, BOT_API_DATA, RICHMENU_ORGANIZER, RICHMENU_PARTICIPANT,
    call_bot_api, set_user_richmenu,
)

WIDTH, HEIGHT = 2500, 843  # LINE 規定的尺寸之一，圖片也要一樣大
LIFF_URL = f"https://liff.line.me/{config.LIFF_ID}"
IMAGE_DIR = ROOT / "scripts" / "richmenu"

# 每套選單：名稱、圖片、按鈕（由左到右，寬度平分）；?view= 對應 admin_menu.json 的 id
MENUS = [
    (RICHMENU_PARTICIPANT, "participant.png", ["my-events", "checkin", "join"]),
    (RICHMENU_ORGANIZER, "organizer.png", ["my-events", "checkin", "qr", "dashboard"]),
]


def build_areas(views: list[str]) -> list[dict]:
    """把整張圖切成 n 個一樣寬的按鈕，每個按鈕打開 LIFF 並帶上 ?view="""
    n = len(views)
    areas = []
    for i, view in enumerate(views):
        x = WIDTH * i // n
        w = WIDTH * (i + 1) // n - x  # 用下一格的起點減，避免除不盡留下空隙
        areas.append({
            "bounds": {"x": x, "y": 0, "width": w, "height": HEIGHT},
            "action": {"type": "uri", "uri": f"{LIFF_URL}?view={view}"},
        })
    return areas


def main():
    if not config.LIFF_ID or not config.LINE_CHANNEL_ACCESS_TOKEN:
        sys.exit(".env 缺少 LIFF_ID 或 LINE_CHANNEL_ACCESS_TOKEN")

    # 1. 刪掉舊的
    names = {name for name, _, _ in MENUS}
    for menu in call_bot_api("GET", f"{BOT_API}/richmenu/list").get("richmenus", []):
        if menu["name"] in names:
            call_bot_api("DELETE", f"{BOT_API}/richmenu/{menu['richMenuId']}")
            print(f"刪除舊選單：{menu['name']}")

    # 2. 建立新的、上傳圖片
    created = {}
    for name, image, views in MENUS:
        menu_id = call_bot_api("POST", f"{BOT_API}/richmenu", {
            "size": {"width": WIDTH, "height": HEIGHT},
            "selected": True,         # 打開聊天室時選單預設是展開的
            "name": name,             # 給程式認的名字，使用者看不到
            "chatBarText": "選單",    # 聊天室下方那條列上的字
            "areas": build_areas(views),
        })["richMenuId"]
        call_bot_api("POST", f"{BOT_API_DATA}/richmenu/{menu_id}/content",
                     body=(IMAGE_DIR / image).read_bytes(), content_type="image/png")
        created[name] = menu_id
        print(f"建立選單：{name}（{menu_id}）")

    # 3. 參加者選單設成預設
    call_bot_api("POST", f"{BOT_API}/user/all/richmenu/{created[RICHMENU_PARTICIPANT]}")
    print("已設為預設選單：", RICHMENU_PARTICIPANT)

    # 4. 幫主辦人換選單（dev- 開頭的是測試帳號，不是真的 LINE 使用者，跳過）
    db = sqlite3.connect(ROOT / "checkin.db")
    rows = db.execute(
        "SELECT user_id, display_name FROM users "
        "WHERE role IN ('organizer', 'admin') AND user_id NOT LIKE 'dev-%'"
    ).fetchall()
    for user_id, display_name in rows:
        try:
            set_user_richmenu(user_id, is_organizer=True)
            print(f"主辦人選單 → {display_name}")
        except RuntimeError as err:
            print(f"⚠️ {display_name} 換選單失敗（可能沒加好友）：{err}")


if __name__ == "__main__":
    main()
