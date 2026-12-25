"""Append-only editorial and pricing versions."""
from alembic import op
import sqlalchemy as sa

revision = "017_ai_controls"
down_revision = "016_library"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("ai_revisions",
        sa.Column("scope", sa.String(), primary_key=True),
        sa.Column("version", sa.Integer(), primary_key=True),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("editor", sa.String(), nullable=False),
        sa.Column("created", sa.DateTime(), nullable=False))


def downgrade():
    op.drop_table("ai_revisions")
