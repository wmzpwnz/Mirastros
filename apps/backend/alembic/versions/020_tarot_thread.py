"""One optional predecessor per reading, one successor per predecessor."""
import sqlalchemy as sa
from alembic import op

revision = "020_tarot_thread"
down_revision = "019_practice"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tarot_readings", sa.Column("previous_id", sa.UUID(), nullable=True))
    op.create_foreign_key("fk_tarot_previous", "tarot_readings", "tarot_readings",
                          ["previous_id"], ["id"], ondelete="SET NULL")
    op.create_unique_constraint("uq_tarot_previous", "tarot_readings", ["previous_id"])


def downgrade():
    op.drop_column("tarot_readings", "previous_id")
