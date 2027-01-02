"""Optional references, never duplicate the source text."""
import sqlalchemy as sa
from alembic import op

revision = "022_path_links"
down_revision = "021_path_notes"
branch_labels = None
depends_on = None

targets = {"tarot_id": "tarot_readings", "dream_id": "dream_interpretations", "horoscope_id": "horoscopes"}


def upgrade():
    for field, table in targets.items():
        op.add_column("path_notes", sa.Column(field, sa.UUID(), nullable=True))
        op.create_foreign_key("fk_path_" + field, "path_notes", table, [field], ["id"], ondelete="SET NULL")


def downgrade():
    for field in targets:
        op.drop_column("path_notes", field)
