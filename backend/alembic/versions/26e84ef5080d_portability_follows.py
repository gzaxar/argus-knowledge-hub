"""Following a Git repository's increments: imported here as they are published.

Revision ID: 26e84ef5080d
Revises: b7c9d1e3f5a8
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "26e84ef5080d"
down_revision = "b7c9d1e3f5a8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "portability_follows",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("source_import_id", sa.String(), nullable=False, index=True),
        sa.Column("repository", sa.String(), nullable=False),
        sa.Column("tag_prefix", sa.String(), nullable=False),
        sa.Column("origin", sa.String(), nullable=False, index=True),
        sa.Column("mode", sa.String(), nullable=False),
        sa.Column("decisions", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("every_minutes", sa.Integer(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default="true", index=True),
        sa.Column("next_run_at", sa.DateTime(timezone=True), nullable=True, index=True),
        sa.Column("running_since", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_outcome", sa.String(), nullable=True),
        sa.Column("last_message", sa.String(), nullable=True),
        sa.Column("last_import_id", sa.String(), nullable=True),
        sa.Column("last_applied_tag", sa.String(), nullable=True),
        sa.Column("failures", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("runs", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("imported", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_by", sa.String(), nullable=False),
        sa.Column("updated_by", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("portability_follows")
