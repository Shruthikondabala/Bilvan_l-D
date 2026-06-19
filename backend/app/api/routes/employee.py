import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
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


# --- Course Notes (trainer-uploaded, visible to enrolled employees) ---

@router.get("/courses/{course_id}/notes")
async def get_course_notes(
    course_id: uuid.UUID,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    enrollment_result = await db.execute(
        select(Enrollment).where(Enrollment.course_id == course_id, Enrollment.employee_id == employee.id)
    )
    if not enrollment_result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    from app.models.course_note import CourseNote
    from app.services.storage import get_presigned_url

    notes_result = await db.execute(
        select(CourseNote).where(CourseNote.course_id == course_id).order_by(CourseNote.uploaded_at.desc())
    )
    return [
        {
            "id": str(n.id),
            "title": n.title,
            "original_filename": n.original_filename,
            "url": get_presigned_url(n.file_key),
            "uploaded_at": n.uploaded_at.isoformat(),
        }
        for n in notes_result.scalars()
    ]


# --- Assessments ---

@router.get("/assessments")
async def list_assessments(employee: User = Depends(require_employee), db: AsyncSession = Depends(get_db)):
    from app.models.course import Course
    enrollments_result = await db.execute(select(Enrollment).where(Enrollment.employee_id == employee.id))
    course_ids = [e.course_id for e in enrollments_result.scalars()]

    now = datetime.now(timezone.utc)
    assessments = []
    for cid in course_ids:
        result = await db.execute(select(Assessment).where(Assessment.course_id == cid))
        for a in result.scalars():
            # Skip session-based assessments that have expired
            if a.available_until and a.available_until < now:
                continue
            sub_result = await db.execute(
                select(Submission).where(Submission.assessment_id == a.id, Submission.employee_id == employee.id)
            )
            sub = sub_result.scalar_one_or_none()
            assessments.append({
                "assessment_id": str(a.id),
                "title": a.title,
                "time_limit_min": a.time_limit_min,
                "due_date": str(a.due_date) if a.due_date else None,
                "available_until": a.available_until.isoformat() if a.available_until else None,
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


@router.get("/assessments/{assessment_id}/result")
async def get_assessment_result(
    assessment_id: uuid.UUID,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    """Return submitted answers + correct answers for post-submission review."""
    sub_result = await db.execute(
        select(Submission).where(
            Submission.assessment_id == assessment_id,
            Submission.employee_id == employee.id,
        )
    )
    sub = sub_result.scalar_one_or_none()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")

    q_result = await db.execute(
        select(Question).where(Question.assessment_id == assessment_id).order_by(Question.order)
    )
    questions = q_result.scalars().all()
    total = len(questions)
    correct = sum(
        1 for q in questions if sub.answers.get(str(q.id)) == q.answer_key
    )
    return {
        "score": sub.score,
        "correct": correct,
        "total_questions": total,
        "submitted_answers": sub.answers,
        "questions": [
            {
                "id": str(q.id),
                "order": q.order,
                "prompt": q.prompt,
                "options": q.options,
                "answer_key": q.answer_key,
                "difficulty": q.difficulty,
                "outcome_ref": q.outcome_ref,
            }
            for q in questions
        ],
    }


# --- Progress chart + AI comment ---

@router.get("/progress")
async def get_progress(
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    """Return all submitted assessment scores (oldest first) + AI trend comment."""
    subs_result = await db.execute(
        select(Submission).where(
            Submission.employee_id == employee.id,
            Submission.status == SubmissionStatus.submitted,
        ).order_by(Submission.submitted_at)
    )
    subs = subs_result.scalars().all()

    scores = []
    for s in subs:
        a_result = await db.execute(select(Assessment).where(Assessment.id == s.assessment_id))
        a = a_result.scalar_one_or_none()
        if a and s.score is not None:
            scores.append({
                "assessment_id": str(s.assessment_id),
                "title": a.title,
                "score": s.score,
                "submitted_at": s.submitted_at.isoformat() if s.submitted_at else None,
            })

    if not scores:
        return {"scores": [], "ai_comment": None}

    from app.ai.provider import chat
    scores_text = "\n".join(f"- {d['title']}: {d['score']}%" for d in scores)
    try:
        ai_comment = await chat([
            {"role": "system", "content": (
                "You are a learning coach. Given the student's assessment results in chronological order, "
                "write exactly 2–3 sentences of specific, encouraging feedback about their progress trend. "
                "Mention if scores are improving or declining and give one actionable tip."
            )},
            {"role": "user", "content": f"Results (oldest to newest):\n{scores_text}"},
        ])
    except Exception:
        ai_comment = None

    return {"scores": scores, "ai_comment": ai_comment}


# --- Notes ---


class SummarizeNoteRequest(BaseModel):
    content: str


@router.post("/notes/summarize")
async def summarize_note_text(
    body: SummarizeNoteRequest,
    employee: User = Depends(require_employee),
):
    """Synchronously summarize typed note text with AI — no file storage."""
    if not body.content.strip():
        raise HTTPException(status_code=400, detail="Content cannot be empty")

    from app.ai.provider import chat
    summary = await chat([
        {"role": "system", "content": (
            "You are a study assistant. Summarize the following notes into clear, "
            "well-structured bullet points covering all key concepts and important points. "
            "Organise by topic when multiple topics are present. Keep it concise (under 400 words)."
        )},
        {"role": "user", "content": f"Summarize:\n\n{body.content[:6000]}"},
    ])
    return {"summary": summary}


# --- Notes (typed notepad save) ---

class SaveTextNoteRequest(BaseModel):
    title: str | None = None
    content: str


@router.post("/notes/save")
async def save_text_note(
    body: SaveTextNoteRequest,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    """Save a typed note directly — no AI enhancement, immediately ready."""
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="Content cannot be empty")
    title = (body.title or "My Note").strip()

    from app.services.storage import store_file
    key = f"notes/text/{employee.id}/{title}.txt"
    store_file(content.encode("utf-8"), key, "text/plain")

    note = Note(
        employee_id=employee.id,
        source_file_url=key,
        content_md=content,
        status="ready",
    )
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return {"note_id": str(note.id), "status": "ready"}


# --- Notes (file upload) ---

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
            "content_md": n.content_md,
            "status": n.status,
            "created_at": str(n.created_at),
        })
    return out


@router.get("/notes/{note_id}/download")
async def download_note_pdf(
    note_id: uuid.UUID,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    """Stream the enhanced PDF directly to the browser — no redirect, no CORS."""
    note_result = await db.execute(
        select(Note).where(Note.id == note_id, Note.employee_id == employee.id)
    )
    note = note_result.scalar_one_or_none()
    if not note or note.status != "ready" or not note.generated_doc_url:
        raise HTTPException(status_code=404, detail="Note PDF not available")

    from app.services.storage import get_file_stream
    stream = get_file_stream(note.generated_doc_url)
    raw_name = note.source_file_url.split("/")[-1] if note.source_file_url else "note"
    filename = raw_name.rsplit(".", 1)[0] + ".pdf"

    return StreamingResponse(
        stream,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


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


# --- Attendance ---

@router.get("/attendance")
async def get_my_attendance(
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    """Return the logged-in employee's attendance per course, per session."""
    from app.models.attendance import Attendance, AttendanceStatus
    from app.models.course import Course, Module, Session

    enrollments_result = await db.execute(
        select(Enrollment).where(Enrollment.employee_id == employee.id)
    )
    enrollments = enrollments_result.scalars().all()

    out = []
    for enrollment in enrollments:
        course_result = await db.execute(select(Course).where(Course.id == enrollment.course_id))
        course = course_result.scalar_one_or_none()
        if not course:
            continue

        trainer_result = await db.execute(select(User).where(User.id == course.trainer_id))
        trainer = trainer_result.scalar_one_or_none()

        modules_result = await db.execute(
            select(Module).where(Module.course_id == course.id).order_by(Module.order)
        )
        sessions_flat = []
        for module in modules_result.scalars():
            sessions_result = await db.execute(
                select(Session).where(Session.module_id == module.id).order_by(Session.order)
            )
            for s in sessions_result.scalars():
                att_result = await db.execute(
                    select(Attendance).where(
                        Attendance.session_id == s.id,
                        Attendance.employee_id == employee.id,
                    )
                )
                att = att_result.scalar_one_or_none()
                sessions_flat.append({
                    "id": str(s.id),
                    "title": s.title,
                    "order": s.order,
                    "module_title": module.title,
                    "status": att.status if att else None,
                })

        held = [s for s in sessions_flat if s["status"] is not None]
        present_count = sum(1 for s in held if s["status"] == AttendanceStatus.present)
        absent_count = sum(1 for s in held if s["status"] == AttendanceStatus.absent)

        out.append({
            "course_id": str(course.id),
            "course_title": course.title,
            "technology": course.technology,
            "trainer_name": trainer.name if trainer else "Unknown",
            "enrollment_status": enrollment.status,
            "sessions": sessions_flat,
            "present_count": present_count,
            "absent_count": absent_count,
            "total_held": len(held),
        })

    return out


@router.post("/attend/{qr_token}")
async def mark_attendance(
    qr_token: str,
    employee: User = Depends(require_employee),
    db: AsyncSession = Depends(get_db),
):
    """Mark the authenticated employee as present by scanning a session QR code."""
    from app.models.attendance import Attendance, AttendanceStatus
    from app.models.course import Module, Session

    session_result = await db.execute(select(Session).where(Session.qr_token == qr_token))
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Invalid QR code")
    if not session.is_active:
        raise HTTPException(status_code=400, detail="This session is no longer active")

    module_result = await db.execute(select(Module).where(Module.id == session.module_id))
    module = module_result.scalar_one_or_none()

    enrollment_result = await db.execute(
        select(Enrollment).where(
            Enrollment.course_id == module.course_id,
            Enrollment.employee_id == employee.id,
        )
    )
    if not enrollment_result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    existing_result = await db.execute(
        select(Attendance).where(
            Attendance.session_id == session.id,
            Attendance.employee_id == employee.id,
        )
    )
    existing = existing_result.scalar_one_or_none()

    if existing:
        if existing.status == AttendanceStatus.present:
            return {"status": "already_marked", "google_form_url": session.google_form_url}
        existing.status = AttendanceStatus.present
    else:
        db.add(Attendance(session_id=session.id, employee_id=employee.id, status=AttendanceStatus.present))

    await db.commit()
    return {"status": "present", "google_form_url": session.google_form_url}
