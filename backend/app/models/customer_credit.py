from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CustomerCredit(Base):
    __tablename__ = "customer_credits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    customer_contact: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    package_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Standard Pack")
    picsart_account_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("picsart_accounts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    credits_granted: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    amount_paid: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False, default=0.0)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="active", index=True
    )  # active | completed | revoked
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    picsart_account = relationship("PicsartAccount", back_populates="customer_credits")
