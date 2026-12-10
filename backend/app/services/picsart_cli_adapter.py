from abc import ABC, abstractmethod
from dataclasses import dataclass
import json
import os
from pathlib import Path
import random
import re
import secrets
import shutil
import subprocess
import threading
import time
from typing import Any, Dict, Optional

from app.core.config import settings

CLI_PROFILES_ROOT = Path(__file__).resolve().parents[2] / "cli_profiles"
_ACTIVE_LOGIN_PROCS: Dict[str, subprocess.Popen[str]] = {}


def _safe_profile_name(cli_profile: Optional[str]) -> Optional[str]:
    if not cli_profile:
        return None
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", cli_profile.strip())
    return cleaned or None


def _build_profile_env(cli_profile: Optional[str] = None) -> Dict[str, str]:
    env = os.environ.copy()
    safe_name = _safe_profile_name(cli_profile)
    if not safe_name:
        return env
    profile_dir = CLI_PROFILES_ROOT / safe_name
    appdata_dir = profile_dir / "AppData" / "Roaming"
    local_appdata_dir = profile_dir / "AppData" / "Local"
    appdata_dir.mkdir(parents=True, exist_ok=True)
    local_appdata_dir.mkdir(parents=True, exist_ok=True)

    env["USERPROFILE"] = str(profile_dir)
    env["HOME"] = str(profile_dir)
    env["APPDATA"] = str(appdata_dir)
    env["LOCALAPPDATA"] = str(local_appdata_dir)
    return env


@dataclass
class CLIStatusResult:
    mode: str
    installed: bool
    binary: str
    version: Optional[str] = None
    authenticated: bool = False
    authenticated_user: Optional[str] = None
    live_credits: Optional[int] = None
    cli_profile: Optional[str] = None
    install_hint: str = "irm https://picsart.com/gen-ai-cli/install.ps1 | iex"
    message: str = ""


@dataclass
class LoginStartResult:
    success: bool
    cli_profile: str
    auth_url: Optional[str] = None
    message: str = ""


@dataclass
class RegistrationResult:
    success: bool
    picsart_username: str
    cli_profile: str
    initial_credits: int
    raw_output: Dict[str, Any]
    error: Optional[str] = None


@dataclass
class CreditSyncResult:
    success: bool
    current_credits: int
    raw_output: Dict[str, Any]
    error: Optional[str] = None


class BasePicsartAdapter(ABC):
    """Abstract adapter isolating Picsart Gen-AI CLI / account operations."""

    @abstractmethod
    def get_cli_status(self, cli_profile: Optional[str] = None) -> CLIStatusResult:
        raise NotImplementedError

    @abstractmethod
    def start_login(self, cli_profile: str) -> LoginStartResult:
        raise NotImplementedError

    @abstractmethod
    def register_account(self, email_address: str, password: str, cli_profile: Optional[str] = None) -> RegistrationResult:
        raise NotImplementedError

    @abstractmethod
    def sync_credits(self, picsart_username: str, cli_profile: Optional[str] = None) -> CreditSyncResult:
        raise NotImplementedError


class MockPicsartCLIAdapter(BasePicsartAdapter):
    """Simulated adapter for automated tests & offline development."""

    def get_cli_status(self, cli_profile: Optional[str] = None) -> CLIStatusResult:
        return CLIStatusResult(
            mode="mock",
            installed=True,
            binary=settings.PICSART_CLI_BINARY,
            version="mock-1.0.0",
            authenticated=True,
            authenticated_user=f"mock_{cli_profile or 'admin'}",
            live_credits=100,
            cli_profile=cli_profile,
            message="Running in MOCK adapter mode. Set PICSART_CLI_MODE=cli to invoke real gen-ai CLI.",
        )

    def start_login(self, cli_profile: str) -> LoginStartResult:
        return LoginStartResult(
            success=True,
            cli_profile=cli_profile,
            auth_url="https://picsart.com/gen-ai-cli/",
            message="MOCK mode: phiên CLI đã sẵn sàng để đồng bộ ngay.",
        )

    def register_account(
        self,
        email_address: str,
        password: str,
        cli_profile: Optional[str] = None,
    ) -> RegistrationResult:
        local_part = re.sub(r"[^a-zA-Z0-9_]", "_", email_address.split("@")[0])
        username = f"pa_{local_part}_{secrets.token_hex(2)}"
        profile = cli_profile or f"profile-{username}"
        initial_credits = 100
        return RegistrationResult(
            success=True,
            picsart_username=username,
            cli_profile=profile,
            initial_credits=initial_credits,
            raw_output={
                "adapter": "mock",
                "commands": [
                    f"{settings.PICSART_CLI_BINARY} whoami --json",
                    f"{settings.PICSART_CLI_BINARY} credits --json",
                ],
                "username": username,
                "profile": profile,
                "credits": initial_credits,
            },
        )

    def sync_credits(self, picsart_username: str, cli_profile: Optional[str] = None) -> CreditSyncResult:
        simulated_credits = 100
        return CreditSyncResult(
            success=True,
            current_credits=simulated_credits,
            raw_output={
                "adapter": "mock",
                "command": f"{settings.PICSART_CLI_BINARY} credits --json",
                "username": picsart_username,
                "profile": cli_profile,
                "credits": simulated_credits,
            },
        )


class SubprocessPicsartCLIAdapter(BasePicsartAdapter):
    """
    Real subprocess adapter wrapping Picsart's official `@picsart/gen-ai` CLI
    with isolated per-account profile directories (`backend/cli_profiles/<profile>`).
    """

    def __init__(self, binary: str = "gen-ai", timeout_seconds: int = 30):
        self.binary = binary
        self.timeout_seconds = timeout_seconds

    def _resolve_binary(self) -> Optional[str]:
        return shutil.which(self.binary)

    def _run(self, args: list[str], cli_profile: Optional[str] = None) -> subprocess.CompletedProcess[str]:
        resolved = self._resolve_binary() or self.binary
        return subprocess.run(
            [resolved, *args],
            env=_build_profile_env(cli_profile),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=self.timeout_seconds,
            check=False,
        )

    @staticmethod
    def _is_not_authenticated(text: str) -> bool:
        low = text.lower()
        return "not authenticated" in low or "not logged in" in low or "run gen-ai login" in low

    def get_cli_status(self, cli_profile: Optional[str] = None) -> CLIStatusResult:
        resolved = self._resolve_binary()
        if not resolved:
            return CLIStatusResult(
                mode="cli",
                installed=False,
                binary=self.binary,
                cli_profile=cli_profile,
                message=(
                    f"Binary '{self.binary}' chưa được cài đặt. "
                    "Cài qua: irm https://picsart.com/gen-ai-cli/install.ps1 | iex"
                ),
            )
        try:
            ver_proc = self._run(["--version"], cli_profile=cli_profile)
            version = (ver_proc.stdout or ver_proc.stderr).strip() or "unknown"
            if ver_proc.returncode != 0:
                return CLIStatusResult(
                    mode="cli",
                    installed=False,
                    binary=resolved,
                    version=version,
                    cli_profile=cli_profile,
                    message=f"Lỗi chạy '{self.binary} --version': {version}",
                )

            whoami_proc = self._run(["whoami", "--json", "--no-input", "--no-color"], cli_profile=cli_profile)
            combined = f"{whoami_proc.stdout}\n{whoami_proc.stderr}".strip()
            if whoami_proc.returncode != 0 or self._is_not_authenticated(combined):
                return CLIStatusResult(
                    mode="cli",
                    installed=True,
                    binary=resolved,
                    version=version,
                    authenticated=False,
                    cli_profile=cli_profile,
                    message="Profile CLI chưa đăng nhập. Hãy bấm 'Đăng nhập Picsart CLI' và xác nhận OAuth trên trình duyệt.",
                )

            user_id = self._extract_username(whoami_proc.stdout, fallback_email=cli_profile or "picsart_user")
            credits_res = self.sync_credits(picsart_username=user_id, cli_profile=cli_profile)
            return CLIStatusResult(
                mode="cli",
                installed=True,
                binary=resolved,
                version=version,
                authenticated=True,
                authenticated_user=user_id,
                live_credits=credits_res.current_credits if credits_res.success else 0,
                cli_profile=cli_profile,
                message=f"Đã kết nối Picsart CLI thật ({user_id}) — Credit thật: {credits_res.current_credits if credits_res.success else 0}.",
            )
        except Exception as exc:
            return CLIStatusResult(
                mode="cli",
                installed=False,
                binary=resolved,
                cli_profile=cli_profile,
                message=f"Lỗi thực thi CLI '{self.binary}': {exc}",
            )

    def start_login(self, cli_profile: str) -> LoginStartResult:
        resolved = self._resolve_binary()
        if not resolved:
            return LoginStartResult(
                success=False,
                cli_profile=cli_profile,
                message=f"Binary '{self.binary}' chưa được cài đặt.",
            )

        # Terminate any previous pending login process on localhost callback port
        for key, old_proc in list(_ACTIVE_LOGIN_PROCS.items()):
            if old_proc.poll() is None:
                try:
                    old_proc.terminate()
                except Exception:
                    pass
            _ACTIVE_LOGIN_PROCS.pop(key, None)

        env = _build_profile_env(cli_profile)
        proc = subprocess.Popen(
            [resolved, "login", "--no-color"],
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        _ACTIVE_LOGIN_PROCS[cli_profile] = proc

        captured_url: Dict[str, Optional[str]] = {"url": None}
        lines_buf: list[str] = []

        def _reader() -> None:
            if not proc.stdout:
                return
            for line in proc.stdout:
                lines_buf.append(line.strip())
                m = re.search(r"(https://auth\.picsart\.com/[^\s]+)", line)
                if m and not captured_url["url"]:
                    captured_url["url"] = m.group(1)

        t = threading.Thread(target=_reader, daemon=True)
        t.start()

        deadline = time.time() + 8.0
        while time.time() < deadline and not captured_url["url"] and proc.poll() is None:
            time.sleep(0.15)

        if captured_url["url"]:
            return LoginStartResult(
                success=True,
                cli_profile=cli_profile,
                auth_url=captured_url["url"],
                message="Đã tạo liên kết đăng nhập Picsart OAuth cho profile riêng. Hãy đăng nhập trên trình duyệt để đồng bộ credit thật.",
            )

        return LoginStartResult(
            success=False,
            cli_profile=cli_profile,
            message="Không lấy được link OAuth từ `gen-ai login`: " + " | ".join(lines_buf[-3:]),
        )

    def register_account(
        self,
        email_address: str,
        password: str,
        cli_profile: Optional[str] = None,
    ) -> RegistrationResult:
        status = self.get_cli_status(cli_profile=cli_profile)
        if not status.installed:
            return RegistrationResult(
                success=False,
                picsart_username="",
                cli_profile=cli_profile or "",
                initial_credits=0,
                raw_output={"error": status.message},
                error=status.message,
            )

        if not status.authenticated:
            return RegistrationResult(
                success=False,
                picsart_username="",
                cli_profile=cli_profile or "",
                initial_credits=0,
                raw_output={"authenticated": False, "hint": "Run `gen-ai login`"},
                error=status.message,
            )

        username = status.authenticated_user or email_address.split("@")[0]
        credits_val = status.live_credits or 0
        return RegistrationResult(
            success=True,
            picsart_username=username,
            cli_profile=cli_profile or f"cli-{username}",
            initial_credits=credits_val,
            raw_output={
                "adapter": "cli",
                "version": status.version,
                "authenticated_user": username,
                "credits": credits_val,
                "cli_profile": cli_profile,
            },
        )

    def sync_credits(self, picsart_username: str, cli_profile: Optional[str] = None) -> CreditSyncResult:
        resolved = self._resolve_binary()
        if not resolved:
            return CreditSyncResult(
                success=False,
                current_credits=0,
                raw_output={"error": f"Binary '{self.binary}' not found"},
                error=f"Binary '{self.binary}' chưa được cài đặt.",
            )
        try:
            proc = self._run(["credits", "--json", "--no-input", "--no-color"], cli_profile=cli_profile)
            combined = f"{proc.stdout}\n{proc.stderr}".strip()
            if proc.returncode != 0 or self._is_not_authenticated(combined):
                return CreditSyncResult(
                    success=False,
                    current_credits=0,
                    raw_output={"stdout": proc.stdout, "stderr": proc.stderr},
                    error="Profile Picsart CLI chưa đăng nhập. Hãy đăng nhập OAuth trước khi đồng bộ credit.",
                )
            credits_val = self._parse_credits(proc.stdout)
            return CreditSyncResult(
                success=True,
                current_credits=credits_val,
                raw_output={
                    "adapter": "cli",
                    "cli_profile": cli_profile,
                    "stdout": proc.stdout.strip(),
                    "credits": credits_val,
                },
            )
        except Exception as exc:
            return CreditSyncResult(
                success=False,
                current_credits=0,
                raw_output={"exception": str(exc)},
                error=str(exc),
            )

    @staticmethod
    def _extract_username(stdout: str, fallback_email: str) -> str:
        text = stdout.strip()
        try:
            data = json.loads(text)
            if isinstance(data, dict):
                for key in ("username", "email", "name", "user", "id"):
                    val = data.get(key)
                    if isinstance(val, str) and val.strip():
                        return val.strip()
                    if isinstance(val, dict):
                        nested = val.get("username") or val.get("email") or val.get("name")
                        if nested:
                            return str(nested)
        except json.JSONDecodeError:
            pass
        match = re.search(r"([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+)", text)
        if match:
            return match.group(1)
        return fallback_email.split("@")[0]

    @staticmethod
    def _parse_credits(stdout: str) -> int:
        text = stdout.strip()
        try:
            data = json.loads(text)
            if isinstance(data, dict):
                for key in ("total", "credits", "balance", "available", "remaining"):
                    if key in data and isinstance(data[key], (int, float)):
                        return int(data[key])
                base = data.get("base", 0)
                addon = data.get("addon", 0)
                if isinstance(base, (int, float)) or isinstance(addon, (int, float)):
                    return int(base or 0) + int(addon or 0)
        except (json.JSONDecodeError, ValueError, TypeError):
            pass
        match = re.search(r"(\d+)", text)
        return int(match.group(1)) if match else 0


def get_picsart_adapter() -> BasePicsartAdapter:
    if settings.PICSART_CLI_MODE.lower() == "cli":
        return SubprocessPicsartCLIAdapter(binary=settings.PICSART_CLI_BINARY)
    return MockPicsartCLIAdapter()
