from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Optional

import httpx


@dataclass
class RestAPIResult:
    success: bool
    status_code: int
    data: Dict[str, Any] = field(default_factory=dict)
    credits_remaining: Optional[int] = None
    error: Optional[str] = None


class PicsartRestClient:
    """Direct Python client for Picsart official REST API using `X-Picsart-API-Key`."""

    TOOLS_BASE_URL = "https://api.picsart.io/tools/1.0"
    GENAI_BASE_URL = "https://genai-api.picsart.io/v1"

    def __init__(self, api_key: str, timeout: float = 60.0):
        clean_key = (api_key or "").strip()
        if not clean_key:
            raise ValueError("Cần cung cấp Picsart API Key (X-Picsart-API-Key).")
        self.api_key = clean_key
        self.timeout = timeout

    def _headers(self, accept: str = "application/json") -> Dict[str, str]:
        return {"X-Picsart-API-Key": self.api_key, "Accept": accept}

    @staticmethod
    def _extract_credits_header(headers: httpx.Headers) -> Optional[int]:
        for key in ("x-picsart-credit-available", "X-Picsart-Credit-Available"):
            val = headers.get(key)
            if val is not None:
                try:
                    return int(float(val))
                except ValueError:
                    pass
        return None

    @staticmethod
    def _parse_response(res: httpx.Response) -> RestAPIResult:
        credits_left = PicsartRestClient._extract_credits_header(res.headers)
        try:
            body = res.json()
            if not isinstance(body, dict):
                body = {"result": body}
        except ValueError:
            body = {"raw": res.text}

        if credits_left is None and isinstance(body.get("credits"), (int, float)):
            credits_left = int(body["credits"])

        if 200 <= res.status_code < 300:
            return RestAPIResult(
                success=True,
                status_code=res.status_code,
                data=body,
                credits_remaining=credits_left,
            )
        err = body.get("detail") or body.get("message") or res.text or f"HTTP {res.status_code}"
        return RestAPIResult(
            success=False,
            status_code=res.status_code,
            data=body,
            credits_remaining=credits_left,
            error=str(err),
        )

    def _post_image_tool(
        self,
        endpoint: str,
        form_data: Dict[str, Any],
        image_url: Optional[str] = None,
        image_path: Optional[str] = None,
    ) -> RestAPIResult:
        if not image_url and not image_path:
            raise ValueError("Cần truyền `image_url` hoặc `image_path`.")

        data = dict(form_data)
        files = None
        file_handle = None
        try:
            if image_path:
                p = Path(image_path)
                file_handle = p.open("rb")
                files = {"image": (p.name, file_handle, "application/octet-stream")}
            else:
                data["image_url"] = image_url

            with httpx.Client(timeout=self.timeout) as client:
                res = client.post(
                    f"{self.TOOLS_BASE_URL}/{endpoint.lstrip('/')}",
                    headers=self._headers(),
                    data=data,
                    files=files,
                )
                return self._parse_response(res)
        finally:
            if file_handle:
                file_handle.close()

    def get_balance(self) -> RestAPIResult:
        with httpx.Client(timeout=self.timeout) as client:
            res = client.get(f"{self.TOOLS_BASE_URL}/balance", headers=self._headers())
            return self._parse_response(res)

    def remove_bg(
        self,
        image_url: Optional[str] = None,
        image_path: Optional[str] = None,
        output_type: str = "cutout",
        img_format: str = "PNG",
    ) -> RestAPIResult:
        return self._post_image_tool(
            "removebg",
            {"output_type": output_type, "format": img_format},
            image_url=image_url,
            image_path=image_path,
        )

    def upscale(
        self,
        image_url: Optional[str] = None,
        image_path: Optional[str] = None,
        upscale_factor: int = 2,
        img_format: str = "PNG",
    ) -> RestAPIResult:
        return self._post_image_tool(
            "upscale",
            {"upscale_factor": str(upscale_factor), "format": img_format},
            image_url=image_url,
            image_path=image_path,
        )

    def text_to_image(
        self,
        prompt: str,
        negative_prompt: Optional[str] = None,
        width: int = 1024,
        height: int = 1024,
        count: int = 1,
    ) -> RestAPIResult:
        payload: Dict[str, Any] = {"prompt": prompt, "width": width, "height": height, "count": count}
        if negative_prompt:
            payload["negative_prompt"] = negative_prompt
        with httpx.Client(timeout=self.timeout) as client:
            res = client.post(
                f"{self.GENAI_BASE_URL}/text2image",
                headers={**self._headers(), "Content-Type": "application/json"},
                json=payload,
            )
            return self._parse_response(res)

    def get_text_to_image_result(self, inference_id: str) -> RestAPIResult:
        with httpx.Client(timeout=self.timeout) as client:
            res = client.get(
                f"{self.GENAI_BASE_URL}/text2image/inferences/{inference_id}",
                headers=self._headers(),
            )
            return self._parse_response(res)
