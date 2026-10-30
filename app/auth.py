from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User

# ===== 開發用測試帳號：接上 LIFF 後，這一段和 get_current_user 的內容要換掉 =====
DEV_USERS = {
    "dev-owner": ("測試主辦人", "organizer"),
    "dev-user": ("測試參加者", "user"),
    "dev-user2": ("測試參加者2", "user"),
}
DEFAULT_DEV_USER = "dev-owner"


def get_current_user(
    x_dev_user: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    """回傳目前的使用者。現在：依 X-Dev-User 標頭選測試帳號；之後：驗證 LIFF ID Token"""
    user_id = x_dev_user or DEFAULT_DEV_USER
    if user_id not in DEV_USERS:
        raise HTTPException(status_code=401, detail="未知的測試帳號")

    user = db.get(User, user_id)
    if user is None:  # 第一次使用時自動建立
        name, role = DEV_USERS[user_id]
        user = User(user_id=user_id, display_name=name, role=role)
        db.add(user)
        db.commit()
    return user


def require_organizer(user: User = Depends(get_current_user)) -> User:
    """只允許主辦人通過"""
    if user.role != "organizer":
        raise HTTPException(status_code=403, detail="只有主辦人可以執行這個操作")
    return user