from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.customer_credit import CustomerCredit
from app.models.email_account import EmailAccount
from app.models.job_log import JobLog
from app.models.picsart_account import PicsartAccount
from app.services.email_service import create_generated_email
from app.services.picsart_cli_adapter import get_picsart_adapter


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _create_job_log(
    db: Session,
    job_type: str,
    status: str,
    message: str,
    target_ref: Optional[str] = None,
    detail: Optional[Dict[str, Any]] = None,
    triggered_by: str = "system",
    finished: bool = True,
) -> JobLog:
    now = _utcnow()
    log = JobLog(
        job_type=job_type,
        status=status,
        target_ref=target_ref,
        message=message,
        detail_json=json.dumps(detail, ensure_ascii=False) if detail is not None else None,
        triggered_by=triggered_by,
        started_at=now,
        finished_at=now if finished else None,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


def run_generate_email_job(
    db: Session,
    triggered_by: str = "admin",
    prefix: Optional[str] = None,
    domain: Optional[str] = None,
    provider: str = "custom",
    recovery_email: Optional[str] = None,
    notes: Optional[str] = None,
) -> Tuple[EmailAccount, JobLog]:
    email_account = create_generated_email(
        db=db,
        prefix=prefix,
        domain=domain,
        provider=provider,
        recovery_email=recovery_email,
        notes=notes,
    )
    job = _create_job_log(
        db=db,
        job_type="generate_email",
        status="success",
        target_ref=email_account.email_address,
        message=f"Generated email account {email_account.email_address}",
        detail={"email_account_id": email_account.id, "provider": email_account.provider},
        triggered_by=triggered_by,
    )
    return email_account, job


def run_bulk_generate_email_job(
    db: Session,
    count: int = 5,
    triggered_by: str = "admin",
    prefix: Optional[str] = None,
    domain: Optional[str] = None,
    provider: str = "cloudflare_imap",
    recovery_email: Optional[str] = None,
    notes: Optional[str] = None,
) -> Tuple[List[EmailAccount], List[str], JobLog]:
    created: List[EmailAccount] = []
    errors: List[str] = []

    for idx in range(count):
        try:
            acc = create_generated_email(
                db=db,
                prefix=prefix,
                domain=domain,
                provider=provider,
                recovery_email=recovery_email,
                notes=notes,
            )
            created.append(acc)
        except Exception as exc:
            db.rollback()
            errors.append(f"#{idx + 1}: {exc}")
            # Stop early on deterministic config/exhaustion errors
            if isinstance(exc, (ValueError, RuntimeError)):
                break

    status_str = "success" if created and not errors else ("failed" if not created else "success")
    job = _create_job_log(
        db=db,
        job_type="generate_email",
        status=status_str,
        target_ref=f"bulk:{len(created)}/{count}",
        message=f"Bulk generated {len(created)}/{count} email accounts ({provider})",
        detail={
            "requested_count": count,
            "created_count": len(created),
            "provider": provider,
            "email_addresses": [a.email_address for a in created],
            "errors": errors,
        },
        triggered_by=triggered_by,
    )
    return created, errors, job


def run_register_picsart_job(
    db: Session,
    email_account: EmailAccount,
    triggered_by: str = "admin",
) -> Tuple[Optional[PicsartAccount], JobLog]:
    adapter = get_picsart_adapter()
    result = adapter.register_account(email_account.email_address, email_account.password)

    if not result.success:
        email_account.status = "failed"
        db.commit()
        job = _create_job_log(
            db=db,
            job_type="register_picsart",
            status="failed",
            target_ref=email_account.email_address,
            message=f"Failed to register Picsart account: {result.error}",
            detail=result.raw_output,
            triggered_by=triggered_by,
        )
        return None, job

    picsart_acc = PicsartAccount(
        email_account_id=email_account.id,
        picsart_username=result.picsart_username,
        cli_profile=result.cli_profile,
        current_credits=result.initial_credits,
        total_credits_used=0,
        status="active",
        last_synced_at=_utcnow(),
        notes=f"Registered via adapter ({adapter.get_cli_status().mode})",
    )
    email_account.status = "registered"
    db.add(picsart_acc)
    db.commit()
    db.refresh(picsart_acc)

    job = _create_job_log(
        db=db,
        job_type="register_picsart",
        status="success",
        target_ref=picsart_acc.picsart_username,
        message=(
            f"Registered Picsart account '{picsart_acc.picsart_username}' "
            f"with {picsart_acc.current_credits} credits"
        ),
        detail={
            "picsart_account_id": picsart_acc.id,
            "email_account_id": email_account.id,
            "cli_output": result.raw_output,
        },
        triggered_by=triggered_by,
    )
    return picsart_acc, job


def run_sync_credits_job(
    db: Session,
    picsart_account: PicsartAccount,
    triggered_by: str = "admin",
) -> Tuple[PicsartAccount, JobLog]:
    adapter = get_picsart_adapter()
    result = adapter.sync_credits(picsart_account.picsart_username, picsart_account.cli_profile)

    if not result.success:
        job = _create_job_log(
            db=db,
            job_type="sync_credits",
            status="failed",
            target_ref=picsart_account.picsart_username,
            message=f"Failed to sync credits: {result.error}",
            detail=result.raw_output,
            triggered_by=triggered_by,
        )
        return picsart_account, job

    picsart_account.current_credits = result.current_credits
    picsart_account.last_synced_at = _utcnow()
    if picsart_account.current_credits <= 0:
        picsart_account.status = "exhausted"
    db.commit()
    db.refresh(picsart_account)

    job = _create_job_log(
        db=db,
        job_type="sync_credits",
        status="success",
        target_ref=picsart_account.picsart_username,
        message=f"Synced credits for '{picsart_account.picsart_username}': {picsart_account.current_credits}",
        detail=result.raw_output,
        triggered_by=triggered_by,
    )
    return picsart_account, job


def run_full_pipeline_job(
    db: Session,
    triggered_by: str = "admin",
    email_prefix: Optional[str] = None,
    email_domain: Optional[str] = None,
    email_provider: str = "mail.tm",
    customer_name: Optional[str] = None,
    customer_contact: Optional[str] = None,
    package_name: str = "Starter Pack",
    credits_to_grant: Optional[int] = None,
    amount_paid: float = 0.0,
) -> Dict[str, Any]:
    """
    End-to-end workflow:
      1. Generate email account (real mail.tm inbox or custom domain)
      2. Register/bind Picsart account via CLI adapter
      3. Optionally grant/assign credit to a customer
      4. Persist full execution trace in job_logs
    """
    email_acc, _ = run_generate_email_job(
        db=db,
        triggered_by=triggered_by,
        prefix=email_prefix,
        domain=email_domain,
        provider=email_provider,
    )
    picsart_acc, reg_job = run_register_picsart_job(
        db=db,
        email_account=email_acc,
        triggered_by=triggered_by,
    )

    if not picsart_acc:
        summary_job = _create_job_log(
            db=db,
            job_type="full_pipeline",
            status="failed",
            target_ref=email_acc.email_address,
            message="Pipeline stopped during Picsart registration step.",
            detail={"email_id": email_acc.id, "registration_job_id": reg_job.id},
            triggered_by=triggered_by,
        )
        return {
            "status": "failed",
            "email_account_id": email_acc.id,
            "picsart_account_id": None,
            "customer_credit_id": None,
            "job_log_id": summary_job.id,
            "message": summary_job.message,
        }

    customer_credit: Optional[CustomerCredit] = None
    if customer_name and customer_contact:
        granted = credits_to_grant if credits_to_grant is not None else picsart_acc.current_credits
        customer_credit = CustomerCredit(
            customer_name=customer_name,
            customer_contact=customer_contact,
            package_name=package_name,
            picsart_account_id=picsart_acc.id,
            credits_granted=granted,
            amount_paid=amount_paid,
            status="active",
            notes="Auto-assigned by Full Pipeline",
        )
        picsart_acc.status = "assigned"
        db.add(customer_credit)
        db.commit()
        db.refresh(customer_credit)

    summary_job = _create_job_log(
        db=db,
        job_type="full_pipeline",
        status="success",
        target_ref=picsart_acc.picsart_username,
        message=(
            f"Pipeline completed: email={email_acc.email_address}, "
            f"picsart={picsart_acc.picsart_username}, credits={picsart_acc.current_credits}"
            + (f", assigned_to={customer_name}" if customer_credit else "")
        ),
        detail={
            "email_account_id": email_acc.id,
            "picsart_account_id": picsart_acc.id,
            "customer_credit_id": customer_credit.id if customer_credit else None,
        },
        triggered_by=triggered_by,
    )
    return {
        "status": "success",
        "email_account_id": email_acc.id,
        "picsart_account_id": picsart_acc.id,
        "customer_credit_id": customer_credit.id if customer_credit else None,
        "job_log_id": summary_job.id,
        "message": summary_job.message,
    }
