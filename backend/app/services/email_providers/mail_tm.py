from dataclasses import dataclass
import secrets
from typing import Any, Dict, List, Optional

import httpx

from app.services.email_providers.html_parser import sanitize_and_parse_email_html

PROVIDER_BASE_URLS = {
    "mail.tm": "https://api.mail.tm",
    "mail.gw": "https://api.mail.gw",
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
            members = res.json().get("hydra:member", [])
            active = [m["domain"] for m in members if m.get("isActive")]
            if not active:
                raise RuntimeError(f"No active domain returned by {self.base_url}")
            return active[0]

    def provision(self, prefix: str, password: str, domain: Optional[str] = None) -> ProvisionedEmail:
        target_domain = domain.strip().lower() if domain else self.get_active_domain()
        clean_prefix = "".join(c for c in prefix.lower() if c.isalnum()) or "picsart"
        address = f"{clean_prefix}{secrets.token_hex(4)}@{target_domain}"

        with httpx.Client(base_url=self.base_url, timeout=self.timeout) as client:
            create_res = client.post("/accounts", json={"address": address, "password": password})
            create_res.raise_for_status()
            account_data = create_res.json()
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
