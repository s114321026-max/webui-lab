import hmac

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app import config
from app.db import get_db
from app.services.line_api import verify_id_token
from app.models import User

# ===== 開發用測試帳號：只有 .env 的 DEV_MODE=1 時才能用 =====
DEV_USERS = {
    "dev-admin":   ("測試管理員", "admin"),       # 審核主辦人
    "dev-owner":   ("測試主辦人", "organizer"),   # 大部分測試活動的建立者
    "dev-owner2":  ("測試主辦人2", "organizer"),  # 測「不能動別人的活動」
    "dev-user":    ("測試參加者", "user"),        # 已加入多個活動、有簽到紀錄
    "dev-user2":   ("測試參加者2", "user"),       # 已加入但沒簽到（缺席）
    "dev-user3":   ("測試參加者3", "user"),       # 什麼都沒加入（測空白畫面）
}
DEFAULT_DEV_USER = "dev-owner"


def get_current_user(
    authorization: str | None = Header(default=None),
    x_dev_user: str | None = Header(default=None),
    x_dev_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    """回傳目前的使用者

    1. 有 Authorization: Bearer <LIFF ID Token> → 請 LINE 驗證，用真的 LINE 帳號
    2. 沒有，而且是開發模式 → 用 X-Dev-User 選測試帳號（跟以前一樣）
    3. 都沒有 → 401 未登入
    """
    # ---------- 1. LINE 登入 ----------
    if authorization and authorization.startswith("Bearer "):
        profile = verify_id_token(authorization.removeprefix("Bearer "))
        if profile is None:
            raise HTTPException(status_code=401, detail="LINE 登入已失效，請重新開啟")

        user_id = profile["sub"]
        name = profile.get("name", "")
        user = db.get(User, user_id)
        if user is None:  # 第一次登入：建立帳號，預設是一般使用者
            user = User(user_id=user_id, display_name=name, role="user")
            db.add(user)
            db.commit()
        elif name and user.display_name != name:  # LINE 改名了就跟著更新
            user.display_name = name
            db.commit()
        return user

    # ---------- 2. 開發模式：有「明確指定」測試帳號才用 ----------
    # 以前沒帶任何身分時會自動當成 dev-owner，結果 LINE 還沒登入完成就送出的請求，
    # 被當成主辦人處理了。現在沒帶身分一律當作未登入。
    if config.DEV_MODE and x_dev_user:
        # 金鑰不對就拒絕：就算上線時忘了關模擬模式，別人也無法冒用測試帳號
        if not config.DEV_KEY or not hmac.compare_digest(x_dev_key or "", config.DEV_KEY):
            raise HTTPException(status_code=401, detail="模擬模式金鑰錯誤")
        user_id = x_dev_user
        if user_id not in DEV_USERS:
            raise HTTPException(status_code=401, detail="未知的測試帳號")

        user = db.get(User, user_id)
        if user is None:  # 第一次使用時自動建立
            name, role = DEV_USERS[user_id]
            user = User(user_id=user_id, display_name=name, role=role)
            db.add(user)
            db.commit()
        return user

    # ---------- 3. 未登入 ----------
    raise HTTPException(status_code=401, detail="請先用 LINE 登入")


def require_organizer(user: User = Depends(get_current_user)) -> User:
    """只允許主辦人通過（系統管理員也算，他能做主辦人能做的所有事）"""
    if user.role not in ("organizer", "admin"):
        raise HTTPException(status_code=403, detail="只有主辦人可以執行這個操作")
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    """只允許系統管理員通過（例如審核誰可以當主辦人）"""
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="只有系統管理員可以執行這個操作")
    return user