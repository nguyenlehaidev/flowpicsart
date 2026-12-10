from datetime import datetime, timezone
import math
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.db.session import get_db
from app.models.admin_user import AdminUser
from app.models.job_log import JobLog
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.job_log import (
    JobLogCreate,
    JobLogOut,
    JobLogUpdate,
    RunPipelineRequest,
    RunPipelineResponse,
)
from app.services.automation_worker import run_full_pipeline_job

router = APIRouter(prefix="/job-logs", tags=["Job Logs"])


@router.get("", response_model=PaginatedResponse[JobLogOut])
def list_job_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    job_type: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    query = db.query(JobLog)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                JobLog.target_ref.ilike(pattern),
                JobLog.message.ilike(pattern),
                JobLog.triggered_by.ilike(pattern),
            )
        )
    if status_filter:
        query = query.filter(JobLog.status == status_filter)
    if job_type:
        query = query.filter(JobLog.job_type == job_type)

    total = query.count()
    items = (
        query.order_by(JobLog.started_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    total_pages = max(1, math.ceil(total / page_size))
    return PaginatedResponse(
        items=[JobLogOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/{log_id}", response_model=JobLogOut)
def get_job_log(
    log_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(JobLog).filter(JobLog.id == log_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lịch sử chạy")
    return JobLogOut.model_validate(item)


@router.post("", response_model=JobLogOut, status_code=status.HTTP_201_CREATED)
def create_job_log(
    payload: JobLogCreate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    now = datetime.now(timezone.utc)
    item = JobLog(
        **payload.model_dump(),
        started_at=now,
        finished_at=now if payload.status in {"success", "failed"} else None,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return JobLogOut.model_validate(item)


@router.post("/run-pipeline", response_model=RunPipelineResponse, status_code=status.HTTP_201_CREATED)
def trigger_pipeline(
    payload: RunPipelineRequest,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    result = run_full_pipeline_job(
        db=db,
        triggered_by=current_admin.username,
        email_prefix=payload.email_prefix,
        email_domain=payload.email_domain,
        email_provider=payload.email_provider,
        customer_name=payload.customer_name,
        customer_contact=payload.customer_contact,
        package_name=payload.package_name,
        credits_to_grant=payload.credits_to_grant,
        amount_paid=payload.amount_paid,
    )
    return RunPipelineResponse(**result)


@router.put("/{log_id}", response_model=JobLogOut)
def update_job_log(
    log_id: int,
    payload: JobLogUpdate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(JobLog).filter(JobLog.id == log_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lịch sử chạy")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    if update_data.get("status") in {"success", "failed"} and item.finished_at is None:
        item.finished_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(item)
    return JobLogOut.model_validate(item)


@router.delete("/{log_id}", response_model=MessageResponse)
def delete_job_log(
    log_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(JobLog).filter(JobLog.id == log_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lịch sử chạy")

    db.delete(item)
    db.commit()
    return MessageResponse(message=f"Đã xóa job log #{item.id}")
