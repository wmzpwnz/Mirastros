"""Private first-person events and questions, separate from AI inputs."""
from uuid import uuid4

from sqlalchemy import Boolean, Column, Date, ForeignKey, Index, Integer, String, UUID

from app.core.database import Base


class PathNote(Base):
    __tablename__ = "path_notes"
    __table_args__ = (Index("ix_path_owner_day", "user_id", "day"),)

    id = Column(UUID, primary_key=True, default=uuid4)
    user_id = Column(UUID, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    day = Column(Date, nullable=False)
    category = Column(String(8), nullable=False)
    topic = Column(String(60), nullable=False)
    text = Column(String(1000), nullable=False)
    outcome = Column(String(1000))
    resolved = Column(Boolean, nullable=False)
    version = Column(Integer, nullable=False, default=1)
    tarot_id = Column(UUID, ForeignKey("tarot_readings.id", ondelete="SET NULL"))
    dream_id = Column(UUID, ForeignKey("dream_interpretations.id", ondelete="SET NULL"))
    horoscope_id = Column(UUID, ForeignKey("horoscopes.id", ondelete="SET NULL"))
