from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

JobType = Literal["generate_email", "register_picsart", "sync_credits", "grant_credit", "full_pipeline"]
JobStatus = Literal["pending", "running", "success", "failed"]


class JobLogCreate(BaseModel):
    job_type: JobType = "full_pipeline"
    status: JobStatus = "pending"
    target_ref: Optional[str] = Field(default=None, max_length=255)
    message: str = Field(min_length=1)
    detail_json: Optional[str] = None
    triggered_by: str = Field(default="admin", max_length=64)


class JobLogUpdate(BaseModel):
    job_type: Optional[JobType] = None
    status: Optional[JobStatus] = None
    target_ref: Optional[str] = Field(default=None, max_length=255)
    message: Optional[str] = Field(default=None, min_length=1)
    detail_json: Optional[str] = None


class JobLogOut(BaseModel):
    id: int
    job_type: str
    status: str
    target_ref: Optional[str] = None
    message: str
    detail_json: Optional[str] = None
    triggered_by: str
    started_at: datetime
    finished_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class RunPipelineRequest(BaseModel):
    email_prefix: Optional[str] = Field(default="picsart", max_length=40)
    email_domain: Optional[str] = Field(default=None, max_length=120)
    email_provider: str = Field(default="mail.tm", max_length=64)
    customer_name: Optional[str] = Field(default=None, max_length=150)
    customer_contact: Optional[str] = Field(default=None, max_length=150)
    package_name: str = Field(default="Starter Pack", max_length=120)
    credits_to_grant: Optional[int] = Field(default=None, ge=0)
    amount_paid: float = Field(default=0.0, ge=0)


class RunPipelineResponse(BaseModel):
    status: str
    email_account_id: Optional[int] = None
    picsart_account_id: Optional[int] = None
    customer_credit_id: Optional[int] = None
    job_log_id: int
    message: str
