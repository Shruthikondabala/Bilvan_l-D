import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_admin
from app.models.course import Course, CourseStatus
from app.models.group import Group, GroupMembership
from app.models.review import Invitation, ReviewComment
from app.models.user import User, UserRole
from app.workers.tasks.email_tasks import send_invitation_email

router = APIRouter(prefix="/admin", tags=["admin"])


# --- Trainer management ---

class CreateTrainerRequest(BaseModel):
    name: str
    email: EmailStr


@router.post("/trainers")
async def create_trainer(
    body: CreateTrainerRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.email == body.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")
    trainer = User(name=body.name, email=body.email, role=UserRole.trainer, created_by=admin.id)
    db.add(trainer)
    await db.commit()
    await db.refresh(trainer)
    return {"id": str(trainer.id), "name": trainer.name, "email": trainer.email}


@router.get("/trainers")
async def list_trainers(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.role == UserRole.trainer))
    return [{"id": str(u.id), "name": u.name, "email": u.email, "status": u.status} for u in result.scalars()]


@router.patch("/trainers/{trainer_id}/deactivate")
async def deactivate_trainer(trainer_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.id == trainer_id, User.role == UserRole.trainer))
    trainer = result.scalar_one_or_none()
    if not trainer:
        raise HTTPException(status_code=404, detail="Trainer not found")
    trainer.status = "inactive"
    await db.commit()
    return {"status": "deactivated"}


@router.patch("/trainers/{trainer_id}/reactivate")
async def reactivate_trainer(trainer_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.id == trainer_id, User.role == UserRole.trainer))
    trainer = result.scalar_one_or_none()
    if not trainer:
        raise HTTPException(status_code=404, detail="Trainer not found")
    trainer.status = "active"
    await db.commit()
    return {"status": "active"}


# --- Groups ---

class CreateGroupRequest(BaseModel):
    name: str
    description: str | None = None


@router.post("/groups")
async def create_group(body: CreateGroupRequest, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    group = Group(name=body.name, description=body.description, created_by=admin.id)
    db.add(group)
    await db.commit()
    await db.refresh(group)
    return {"id": str(group.id), "name": group.name}


@router.post("/groups/{group_id}/members/{employee_id}")
async def add_member(group_id: uuid.UUID, employee_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    db.add(GroupMembership(group_id=group_id, employee_id=employee_id))
    await db.commit()
    return {"status": "added"}


@router.get("/groups/{group_id}/members")
async def list_group_members(group_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(GroupMembership).where(GroupMembership.group_id == group_id))
    memberships = result.scalars().all()
    out = []
    for m in memberships:
        emp_result = await db.execute(select(User).where(User.id == m.employee_id))
        emp = emp_result.scalar_one_or_none()
        if emp:
            out.append({"id": str(emp.id), "name": emp.name, "email": emp.email})
    return out


@router.delete("/groups/{group_id}/members/{employee_id}")
async def remove_member(group_id: uuid.UUID, employee_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(GroupMembership).where(GroupMembership.group_id == group_id, GroupMembership.employee_id == employee_id)
    )
    membership = result.scalar_one_or_none()
    if membership:
        await db.delete(membership)
        await db.commit()
    return {"status": "removed"}


@router.get("/employees")
async def list_employees(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.role == UserRole.employee, User.status == "active"))
    return [{"id": str(u.id), "name": u.name, "email": u.email} for u in result.scalars()]


# --- Feedback summaries (admin view) ---

@router.get("/feedback")
async def list_feedback_summaries(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    from app.models.feedback import AIFeedbackSummary
    result = await db.execute(select(AIFeedbackSummary))
    summaries = result.scalars().all()
    out = []
    for s in summaries:
        course_result = await db.execute(select(Course).where(Course.id == s.course_id))
        course = course_result.scalar_one_or_none()
        out.append({
            "course_id": str(s.course_id),
            "course_title": course.title if course else "Unknown",
            "sentiment": s.sentiment,
            "themes": s.themes,
            "strengths": s.strengths,
            "improvements": s.improvements,
            "generated_at": str(s.generated_at),
        })
    return out


# --- Course listing ---

@router.get("/courses")
async def list_courses(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Course).order_by(Course.created_at.desc()))
    courses = result.scalars().all()
    out = []
    for c in courses:
        trainer_result = await db.execute(select(User).where(User.id == c.trainer_id))
        trainer = trainer_result.scalar_one_or_none()
        out.append({
            "id": str(c.id), "title": c.title, "technology": c.technology,
            "status": c.status, "trainer_name": trainer.name if trainer else "Unknown",
        })
    return out


# --- Course detail (admin) ---

@router.get("/courses/{course_id}")
async def get_course(course_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    from app.models.course import Module, Session
    result = await db.execute(select(Course).where(Course.id == course_id))
    course = result.scalar_one_or_none()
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

    comments_result = await db.execute(
        select(ReviewComment).where(ReviewComment.course_id == course_id).order_by(ReviewComment.created_at.desc())
    )
    comments = [{"id": str(c.id), "body": c.body, "created_at": str(c.created_at)} for c in comments_result.scalars()]

    return {
        "id": str(course.id), "title": course.title, "description": course.description,
        "technology": course.technology, "status": course.status,
        "trainer_name": trainer.name if trainer else "Unknown",
        "trainer_email": trainer.email if trainer else "",
        "modules": modules_data,
        "review_comments": comments,
    }


# --- Groups list ---

@router.get("/groups")
async def list_groups(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Group))
    groups = result.scalars().all()
    out = []
    for g in groups:
        count_result = await db.execute(select(GroupMembership).where(GroupMembership.group_id == g.id))
        count = len(count_result.scalars().all())
        out.append({"id": str(g.id), "name": g.name, "description": g.description, "member_count": count})
    return out


# --- Course review ---

class ReviewAction(BaseModel):
    action: str  # "approve" | "request_changes"
    comment: str | None = None


@router.post("/courses/{course_id}/review")
async def review_course(
    course_id: uuid.UUID,
    body: ReviewAction,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Course).where(Course.id == course_id))
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    if course.status != CourseStatus.in_review:
        raise HTTPException(status_code=400, detail="Course is not in review")

    if body.action == "approve":
        course.status = CourseStatus.approved
    elif body.action == "request_changes":
        course.status = CourseStatus.draft
        if body.comment:
            db.add(ReviewComment(course_id=course_id, admin_id=admin.id, body=body.comment))
    else:
        raise HTTPException(status_code=400, detail="action must be 'approve' or 'request_changes'")

    await db.commit()
    return {"status": course.status}


class AssignGroupRequest(BaseModel):
    group_id: uuid.UUID


@router.post("/courses/{course_id}/assign")
async def assign_course_to_group(
    course_id: uuid.UUID,
    body: AssignGroupRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    from app.models.enrollment import Enrollment, EnrollmentStatus

    result = await db.execute(select(Course).where(Course.id == course_id))
    course = result.scalar_one_or_none()
    if not course or course.status != CourseStatus.approved:
        raise HTTPException(status_code=400, detail="Course not found or not approved")

    members_result = await db.execute(
        select(GroupMembership).where(GroupMembership.group_id == body.group_id)
    )
    members = members_result.scalars().all()

    trainer_result = await db.execute(select(User).where(User.id == course.trainer_id))
    trainer = trainer_result.scalar_one_or_none()

    sent = 0
    for m in members:
        emp_result = await db.execute(select(User).where(User.id == m.employee_id))
        employee = emp_result.scalar_one_or_none()
        if employee:
            # Check if already enrolled
            existing_enrollment = await db.execute(
                select(Enrollment).where(
                    Enrollment.course_id == course_id,
                    Enrollment.employee_id == employee.id,
                )
            )
            if not existing_enrollment.scalar_one_or_none():
                db.add(Enrollment(
                    course_id=course_id,
                    employee_id=employee.id,
                    status=EnrollmentStatus.registered,
                    assigned_via="invite",
                ))
            db.add(Invitation(course_id=course_id, employee_id=employee.id))
            send_invitation_email.delay(
                employee.email, employee.name, course.title,
                trainer.name if trainer else "Trainer",
            )
            sent += 1

    course.status = CourseStatus.published
    await db.commit()
    return {"status": "published", "invitations_sent": sent}
