from dataclasses import asdict
import imaplib
from pathlib import Path
from typing import Dict

from fastapi import APIRouter, Depends

from app.api.deps import get_current_admin
from app.core.config import settings
from app.models.admin_user import AdminUser
from app.schemas.settings import (
    ConnectionTestResponse,
    SystemSettingsOut,
    SystemSettingsUpdate,
)
from app.services.picsart_cli_adapter import get_picsart_adapter

router = APIRouter(prefix="/settings", tags=["Settings"])

ENV_FILE_PATH = Path(__file__).resolve().parents[3] / ".env"


def _persist_env_updates(updates: Dict[str, str]) -> None:
    """Safely updates or appends keys in backend/.env without losing comments or other settings."""
    if not ENV_FILE_PATH.exists():
        lines = [f"{k}={v}\n" for k, v in updates.items()]
        ENV_FILE_PATH.write_text("".join(lines), encoding="utf-8")
        return

    existing_lines = ENV_FILE_PATH.read_text(encoding="utf-8").splitlines()
    remaining = dict(updates)
    new_lines = []

    for line in existing_lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in line:
            new_lines.append(line)
            continue
        key = line.split("=", 1)[0].strip()
        if key in remaining:
            new_lines.append(f"{key}={remaining.pop(key)}")
        else:
            new_lines.append(line)

    for key, val in remaining.items():
        new_lines.append(f"{key}={val}")

    ENV_FILE_PATH.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


def _build_settings_out() -> SystemSettingsOut:
    db_type = "postgresql" if "postgresql" in settings.DATABASE_URL else "sqlite"
    return SystemSettingsOut(
        database_type=db_type,
        picsart_cli_mode=settings.PICSART_CLI_MODE,
        picsart_cli_binary=settings.PICSART_CLI_BINARY,
        picsart_default_email_domain=settings.PICSART_DEFAULT_EMAIL_DOMAIN,
        imap_host=settings.IMAP_HOST,
        imap_port=settings.IMAP_PORT,
        imap_username=settings.IMAP_USERNAME,
        has_imap_password=bool(settings.IMAP_PASSWORD),
        cors_origins=settings.CORS_ORIGINS,
    )


@router.get("", response_model=SystemSettingsOut)
def get_system_settings(current_admin: AdminUser = Depends(get_current_admin)):
    return _build_settings_out()


@router.put("", response_model=SystemSettingsOut)
def update_system_settings(
    payload: SystemSettingsUpdate,
    current_admin: AdminUser = Depends(get_current_admin),
):
    env_updates: Dict[str, str] = {}

    if payload.picsart_cli_mode is not None:
        settings.PICSART_CLI_MODE = payload.picsart_cli_mode
        env_updates["PICSART_CLI_MODE"] = payload.picsart_cli_mode
    if payload.picsart_default_email_domain is not None:
        domain = payload.picsart_default_email_domain.strip().lower()
        settings.PICSART_DEFAULT_EMAIL_DOMAIN = domain
        env_updates["PICSART_DEFAULT_EMAIL_DOMAIN"] = domain
    if payload.imap_host is not None:
        host = payload.imap_host.strip()
        settings.IMAP_HOST = host
        env_updates["IMAP_HOST"] = host
    if payload.imap_port is not None:
        settings.IMAP_PORT = payload.imap_port
        env_updates["IMAP_PORT"] = str(payload.imap_port)
    if payload.imap_username is not None:
        user = payload.imap_username.strip()
        settings.IMAP_USERNAME = user
        env_updates["IMAP_USERNAME"] = user
    if payload.imap_password is not None and payload.imap_password != "":
        pwd = payload.imap_password.strip()
        settings.IMAP_PASSWORD = pwd
        env_updates["IMAP_PASSWORD"] = pwd

    if env_updates and settings.APP_ENV != "test":
        _persist_env_updates(env_updates)

    return _build_settings_out()


@router.post("/test-imap", response_model=ConnectionTestResponse)
def test_imap_connection(current_admin: AdminUser = Depends(get_current_admin)):
    if not settings.IMAP_USERNAME or not settings.IMAP_PASSWORD:
        return ConnectionTestResponse(
            success=False,
            message="Vui lòng nhập IMAP Username và IMAP App Password rồi lưu cấu hình trước khi kiểm tra.",
        )
    try:
        with imaplib.IMAP4_SSL(settings.IMAP_HOST, settings.IMAP_PORT, timeout=12) as mail:
            mail.login(settings.IMAP_USERNAME, settings.IMAP_PASSWORD)
            status_code, count_data = mail.select("INBOX")
            total_msgs = int(count_data[0].decode()) if status_code == "OK" and count_data else 0
        return ConnectionTestResponse(
            success=True,
            message=f"Kết nối IMAP thành công ({settings.IMAP_USERNAME})! Hộp thư INBOX hiện có {total_msgs} thư.",
            details={"host": settings.IMAP_HOST, "port": settings.IMAP_PORT, "inbox_count": total_msgs},
        )
    except Exception as exc:
        return ConnectionTestResponse(
            success=False,
            message=f"Kết nối IMAP thất bại: {exc}",
            details={"host": settings.IMAP_HOST, "port": settings.IMAP_PORT},
        )


@router.post("/test-cli", response_model=ConnectionTestResponse)
def test_cli_connection(current_admin: AdminUser = Depends(get_current_admin)):
    status = get_picsart_adapter().get_cli_status()
    return ConnectionTestResponse(
        success=bool(status.installed and status.authenticated),
        message=status.message,
        details=asdict(status),
    )
