from typing import Literal, Optional

from pydantic import BaseModel, Field


class SystemSettingsOut(BaseModel):
    database_type: str
    picsart_cli_mode: str
    picsart_cli_binary: str
    picsart_default_email_domain: str
    imap_host: str
    imap_port: int
    imap_username: str
    has_imap_password: bool
    cors_origins: str


class SystemSettingsUpdate(BaseModel):
    picsart_cli_mode: Optional[Literal["mock", "cli"]] = None
    picsart_default_email_domain: Optional[str] = Field(default=None, max_length=150)
    imap_host: Optional[str] = Field(default=None, max_length=150)
    imap_port: Optional[int] = Field(default=None, ge=1, le=65535)
    imap_username: Optional[str] = Field(default=None, max_length=255)
    imap_password: Optional[str] = Field(default=None, max_length=255)


class ConnectionTestResponse(BaseModel):
    success: bool
    message: str
    details: Optional[dict] = None
