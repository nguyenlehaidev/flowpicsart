from dataclasses import asdict
from fastapi import APIRouter, Depends
from sqlalchemy import func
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
    total_emails = db.query(func.count(EmailAccount.id)).scalar() or 0
    registered_emails = (
        db.query(func.count(EmailAccount.id)).filter(EmailAccount.status == "registered").scalar() or 0
    )
    total_picsart_accounts = db.query(func.count(PicsartAccount.id)).scalar() or 0
    available_credits = db.query(func.coalesce(func.sum(PicsartAccount.current_credits), 0)).scalar() or 0
    total_customer_grants = db.query(func.count(CustomerCredit.id)).scalar() or 0
    total_credits_granted = (
        db.query(func.coalesce(func.sum(CustomerCredit.credits_granted), 0)).scalar() or 0
    )
    total_jobs = db.query(func.count(JobLog.id)).scalar() or 0
    failed_jobs = db.query(func.count(JobLog.id)).filter(JobLog.status == "failed").scalar() or 0

    recent_jobs = db.query(JobLog).order_by(JobLog.started_at.desc()).limit(6).all()
    cli_status = asdict(get_picsart_adapter().get_cli_status())

    return {
        "metrics": {
            "total_emails": total_emails,
            "registered_emails": registered_emails,
            "total_picsart_accounts": total_picsart_accounts,
            "available_credits": int(available_credits),
            "total_customer_grants": total_customer_grants,
            "total_credits_granted": int(total_credits_granted),
            "total_jobs": total_jobs,
            "failed_jobs": failed_jobs,
        },
        "cli_status": cli_status,
        "recent_jobs": [JobLogOut.model_validate(j).model_dump() for j in recent_jobs],
    }
