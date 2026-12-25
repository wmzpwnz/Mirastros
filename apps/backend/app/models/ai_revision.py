from datetime import datetime
from sqlalchemy import Column, DateTime, Integer, JSON, String
from app.core.database import Base


class AIRevision(Base):
    __tablename__ = "ai_revisions"

    scope = Column(String, primary_key=True)
    version = Column(Integer, primary_key=True)
    payload = Column(JSON, nullable=False)
    editor = Column(String, nullable=False)
    created = Column(DateTime, nullable=False, default=datetime.utcnow)
