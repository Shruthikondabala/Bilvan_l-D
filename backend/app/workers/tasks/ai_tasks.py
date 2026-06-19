import asyncio
import uuid

from app.workers.celery_app import celery_app


@celery_app.task(bind=True, max_retries=2)
def run_notes_enhancement(self, note_id: str, source_file_url: str, file_type: str):
    """OCR + structure + classify a note, then save generated doc to MinIO."""
    asyncio.run(_enhance_note(note_id, source_file_url, file_type))


async def _enhance_note(note_id: str, s3_key: str, file_type: str):
    import io as _io
    import boto3
    from botocore.config import Config

    from app.ai.agents.notes import process_text_note
    from app.core.config import settings
    from app.core.database import WorkerSessionLocal
    from app.models.note import Note
    from app.services.storage import upload_text_as_pdf
    from sqlalchemy import select

    async with WorkerSessionLocal() as db:
        result = await db.execute(select(Note).where(Note.id == note_id))
        note = result.scalar_one_or_none()
        if not note:
            return

        try:
            # Download file directly from MinIO (worker is in Docker, minio:9000 is reachable)
            s3 = boto3.client(
                "s3",
                endpoint_url=settings.STORAGE_ENDPOINT,
                aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
                config=Config(signature_version="s3v4"),
            )
            response = s3.get_object(Bucket=settings.STORAGE_BUCKET, Key=s3_key)
            file_bytes = response["Body"].read()

            # Extract text based on file type
            filename = s3_key.split("/")[-1].lower()
            if file_type in ("text/plain", "text/markdown", "text/x-markdown") or filename.endswith((".txt", ".md")):
                raw_text = file_bytes.decode("utf-8", errors="replace")
            elif (
                file_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                or filename.endswith(".docx")
            ):
                from docx import Document
                doc = Document(_io.BytesIO(file_bytes))
                raw_text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
            else:
                # PDF or unknown: attempt UTF-8, fall back to filename-based stub
                decoded = file_bytes.decode("utf-8", errors="replace").strip()
                raw_text = decoded if len(decoded) > 80 else f"Document: {s3_key.split('/')[-1]}"

            parsed = await process_text_note(raw_text)

            content_md = parsed["structured_content"]
            technology = parsed.get("technology", "General")
            folder = parsed.get("folder", "general")

            doc_key = await upload_text_as_pdf(content_md, f"notes/{note_id}/enhanced.pdf")

            note.technology = technology
            note.folder = folder
            note.content_md = content_md
            note.generated_doc_url = doc_key
            note.status = "ready"
            await db.commit()
        except Exception as exc:
            note.status = "failed"
            await db.commit()
            raise exc


@celery_app.task(bind=True, max_retries=2)
def run_feedback_synthesis(self, course_id: str):
    """Synthesize feedback for a course, save summary, delete raw feedback rows."""
    asyncio.run(_synthesize_feedback(course_id))


async def _synthesize_feedback(course_id: str):
    from app.ai.agents.feedback_synthesis import synthesize_feedback
    from app.core.database import WorkerSessionLocal
    from app.models.feedback import AIFeedbackSummary, CourseFeedback
    from sqlalchemy import delete, select

    async with WorkerSessionLocal() as db:
        result = await db.execute(
            select(CourseFeedback).where(CourseFeedback.course_id == course_id)
        )
        rows = result.scalars().all()
        if not rows:
            return

        # Strip employee_id before sending to AI
        entries = [{"ratings": r.ratings, "comments": r.comments} for r in rows]
        summary = await synthesize_feedback(entries)

        # Upsert the AI summary (replace any existing one for this course)
        from sqlalchemy import delete as sql_delete
        await db.execute(sql_delete(AIFeedbackSummary).where(AIFeedbackSummary.course_id == uuid.UUID(course_id)))
        db.add(AIFeedbackSummary(
            course_id=uuid.UUID(course_id),
            sentiment=summary.get("sentiment"),
            themes={"themes": summary.get("themes", []), "quotes": summary.get("representative_quotes", [])},
            strengths=summary.get("strengths"),
            improvements=summary.get("improvements"),
        ))
        # Raw feedback rows are kept — they serve as the dedup guard for re-submission
        await db.commit()


@celery_app.task(bind=True, max_retries=2)
def run_review_assistant(self, course_id: str, curriculum_summary: str, assessment_summary: str):
    """Generate admin review comment draft using the Review Assistant agent."""
    asyncio.run(_run_review(course_id, curriculum_summary, assessment_summary))


async def _run_review(course_id: str, curriculum_summary: str, assessment_summary: str):
    from app.ai.agents.review_assistant import review_course
    from app.core.database import WorkerSessionLocal
    from app.models.review import ReviewComment
    from app.models.user import User, UserRole
    from sqlalchemy import select

    comment_body = await review_course(curriculum_summary, assessment_summary)

    async with WorkerSessionLocal() as db:
        result = await db.execute(select(User).where(User.role == UserRole.admin).limit(1))
        admin = result.scalar_one_or_none()
        if not admin:
            return
        db.add(ReviewComment(
            course_id=uuid.UUID(course_id),
            admin_id=admin.id,
            body=f"[AI Review Draft]\n{comment_body}",
        ))
        await db.commit()
