"""Preserve the context of a reading and the source of a dream interpretation."""
from alembic import op
import sqlalchemy as sa

revision = "015_linked_experiences"
down_revision = "014_natal_metadata"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tarot_readings", sa.Column("natal_context", sa.JSON()))
    op.add_column("tarot_readings", sa.Column("reflection", sa.Text()))
    op.add_column("dream_interpretations", sa.Column("reading_context", sa.JSON()))


def downgrade():
    op.drop_column("dream_interpretations", "reading_context")
    op.drop_column("tarot_readings", "reflection")
    op.drop_column("tarot_readings", "natal_context")
