from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.core.security import create_access_token, verify_password
from app.db.session import get_db
from app.models.admin_user import AdminUser
from app.schemas.auth import AdminUserOut, LoginRequest, TokenResponse
from app.schemas.common import MessageResponse

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(AdminUser).filter(AdminUser.username == payload.username).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tên đăng nhập hoặc mật khẩu không đúng",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản quản trị đã bị khóa",
        )

    token = create_access_token(subject=user.username, extra_claims={"role": user.role})
    return TokenResponse(access_token=token, user=AdminUserOut.model_validate(user))


@router.get("/me", response_model=AdminUserOut)
def get_me(current_admin: AdminUser = Depends(get_current_admin)):
    return AdminUserOut.model_validate(current_admin)


@router.post("/logout", response_model=MessageResponse)
def logout(current_admin: AdminUser = Depends(get_current_admin)):
    # Stateless JWT logout; client discards token.
    return MessageResponse(message=f"Đã đăng xuất tài khoản {current_admin.username}")
