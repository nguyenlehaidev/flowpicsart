import email
from email.header import decode_header
import imaplib
import re
from typing import Any, Dict, List, Optional

from app.core.config import settings
from app.services.email_providers.html_parser import sanitize_and_parse_email_html


def _decode_mime_header(raw_val: Optional[str]) -> str:
    if not raw_val:
        return ""
    decoded = []
    for text, charset in decode_header(raw_val):
        if isinstance(text, bytes):
            decoded.append(text.decode(charset or "utf-8", errors="replace"))
        else:
            decoded.append(str(text))
    return "".join(decoded)


class ImapCatchAllProvider:
    """
    Reads incoming emails from an IMAP mailbox (e.g. Gmail with App Password
    receiving Cloudflare Email Routing catch-all or Gmail dot-trick aliases).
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
        target_lower = target_email.strip().lower()
        is_gmail_target = target_lower.endswith(("@gmail.com", "@googlemail.com"))
        exact_addr_re = re.compile(
            rf"(?<![a-z0-9._%+-]){re.escape(target_lower)}(?![a-z0-9._%+-])",
            flags=re.IGNORECASE,
        )

        with imaplib.IMAP4_SSL(settings.IMAP_HOST, settings.IMAP_PORT, timeout=12) as mail:
            mail.login(settings.IMAP_USERNAME, settings.IMAP_PASSWORD)

            def _scan_folder(folder_name: str) -> None:
                st_sel, _ = mail.select(folder_name, readonly=True)
                if st_sel != "OK":
                    return

                msg_ids = self._search_message_ids(mail, target_email, target_lower)
                for msg_id in reversed(msg_ids):
                    key = f"{folder_name}:{msg_id.decode('utf-8', errors='ignore')}"
                    if key in seen_uid_keys:
                        continue
                    seen_uid_keys.add(key)

                    parsed_msg = self._fetch_and_parse_message(mail, msg_id, key, is_gmail_target, exact_addr_re)
                    if parsed_msg:
                        messages.append(parsed_msg)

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

    @staticmethod
    def _search_message_ids(mail: imaplib.IMAP4_SSL, target_email: str, target_lower: str) -> List[bytes]:
        msg_ids: List[bytes] = []
        if "gmail.com" in settings.IMAP_HOST.lower():
            try:
                typ_gm, gm_data = mail.search(None, "X-GM-RAW", f'"{target_email}"')
                if typ_gm == "OK" and gm_data and gm_data[0]:
                    msg_ids = gm_data[0].split()[-10:]
            except Exception:
                msg_ids = []

        if not msg_ids:
            typ, data = mail.search(None, "TO", f'"{target_email}"')
            if typ == "OK" and data and data[0]:
                msg_ids = data[0].split()[-10:]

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
                    if st == "OK" and hdr_list:
                        for item in hdr_list:
                            if isinstance(item, tuple) and len(item) >= 2:
                                meta = item[0].decode("utf-8", errors="ignore")
                                hdr_bytes = item[1]
                                if isinstance(hdr_bytes, bytes) and target_lower in hdr_bytes.decode("utf-8", errors="ignore").lower():
                                    msg_ids.append(meta.split()[0].encode("ascii"))
        return msg_ids

    @staticmethod
    def _fetch_and_parse_message(
        mail: imaplib.IMAP4_SSL,
        msg_id: bytes,
        key: str,
        is_gmail_target: bool,
        exact_addr_re: re.Pattern[str],
    ) -> Optional[Dict[str, Any]]:
        status_code, msg_data = mail.fetch(msg_id, "(RFC822)")
        if status_code != "OK" or not msg_data or not msg_data[0]:
            return None
        raw_bytes = msg_data[0][1]
        if not isinstance(raw_bytes, bytes):
            return None

        msg = email.message_from_bytes(raw_bytes)
        if is_gmail_target:
            recipient_headers = " ".join(
                str(v)
                for hdr in ("To", "Delivered-To", "X-Forwarded-To", "X-Original-To", "Cc")
                for v in (msg.get_all(hdr) or [])
            )
            if recipient_headers and not exact_addr_re.search(recipient_headers):
                return None

        subject = _decode_mime_header(msg.get("Subject")) or "(No subject)"
        from_addr = _decode_mime_header(msg.get("From"))
        date_str = msg.get("Date")

        plain_text, raw_html = ImapCatchAllProvider._extract_body(msg)
        parsed = sanitize_and_parse_email_html(raw_html=raw_html, plain_text=plain_text, subject=subject)
        return {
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

    @staticmethod
    def _extract_body(msg: email.message.Message) -> tuple[str, str]:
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
        return plain_text, raw_html
