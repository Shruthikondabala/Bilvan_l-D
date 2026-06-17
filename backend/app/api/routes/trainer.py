import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_trainer
from app.models.assessment import Assessment, Question
from app.models.course import Course, CourseStatus, Module, Session
from app.models.feedback import AIFeedbackSummary
from app.models.review import ReviewComment
from app.models.user import User
from app.workers.tasks.ai_tasks import run_review_assistant

router = APIRouter(prefix="/trainer", tags=["trainer"])


# --- Courses ---

class CreateCourseRequest(BaseModel):
    title: str
    description: str | None = None
    technology: str | None = None


@router.post("/courses")
async def create_course(
    body: CreateCourseRequest,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    course = Course(title=body.title, description=body.description, technology=body.technology, trainer_id=trainer.id)
    db.add(course)
    await db.commit()
    await db.refresh(course)
    return {"id": str(course.id), "title": course.title, "status": course.status}


@router.get("/courses")
async def list_courses(trainer: User = Depends(require_trainer), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Course).where(Course.trainer_id == trainer.id))
    return [{"id": str(c.id), "title": c.title, "status": c.status, "technology": c.technology} for c in result.scalars()]


@router.get("/courses/{course_id}")
async def get_course(course_id: uuid.UUID, trainer: User = Depends(require_trainer), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id))
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    modules_result = await db.execute(select(Module).where(Module.course_id == course_id).order_by(Module.order))
    modules = modules_result.scalars().all()

    modules_data = []
    for m in modules:
        sessions_result = await db.execute(
            select(Session).where(Session.module_id == m.id).order_by(Session.order)
        )
        sessions = sessions_result.scalars().all()
        modules_data.append({
            "id": str(m.id), "title": m.title, "order": m.order,
            "sessions": [
                {
                    "id": str(s.id), "title": s.title, "objectives": s.objectives,
                    "duration_min": s.duration_min,
                    "scheduled_at": str(s.scheduled_at) if s.scheduled_at else None,
                    "order": s.order,
                }
                for s in sessions
            ],
        })

    comments_result = await db.execute(
        select(ReviewComment).where(ReviewComment.course_id == course_id).order_by(ReviewComment.created_at.desc())
    )
    comments = [{"body": c.body, "created_at": str(c.created_at)} for c in comments_result.scalars()]

    return {
        "id": str(course.id), "title": course.title, "description": course.description,
        "technology": course.technology, "status": course.status,
        "modules": modules_data,
        "review_comments": comments,
    }


# --- Curriculum ---

class CurriculumChatRequest(BaseModel):
    conversation: list[dict]  # [{"role": "user"|"assistant", "content": "..."}]


@router.post("/courses/{course_id}/curriculum/chat")
async def curriculum_chat(
    course_id: uuid.UUID,
    body: CurriculumChatRequest,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """Send a message in the curriculum Q&A. Returns the agent's next message."""
    from app.ai.agents.curriculum import generate_curriculum
    response = await generate_curriculum(body.conversation)
    return {"message": response}


class SaveCurriculumRequest(BaseModel):
    modules: list[dict]  # [{title, order, sessions: [{title, objectives, duration_min, scheduled_at, order}]}]


@router.post("/courses/{course_id}/curriculum/save")
async def save_curriculum(
    course_id: uuid.UUID,
    body: SaveCurriculumRequest,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """Save (overwrite) the curriculum for a course."""
    result = await db.execute(select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id))
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    # Delete existing modules/sessions (cascade)
    existing = await db.execute(select(Module).where(Module.course_id == course_id))
    for m in existing.scalars():
        await db.delete(m)

    for i, mod_data in enumerate(body.modules):
        module = Module(course_id=course_id, title=mod_data["title"], order=mod_data.get("order", i))
        db.add(module)
        await db.flush()
        for j, s in enumerate(mod_data.get("sessions", [])):
            db.add(Session(
                module_id=module.id, title=s["title"],
                objectives=s.get("objectives"), duration_min=s.get("duration_min"),
                scheduled_at=s.get("scheduled_at"), order=s.get("order", j),
            ))

    await db.commit()
    return {"status": "saved"}


# --- Submit for review ---

@router.post("/courses/{course_id}/submit")
async def submit_for_review(
    course_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id))
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    modules_result = await db.execute(select(Module).where(Module.course_id == course_id))
    if not modules_result.scalars().all():
        raise HTTPException(status_code=400, detail="Course must have at least one module before submitting")

    course.status = CourseStatus.in_review
    await db.commit()

    # Trigger Review Assistant in background
    curriculum_summary = f"{course.title}: {course.description}"
    run_review_assistant.delay(str(course_id), curriculum_summary, "No assessments yet")

    return {"status": "in_review"}


# --- Assessments ---

@router.get("/courses/{course_id}/assessments")
async def list_course_assessments(
    course_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Assessment).where(Assessment.course_id == course_id))
    assessments = result.scalars().all()
    out = []
    for a in assessments:
        q_result = await db.execute(select(Question).where(Question.assessment_id == a.id))
        questions = q_result.scalars().all()
        out.append({
            "id": str(a.id), "title": a.title,
            "time_limit_min": a.time_limit_min,
            "question_count": len(questions),
            "status": a.status,
        })
    return out


class GenerateAssessmentRequest(BaseModel):
    num_questions: int = 10


@router.post("/courses/{course_id}/assessments/generate")
async def generate_assessment(
    course_id: uuid.UUID,
    body: GenerateAssessmentRequest,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id))
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    from app.ai.agents.assessment import generate_assessment as gen_assessment
    curriculum_summary = f"{course.title}: {course.description}"
    generated = await gen_assessment(curriculum_summary, body.num_questions)
    return {"questions": generated.get("questions", [])}


class SaveAssessmentRequest(BaseModel):
    title: str
    questions: list[dict]
    time_limit_min: int | None = None


@router.post("/courses/{course_id}/assessments")
async def save_assessment(
    course_id: uuid.UUID,
    body: SaveAssessmentRequest,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    assessment = Assessment(course_id=course_id, title=body.title, time_limit_min=body.time_limit_min)
    db.add(assessment)
    await db.flush()

    for i, q in enumerate(body.questions):
        db.add(Question(
            assessment_id=assessment.id, prompt=q["prompt"],
            options=q["options"], answer_key=q["answer_key"],
            difficulty=q.get("difficulty"), outcome_ref=q.get("outcome_ref"),
            order=i,
        ))

    await db.commit()
    return {"id": str(assessment.id), "title": assessment.title}


# --- Feedback summary ---

@router.get("/courses/{course_id}/feedback-summary")
async def get_feedback_summary(
    course_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AIFeedbackSummary).where(AIFeedbackSummary.course_id == course_id))
    summary = result.scalar_one_or_none()
    if not summary:
        raise HTTPException(status_code=404, detail="Feedback summary not yet available")
    return {
        "sentiment": summary.sentiment,
        "themes": summary.themes,
        "strengths": summary.strengths,
        "improvements": summary.improvements,
        "generated_at": str(summary.generated_at),
    }
