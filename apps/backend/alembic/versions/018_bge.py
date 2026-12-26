"""Optional dense retrieval for released editions."""
from alembic import op
from pgvector.sqlalchemy import Vector
import sqlalchemy as sa

revision = "018_bge"
down_revision = "017_ai_controls"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.create_table("bge_chunks",
        sa.Column("chunk_id", sa.Integer(), sa.ForeignKey("document_chunks.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("encoder", sa.String(96), nullable=False),
        sa.Column("embedding", Vector(1024), nullable=False))


def downgrade():
    op.drop_table("bge_chunks")
