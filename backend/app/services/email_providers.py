from dataclasses import dataclass
import email
from email.header import decode_header
import imaplib
import re
import secrets
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup
import httpx
import nh3

from app.core.config import settings


PROVIDER_BASE_URLS = {
    "mail.tm": "https://api.mail.tm",
    "mail.gw": "https://api.mail.gw",
}

ALLOWED_EMAIL_TAGS = {
    "a", "b", "blockquote", "br", "code", "div", "em", "h1", "h2", "h3", "h4",
    "hr", "i", "img", "li", "ol", "p", "pre", "span", "strong", "table",
    "tbody", "td", "th", "thead", "tr", "u", "ul",
}
ALLOWED_EMAIL_ATTRS = {
    "a": {"href", "title", "target"},
    "img": {"src", "alt", "width", "height"},
    "td": {"colspan", "rowspan", "align"},
    "th": {"colspan", "rowspan", "align"},
}


def sanitize_and_parse_email_html(
    raw_html: str,
    plain_text: str = "",
    subject: str = "",
) -> Dict[str, Any]:
    """
    Uses `nh3` (HTML sanitizer) and `beautifulsoup4` (HTML parser) to:
      1. Safely sanitize real HTML emails for rendering in the admin UI.
      2. Extract accurate OTP / verification codes (prioritizing Subject & 6-digit codes, ignoring footer ZIP/street numbers).
      3. Extract clickable verification links.
    """
    safe_html = ""
    links: List[str] = []
    combined_text = plain_text or ""

    if raw_html:
        safe_html = nh3.clean(
            raw_html,
            tags=ALLOWED_EMAIL_TAGS,
            attributes=ALLOWED_EMAIL_ATTRS,
            url_schemes={"http", "https", "mailto"},
        )
        soup = BeautifulSoup(raw_html, "html.parser")
        extracted_text = soup.get_text(" ", strip=True)
        if extracted_text:
            combined_text = f"{combined_text}\n{extracted_text}".strip()
        for a in soup.find_all("a", href=True):
            href = str(a["href"]).strip()
            if href.startswith(("http://", "https://")) and href not in links:
                links.append(href)

    for match in re.findall(r"https?://[^\s<>\"']+", plain_text or ""):
        if match not in links:
            links.append(match)

    verify_keywords = ("verify", "confirm", "activate", "auth", "token", "code", "login", "picsart")
    links.sort(key=lambda u: 0 if any(k in u.lower() for k in verify_keywords) else 1)

    # Smart OTP extraction: Subject first -> contextual "code/otp" -> 6-digit codes -> fallback 4-8 digits
    otp_codes: List[str] = []
    if subject:
        for c in re.findall(r"\b(\d{4,8})\b", subject):
            if c not in otp_codes:
                otp_codes.append(c)

    if not otp_codes:
        ctx_matches = re.findall(
            r"(?:code|otp|mã|verification|confirm)[^\d]{0,30}\b(\d{4,8})\b",
            combined_text,
            flags=re.IGNORECASE,
        )
        for c in ctx_matches:
            if c not in otp_codes:
                otp_codes.append(c)

    if not otp_codes:
        # Prefer 6-digit codes before general 4-8 digit numbers
        six_digit = re.findall(r"\b(\d{6})\b", combined_text)
        for c in six_digit:
            if c not in otp_codes:
                otp_codes.append(c)

    if not otp_codes:
        otp_codes = list(dict.fromkeys(re.findall(r"\b(\d{4,8})\b", combined_text)))[:3]

    return {
        "html": safe_html,
        "text": combined_text,
        "otp_codes": otp_codes[:3],
        "verification_links": links[:8],
    }


@dataclass
class ProvisionedEmail:
    email_address: str
    password: str
    provider: str
    provider_account_id: Optional[str] = None
    provider_token: Optional[str] = None
    notes: Optional[str] = None


class MailTmProvider:
    """Real disposable email provisioning & HTML inbox reader via api.mail.tm / api.mail.gw."""

    def __init__(self, provider_name: str = "mail.tm", timeout: float = 15.0):
        self.provider_name = provider_name if provider_name in PROVIDER_BASE_URLS else "mail.tm"
        self.base_url = PROVIDER_BASE_URLS[self.provider_name]
        self.timeout = timeout

    def get_active_domain(self) -> str:
        with httpx.Client(base_url=self.base_url, timeout=self.timeout) as client:
            res = client.get("/domains")
            res.raise_for_status()
            data = res.json()
            members = data.get("hydra:member", [])
            active = [m["domain"] for m in members if m.get("isActive")]
            if not active:
                raise RuntimeError(f"No active domain returned by {self.base_url}")
            return active[0]

    def provision(self, prefix: str, password: str, domain: Optional[str] = None) -> ProvisionedEmail:
        target_domain = domain.strip().lower() if domain else self.get_active_domain()
        # Mail.tm / Mail.gw normalize dots in the local-part, so keep it alphanumeric only
        clean_prefix = "".join(c for c in prefix.lower() if c.isalnum()) or "picsart"
        address = f"{clean_prefix}{secrets.token_hex(4)}@{target_domain}"

        with httpx.Client(base_url=self.base_url, timeout=self.timeout) as client:
            create_res = client.post("/accounts", json={"address": address, "password": password})
            create_res.raise_for_status()
            account_data = create_res.json()
            # Always use the canonical address returned by the provider
            actual_address = account_data.get("address") or address

            token_res = client.post("/token", json={"address": actual_address, "password": password})
            token_res.raise_for_status()
            token = token_res.json().get("token")

        return ProvisionedEmail(
            email_address=actual_address,
            password=password,
            provider=self.provider_name,
            provider_account_id=str(account_data.get("id", "")),
            provider_token=token,
            notes=f"Real inbox provisioned on {target_domain} via {self.provider_name} API",
        )

    def _get_token(self, email_address: str, password: str, cached_token: Optional[str] = None) -> str:
        if cached_token:
            return cached_token
        with httpx.Client(base_url=self.base_url, timeout=self.timeout) as client:
            res = client.post("/token", json={"address": email_address, "password": password})
            res.raise_for_status()
            token = res.json().get("token")
            if not token:
                raise RuntimeError(f"{self.provider_name} did not return an auth token")
            return token

    def fetch_inbox(
        self,
        email_address: str,
        password: str,
        cached_token: Optional[str] = None,
    ) -> tuple[List[Dict[str, Any]], str]:
        token = self._get_token(email_address, password, cached_token)
        headers = {"Authorization": f"Bearer {token}"}

        with httpx.Client(base_url=self.base_url, timeout=self.timeout) as client:
            res = client.get("/messages", headers=headers)
            if res.status_code == 401 and cached_token:
                token = self._get_token(email_address, password, cached_token=None)
                headers = {"Authorization": f"Bearer {token}"}
                res = client.get("/messages", headers=headers)
            res.raise_for_status()
            members = res.json().get("hydra:member", [])

            messages: List[Dict[str, Any]] = []
            for item in members[:15]:
                msg_id = item.get("id")
                plain_text = item.get("intro", "")
                raw_html = ""
                if msg_id:
                    detail_res = client.get(f"/messages/{msg_id}", headers=headers)
                    if detail_res.status_code == 200:
                        detail = detail_res.json()
                        plain_text = detail.get("text") or item.get("intro") or ""
                        html_field = detail.get("html")
                        if isinstance(html_field, list):
                            raw_html = "\n".join(str(part) for part in html_field)
                        elif isinstance(html_field, str):
                            raw_html = html_field

                parsed = sanitize_and_parse_email_html(raw_html=raw_html, plain_text=plain_text)
                messages.append(
                    {
                        "id": msg_id,
                        "from_address": (item.get("from") or {}).get("address", ""),
                        "subject": item.get("subject", "(No subject)"),
                        "intro": item.get("intro", ""),
                        "text": parsed["text"],
                        "html": parsed["html"],
                        "otp_codes": parsed["otp_codes"],
                        "verification_links": parsed["verification_links"],
                        "seen": bool(item.get("seen", False)),
                        "created_at": item.get("createdAt"),
                    }
                )
            return messages, token


def _decode_mime_header(raw_val: Optional[str]) -> str:
    if not raw_val:
        return ""
    parts = decode_header(raw_val)
    decoded = []
    for text, charset in parts:
        if isinstance(text, bytes):
            decoded.append(text.decode(charset or "utf-8", errors="replace"))
        else:
            decoded.append(str(text))
    return "".join(decoded)


class ImapCatchAllProvider:
    """
    Reads real incoming emails from an IMAP mailbox (e.g., Gmail with App Password
    receiving Cloudflare Email Routing catch-all for `*@nexoratech.com.vn`),
    filtered by recipient `TO <target_email>`.
    """

    def fetch_inbox(self, target_email: str) -> List[Dict[str, Any]]:
        if not settings.IMAP_USERNAME or not settings.IMAP_PASSWORD:
            raise ValueError(
                "Chưa cấu hình IMAP trong backend/.env (IMAP_USERNAME & IMAP_PASSWORD). "
                "Hãy bật Cloudflare Email Routing (Catch-all -> Gmail), tạo Gmail App Password "
                "và điền vào backend/.env để đọc hộp thư thật."
            )

        messages: List[Dict[str, Any]] = []
        seen_uid_keys = set()
        with imaplib.IMAP4_SSL(settings.IMAP_HOST, settings.IMAP_PORT, timeout=12) as mail:
            mail.login(settings.IMAP_USERNAME, settings.IMAP_PASSWORD)

            def _scan_folder(folder_name: str) -> None:
                st_sel, _ = mail.select(folder_name, readonly=True)
                if st_sel != "OK":
                    return

                msg_ids: List[bytes] = []
                # 1. Fast Gmail indexed search across all headers (To, Delivered-To, X-Forwarded-To)
                if "gmail.com" in settings.IMAP_HOST.lower():
                    try:
                        typ_gm, gm_data = mail.search(None, "X-GM-RAW", f'"{target_email}"')
                        if typ_gm == "OK" and gm_data and gm_data[0]:
                            msg_ids = gm_data[0].split()[-10:]
                    except Exception:
                        msg_ids = []

                # 2. Standard IMAP TO search fallback
                if not msg_ids:
                    typ, data = mail.search(None, "TO", f'"{target_email}"')
                    if typ == "OK" and data and data[0]:
                        msg_ids = data[0].split()[-10:]

                # 3. Single batch header fetch on latest 12 messages (1 round-trip)
                if not msg_ids:
                    typ_all, all_data = mail.search(None, "ALL")
                    if typ_all == "OK" and all_data and all_data[0]:
                        candidate_ids = all_data[0].split()[-12:]
                        if candidate_ids:
                            id_set = b",".join(candidate_ids)
                            st, hdr_list = mail.fetch(
                                id_set,
                                "(BODY.PEEK[HEADER.FIELDS (TO DELIVERED-TO X-FORWARDED-TO X-ORIGINAL-TO CC)])",
                            )
                            target_lower = target_email.lower()
                            if st == "OK" and hdr_list:
                                for item in hdr_list:
                                    if isinstance(item, tuple) and len(item) >= 2:
                                        meta = item[0].decode("utf-8", errors="ignore")
                                        hdr_bytes = item[1]
                                        if isinstance(hdr_bytes, bytes) and target_lower in hdr_bytes.decode("utf-8", errors="ignore").lower():
                                            m_id = meta.split()[0].encode("ascii")
                                            msg_ids.append(m_id)

                for msg_id in reversed(msg_ids):
                    key = f"{folder_name}:{msg_id.decode('utf-8', errors='ignore')}"
                    if key in seen_uid_keys:
                        continue
                    seen_uid_keys.add(key)
                    status_code, msg_data = mail.fetch(msg_id, "(RFC822)")
                    if status_code != "OK" or not msg_data or not msg_data[0]:
                        continue
                    raw_bytes = msg_data[0][1]
                    if not isinstance(raw_bytes, bytes):
                        continue

                    msg = email.message_from_bytes(raw_bytes)
                    subject = _decode_mime_header(msg.get("Subject")) or "(No subject)"
                    from_addr = _decode_mime_header(msg.get("From"))
                    date_str = msg.get("Date")

                    plain_text = ""
                    raw_html = ""
                    if msg.is_multipart():
                        for part in msg.walk():
                            ctype = part.get_content_type()
                            disp = str(part.get("Content-Disposition") or "")
                            if "attachment" in disp.lower():
                                continue
                            payload = part.get_payload(decode=True)
                            if not payload:
                                continue
                            charset = part.get_content_charset() or "utf-8"
                            decoded_body = payload.decode(charset, errors="replace")
                            if ctype == "text/html":
                                raw_html = decoded_body
                            elif ctype == "text/plain" and not plain_text:
                                plain_text = decoded_body
                    else:
                        payload = msg.get_payload(decode=True)
                        if payload:
                            charset = msg.get_content_charset() or "utf-8"
                            decoded_body = payload.decode(charset, errors="replace")
                            if msg.get_content_type() == "text/html":
                                raw_html = decoded_body
                            else:
                                plain_text = decoded_body

                    parsed = sanitize_and_parse_email_html(
                        raw_html=raw_html,
                        plain_text=plain_text,
                        subject=subject,
                    )
                    messages.append(
                        {
                            "id": key,
                            "from_address": from_addr,
                            "subject": subject,
                            "intro": (parsed["text"] or "")[:160],
                            "text": parsed["text"],
                            "html": parsed["html"],
                            "otp_codes": parsed["otp_codes"],
                            "verification_links": parsed["verification_links"],
                            "seen": True,
                            "created_at": date_str,
                        }
                    )

            # Fast path: check INBOX first; only scan Spam/Junk if INBOX returned nothing
            _scan_folder("INBOX")
            if not messages:
                st_list, folder_list = mail.list()
                if st_list == "OK" and folder_list:
                    for raw_f in folder_list:
                        line = raw_f.decode("utf-8", errors="replace")
                        if "\\Junk" in line and "\\Noselect" not in line:
                            junk_name = line.split(' "/" ')[-1].strip()
                            if junk_name:
                                _scan_folder(junk_name)
                                break
        return messages
