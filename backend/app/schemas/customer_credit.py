from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

CustomerCreditStatus = Literal["active", "completed", "revoked"]


class CustomerCreditBase(BaseModel):
    customer_name: str = Field(min_length=1, max_length=150)
    customer_contact: str = Field(min_length=1, max_length=150)
    package_name: str = Field(default="Standard Pack", max_length=120)
    picsart_account_id: Optional[int] = None
    credits_granted: int = Field(default=0, ge=0)
    amount_paid: float = Field(default=0.0, ge=0)
    status: CustomerCreditStatus = "active"
    expires_at: Optional[datetime] = None
    notes: Optional[str] = None


class CustomerCreditCreate(CustomerCreditBase):
    pass


class CustomerCreditUpdate(BaseModel):
    customer_name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    customer_contact: Optional[str] = Field(default=None, min_length=1, max_length=150)
    package_name: Optional[str] = Field(default=None, max_length=120)
    picsart_account_id: Optional[int] = None
    credits_granted: Optional[int] = Field(default=None, ge=0)
    amount_paid: Optional[float] = Field(default=None, ge=0)
    status: Optional[CustomerCreditStatus] = None
    expires_at: Optional[datetime] = None
    notes: Optional[str] = None


class CustomerCreditOut(BaseModel):
    id: int
    customer_name: str
    customer_contact: str
    package_name: str
    picsart_account_id: Optional[int] = None
    picsart_username: Optional[str] = None
    credits_granted: int
    amount_paid: float
    status: str
    granted_at: datetime
    expires_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
