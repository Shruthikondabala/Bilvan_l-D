import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_employee
from app.models.assessment import Assessment, Question, Submission, SubmissionStatus
from app.models.enrollment import Enrollment, EnrollmentStatus
from app.models.feedback import CourseFeedback, TrainerFeedback
from app.models.note import Note
from app.models.notification import Notification
from app.models.user import User
from app.workers.tasks.ai_tasks import run_notes_enhancement

router = APIRouter(prefix="/employee", tags=["employee"])


# --- Dashboard / Trainings ---

@router.get("/trainings")
async def get_trainings(
    status: str | None = None,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    query = select(Enrollment).where(Enrollment.employee_id == employee.id)
    if status:
        query = query.where(Enrollment.status == status)
    result = await db.execute(query)
    enrollments = result.scalars().all()

    from app.models.course import Course
    out = []
    for e in enrollments:
        course_result = await db.execute(select(Course).where(Course.id == e.course_id))
        course = course_result.scalar_one_or_none()
        if course:
            out.append({
                "enrollment_id": str(e.id),
                "course_id": str(course.id),
                "course_title": course.title,
                "technology": course.technology,
                "status": e.status,
                "assigned_via": e.assigned_via,
            })
    return out


# --- Course detail ---

@router.get("/courses/{course_id}")
async def get_course_detail(
    course_id: uuid.UUID,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    from app.models.course import Course, Module, Session
    enrollment_result = await db.execute(
        select(Enrollment).where(Enrollment.course_id == course_id, Enrollment.employee_id == employee.id)
    )
    enrollment = enrollment_result.scalar_one_or_none()
    if not enrollment:
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    course_result = await db.execute(select(Course).where(Course.id == course_id))
    course = course_result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    trainer_result = await db.execute(select(User).where(User.id == course.trainer_id))
    trainer = trainer_result.scalar_one_or_none()

    modules_result = await db.execute(select(Module).where(Module.course_id == course_id).order_by(Module.order))
    modules = modules_result.scalars().all()
    modules_data = []
    for m in modules:
        sessions_result = await db.execute(select(Session).where(Session.module_id == m.id).order_by(Session.order))
        sessions = sessions_result.scalars().all()
        modules_data.append({
            "id": str(m.id), "title": m.title, "order": m.order,
            "sessions": [
                {"id": str(s.id), "title": s.title, "objectives": s.objectives,
                 "duration_min": s.duration_min, "order": s.order}
                for s in sessions
            ],
        })

    assessment_result = await db.execute(
        select(Assessment).where(Assessment.course_id == course_id)
    )
    assessment = assessment_result.scalar_one_or_none()
    assessment_info = None
    if assessment:
        sub_result = await db.execute(
            select(Submission).where(Submission.assessment_id == assessment.id, Submission.employee_id == employee.id)
        )
        sub = sub_result.scalar_one_or_none()
        assessment_info = {
            "id": str(assessment.id), "title": assessment.title,
            "time_limit_min": assessment.time_limit_min,
            "submitted": sub is not None,
            "score": sub.score if sub else None,
        }

    feedback_result = await db.execute(
        select(CourseFeedback).where(CourseFeedback.course_id == course_id, CourseFeedback.employee_id == employee.id)
    )
    has_feedback = feedback_result.scalar_one_or_none() is not None

    return {
        "id": str(course.id),
        "title": course.title,
        "description": course.description,
        "technology": course.technology,
        "trainer_name": trainer.name if trainer else "Unknown",
        "enrollment_status": enrollment.status,
        "modules": modules_data,
        "assessment": assessment_info,
        "has_feedback": has_feedback,
    }


# --- Assessments ---

@router.get("/assessments")
async def list_assessments(employee: User = Depends(require_employee), db: AsyncSession = Depends(get_db)):
    from app.models.course import Course
    enrollments_result = await db.execute(select(Enrollment).where(Enrollment.employee_id == employee.id))
    course_ids = [e.course_id for e in enrollments_result.scalars()]

    assessments = []
    for cid in course_ids:
        result = await db.execute(select(Assessment).where(Assessment.course_id == cid))
        for a in result.scalars():
            sub_result = await db.execute(
                select(Submission).where(Submission.assessment_id == a.id, Submission.employee_id == employee.id)
            )
            sub = sub_result.scalar_one_or_none()
            assessments.append({
                "assessment_id": str(a.id),
                "title": a.title,
                "time_limit_min": a.time_limit_min,
                "due_date": str(a.due_date) if a.due_date else None,
                "submission_status": sub.status if sub else SubmissionStatus.pending,
                "score": sub.score if sub else None,
            })
    return assessments


@router.get("/assessments/{assessment_id}/questions")
async def get_questions(
    assessment_id: uuid.UUID,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Question).where(Question.assessment_id == assessment_id).order_by(Question.order)
    )
    questions = result.scalars().all()
    # Return options only — never return answer_key to employee
    return [
        {"id": str(q.id), "prompt": q.prompt, "options": q.options, "difficulty": q.difficulty}
        for q in questions
    ]


class SubmitAnswersRequest(BaseModel):
    answers: dict  # {question_id: "a"|"b"|"c"|"d"}


@router.post("/assessments/{assessment_id}/submit")
async def submit_assessment(
    assessment_id: uuid.UUID,
    body: SubmitAnswersRequest,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    existing = await db.execute(
        select(Submission).where(Submission.assessment_id == assessment_id, Submission.employee_id == employee.id)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Already submitted")

    questions_result = await db.execute(select(Question).where(Question.assessment_id == assessment_id))
    questions = {str(q.id): q.answer_key for q in questions_result.scalars()}

    correct = sum(1 for qid, ans in body.answers.items() if questions.get(qid) == ans)
    score = int((correct / len(questions)) * 100) if questions else 0

    submission = Submission(
        assessment_id=assessment_id,
        employee_id=employee.id,
        answers=body.answers,
        status=SubmissionStatus.submitted,
        score=score,
        submitted_at=datetime.now(timezone.utc),
    )
    db.add(submission)
    await db.commit()
    return {"score": score, "total_questions": len(questions), "correct": correct}


# --- Notes ---

@router.post("/notes")
async def upload_note(
    file: UploadFile = File(...),
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    from app.services.storage import store_file
    file_bytes = await file.read()
    key = f"notes/uploads/{employee.id}/{file.filename}"
    store_file(file_bytes, key, file.content_type or "application/octet-stream")

    note = Note(employee_id=employee.id, source_file_url=key, status="processing")
    db.add(note)
    await db.commit()
    await db.refresh(note)

    run_notes_enhancement.delay(str(note.id), key, file.content_type or "")
    return {"note_id": str(note.id), "status": "processing"}


@router.get("/notes")
async def list_notes(
    technology: str | None = None,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    from app.services.storage import get_presigned_url
    query = select(Note).where(Note.employee_id == employee.id)
    if technology:
        query = query.where(Note.technology == technology)
    result = await db.execute(query.order_by(Note.created_at.desc()))
    out = []
    for n in result.scalars():
        out.append({
            "id": str(n.id),
            "filename": n.source_file_url.split("/")[-1] if n.source_file_url else None,
            "technology": n.technology,
            "folder": n.folder,
            "source_url": get_presigned_url(n.source_file_url) if n.source_file_url else None,
            "generated_doc_url": get_presigned_url(n.generated_doc_url) if n.generated_doc_url else None,
            "status": n.status,
            "created_at": str(n.created_at),
        })
    return out


# --- Feedback ---

class CourseFeedbackRequest(BaseModel):
    ratings: dict  # {"overall": 4, "content": 5, "trainer": 4}
    comments: str | None = None


@router.post("/courses/{course_id}/feedback")
async def submit_course_feedback(
    course_id: uuid.UUID,
    body: CourseFeedbackRequest,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    # Allow any enrolled employee to submit feedback
    enrollment_result = await db.execute(
        select(Enrollment).where(
            Enrollment.course_id == course_id,
            Enrollment.employee_id == employee.id,
        )
    )
    if not enrollment_result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    existing = await db.execute(
        select(CourseFeedback).where(CourseFeedback.course_id == course_id, CourseFeedback.employee_id == employee.id)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Feedback already submitted")

    db.add(CourseFeedback(course_id=course_id, employee_id=employee.id, ratings=body.ratings, comments=body.comments))
    await db.commit()

    # Trigger AI synthesis once we have at least 2 feedback entries for this course
    from app.workers.tasks.ai_tasks import run_feedback_synthesis
    count_result = await db.execute(
        select(CourseFeedback).where(CourseFeedback.course_id == course_id)
    )
    if len(count_result.scalars().all()) >= 2:
        run_feedback_synthesis.delay(str(course_id))

    return {"status": "submitted"}


@router.get("/feedback")
async def get_trainer_feedback(employee: User = Depends(require_employee), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TrainerFeedback).where(TrainerFeedback.employee_id == employee.id))
    return [
        {"course_id": str(f.course_id), "body": f.body, "created_at": str(f.created_at)}
        for f in result.scalars()
    ]


# --- Notifications ---

@router.get("/notifications")
async def get_notifications(employee: User = Depends(require_employee), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Notification).where(Notification.user_id == employee.id).order_by(Notification.created_at.desc()).limit(20)
    )
    return [{"id": str(n.id), "type": n.type, "payload": n.payload, "read": n.read} for n in result.scalars()]


@router.patch("/notifications/{notification_id}/read")
async def mark_read(notification_id: uuid.UUID, employee: User = Depends(require_employee), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Notification).where(Notification.id == notification_id, Notification.user_id == employee.id))
    notif = result.scalar_one_or_none()
    if notif:
        notif.read = True
        await db.commit()
    return {"status": "ok"}
