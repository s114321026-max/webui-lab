"""LINE Messaging API 的小工具：驗證簽章、回覆訊息

只用 Python 內建模組，不需要另外安裝 line-bot-sdk。
"""
import base64
import hashlib
import hmac
import json
import urllib.error
import urllib.parse
import urllib.request

from app import config

REPLY_URL = "https://api.line.me/v2/bot/message/reply"
BOT_API = "https://api.line.me/v2/bot"
BOT_API_DATA = "https://api-data.line.me/v2/bot"  # 上傳選單圖片要用這個網域
VERIFY_ID_TOKEN_URL = "https://api.line.me/oauth2/v2.1/verify"


def verify_signature(body: bytes, signature: str) -> bool:
    """確認請求真的是 LINE 送來的（不是別人亂打你的網址）

    LINE 會用 Channel secret 對內容做 HMAC-SHA256，放在 X-Line-Signature 標頭。
    我們用同一把 secret 再算一次，兩邊一樣才是真的。
    """
    digest = hmac.new(config.LINE_CHANNEL_SECRET.encode(), body, hashlib.sha256).digest()
    expected = base64.b64encode(digest).decode()
    return hmac.compare_digest(expected, signature)


def reply_text(reply_token: str, text: str) -> None:
    """用 reply token 回覆一則文字訊息（token 只能用一次，而且要在收到後很快回覆）"""
    payload = {
        "replyToken": reply_token,
        "messages": [{"type": "text", "text": text}],
    }
    req = urllib.request.Request(
        REPLY_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {config.LINE_CHANNEL_ACCESS_TOKEN}",
        },
        method="POST",
    )
    urllib.request.urlopen(req, timeout=10)


def call_bot_api(method: str, url: str, payload: dict | None = None,
                 body: bytes | None = None, content_type: str = "application/json") -> dict:
    """呼叫 Messaging API（用「蝦餃」的 Channel access token）"""
    if payload is not None:
        body = json.dumps(payload).encode("utf-8")
    headers = {"Authorization": f"Bearer {config.LINE_CHANNEL_ACCESS_TOKEN}"}
    if body is not None:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            text = res.read().decode("utf-8")
            return json.loads(text) if text else {}
    except urllib.error.HTTPError as err:
        # 把 LINE 說的錯誤原因帶出來，例如 400 Invalid richmenu
        raise RuntimeError(f"LINE API {err.code}：{err.read().decode('utf-8', 'replace')}") from None


def push_text(user_id: str, text: str) -> None:
    """主動推播一則文字給某人（會用掉每月免費額度；對方沒加好友或封鎖了會失敗）"""
    call_bot_api("POST", f"{BOT_API}/message/push",
                 {"to": user_id, "messages": [{"type": "text", "text": text}]})


def multicast_text(user_ids: list[str], text: str) -> None:
    """同一則文字一次發給很多人（每個收到的人都算 1 則額度）；LINE 規定一次最多 500 人，超過就分批"""
    for i in range(0, len(user_ids), 500):
        call_bot_api("POST", f"{BOT_API}/message/multicast",
                     {"to": user_ids[i:i + 500], "messages": [{"type": "text", "text": text}]})


# ---------- Rich Menu（聊天室下方的圖文選單） ----------
# 兩套選單用「名稱」來認，建立的腳本是 scripts/setup_richmenu.py
RICHMENU_PARTICIPANT = "簽到系統-參加者"
RICHMENU_ORGANIZER = "簽到系統-主辦人"


def find_richmenu_id(name: str) -> str | None:
    """用名稱找選單 ID（每次重建選單 ID 都會變，所以不寫死）"""
    for menu in call_bot_api("GET", f"{BOT_API}/richmenu/list").get("richmenus", []):
        if menu["name"] == name:
            return menu["richMenuId"]
    return None


def set_user_richmenu(user_id: str, is_organizer: bool) -> None:
    """主辦人綁主辦人選單；一般使用者解除綁定，就會回到預設的參加者選單"""
    if is_organizer:
        menu_id = find_richmenu_id(RICHMENU_ORGANIZER)
        if menu_id is None:
            raise RuntimeError("找不到主辦人選單，請先執行 python scripts/setup_richmenu.py")
        call_bot_api("POST", f"{BOT_API}/user/{user_id}/richmenu/{menu_id}")
    else:
        call_bot_api("DELETE", f"{BOT_API}/user/{user_id}/richmenu")


def verify_id_token(id_token: str) -> dict | None:
    """請 LINE 檢查 LIFF 的 ID Token 是不是真的、有沒有過期

    成功會回傳使用者資料，例如 {"sub": "U1234...", "name": "小明", ...}
    - sub：LINE User ID（每個人唯一，我們拿來當 user_id）
    - name：LINE 顯示名稱
    失敗（假的、過期、不是發給我們 App 的）回傳 None
    """
    data = urllib.parse.urlencode({
        "id_token": id_token,
        "client_id": config.LINE_LOGIN_CHANNEL_ID,  # 確認 token 是發給「點名系統」的
    }).encode()
    try:
        with urllib.request.urlopen(VERIFY_ID_TOKEN_URL, data=data, timeout=10) as res:
            return json.loads(res.read())
    except urllib.error.HTTPError as err:
        # 印出 LINE 回的原因（例如 IdToken expired、Invalid IdToken audience），方便除錯
        print("ID Token 驗證失敗：", err.code, err.read().decode("utf-8", "replace"))
        return None
