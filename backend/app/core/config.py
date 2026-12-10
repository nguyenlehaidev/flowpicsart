from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "FlowPicsart Admin API"
    APP_ENV: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str = "postgresql+psycopg2://flowpicsart:flowpicsart123@localhost:5432/flowpicsart"

    SECRET_KEY: str = "change-this-super-secret-key-in-production-flowpicsart-2026"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    DEFAULT_ADMIN_USERNAME: str = "admin"
    DEFAULT_ADMIN_PASSWORD: str = "admin123"
    DEFAULT_ADMIN_EMAIL: str = "admin@flowpicsart.local"
    DEFAULT_ADMIN_FULL_NAME: str = "System Administrator"

    # "mock" for local dev/testing, "cli" to invoke Picsart gen-ai CLI via subprocess
    PICSART_CLI_MODE: str = "mock"
    PICSART_CLI_BINARY: str = "gen-ai"
    PICSART_DEFAULT_EMAIL_DOMAIN: str = "nexoratech.com.vn"

    # Real IMAP Inbox (for Cloudflare Email Routing catch-all -> Gmail/Outlook/Custom Mail)
    IMAP_HOST: str = "imap.gmail.com"
    IMAP_PORT: int = 993
    IMAP_USERNAME: str = ""
    IMAP_PASSWORD: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
