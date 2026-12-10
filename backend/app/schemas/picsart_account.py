from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

PicsartStatus = Literal["pending", "active", "assigned", "exhausted", "suspended"]


class PicsartAccountBase(BaseModel):
    email_account_id: Optional[int] = None
    picsart_username: str = Field(min_length=2, max_length=120)
    cli_profile: Optional[str] = Field(default=None, max_length=120)
    current_credits: int = Field(default=0, ge=0)
    total_credits_used: int = Field(default=0, ge=0)
    status: PicsartStatus = "active"
    notes: Optional[str] = None


class PicsartAccountCreate(PicsartAccountBase):
    pass


class PicsartAccountUpdate(BaseModel):
    email_account_id: Optional[int] = None
    picsart_username: Optional[str] = Field(default=None, min_length=2, max_length=120)
    cli_profile: Optional[str] = Field(default=None, max_length=120)
    current_credits: Optional[int] = Field(default=None, ge=0)
    total_credits_used: Optional[int] = Field(default=None, ge=0)
    status: Optional[PicsartStatus] = None
    notes: Optional[str] = None


class PicsartAccountOut(BaseModel):
    id: int
    email_account_id: Optional[int] = None
    email_address: Optional[str] = None
    picsart_username: str
    cli_profile: Optional[str] = None
    current_credits: int
    total_credits_used: int
    status: str
    last_synced_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CompleteOnboardingRequest(BaseModel):
    picsart_username: Optional[str] = Field(default=None, max_length=120)
    current_credits: Optional[int] = Field(default=None, ge=0)
    sync_from_cli: bool = True
    notes: Optional[str] = None
