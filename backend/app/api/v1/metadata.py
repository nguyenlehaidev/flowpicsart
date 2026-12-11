from typing import Any, Dict, List, get_args

from fastapi import APIRouter, Depends

from app.api.deps import get_current_admin
from app.core.config import settings
from app.models.admin_user import AdminUser
from app.schemas.customer_credit import CustomerCreditStatus
from app.schemas.email_account import EmailStatus
from app.schemas.job_log import JobStatus, JobType
from app.schemas.picsart_account import PicsartStatus

router = APIRouter(prefix="/metadata", tags=["Metadata"])

_EMAIL_STATUS_LABELS: Dict[str, str] = {
    "new": "New (Mới tạo)",
    "registered": "Registered (Đã đăng ký Picsart)",
    "failed": "Failed (Lỗi)",
    "disabled": "Disabled (Vô hiệu hóa)",
}

_PICSART_STATUS_LABELS: Dict[str, str] = {
    "pending": "Pending",
    "active": "Active (Sẵn sàng)",
    "assigned": "Assigned (Đã cấp khách)",
    "exhausted": "Exhausted (Hết credit)",
    "suspended": "Suspended (Khóa)",
}

_CUSTOMER_CREDIT_STATUS_LABELS: Dict[str, str] = {
    "active": "Active (Đang hoạt động)",
    "completed": "Completed (Hoàn tất)",
    "revoked": "Revoked (Thu hồi)",
}

_CLI_ACTIONS: List[Dict[str, str]] = [
    {"value": "image", "label": "image — Tạo ảnh từ prompt"},
    {"value": "remove-bg", "label": "remove-bg — Tách nền ảnh"},
    {"value": "upscale", "label": "upscale — Tăng độ phân giải ảnh"},
]


def _build_options(literal_type: Any, labels: Dict[str, str]) -> List[Dict[str, str]]:
    return [{"value": val, "label": labels.get(val, val)} for val in get_args(literal_type)]


@router.get("")
def get_app_metadata(current_admin: AdminUser = Depends(get_current_admin)):
    """
    Single source of truth for all frontend dropdown options, dynamic domain/IMAP config,
    and supported providers/actions.
    """
    default_domain = settings.PICSART_DEFAULT_EMAIL_DOMAIN
    imap_user = settings.IMAP_USERNAME or ""

    gmail_hint = f" ({imap_user})" if imap_user else " (chưa cấu hình IMAP_USERNAME)"
    email_providers = [
        {
            "value": "cloudflare_imap",
            "label": f"Domain riêng @{default_domain} (Cloudflare Routing + IMAP)",
            "supports_inbox": True,
        },
        {
            "value": "gmail_dot",
            "label": f"Gmail Dot Trick{gmail_hint} — đọc IMAP Gmail",
            "supports_inbox": True,
        },
        {
            "value": "mail.tm",
            "label": "mail.tm (Mail tạm miễn phí)",
            "supports_inbox": True,
        },
        {
            "value": "mail.gw",
            "label": "mail.gw (Mail tạm dự phòng)",
            "supports_inbox": True,
        },
        {
            "value": "custom",
            "label": "custom (Domain tùy chọn)",
            "supports_inbox": True,
        },
    ]

    inbox_supported_providers = sorted(
        {p["value"] for p in email_providers if p["supports_inbox"]} | {"imap"}
    )

    return {
        "default_email_domain": default_domain,
        "imap_username": imap_user,
        "cli_mode": settings.PICSART_CLI_MODE,
        "emails": {
            "statuses": _build_options(EmailStatus, _EMAIL_STATUS_LABELS),
            "providers": email_providers,
            "inbox_supported_providers": inbox_supported_providers,
        },
        "picsart": {
            "statuses": _build_options(PicsartStatus, _PICSART_STATUS_LABELS),
            "cli_actions": _CLI_ACTIONS,
        },
        "customer_credits": {
            "statuses": _build_options(CustomerCreditStatus, _CUSTOMER_CREDIT_STATUS_LABELS),
        },
        "job_logs": {
            "statuses": _build_options(JobStatus, {}),
            "job_types": _build_options(JobType, {}),
        },
    }
