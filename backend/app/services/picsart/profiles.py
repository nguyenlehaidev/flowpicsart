import os
from pathlib import Path
import re
from typing import Dict, Optional

CLI_PROFILES_ROOT = Path(__file__).resolve().parents[3] / "cli_profiles"


def safe_profile_name(cli_profile: Optional[str]) -> Optional[str]:
    if not cli_profile:
        return None
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", cli_profile.strip())
    return cleaned or None


def build_profile_env(cli_profile: Optional[str] = None) -> Dict[str, str]:
    """Build an isolated OS environment pointing USERPROFILE/HOME/APPDATA to a per-account folder."""
    env = os.environ.copy()
    safe_name = safe_profile_name(cli_profile)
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
