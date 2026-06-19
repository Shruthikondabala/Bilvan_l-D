import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_trainer
from app.models.assessment import Assessment, Question
from app.models.attendance import Attendance, AttendanceStatus
from app.models.course import Course, CourseStatus, Module, Session
from app.models.enrollment import Enrollment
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
    courses = result.scalars().all()
    out = []
    for c in courses:
        comments_result = await db.execute(
            select(ReviewComment).where(ReviewComment.course_id == c.id)
        )
        has_comments = len(comments_result.scalars().all()) > 0
        out.append({
            "id": str(c.id),
            "title": c.title,
            "status": c.status,
            "technology": c.technology,
            "has_review_comments": has_comments,
        })
    return out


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

    try:
        curriculum_summary = f"{course.title}: {course.description}"
        run_review_assistant.delay(str(course_id), curriculum_summary, "No assessments yet")
    except Exception:
        pass  # background task is best-effort; never block the response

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


@router.get("/assessments/{assessment_id}/questions")
async def get_assessment_questions(
    assessment_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """Return all questions (with answer keys) for trainer preview."""
    assessment_result = await db.execute(select(Assessment).where(Assessment.id == assessment_id))
    assessment = assessment_result.scalar_one_or_none()
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")

    # Verify ownership via course
    course_result = await db.execute(
        select(Course).where(Course.id == assessment.course_id, Course.trainer_id == trainer.id)
    )
    if not course_result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not authorized")

    q_result = await db.execute(
        select(Question).where(Question.assessment_id == assessment_id).order_by(Question.order)
    )
    questions = q_result.scalars().all()
    return {
        "assessment": {
            "id": str(assessment.id),
            "title": assessment.title,
            "time_limit_min": assessment.time_limit_min,
            "available_until": assessment.available_until.isoformat() if assessment.available_until else None,
            "status": assessment.status,
        },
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


# --- Marks (per-employee assessment scores) ---

@router.get("/courses/{course_id}/marks")
async def get_course_marks(
    course_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """Return all enrolled employees with their scores per assessment and running average."""
    course_result = await db.execute(
        select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id)
    )
    course = course_result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    from app.models.assessment import Submission

    # All assessments for this course
    assessments_result = await db.execute(
        select(Assessment).where(Assessment.course_id == course_id).order_by(Assessment.id)
    )
    assessments = assessments_result.scalars().all()
    assessment_ids = [a.id for a in assessments]

    # All enrolled employees
    enrolled_result = await db.execute(select(Enrollment).where(Enrollment.course_id == course_id))
    enrolled_ids = [e.employee_id for e in enrolled_result.scalars()]

    emp_result = await db.execute(select(User).where(User.id.in_(enrolled_ids)))
    employees = {e.id: e for e in emp_result.scalars()}

    # All submissions for those assessments
    submissions_lookup: dict[tuple, int | None] = {}
    if assessment_ids:
        subs_result = await db.execute(
            select(Submission).where(
                Submission.assessment_id.in_(assessment_ids),
                Submission.employee_id.in_(enrolled_ids),
            )
        )
        for s in subs_result.scalars():
            submissions_lookup[(s.employee_id, s.assessment_id)] = s.score

    employees_data = []
    for emp_id in enrolled_ids:
        emp = employees.get(emp_id)
        if not emp:
            continue
        scores: dict[str, int | None] = {}
        total = 0
        count = 0
        for a in assessments:
            sc = submissions_lookup.get((emp_id, a.id))
            scores[str(a.id)] = sc
            if sc is not None:
                total += sc
                count += 1
        average = round(total / count, 1) if count > 0 else None
        employees_data.append({
            "id": str(emp.id),
            "name": emp.name,
            "email": emp.email,
            "scores": scores,
            "average": average,
            "submitted_count": count,
        })

    # Sort by average descending (None at bottom)
    employees_data.sort(key=lambda e: e["average"] if e["average"] is not None else -1, reverse=True)

    return {
        "course": {"id": str(course.id), "title": course.title, "technology": course.technology},
        "assessments": [{"id": str(a.id), "title": a.title} for a in assessments],
        "employees": employees_data,
    }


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


# --- Attendance ---

@router.get("/attendance")
async def get_trainer_attendance(trainer: User = Depends(require_trainer), db: AsyncSession = Depends(get_db)):
    """All courses with per-session attendance summaries for the trainer."""
    courses_result = await db.execute(select(Course).where(Course.trainer_id == trainer.id))
    courses = courses_result.scalars().all()

    output = []
    for course in courses:
        enrolled_result = await db.execute(select(Enrollment).where(Enrollment.course_id == course.id))
        enrolled_ids = [e.employee_id for e in enrolled_result.scalars()]
        enrolled_count = len(enrolled_ids)

        modules_result = await db.execute(select(Module).where(Module.course_id == course.id).order_by(Module.order))
        modules = modules_result.scalars().all()

        modules_data = []
        for m in modules:
            sessions_result = await db.execute(
                select(Session).where(Session.module_id == m.id).order_by(Session.order)
            )
            sessions_data = []
            for s in sessions_result.scalars():
                if s.qr_token is not None:
                    present_result = await db.execute(
                        select(Attendance).where(
                            Attendance.session_id == s.id,
                            Attendance.status == AttendanceStatus.present,
                        )
                    )
                    present_count = len(present_result.scalars().all())
                    absent_count = max(0, enrolled_count - present_count)
                else:
                    present_count = 0
                    absent_count = 0
                sessions_data.append({
                    "id": str(s.id),
                    "title": s.title,
                    "order": s.order,
                    "is_active": s.is_active,
                    "qr_token": s.qr_token,
                    "google_form_url": s.google_form_url,
                    "present_count": present_count,
                    "absent_count": absent_count,
                    "enrolled_count": enrolled_count,
                })
            modules_data.append({"id": str(m.id), "title": m.title, "order": m.order, "sessions": sessions_data})

        output.append({
            "id": str(course.id),
            "title": course.title,
            "technology": course.technology,
            "status": course.status,
            "modules": modules_data,
        })

    return output


class StartSessionRequest(BaseModel):
    google_form_url: str | None = None


@router.post("/sessions/{session_id}/start")
async def start_session(
    session_id: uuid.UUID,
    body: StartSessionRequest,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """Start a session: generate QR token and mark it live."""
    session_result = await db.execute(select(Session).where(Session.id == session_id))
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    module_result = await db.execute(select(Module).where(Module.id == session.module_id))
    module = module_result.scalar_one_or_none()

    course_result = await db.execute(
        select(Course).where(Course.id == module.course_id, Course.trainer_id == trainer.id)
    )
    course = course_result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=403, detail="Not authorized")

    # Build the ordered list of all sessions in this course
    all_modules_result = await db.execute(
        select(Module).where(Module.course_id == course.id).order_by(Module.order)
    )
    all_sessions_ordered: list[Session] = []
    for mod in all_modules_result.scalars().all():
        sess_result = await db.execute(
            select(Session).where(Session.module_id == mod.id).order_by(Session.order)
        )
        all_sessions_ordered.extend(sess_result.scalars().all())

    # Reject if another session in this course is currently active
    if any(s.is_active for s in all_sessions_ordered if s.id != session_id):
        raise HTTPException(
            status_code=400,
            detail="Another session is currently active. End it before starting a new one.",
        )

    # Reject if any previous session has not been completed yet
    for prev in all_sessions_ordered:
        if prev.id == session_id:
            break
        if not prev.qr_token or prev.is_active:
            raise HTTPException(
                status_code=400,
                detail="Complete all previous sessions before starting this one.",
            )

    if not session.qr_token:
        session.qr_token = secrets.token_urlsafe(32)
    session.is_active = True
    if body.google_form_url:
        session.google_form_url = body.google_form_url

    await db.commit()
    return {"qr_token": session.qr_token, "session_id": str(session_id)}


@router.post("/sessions/{session_id}/end")
async def end_session(
    session_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """End session and mark all enrolled employees who haven't scanned as absent."""
    session_result = await db.execute(select(Session).where(Session.id == session_id))
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    module_result = await db.execute(select(Module).where(Module.id == session.module_id))
    module = module_result.scalar_one_or_none()

    course_result = await db.execute(
        select(Course).where(Course.id == module.course_id, Course.trainer_id == trainer.id)
    )
    course = course_result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=403, detail="Not authorized")

    enrolled_result = await db.execute(select(Enrollment).where(Enrollment.course_id == course.id))
    enrolled_ids = {e.employee_id for e in enrolled_result.scalars()}

    existing_result = await db.execute(select(Attendance).where(Attendance.session_id == session_id))
    already_marked_ids = {a.employee_id for a in existing_result.scalars()}

    absent_count = 0
    for emp_id in enrolled_ids:
        if emp_id not in already_marked_ids:
            db.add(Attendance(session_id=session_id, employee_id=emp_id, status=AttendanceStatus.absent))
            absent_count += 1

    session.is_active = False
    await db.commit()
    return {"marked_absent": absent_count}


@router.get("/sessions/{session_id}/attendance")
async def get_session_attendance(
    session_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """Detailed present/absent lists for a session."""
    session_result = await db.execute(select(Session).where(Session.id == session_id))
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    module_result = await db.execute(select(Module).where(Module.id == session.module_id))
    module = module_result.scalar_one_or_none()

    course_result = await db.execute(
        select(Course).where(Course.id == module.course_id, Course.trainer_id == trainer.id)
    )
    course = course_result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=403, detail="Not authorized")

    enrolled_result = await db.execute(select(Enrollment).where(Enrollment.course_id == course.id))
    enrolled_ids = [e.employee_id for e in enrolled_result.scalars()]

    employees: dict = {}
    if enrolled_ids:
        emp_result = await db.execute(select(User).where(User.id.in_(enrolled_ids)))
        employees = {e.id: e for e in emp_result.scalars()}

    present_result = await db.execute(
        select(Attendance).where(
            Attendance.session_id == session_id,
            Attendance.status == AttendanceStatus.present,
        )
    )
    present_ids = {a.employee_id for a in present_result.scalars()}

    present, absent = [], []
    for emp_id in enrolled_ids:
        emp = employees.get(emp_id)
        if not emp:
            continue
        row = {"id": str(emp.id), "name": emp.name, "email": emp.email}
        (present if emp_id in present_ids else absent).append(row)

    return {
        "session": {"id": str(session.id), "title": session.title, "is_active": session.is_active},
        "present": present,
        "absent": absent,
    }


# --- Transcript upload → AI assessment generation ---

def _parse_vtt(content: str) -> str:
    """Extract plain spoken text from a WebVTT file."""
    lines = []
    for line in content.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("WEBVTT") or "-->" in line or line.startswith(("NOTE", "REGION", "STYLE")):
            continue
        if line.isdigit():
            continue
        lines.append(re.sub(r"<[^>]+>", "", line))
    return " ".join(lines)


@router.post("/sessions/{session_id}/transcript")
async def upload_transcript(
    session_id: uuid.UUID,
    file: UploadFile = File(...),
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """Upload a .vtt or .docx transcript — AI generates MCQs and creates a session assessment."""
    session_result = await db.execute(select(Session).where(Session.id == session_id))
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    module_result = await db.execute(select(Module).where(Module.id == session.module_id))
    module = module_result.scalar_one_or_none()

    course_result = await db.execute(
        select(Course).where(Course.id == module.course_id, Course.trainer_id == trainer.id)
    )
    if not course_result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not authorized")

    file_bytes = await file.read()
    filename = (file.filename or "").lower()

    if filename.endswith(".vtt"):
        transcript_text = _parse_vtt(file_bytes.decode("utf-8", errors="replace"))
    elif filename.endswith(".docx"):
        import io
        from docx import Document
        doc = Document(io.BytesIO(file_bytes))
        transcript_text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    else:
        transcript_text = file_bytes.decode("utf-8", errors="replace")

    if not transcript_text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from file")

    from app.ai.agents.session_assessment import generate_from_transcript
    result = await generate_from_transcript(transcript_text)
    questions = result.get("questions", [])

    if not questions:
        raise HTTPException(status_code=422, detail="AI could not generate questions from this transcript")

    num_questions = len(questions)
    now = datetime.now(timezone.utc)

    # Replace any existing assessment for this session
    existing_result = await db.execute(select(Assessment).where(Assessment.session_id == session_id))
    existing = existing_result.scalar_one_or_none()
    if existing:
        old_q = await db.execute(select(Question).where(Question.assessment_id == existing.id))
        for q in old_q.scalars():
            await db.delete(q)
        await db.delete(existing)
        await db.flush()

    assessment = Assessment(
        course_id=module.course_id,
        session_id=session_id,
        title=f"Assessment: {session.title}",
        time_limit_min=num_questions * 2,
        available_until=now + timedelta(hours=24),
        status="active",
    )
    db.add(assessment)
    await db.flush()

    for i, q in enumerate(questions):
        db.add(Question(
            assessment_id=assessment.id,
            prompt=q["prompt"],
            options=q["options"],
            answer_key=q["answer_key"],
            difficulty=q.get("difficulty"),
            outcome_ref=q.get("outcome_ref"),
            order=i,
        ))

    await db.commit()
    return {
        "assessment_id": str(assessment.id),
        "question_count": num_questions,
        "time_limit_min": assessment.time_limit_min,
        "available_until": assessment.available_until.isoformat(),
    }


# --- Course Notes ---

@router.post("/courses/{course_id}/notes")
async def upload_course_note(
    course_id: uuid.UUID,
    file: UploadFile = File(...),
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Course not found")

    from app.models.course_note import CourseNote
    from app.services.storage import store_file

    file_bytes = await file.read()
    filename = file.filename or "note"
    key = f"course_notes/{course_id}/{uuid.uuid4()}_{filename}"
    store_file(file_bytes, key, file.content_type or "application/octet-stream")

    note = CourseNote(
        course_id=course_id,
        trainer_id=trainer.id,
        title=filename,
        file_key=key,
        original_filename=filename,
    )
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return {"id": str(note.id), "title": note.title, "uploaded_at": note.uploaded_at.isoformat()}


@router.get("/courses/{course_id}/notes")
async def list_course_notes(
    course_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Course not found")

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


@router.delete("/courses/{course_id}/notes/{note_id}")
async def delete_course_note(
    course_id: uuid.UUID,
    note_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    from app.models.course_note import CourseNote

    result = await db.execute(
        select(CourseNote).where(
            CourseNote.id == note_id,
            CourseNote.course_id == course_id,
            CourseNote.trainer_id == trainer.id,
        )
    )
    note = result.scalar_one_or_none()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    await db.delete(note)
    await db.commit()
    return {"status": "deleted"}


@router.get("/courses/{course_id}/session-assessments")
async def get_session_assessments(
    course_id: uuid.UUID,
    trainer: User = Depends(require_trainer),
    db: AsyncSession = Depends(get_db),
):
    """All sessions for a course with their assessment status."""
    course_result = await db.execute(
        select(Course).where(Course.id == course_id, Course.trainer_id == trainer.id)
    )
    course = course_result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    modules_result = await db.execute(
        select(Module).where(Module.course_id == course_id).order_by(Module.order)
    )

    now = datetime.now(timezone.utc)
    modules_data = []
    for m in modules_result.scalars():
        sessions_result = await db.execute(
            select(Session).where(Session.module_id == m.id).order_by(Session.order)
        )
        sessions_data = []
        for s in sessions_result.scalars():
            assessment_result = await db.execute(
                select(Assessment).where(Assessment.session_id == s.id)
            )
            assessment = assessment_result.scalar_one_or_none()

            assessment_data = None
            if assessment:
                q_result = await db.execute(
                    select(Question).where(Question.assessment_id == assessment.id)
                )
                q_count = len(q_result.scalars().all())
                is_available = assessment.available_until is None or assessment.available_until > now
                assessment_data = {
                    "id": str(assessment.id),
                    "title": assessment.title,
                    "question_count": q_count,
                    "time_limit_min": assessment.time_limit_min,
                    "available_until": assessment.available_until.isoformat() if assessment.available_until else None,
                    "is_available": is_available,
                    "status": assessment.status,
                }

            sessions_data.append({
                "id": str(s.id),
                "title": s.title,
                "order": s.order,
                "scheduled_at": s.scheduled_at.isoformat() if s.scheduled_at else None,
                "is_active": s.is_active,
                "assessment": assessment_data,
            })

        modules_data.append({
            "id": str(m.id),
            "title": m.title,
            "order": m.order,
            "sessions": sessions_data,
        })

    return {
        "course": {
            "id": str(course.id),
            "title": course.title,
            "technology": course.technology,
            "status": course.status,
        },
        "modules": modules_data,
    }
