from datetime import datetime, timezone
import json
import math
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin
from app.db.session import get_db
from app.models.admin_user import AdminUser
from app.models.customer_credit import CustomerCredit
from app.models.job_log import JobLog
from app.models.picsart_account import PicsartAccount
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.customer_credit import (
    CustomerCreditCreate,
    CustomerCreditOut,
    CustomerCreditUpdate,
)

router = APIRouter(prefix="/customer-credits", tags=["Customer Credits"])


def _to_out(item: CustomerCredit) -> CustomerCreditOut:
    return CustomerCreditOut(
        id=item.id,
        customer_name=item.customer_name,
        customer_contact=item.customer_contact,
        package_name=item.package_name,
        picsart_account_id=item.picsart_account_id,
        picsart_username=item.picsart_account.picsart_username if item.picsart_account else None,
        credits_granted=item.credits_granted,
        amount_paid=float(item.amount_paid),
        status=item.status,
        granted_at=item.granted_at,
        expires_at=item.expires_at,
        notes=item.notes,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("", response_model=PaginatedResponse[CustomerCreditOut])
def list_customer_credits(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    query = db.query(CustomerCredit).options(joinedload(CustomerCredit.picsart_account))
    if search:
        pattern = f"%{search.strip()}%"
        query = query.outerjoin(PicsartAccount).filter(
            or_(
                CustomerCredit.customer_name.ilike(pattern),
                CustomerCredit.customer_contact.ilike(pattern),
                CustomerCredit.package_name.ilike(pattern),
                PicsartAccount.picsart_username.ilike(pattern),
            )
        )
    if status_filter:
        query = query.filter(CustomerCredit.status == status_filter)

    total = query.count()
    items = (
        query.order_by(CustomerCredit.granted_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    total_pages = max(1, math.ceil(total / page_size))
    return PaginatedResponse(
        items=[_to_out(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/{credit_id}", response_model=CustomerCreditOut)
def get_customer_credit(
    credit_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = (
        db.query(CustomerCredit)
        .options(joinedload(CustomerCredit.picsart_account))
        .filter(CustomerCredit.id == credit_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy giao dịch cấp credit")
    return _to_out(item)


@router.post("", response_model=CustomerCreditOut, status_code=status.HTTP_201_CREATED)
def create_customer_credit(
    payload: CustomerCreditCreate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    picsart_acc = None
    if payload.picsart_account_id is not None:
        picsart_acc = (
            db.query(PicsartAccount).filter(PicsartAccount.id == payload.picsart_account_id).first()
        )
        if not picsart_acc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tài khoản Picsart liên kết không tồn tại",
            )
        if payload.credits_granted > picsart_acc.current_credits:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Tài khoản '{picsart_acc.picsart_username}' chỉ còn {picsart_acc.current_credits} credit, "
                    f"không đủ để cấp {payload.credits_granted} credit."
                ),
            )
        picsart_acc.current_credits -= payload.credits_granted
        picsart_acc.total_credits_used += payload.credits_granted
        picsart_acc.status = "exhausted" if picsart_acc.current_credits <= 0 else "assigned"

    item = CustomerCredit(**payload.model_dump())
    db.add(item)

    now = datetime.now(timezone.utc)
    log = JobLog(
        job_type="grant_credit",
        status="success",
        target_ref=payload.customer_name,
        message=(
            f"Cấp {payload.credits_granted} credit ({payload.package_name}) "
            f"cho khách hàng {payload.customer_name}"
        ),
        detail_json=json.dumps(
            {
                "customer_name": payload.customer_name,
                "customer_contact": payload.customer_contact,
                "picsart_account_id": payload.picsart_account_id,
                "credits_granted": payload.credits_granted,
                "amount_paid": payload.amount_paid,
            },
            ensure_ascii=False,
        ),
        triggered_by=current_admin.username,
        started_at=now,
        finished_at=now,
    )
    db.add(log)
    db.commit()
    db.refresh(item)
    item = (
        db.query(CustomerCredit)
        .options(joinedload(CustomerCredit.picsart_account))
        .filter(CustomerCredit.id == item.id)
        .first()
    )
    return _to_out(item)


@router.put("/{credit_id}", response_model=CustomerCreditOut)
def update_customer_credit(
    credit_id: int,
    payload: CustomerCreditUpdate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = (
        db.query(CustomerCredit)
        .options(joinedload(CustomerCredit.picsart_account))
        .filter(CustomerCredit.id == credit_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy giao dịch cấp credit")

    update_data = payload.model_dump(exclude_unset=True)
    if "picsart_account_id" in update_data and update_data["picsart_account_id"] is not None:
        picsart_acc = (
            db.query(PicsartAccount)
            .filter(PicsartAccount.id == update_data["picsart_account_id"])
            .first()
        )
        if not picsart_acc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tài khoản Picsart liên kết không tồn tại",
            )

    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    item = (
        db.query(CustomerCredit)
        .options(joinedload(CustomerCredit.picsart_account))
        .filter(CustomerCredit.id == item.id)
        .first()
    )
    return _to_out(item)


@router.delete("/{credit_id}", response_model=MessageResponse)
def delete_customer_credit(
    credit_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(CustomerCredit).filter(CustomerCredit.id == credit_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy giao dịch cấp credit")

    db.delete(item)
    db.commit()
    return MessageResponse(message=f"Đã xóa bản ghi cấp credit của {item.customer_name}")
