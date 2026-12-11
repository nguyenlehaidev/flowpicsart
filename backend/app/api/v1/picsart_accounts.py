from dataclasses import asdict
from datetime import datetime, timezone
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin
from app.db.session import get_db
from app.models.admin_user import AdminUser
from app.models.email_account import EmailAccount
from app.models.job_log import JobLog
from app.models.picsart_account import PicsartAccount
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.picsart_account import (
    ApiKeyBalanceRequest,
    CLIRunRequest,
    CompleteOnboardingRequest,
    PicsartAccountCreate,
    PicsartAccountOut,
    PicsartAccountUpdate,
)
from app.services.automation_worker import run_register_picsart_job, run_sync_credits_job
from app.services.picsart import (
    PicsartCLIClient,
    PicsartRestClient,
    get_picsart_adapter,
    invalidate_cli_status_cache,
)
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/picsart-accounts", tags=["Picsart Accounts"])


def _to_out(item: PicsartAccount) -> PicsartAccountOut:
    return PicsartAccountOut(
        id=item.id,
        email_account_id=item.email_account_id,
        email_address=item.email_account.email_address if item.email_account else None,
        picsart_username=item.picsart_username,
        cli_profile=item.cli_profile,
        current_credits=item.current_credits,
        total_credits_used=item.total_credits_used,
        status=item.status,
        last_synced_at=item.last_synced_at,
        notes=item.notes,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("", response_model=PaginatedResponse[PicsartAccountOut])
def list_picsart_accounts(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    query = db.query(PicsartAccount).options(joinedload(PicsartAccount.email_account))
    if search:
        pattern = f"%{search.strip()}%"
        query = query.outerjoin(EmailAccount).filter(
            or_(
                PicsartAccount.picsart_username.ilike(pattern),
                PicsartAccount.cli_profile.ilike(pattern),
                PicsartAccount.notes.ilike(pattern),
                EmailAccount.email_address.ilike(pattern),
            )
        )
    if status_filter:
        query = query.filter(PicsartAccount.status == status_filter)

    return paginate_query(
        query.order_by(PicsartAccount.created_at.desc()),
        page=page,
        page_size=page_size,
        serializer=_to_out,
    )


@router.get("/cli-status")
def get_cli_status(
    current_admin: AdminUser = Depends(get_current_admin),
):
    return asdict(get_picsart_adapter().get_cli_status())


@router.post("/link-cli-session", response_model=PicsartAccountOut)
def link_cli_session(
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Imports or updates the currently authenticated Picsart `gen-ai` CLI account
    (`gen-ai whoami` + `gen-ai credits`) directly into the database.
    """
    adapter = get_picsart_adapter()
    cli_status = adapter.get_cli_status()
    if not cli_status.installed:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=cli_status.message)
    if not cli_status.authenticated or not cli_status.authenticated_user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=cli_status.message)

    username = cli_status.authenticated_user
    credits_val = cli_status.live_credits or 0
    now = datetime.now(timezone.utc)

    existing = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.picsart_username == username)
        .first()
    )
    if existing:
        existing.current_credits = credits_val
        existing.last_synced_at = now
        existing.status = "exhausted" if credits_val <= 0 else "active"
        item = existing
    else:
        item = PicsartAccount(
            picsart_username=username,
            cli_profile=f"cli-{username}",
            current_credits=credits_val,
            total_credits_used=0,
            status="exhausted" if credits_val <= 0 else "active",
            last_synced_at=now,
            notes=f"Linked directly from live Picsart gen-ai CLI ({cli_status.version})",
        )
        db.add(item)

    log = JobLog(
        job_type="sync_credits",
        status="success",
        target_ref=username,
        message=f"Đồng bộ phiên Picsart CLI thật ({username}): {credits_val} credits",
        detail_json=json.dumps(asdict(cli_status), ensure_ascii=False),
        triggered_by=current_admin.username,
        started_at=now,
        finished_at=now,
    )
    db.add(log)
    db.commit()
    db.refresh(item)
    item = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == item.id)
        .first()
    )
    return _to_out(item)


@router.get("/{account_id}", response_model=PicsartAccountOut)
def get_picsart_account(
    account_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == account_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản Picsart")
    return _to_out(item)


@router.post("", response_model=PicsartAccountOut, status_code=status.HTTP_201_CREATED)
def create_picsart_account(
    payload: PicsartAccountCreate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    exists = (
        db.query(PicsartAccount)
        .filter(PicsartAccount.picsart_username == payload.picsart_username)
        .first()
    )
    if exists:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username Picsart đã tồn tại")

    if payload.email_account_id is not None:
        email = db.query(EmailAccount).filter(EmailAccount.id == payload.email_account_id).first()
        if not email:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email liên kết không tồn tại")

    item = PicsartAccount(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    item = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == item.id)
        .first()
    )
    return _to_out(item)


@router.post("/register-from-email/{email_id}", response_model=PicsartAccountOut, status_code=status.HTTP_201_CREATED)
def register_from_email(
    email_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    email = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not email:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")

    existing = db.query(PicsartAccount).filter(PicsartAccount.email_account_id == email.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email này đã được đăng ký tài khoản Picsart",
        )

    picsart_acc, job = run_register_picsart_job(
        db=db,
        email_account=email,
        triggered_by=current_admin.username,
    )
    if not picsart_acc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=job.message)

    picsart_acc = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == picsart_acc.id)
        .first()
    )
    return _to_out(picsart_acc)


@router.post("/cli-login/start/{email_id}")
def start_cli_login_for_email(
    email_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    email = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not email:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")

    cli_profile = f"email_{email.id}"
    adapter = get_picsart_adapter()
    res = adapter.start_login(cli_profile=cli_profile)
    if not res.success:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=res.message)
    return {
        "success": True,
        "email_id": email.id,
        "email_address": email.email_address,
        "cli_profile": res.cli_profile,
        "auth_url": res.auth_url,
        "message": res.message,
    }


@router.get("/cli-login/status/{email_id}")
def get_cli_login_status_for_email(
    email_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    email = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not email:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")

    cli_profile = f"email_{email.id}"
    invalidate_cli_status_cache(cli_profile)
    status_res = get_picsart_adapter().get_cli_status(cli_profile=cli_profile)
    return asdict(status_res)


@router.post("/complete-onboarding/{email_id}", response_model=PicsartAccountOut, status_code=status.HTTP_201_CREATED)
def complete_onboarding(
    email_id: int,
    payload: CompleteOnboardingRequest,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Completes Picsart onboarding for an email:
    syncs real username & live credits from this email's isolated `gen-ai` CLI profile
    (`email_<id>`), marks the email registered, creates PicsartAccount, and logs the job.
    """
    email = db.query(EmailAccount).filter(EmailAccount.id == email_id).first()
    if not email:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy email")

    existing = db.query(PicsartAccount).filter(PicsartAccount.email_account_id == email.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email này đã được liên kết với tài khoản Picsart rồi.",
        )

    cli_profile = f"email_{email.id}"
    username = (payload.picsart_username or email.email_address.split("@")[0]).strip()
    credits_val = payload.current_credits if payload.current_credits is not None else 0
    now = datetime.now(timezone.utc)
    synced_at = None

    if payload.sync_from_cli:
        cli_status = get_picsart_adapter().get_cli_status(cli_profile=cli_profile)
        if not cli_status.installed or not cli_status.authenticated:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Chưa đồng bộ được Credit từ Picsart CLI cho tài khoản này. "
                    "Hãy bấm 'Đăng nhập Picsart CLI' ở Bước 3 và hoàn tất OAuth trước."
                ),
            )
        if cli_status.authenticated_user:
            username = cli_status.authenticated_user
        credits_val = int(cli_status.live_credits or 0)
        synced_at = now

    dup = db.query(PicsartAccount).filter(PicsartAccount.picsart_username == username).first()
    if dup:
        username = f"{username}_{email.id}"

    picsart_acc = PicsartAccount(
        email_account_id=email.id,
        picsart_username=username,
        cli_profile=cli_profile,
        current_credits=credits_val,
        total_credits_used=0,
        status="active" if credits_val > 0 else "exhausted",
        last_synced_at=synced_at,
        notes=payload.notes or f"Đồng bộ credit thật từ Picsart CLI ({cli_profile})",
    )
    email.status = "registered"
    db.add(picsart_acc)

    log = JobLog(
        job_type="register_picsart",
        status="success",
        target_ref=username,
        message=f"Đồng bộ tài khoản Picsart '{username}' ({email.email_address}) — Credit thật: {credits_val}",
        detail_json=json.dumps(
            {
                "email_account_id": email.id,
                "email_address": email.email_address,
                "cli_profile": cli_profile,
                "picsart_username": username,
                "current_credits": credits_val,
                "sync_from_cli": payload.sync_from_cli,
            },
            ensure_ascii=False,
        ),
        triggered_by=current_admin.username,
        started_at=now,
        finished_at=now,
    )
    db.add(log)
    db.commit()
    db.refresh(picsart_acc)

    picsart_acc = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == picsart_acc.id)
        .first()
    )
    return _to_out(picsart_acc)


@router.post("/{account_id}/sync-credits", response_model=PicsartAccountOut)
def sync_account_credits(
    account_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == account_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản Picsart")

    updated, job = run_sync_credits_job(db=db, picsart_account=item, triggered_by=current_admin.username)
    if job.status == "failed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=job.message)
    return _to_out(updated)


@router.post("/api-key/balance")
def check_api_key_balance(
    payload: ApiKeyBalanceRequest,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Check real credit balance via Picsart REST API (`X-Picsart-API-Key`) and optionally sync an account."""
    client = PicsartRestClient(api_key=payload.api_key)
    res = client.get_balance()
    if not res.success:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Picsart REST API lỗi ({res.status_code}): {res.error}",
        )

    synced_account = None
    if payload.account_id is not None and res.credits_remaining is not None:
        acc = (
            db.query(PicsartAccount)
            .options(joinedload(PicsartAccount.email_account))
            .filter(PicsartAccount.id == payload.account_id)
            .first()
        )
        if acc:
            acc.current_credits = res.credits_remaining
            acc.last_synced_at = datetime.now(timezone.utc)
            acc.status = "active" if res.credits_remaining > 0 else "exhausted"
            db.commit()
            db.refresh(acc)
            synced_account = _to_out(acc).model_dump()

    return {
        "success": True,
        "credits": res.credits_remaining,
        "raw": res.data,
        "synced_account": synced_account,
    }


@router.post("/{account_id}/cli-run")
def run_cli_action_for_account(
    account_id: int,
    payload: CLIRunRequest,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """Run an AI action (`image`, `remove-bg`, `upscale`) using this PicsartAccount's `cli_profile` credits."""
    item = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == account_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản Picsart")

    cli = PicsartCLIClient(cli_profile=item.cli_profile)
    if payload.action == "image":
        if not payload.prompt:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu `prompt` cho lệnh `image`.")
        res = cli.generate_image(
            prompt=payload.prompt,
            model=payload.model,
            download_dir=payload.download_dir,
            max_cost=payload.max_cost,
        )
    elif payload.action == "remove-bg":
        if not payload.image_input:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu `image_input` cho lệnh `remove-bg`.")
        res = cli.remove_bg(
            image_input=payload.image_input,
            model=payload.model,
            download_dir=payload.download_dir,
            max_cost=payload.max_cost,
        )
    else:
        if not payload.image_input:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu `image_input` cho lệnh `upscale`.")
        res = cli.upscale(
            image_input=payload.image_input,
            model=payload.model,
            download_dir=payload.download_dir,
            max_cost=payload.max_cost,
        )

    if not res.success:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=res.error or "Lỗi thực thi Picsart CLI")

    # Best-effort credit sync after spending credits
    updated, _ = run_sync_credits_job(db=db, picsart_account=item, triggered_by=current_admin.username)
    return {
        "success": True,
        "action": payload.action,
        "cli_profile": item.cli_profile,
        "result": res.data if res.data is not None else res.stdout,
        "current_credits": updated.current_credits,
    }


@router.put("/{account_id}", response_model=PicsartAccountOut)
def update_picsart_account(
    account_id: int,
    payload: PicsartAccountUpdate,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == account_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản Picsart")

    update_data = payload.model_dump(exclude_unset=True)
    if "picsart_username" in update_data and update_data["picsart_username"] != item.picsart_username:
        exists = (
            db.query(PicsartAccount)
            .filter(PicsartAccount.picsart_username == update_data["picsart_username"])
            .first()
        )
        if exists:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username Picsart đã tồn tại")

    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    item = (
        db.query(PicsartAccount)
        .options(joinedload(PicsartAccount.email_account))
        .filter(PicsartAccount.id == item.id)
        .first()
    )
    return _to_out(item)


@router.delete("/{account_id}", response_model=MessageResponse)
def delete_picsart_account(
    account_id: int,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    item = db.query(PicsartAccount).filter(PicsartAccount.id == account_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản Picsart")

    db.delete(item)
    db.commit()
    return MessageResponse(message=f"Đã xóa tài khoản Picsart {item.picsart_username}")
