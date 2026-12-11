from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.db.session import get_db
from app.models.admin_user import AdminUser
from app.models.email_account import EmailAccount
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.email_account import (
    EmailAccountCreate,
    EmailAccountOut,
    EmailAccountUpdate,
    EmailBulkGenerateRequest,
    EmailBulkGenerateResponse,
    EmailGenerateRequest,
    EmailInboxResponse,
    EmailMessageOut,
)
from app.services.automation_worker import run_bulk_generate_email_job, run_generate_email_job
from app.services.email_service import read_email_inbox
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/emails", tags=["Emails"])


@router.get("", response_model=PaginatedResponse[EmailAccountOut])
def list_emails(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    query = db.query(EmailAccount)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                EmailAccount.email_address.ilike(pattern),
                EmailAccount.provider.ilike(pattern),
                EmailAccount.notes.ilike(pattern),
            )
        )
    if status_filter:
        query = query.filter(EmailAccount.status == status_filter)

    return paginate_query(
        query.order_by(EmailAccount.created_at.desc()),
        page=page,
        page_size=page_size,
        serializer=EmailAccountOut.model_validate,
    )


@router.get("/{email_id}", response_model=EmailAccountOut)
def get_email(
    email_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")
    return EmailAccountOut.model_validate(item)


@router.post("", response_model=EmailAccountOut, status_code=status.HTTP_201_CREATED)
def create_email(
    payload: EmailAccountCreate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    exists = db.query(EmailAccount).filter(EmailAccount.email_address == payload.email_address).first()
    if exists:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Địa chỉ email đã tồn tại")

    item = EmailAccount(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return EmailAccountOut.model_validate(item)


@router.post("/generate", response_model=EmailAccountOut, status_code=status.HTTP_201_CREATED)
def generate_email(
    payload: EmailGenerateRequest,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    try:
        email_acc, _ = run_generate_email_job(
            db=db,
            triggered_by=current_admin.username,
            prefix=payload.prefix,
            domain=payload.domain,
            provider=payload.provider,
            recovery_email=payload.recovery_email,
            notes=payload.notes,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Không thể tạo email qua provider '{payload.provider}': {exc}",
        )
    return EmailAccountOut.model_validate(email_acc)


@router.post("/generate-bulk", response_model=EmailBulkGenerateResponse, status_code=status.HTTP_201_CREATED)
def generate_emails_bulk(
    payload: EmailBulkGenerateRequest,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    created, errors, _ = run_bulk_generate_email_job(
        db=db,
        count=payload.count,
        triggered_by=current_admin.username,
        prefix=payload.prefix,
        domain=payload.domain,
        provider=payload.provider,
        recovery_email=payload.recovery_email,
        notes=payload.notes,
    )
    if not created and errors:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Không thể sinh email hàng loạt qua '{payload.provider}': {errors[0]}",
        )
    return EmailBulkGenerateResponse(
        requested_count=payload.count,
        created_count=len(created),
        created=[EmailAccountOut.model_validate(item) for item in created],
        errors=errors,
    )


@router.get("/{email_id}/inbox", response_model=EmailInboxResponse)
def get_email_inbox(
    email_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")

    try:
        messages = read_email_inbox(db, item)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Lỗi đọc hộp thư từ {item.provider}: {exc}",
        )

    return EmailInboxResponse(
        email_address=item.email_address,
        provider=item.provider,
        messages=[EmailMessageOut(**m) for m in messages],
    )


@router.put("/{email_id}", response_model=EmailAccountOut)
def update_email(
    email_id: int,
    payload: EmailAccountUpdate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")

    update_data = payload.model_dump(exclude_unset=True)
    if "email_address" in update_data and update_data["email_address"] != item.email_address:
        exists = (
            db.query(EmailAccount)
            .filter(EmailAccount.email_address == update_data["email_address"])
            .first()
        )
        if exists:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Địa chỉ email đã tồn tại")

    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return EmailAccountOut.model_validate(item)


@router.delete("/{email_id}", response_model=MessageResponse)
def delete_email(
    email_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")

    db.delete(item)
    db.commit()
    return MessageResponse(message=f"Đã xóa email {item.email_address}")
