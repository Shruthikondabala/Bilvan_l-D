import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Text, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CourseFeedback(Base):
    """Employee → course feedback. Rows are deleted after AIFeedbackSummary is generated."""
    __tablename__ = "course_feedback"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("courses.id"))
    employee_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    ratings: Mapped[dict] = mapped_column(JSONB)   # {"overall": 4, "content": 5, ...}
    comments: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class TrainerFeedback(Base):
    """Trainer → employee coaching feedback (named, not anonymized)."""
    __tablename__ = "trainer_feedback"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("courses.id"))
    employee_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    trainer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class AIFeedbackSummary(Base):
    """Anonymized AI-generated summary. Replaces raw CourseFeedback rows after generation."""
    __tablename__ = "ai_feedback_summaries"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("courses.id"), unique=True)
    sentiment: Mapped[str | None] = mapped_column(Text, nullable=True)
    themes: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    strengths: Mapped[str | None] = mapped_column(Text, nullable=True)
    improvements: Mapped[str | None] = mapped_column(Text, nullable=True)
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
