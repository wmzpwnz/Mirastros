"""Provenance for curated editions. Existing documents remain unreviewed."""
from alembic import op
import sqlalchemy as sa

revision = "016_library"
down_revision = "015_linked_experiences"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("documents", sa.Column("provenance", sa.JSON()))
    op.add_column("document_chunks", sa.Column("page_number", sa.Integer()))
    op.create_index("ix_library_terms", "document_chunks",
                    [sa.text("to_tsvector('russian', chunk_text)")], postgresql_using="gin")


def downgrade():
    op.drop_index("ix_library_terms", table_name="document_chunks")
    op.drop_column("document_chunks", "page_number")
    op.drop_column("documents", "provenance")
