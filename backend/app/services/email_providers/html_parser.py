import re
from typing import Any, Dict, List

from bs4 import BeautifulSoup
import nh3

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

_URL_RE = re.compile(r"https?://[^\s<>\"']+")
_OTP_4_8_RE = re.compile(r"\b(\d{4,8})\b")
_OTP_CTX_RE = re.compile(r"(?:code|otp|mã|verification|confirm)[^\d]{0,30}\b(\d{4,8})\b", flags=re.IGNORECASE)
_OTP_6_RE = re.compile(r"\b(\d{6})\b")
_VERIFY_KEYWORDS = ("verify", "confirm", "activate", "auth", "token", "code", "login", "picsart")


def sanitize_and_parse_email_html(
    raw_html: str,
    plain_text: str = "",
    subject: str = "",
) -> Dict[str, Any]:
    """
    Sanitize HTML email content with `nh3` and extract OTP codes & verification links.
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

    for match in _URL_RE.findall(plain_text or ""):
        if match not in links:
            links.append(match)

    links.sort(key=lambda u: 0 if any(k in u.lower() for k in _VERIFY_KEYWORDS) else 1)

    otp_codes: List[str] = []
    if subject:
        for c in _OTP_4_8_RE.findall(subject):
            if c not in otp_codes:
                otp_codes.append(c)

    if not otp_codes:
        for c in _OTP_CTX_RE.findall(combined_text):
            if c not in otp_codes:
                otp_codes.append(c)

    if not otp_codes:
        for c in _OTP_6_RE.findall(combined_text):
            if c not in otp_codes:
                otp_codes.append(c)

    if not otp_codes:
        otp_codes = list(dict.fromkeys(_OTP_4_8_RE.findall(combined_text)))[:3]

    return {
        "html": safe_html,
        "text": combined_text,
        "otp_codes": otp_codes[:3],
        "verification_links": links[:8],
    }
