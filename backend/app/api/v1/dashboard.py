from dataclasses import asdict
from fastapi import APIRouter, Depends
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.db.session import get_db
from app.models.admin_user import AdminUser
from app.models.customer_credit import CustomerCredit
from app.models.email_account import EmailAccount
from app.models.job_log import JobLog
from app.models.picsart_account import PicsartAccount
from app.schemas.job_log import JobLogOut
from app.services.picsart_cli_adapter import get_picsart_adapter

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary")
def get_dashboard_summary(
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    total_emails, registered_emails = db.query(
        func.count(EmailAccount.id),
        func.coalesce(func.sum(case((EmailAccount.status == "registered", 1), else_=0)), 0),
    ).one()

    total_picsart_accounts, available_credits = db.query(
        func.count(PicsartAccount.id),
        func.coalesce(func.sum(PicsartAccount.current_credits), 0),
    ).one()

    total_customer_grants, total_credits_granted = db.query(
        func.count(CustomerCredit.id),
        func.coalesce(func.sum(CustomerCredit.credits_granted), 0),
    ).one()

    total_jobs, failed_jobs = db.query(
        func.count(JobLog.id),
        func.coalesce(func.sum(case((JobLog.status == "failed", 1), else_=0)), 0),
    ).one()

    recent_jobs = db.query(JobLog).order_by(JobLog.started_at.desc()).limit(6).all()
    cli_status = asdict(get_picsart_adapter().get_cli_status())

    return {
        "metrics": {
            "total_emails": int(total_emails or 0),
            "registered_emails": int(registered_emails or 0),
            "total_picsart_accounts": int(total_picsart_accounts or 0),
            "available_credits": int(available_credits or 0),
            "total_customer_grants": int(total_customer_grants or 0),
            "total_credits_granted": int(total_credits_granted or 0),
            "total_jobs": int(total_jobs or 0),
            "failed_jobs": int(failed_jobs or 0),
        },
        "cli_status": cli_status,
        "recent_jobs": [JobLogOut.model_validate(j).model_dump() for j in recent_jobs],
    }
