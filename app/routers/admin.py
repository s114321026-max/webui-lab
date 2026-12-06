"""系統管理員：管理主辦人

主辦人只能由系統管理員用 LINE User ID 直接新增，一般使用者沒有申請的入口。
只用兩支 API：
- GET /api/admin/users：目前的主辦人與系統管理員
- PUT /api/admin/users/{user_id}/role：新增主辦人（role=organizer）、取消主辦人（role=user）
"""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.db import get_db
from app.models import Event, User
from app.services.line_api import set_user_richmenu

router = APIRouter(prefix="/api/admin", tags=["admin"])


class ManagedUserOut(BaseModel):
    user_id: str
    display_name: str
    role: str
    event_count: int          # 建立了幾個活動（取消主辦人前參考用）


def count_events(db: Session, user_id: str) -> int:
    return db.scalar(select(func.count(Event.id)).where(Event.owner_user_id == user_id))


@router.get("/users", response_model=list[ManagedUserOut])
def list_organizers(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    # 每個人建立的活動數量：用子查詢一次算好，不用一個人查一次
    counts = (
        select(Event.owner_user_id, func.count(Event.id).label("n"))
        .group_by(Event.owner_user_id)
        .subquery()
    )
    rows = db.execute(
        select(User, func.coalesce(counts.c.n, 0))
        .outerjoin(counts, counts.c.owner_user_id == User.user_id)
        .where(User.role.in_(["organizer", "admin"]))
        .order_by(User.role, User.display_name)
    ).all()
    return [
        {"user_id": u.user_id, "display_name": u.display_name, "role": u.role, "event_count": n}
        for u, n in rows
    ]


class RoleChangeIn(BaseModel):
    role: Literal["organizer", "user"]   # 只能改成這兩種，不能透過 API 產生新的系統管理員


@router.put("/users/{user_id}/role", response_model=ManagedUserOut)
def change_role(
    user_id: str,
    data: RoleChangeIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """新增主辦人（user → organizer）或取消主辦人（organizer → user）"""
    target = db.get(User, user_id.strip())
    if target is None:
        # 使用者第一次用 LINE 打開系統時才會建立資料，所以對方要先打開過一次
        raise HTTPException(status_code=404, detail="找不到這個 ID，請確認對方已經用 LINE 打開過系統一次")
    if target.user_id == admin.user_id or target.role == "admin":
        raise HTTPException(status_code=400, detail="不能修改系統管理員的角色")
    if target.role == data.role:
        word = "主辦人" if data.role == "organizer" else "一般使用者"
        raise HTTPException(status_code=409, detail=f"「{target.display_name}」已經是{word}了")

    target.role = data.role
    db.commit()

    # 順便換 LINE 聊天室的選單：主辦人看到「顯示 QR」那套，取消後回到參加者選單
    # 角色已經改好了，換選單失敗（例如對方沒加好友）只印警告，不要讓整個請求失敗
    # dev- 開頭的是測試帳號，不是真的 LINE 使用者，跳過
    if not target.user_id.startswith("dev-"):
        try:
            set_user_richmenu(target.user_id, is_organizer=(data.role == "organizer"))
        except RuntimeError as err:
            print(f"⚠️ 幫「{target.display_name}」換選單失敗：{err}")
    return {
        "user_id": target.user_id,
        "display_name": target.display_name,
        "role": target.role,
        "event_count": count_events(db, target.user_id),
    }
