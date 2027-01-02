"""Private chronology entries."""
import sqlalchemy as sa
from alembic import op

revision = "021_path_notes"
down_revision = "020_tarot_thread"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "path_notes",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("category", sa.String(8), nullable=False),
        sa.Column("topic", sa.String(60), nullable=False),
        sa.Column("text", sa.String(1000), nullable=False),
        sa.Column("outcome", sa.String(1000)),
        sa.Column("resolved", sa.Boolean(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
    )
    op.create_index("ix_path_owner_day", "path_notes", ["user_id", "day"])


def downgrade():
    op.drop_table("path_notes")
