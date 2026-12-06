"""動態簽到 QR Code：每隔幾秒換一次，拍照傳給別人也很快就失效

Token 格式：<活動 id>.<時間窗編號>.<簽章>
- 時間窗編號 = 現在的秒數 // 更新秒數（每個活動自己設定 15／30／60 秒）
  更新秒數是 0（固定 QR Code）時，時間窗永遠是 0，token 就不會變
- 簽章 = 用 QR_SECRET 對「活動 id + 時間窗」做 HMAC，別人不知道密鑰就偽造不出來
不需要存進資料庫，伺服器重算一次簽章就能驗證。
"""
import hashlib
import hmac
import time

from app import config


def _sign(event_id: int, window: int) -> str:
    msg = f"{event_id}:{window}".encode()
    return hmac.new(config.QR_SECRET.encode(), msg, hashlib.sha256).hexdigest()[:16]


def _current_window(period: int) -> int:
    return 0 if period == 0 else int(time.time() // period)


def make_token(event_id: int, period: int) -> tuple[str, int | None]:
    """產生目前的 token，回傳 (token, 還剩幾秒換下一個)；固定 QR Code 回傳 None 秒"""
    window = _current_window(period)
    expires_in = None if period == 0 else period - int(time.time() % period)
    return f"{event_id}.{window}.{_sign(event_id, window)}", expires_in


def parse_token(token: str) -> tuple[int, int, str] | None:
    """只拆格式，不驗證：回傳 (活動 id, 時間窗, 簽章)，格式不對回傳 None

    要先知道是哪個活動，才查得到它的更新秒數，所以驗證分成兩步。
    """
    try:
        event_id_text, window_text, signature = token.strip().split(".")
        return int(event_id_text), int(window_text), signature
    except ValueError:
        return None


def verify_token(event_id: int, window: int, signature: str, period: int) -> bool:
    """確認 token 沒過期、不是偽造

    動態 QR Code 除了目前的時間窗，也接受「上一個」，避免剛好在換碼那一秒掃到就失敗，
    所以實際有效時間是 1～2 倍的更新秒數。
    """
    current = _current_window(period)
    if period == 0:
        if window != 0:
            return False
    elif window not in (current, current - 1):
        return False
    return hmac.compare_digest(signature, _sign(event_id, window))


# ---------- 6 位數簽到碼（給手動輸入用，跟 QR Code 同時更換） ----------

def _short_code(event_id: int, window: int) -> str:
    """跟 QR Code 一樣用密鑰簽章，只是取其中一段轉成 6 位數字，方便手打"""
    msg = f"code:{event_id}:{window}".encode()
    digest = hmac.new(config.QR_SECRET.encode(), msg, hashlib.sha256).digest()
    return f"{int.from_bytes(digest[:4], 'big') % 1_000_000:06d}"


def make_short_code(event_id: int, period: int) -> str:
    return _short_code(event_id, _current_window(period))


def verify_short_code(event_id: int, code: str, period: int) -> bool:
    """跟 verify_token 一樣：固定的只看時間窗 0；會更換的接受目前和上一個"""
    current = _current_window(period)
    windows = [0] if period == 0 else [current, current - 1]
    return any(hmac.compare_digest(code, _short_code(event_id, w)) for w in windows)
