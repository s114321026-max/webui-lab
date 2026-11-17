"""LINE Bot 的 Webhook：使用者傳訊息給 Bot 時，LINE 會把事件 POST 到這裡"""
from fastapi import APIRouter, Header, HTTPException, Request

from app.services.line_api import reply_text, verify_signature

router = APIRouter(tags=["line"])


@router.post("/webhook")
async def line_webhook(
    request: Request,
    x_line_signature: str = Header(default=""),
):
    # 1. 拿「原始內容」驗證簽章（一定要用原始 bytes，轉成 JSON 再轉回來就對不上了）
    body = await request.body()
    if not verify_signature(body, x_line_signature):
        raise HTTPException(status_code=400, detail="簽章錯誤")

    # 2. 一次可能有好幾個事件，逐一處理
    data = await request.json()
    for event in data.get("events", []):
        handle_event(event)

    # 3. 回 200 告訴 LINE「收到了」（在 LINE 後台按 Verify 時，events 是空的，也會走到這裡）
    return {"ok": True}


def handle_event(event: dict) -> None:
    event_type = event.get("type")

    # 有人加 Bot 好友
    if event_type == "follow":
        reply_text(event["replyToken"], "歡迎使用活動簽到系統！\n請從下方選單加入活動或簽到。")

    # 有人傳文字訊息：先做「鸚鵡回覆」，確認整條路是通的
    elif event_type == "message" and event["message"]["type"] == "text":
        reply_text(event["replyToken"], f"你說：{event['message']['text']}")
