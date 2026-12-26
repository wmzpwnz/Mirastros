"""Private matrix snapshots and expiring grants."""
from alembic import op
import sqlalchemy as sa

revision = "019_practice"
down_revision = "018_bge"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("practice_reports",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("owner", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created", sa.DateTime(), nullable=False),
        sa.Column("snapshot", sa.JSON(), nullable=False),
        sa.Column("token_hash", sa.String(64), unique=True),
        sa.Column("expires", sa.DateTime()))
    op.create_index("ix_practice_reports_owner", "practice_reports", ["owner"])


def downgrade():
    op.drop_table("practice_reports")
