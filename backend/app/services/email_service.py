import itertools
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


RANDOM_NAME_PREFIXES = (
    "alex", "anna", "ben", "chloe", "chris", "claire", "daniel", "david",
    "elena", "emma", "ethan", "grace", "hannah", "henry", "jack", "james",
    "julia", "kevin", "laura", "leo", "liam", "lily", "lucas", "mark",
    "maya", "mia", "nathan", "nina", "noah", "olivia", "owen", "paul",
    "rachel", "ryan", "sam", "sara", "sophia", "tom", "victor", "zoe",
)


def pick_effective_prefix(prefix: Optional[str]) -> str:
    raw = (prefix or "").strip().lower().replace(" ", "")
    if not raw or raw == "random":
        return secrets.choice(RANDOM_NAME_PREFIXES)
    return raw


def generate_unique_email_address(
    db: Session,
    prefix: Optional[str] = None,
    domain: Optional[str] = None,
) -> str:
    clean_prefix = pick_effective_prefix(prefix)
    clean_domain = (domain or settings.PICSART_DEFAULT_EMAIL_DOMAIN).strip().lower()

    for _ in range(20):
        suffix = secrets.token_hex(4)
        candidate = f"{clean_prefix}.{suffix}@{clean_domain}"
        exists = db.query(EmailAccount).filter(EmailAccount.email_address == candidate).first()
        if not exists:
            return candidate
    raise RuntimeError("Could not generate a unique email address after 20 attempts")


def _apply_dot_mask(stem: str, mask: int) -> str:
    parts = [stem[0]]
    for idx in range(len(stem) - 1):
        if mask & (1 << idx):
            parts.append(".")
        parts.append(stem[idx + 1])
    return "".join(parts)


def generate_gmail_dot_address(
    db: Session,
    base_email: Optional[str] = None,
) -> str:
    """
    Generate a unique Gmail dot-trick alias that routes to the same Gmail inbox.
    If the base local-part ends with `.cloud` (e.g. `nguyenlehai.cloud@gmail.com`),
    the `.cloud` suffix is preserved verbatim while dots are inserted into the stem.
    """
    raw_base = (base_email or "").strip().lower()
    if "@" not in raw_base:
        raw_base = (settings.IMAP_USERNAME or "").strip().lower()

    if "@" not in raw_base:
        raise ValueError(
            "Chưa có Gmail gốc để tạo biến thể dấu chấm. "
            "Hãy cấu hình IMAP_USERNAME (dạng ...@gmail.com) trong Cài đặt hoặc nhập Gmail gốc vào ô Domain/Gmail gốc."
        )

    local_part, host = raw_base.rsplit("@", 1)
    if host not in {"gmail.com", "googlemail.com"}:
        raise ValueError(
            f"Gmail Dot Trick chỉ áp dụng cho @gmail.com / @googlemail.com (đang nhận '{raw_base}')."
        )

    # Strip any +tag if present
    local_part = local_part.split("+", 1)[0]

    preserved_suffix = ""
    if local_part.endswith(".cloud") and len(local_part) > len(".cloud"):
        preserved_suffix = ".cloud"
        stem_source = local_part[: -len(".cloud")]
    else:
        stem_source = local_part

    clean_stem = stem_source.replace(".", "")
    if len(clean_stem) < 2:
        raise ValueError(
            f"Phần tên Gmail '{stem_source}' quá ngắn (cần >= 2 ký tự trước '{preserved_suffix or '@'}') để chèn dấu chấm."
        )

    existing_emails = {
        row[0].lower()
        for row in db.query(EmailAccount.email_address)
        .filter(EmailAccount.email_address.ilike(f"%@{host}"))
        .all()
    }

    slots = len(clean_stem) - 1

    # Prioritize minimal dots first (1 dot -> 2 dots -> 3 dots ...) so emails look natural
    for num_dots in range(1, slots + 1):
        # For small combination spaces, shuffle all unused combos; for huge spaces, sample randomly
        if slots <= 18 or num_dots <= 2:
            combos = list(itertools.combinations(range(slots), num_dots))
            # Cryptographically shuffle order
            for i in range(len(combos) - 1, 0, -1):
                j = secrets.randbelow(i + 1)
                combos[i], combos[j] = combos[j], combos[i]
            for positions in combos:
                mask = 0
                for pos in positions:
                    mask |= 1 << pos
                candidate = f"{_apply_dot_mask(clean_stem, mask)}{preserved_suffix}@{host}"
                if candidate not in existing_emails:
                    return candidate
        else:
            for _ in range(128):
                chosen = set()
                while len(chosen) < num_dots:
                    chosen.add(secrets.randbelow(slots))
                mask = 0
                for pos in chosen:
                    mask |= 1 << pos
                candidate = f"{_apply_dot_mask(clean_stem, mask)}{preserved_suffix}@{host}"
                if candidate not in existing_emails:
                    return candidate

    base_candidate = f"{clean_stem}{preserved_suffix}@{host}"
    if base_candidate not in existing_emails:
        return base_candidate

    raise RuntimeError(f"Đã dùng hết các biến thể dấu chấm cho Gmail '{raw_base}'.")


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
        provisioned = mail_tm.provision(prefix=pick_effective_prefix(prefix), password=password, domain=domain)
        email_address = provisioned.email_address
        provider_account_id = provisioned.provider_account_id
        provider_token = provisioned.provider_token
        default_notes = provisioned.notes or default_notes
    elif provider_clean == "gmail_dot":
        base_gmail: Optional[str] = None
        if domain and "@" in domain:
            base_gmail = domain.strip()
        elif prefix and "@" in prefix:
            base_gmail = prefix.strip()
        email_address = generate_gmail_dot_address(db, base_email=base_gmail)
        default_notes = f"Gmail Dot Trick ({email_address.split('@')[1]}) — nhận thư về IMAP Gmail"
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
    if provider_clean in {"cloudflare_imap", "gmail_dot", "imap", "custom"}:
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
