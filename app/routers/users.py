from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict

from app import config
from app.auth import get_current_user
from app.models import User

router = APIRouter(prefix="/api", tags=["users"])


class UserOut(BaseModel):
    """回傳給前端的使用者資料"""
    model_config = ConfigDict(from_attributes=True)

    user_id: str
    display_name: str
    role: str


@router.get("/me", response_model=UserOut)
def read_me(user: User = Depends(get_current_user)):
    return user

@router.get("/liff-config")
def liff_config():
    """前端初始化 LIFF 需要 LIFF ID（這不是密鑰，公開沒關係）"""
    return {"liff_id": config.LIFF_ID}
