from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

EmailStatus = Literal["new", "registered", "failed", "disabled"]


class EmailAccountBase(BaseModel):
    email_address: EmailStr
    password: str = Field(min_length=4, max_length=255)
    provider: str = Field(default="mail.tm", max_length=64)
    status: EmailStatus = "new"
    recovery_email: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None


class EmailAccountCreate(EmailAccountBase):
    pass


class EmailAccountUpdate(BaseModel):
    email_address: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=4, max_length=255)
    provider: Optional[str] = Field(default=None, max_length=64)
    status: Optional[EmailStatus] = None
    recovery_email: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None


class EmailGenerateRequest(BaseModel):
    prefix: Optional[str] = Field(default="picsart", max_length=40)
    domain: Optional[str] = Field(default=None, max_length=120)
    provider: str = Field(default="mail.tm", max_length=64)
    recovery_email: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None


class EmailBulkGenerateRequest(BaseModel):
    count: int = Field(default=5, ge=1, le=50)
    prefix: Optional[str] = Field(default=None, max_length=40)
    domain: Optional[str] = Field(default=None, max_length=120)
    provider: str = Field(default="cloudflare_imap", max_length=64)
    recovery_email: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None


class EmailAccountOut(BaseModel):
    id: int
    email_address: str
    password: str
    provider: str
    provider_account_id: Optional[str] = None
    status: str
    recovery_email: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EmailBulkGenerateResponse(BaseModel):
    requested_count: int
    created_count: int
    created: List[EmailAccountOut]
    errors: List[str] = []


class EmailMessageOut(BaseModel):
    id: Optional[str] = None
    from_address: str = ""
    subject: str = ""
    intro: str = ""
    text: str = ""
    html: str = ""
    otp_codes: List[str] = []
    verification_links: List[str] = []
    seen: bool = False
    created_at: Optional[str] = None


class EmailInboxResponse(BaseModel):
    email_address: str
    provider: str
    messages: List[EmailMessageOut]
