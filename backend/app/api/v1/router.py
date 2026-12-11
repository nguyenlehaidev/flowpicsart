from fastapi import APIRouter

from app.api.v1 import (
    auth,
    customer_credits,
    dashboard,
    emails,
    job_logs,
    metadata,
    picsart_accounts,
    settings as settings_router,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(metadata.router)
api_router.include_router(emails.router)
api_router.include_router(picsart_accounts.router)
api_router.include_router(customer_credits.router)
api_router.include_router(job_logs.router)
api_router.include_router(settings_router.router)
