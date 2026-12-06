import os
from dotenv import load_dotenv

# ① 讀取專案根目錄的 .env，把裡面的值放進環境變數
load_dotenv()

# ② 從環境變數取值；沒設定時預設為空字串
ROOT_PATH = os.getenv("ROOT_PATH", "")
LINE_CHANNEL_SECRET = os.getenv("LINE_CHANNEL_SECRET", "")
LINE_CHANNEL_ACCESS_TOKEN = os.getenv("LINE_CHANNEL_ACCESS_TOKEN", "")
LIFF_ID = os.getenv("LIFF_ID", "")
LINE_LOGIN_CHANNEL_ID = os.getenv("LINE_LOGIN_CHANNEL_ID", "")

# 開發模式：1 = 允許用 X-Dev-User 測試帳號；正式上線改成 0，只接受 LINE 登入
DEV_MODE = os.getenv("DEV_MODE", "0") == "1"
# 模擬模式金鑰：切換測試帳號時必須附上，沒設定就無法使用測試帳號
DEV_KEY = os.getenv("DEV_KEY", "")

# 簽到 QR Code 的簽章密鑰（沒設定就暫時借用 Channel secret，建議在 .env 另外設一組）
QR_SECRET = os.getenv("QR_SECRET") or LINE_CHANNEL_SECRET
# 活動開始前幾分鐘開放簽到
CHECKIN_EARLY_MINUTES = int(os.getenv("CHECKIN_EARLY_MINUTES", "30"))
# 行前提醒：活動開始前幾分鐘推播（每人每場只發一次）
REMINDER_MINUTES = int(os.getenv("REMINDER_MINUTES", "60"))

# ③ 防自己設錯：ROOT_PATH 必須是空的，或像 /s114321026（開頭有 /、結尾沒有 /）
if ROOT_PATH and (not ROOT_PATH.startswith("/") or ROOT_PATH.endswith("/")):
    raise ValueError(f"ROOT_PATH 格式錯誤：{ROOT_PATH!r}，應為空字串或像 /s114321026")
