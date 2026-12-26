from datetime import datetime
from uuid import uuid4

from sqlalchemy import Column, DateTime, ForeignKey, JSON, String
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base


class PracticeReport(Base):
    __tablename__ = "practice_reports"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    owner = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    created = Column(DateTime, nullable=False, default=datetime.utcnow)
    snapshot = Column(JSON, nullable=False)
    token_hash = Column(String(64), unique=True)
    expires = Column(DateTime)
