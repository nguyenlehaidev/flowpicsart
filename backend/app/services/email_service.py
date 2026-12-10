import secrets
import string
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.email_account import EmailAccount
from app.services.email_providers import ImapCatchAllProvider, MailTmProvider


def generate_strong_password(length: int = 14) -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%&*"
    while True:
        pwd = "".join(secrets.choice(alphabet) for _ in range(length))
        if (
            any(c.islower() for c in pwd)
            and any(c.isupper() for c in pwd)
            and any(c.isdigit() for c in pwd)
            and any(c in "!@#$%&*" for c in pwd)
        ):
            return pwd


def generate_unique_email_address(
    db: Session,
    prefix: Optional[str] = None,
    domain: Optional[str] = None,
) -> str:
    clean_prefix = (prefix or "picsart").strip().lower().replace(" ", "")
    clean_domain = (domain or settings.PICSART_DEFAULT_EMAIL_DOMAIN).strip().lower()

    for _ in range(20):
        suffix = secrets.token_hex(4)
        candidate = f"{clean_prefix}.{suffix}@{clean_domain}"
        exists = db.query(EmailAccount).filter(EmailAccount.email_address == candidate).first()
        if not exists:
            return candidate
    raise RuntimeError("Could not generate a unique email address after 20 attempts")


def create_generated_email(
    db: Session,
    prefix: Optional[str] = None,
    domain: Optional[str] = None,
    provider: str = "mail.tm",
    recovery_email: Optional[str] = None,
    notes: Optional[str] = None,
) -> EmailAccount:
    password = generate_strong_password()
    provider_clean = (provider or "custom").strip().lower()
    provider_account_id: Optional[str] = None
    provider_token: Optional[str] = None
    default_notes = "Auto-generated via FlowPicsart Email Service"

    if provider_clean in {"mail.tm", "mail.gw"}:
        mail_tm = MailTmProvider(provider_name=provider_clean)
        provisioned = mail_tm.provision(prefix=prefix or "picsart", password=password, domain=domain)
        email_address = provisioned.email_address
        provider_account_id = provisioned.provider_account_id
        provider_token = provisioned.provider_token
        default_notes = provisioned.notes or default_notes
    else:
        email_address = generate_unique_email_address(db, prefix=prefix, domain=domain)
        if provider_clean == "cloudflare_imap":
            default_notes = f"Domain riêng ({email_address.split('@')[1]}) — Cloudflare Email Routing + IMAP"

    account = EmailAccount(
        email_address=email_address,
        password=password,
        provider=provider_clean,
        provider_account_id=provider_account_id,
        provider_token=provider_token,
        status="new",
        recovery_email=recovery_email,
        notes=notes or default_notes,
    )
    db.add(account)
    db.commit()
    db.refresh(account)
    return account


def read_email_inbox(db: Session, email_account: EmailAccount) -> List[Dict[str, Any]]:
    provider_clean = email_account.provider.lower()
    if provider_clean in {"cloudflare_imap", "imap", "custom"}:
        imap_provider = ImapCatchAllProvider()
        return imap_provider.fetch_inbox(target_email=email_account.email_address)

    if provider_clean not in {"mail.tm", "mail.gw"}:
        raise ValueError(
            f"Provider '{email_account.provider}' không hỗ trợ đọc hộp thư trực tiếp."
        )

    mail_tm = MailTmProvider(provider_name=provider_clean)
    messages, refreshed_token = mail_tm.fetch_inbox(
        email_address=email_account.email_address,
        password=email_account.password,
        cached_token=email_account.provider_token,
    )
    if refreshed_token != email_account.provider_token:
        email_account.provider_token = refreshed_token
        db.commit()
    return messages
