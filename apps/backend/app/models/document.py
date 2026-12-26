from sqlalchemy import ForeignKey, JSON, Index, text
from sqlalchemy import Column, Integer, String, Text, DateTime, Float
from sqlalchemy.dialects.postgresql import ARRAY
from app.core.database import Base
from datetime import datetime, timezone
from pgvector.sqlalchemy import Vector


def _utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)

class Document(Base):
    """RAG Document storage"""
    __tablename__ = "documents"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    source = Column(String(255))
    category = Column(String(100))
    provenance = Column(JSON(none_as_null=True))
    created_at = Column(DateTime, default=_utc_now)
    updated_at = Column(DateTime, default=_utc_now, onupdate=_utc_now)

class DocumentChunk(Base):
    """Chunked documents with embeddings"""
    __tablename__ = "document_chunks"
    __table_args__ = (Index("ix_library_terms", text("to_tsvector('russian', chunk_text)"), postgresql_using="gin"),)
    
    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, nullable=False, index=True)
    chunk_text = Column(Text, nullable=False)
    chunk_index = Column(Integer, nullable=False)
    page_number = Column(Integer)
    embedding = Column(Vector(384))  # all-MiniLM-L6-v2 produces 384-dim vectors
    created_at = Column(DateTime, default=_utc_now)

class UserQuery(Base):
    """User query history"""
    __tablename__ = "user_queries"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String(255), index=True)
    query = Column(Text, nullable=False)
    response = Column(Text)
    service_type = Column(String(50))  # horoscope, tarot, natal
    created_at = Column(DateTime, default=_utc_now)


class DenseChunk(Base):
    """Separate from the legacy MiniLM space, even on older bytea installations."""
    __tablename__ = "bge_chunks"
    chunk_id = Column(Integer, ForeignKey("document_chunks.id", ondelete="CASCADE"), primary_key=True)
    encoder = Column(String(96), nullable=False)
    embedding = Column(Vector(1024), nullable=False)
