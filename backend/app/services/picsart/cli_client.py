from dataclasses import dataclass
import json
import shutil
import subprocess
from typing import Any, List, Optional

from app.core.config import settings
from app.services.picsart.cli_adapter import CLIStatusResult, LoginStartResult, SubprocessPicsartCLIAdapter
from app.services.picsart.profiles import build_profile_env


@dataclass
class CLICommandResult:
    success: bool
    command: List[str]
    cli_profile: Optional[str]
    returncode: int
    data: Optional[Any] = None
    stdout: str = ""
    stderr: str = ""
    error: Optional[str] = None


class PicsartCLIClient:
    """High-level Python client wrapping `@picsart/gen-ai` CLI bound to an isolated `cli_profile`."""

    def __init__(
        self,
        cli_profile: Optional[str] = None,
        binary: Optional[str] = None,
        timeout_seconds: int = 180,
    ):
        self.cli_profile = cli_profile
        self.binary = binary or settings.PICSART_CLI_BINARY
        self.timeout_seconds = timeout_seconds
        self._adapter = SubprocessPicsartCLIAdapter(binary=self.binary, timeout_seconds=min(timeout_seconds, 60))

    def start_login(self) -> LoginStartResult:
        if not self.cli_profile:
            raise ValueError("Cần truyền `cli_profile` (vd: 'email_2') để tách phiên đăng nhập OAuth.")
        return self._adapter.start_login(cli_profile=self.cli_profile)

    def get_status(self) -> CLIStatusResult:
        return self._adapter.get_cli_status(cli_profile=self.cli_profile)

    def get_credits(self) -> int:
        res = self._adapter.sync_credits(picsart_username=self.cli_profile or "", cli_profile=self.cli_profile)
        if not res.success:
            raise RuntimeError(res.error or "Không lấy được số dư credit từ Picsart CLI.")
        return res.current_credits

    def run_command(self, args: List[str], timeout_seconds: Optional[int] = None) -> CLICommandResult:
        resolved = shutil.which(self.binary)
        if not resolved:
            return CLICommandResult(
                success=False,
                command=[self.binary, *args],
                cli_profile=self.cli_profile,
                returncode=-1,
                error=f"Binary '{self.binary}' chưa được cài đặt.",
            )

        full_args = [*args, "--json", "--no-input", "--no-color"]
        proc = subprocess.run(
            [resolved, *full_args],
            env=build_profile_env(self.cli_profile),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout_seconds or self.timeout_seconds,
            check=False,
        )

        parsed: Optional[Any] = None
        raw_out = (proc.stdout or "").strip()
        if raw_out:
            try:
                parsed = json.loads(raw_out)
            except json.JSONDecodeError:
                parsed = None

        ok = proc.returncode == 0
        err_msg = None if ok else ((proc.stderr or proc.stdout or "").strip() or f"Exit code {proc.returncode}")
        return CLICommandResult(
            success=ok,
            command=[resolved, *full_args],
            cli_profile=self.cli_profile,
            returncode=proc.returncode,
            data=parsed,
            stdout=raw_out,
            stderr=(proc.stderr or "").strip(),
            error=err_msg,
        )

    def _build_optional_flags(
        self,
        model: Optional[str] = None,
        download_dir: Optional[str] = None,
        max_cost: Optional[int] = None,
    ) -> List[str]:
        extra: List[str] = []
        if model:
            extra.extend(["-m", model])
        if download_dir:
            extra.extend(["--download", download_dir])
        if max_cost is not None:
            extra.extend(["--max-cost", str(max_cost)])
        return extra

    def generate_image(
        self,
        prompt: str,
        model: Optional[str] = None,
        download_dir: Optional[str] = None,
        max_cost: Optional[int] = None,
    ) -> CLICommandResult:
        return self.run_command(["image", "-p", prompt, *self._build_optional_flags(model, download_dir, max_cost)])

    def remove_bg(
        self,
        image_input: str,
        model: Optional[str] = None,
        download_dir: Optional[str] = None,
        max_cost: Optional[int] = None,
    ) -> CLICommandResult:
        return self.run_command(["remove-bg", "-i", image_input, *self._build_optional_flags(model, download_dir, max_cost)])

    def upscale(
        self,
        image_input: str,
        model: Optional[str] = None,
        download_dir: Optional[str] = None,
        max_cost: Optional[int] = None,
    ) -> CLICommandResult:
        return self.run_command(["upscale", "-i", image_input, *self._build_optional_flags(model, download_dir, max_cost)])
