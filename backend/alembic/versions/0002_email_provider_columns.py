"""add mail provider columns to email_accounts

Revision ID: 0002_email_provider_columns
Revises: 0001_initial_schema
Create Date: 2026-12-10 14:40:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_email_provider_columns"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("email_accounts", sa.Column("provider_account_id", sa.String(length=128), nullable=True))
    op.add_column("email_accounts", sa.Column("provider_token", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("email_accounts", "provider_token")
    op.drop_column("email_accounts", "provider_account_id")
