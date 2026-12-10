from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PicsartAccount(Base):
    __tablename__ = "picsart_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email_account_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("email_accounts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    picsart_username: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    cli_profile: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    current_credits: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_credits_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="active", index=True
    )  # pending | active | assigned | exhausted | suspended
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    email_account = relationship("EmailAccount", back_populates="picsart_account")
    customer_credits = relationship("CustomerCredit", back_populates="picsart_account")
