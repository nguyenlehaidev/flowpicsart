"""initial schema for flowpicsart

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-10 14:30:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "admin_users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("username", sa.String(length=64), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False, server_default="Administrator"),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False, server_default="admin"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_admin_users_username", "admin_users", ["username"], unique=True)
    op.create_index("ix_admin_users_email", "admin_users", ["email"], unique=True)

    op.create_table(
        "email_accounts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("email_address", sa.String(length=255), nullable=False),
        sa.Column("password", sa.String(length=255), nullable=False),
        sa.Column("provider", sa.String(length=64), nullable=False, server_default="custom"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="new"),
        sa.Column("recovery_email", sa.String(length=255), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_email_accounts_email_address", "email_accounts", ["email_address"], unique=True)
    op.create_index("ix_email_accounts_status", "email_accounts", ["status"], unique=False)

    op.create_table(
        "picsart_accounts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "email_account_id",
            sa.Integer(),
            sa.ForeignKey("email_accounts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("picsart_username", sa.String(length=120), nullable=False),
        sa.Column("cli_profile", sa.String(length=120), nullable=True),
        sa.Column("current_credits", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_credits_used", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="active"),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_picsart_accounts_email_account_id", "picsart_accounts", ["email_account_id"])
    op.create_index(
        "ix_picsart_accounts_picsart_username", "picsart_accounts", ["picsart_username"], unique=True
    )
    op.create_index("ix_picsart_accounts_status", "picsart_accounts", ["status"])

    op.create_table(
        "customer_credits",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("customer_name", sa.String(length=150), nullable=False),
        sa.Column("customer_contact", sa.String(length=150), nullable=False),
        sa.Column("package_name", sa.String(length=120), nullable=False, server_default="Standard Pack"),
        sa.Column(
            "picsart_account_id",
            sa.Integer(),
            sa.ForeignKey("picsart_accounts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("credits_granted", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("amount_paid", sa.Numeric(precision=12, scale=2), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="active"),
        sa.Column("granted_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_customer_credits_customer_name", "customer_credits", ["customer_name"])
    op.create_index("ix_customer_credits_customer_contact", "customer_credits", ["customer_contact"])
    op.create_index("ix_customer_credits_picsart_account_id", "customer_credits", ["picsart_account_id"])
    op.create_index("ix_customer_credits_status", "customer_credits", ["status"])

    op.create_table(
        "job_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("job_type", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="pending"),
        sa.Column("target_ref", sa.String(length=255), nullable=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("detail_json", sa.Text(), nullable=True),
        sa.Column("triggered_by", sa.String(length=64), nullable=False, server_default="system"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_job_logs_job_type", "job_logs", ["job_type"])
    op.create_index("ix_job_logs_status", "job_logs", ["status"])
    op.create_index("ix_job_logs_target_ref", "job_logs", ["target_ref"])


def downgrade() -> None:
    op.drop_table("job_logs")
    op.drop_table("customer_credits")
    op.drop_table("picsart_accounts")
    op.drop_table("email_accounts")
    op.drop_table("admin_users")
