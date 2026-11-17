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
