import asyncio
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.core.config import settings
from app.workers.celery_app import celery_app


def _send_email(to: str, subject: str, body_html: str) -> None:
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = settings.EMAIL_FROM
    msg["To"] = to
    msg.attach(MIMEText(body_html, "html"))

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.sendmail(settings.EMAIL_FROM, to, msg.as_string())


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def send_invitation_email(self, to_email: str, employee_name: str, course_title: str, trainer_name: str):
    try:
        body = f"""
        <h2>You've been invited to a training</h2>
        <p>Hi {employee_name},</p>
        <p>You have been enrolled in <strong>{course_title}</strong> by {trainer_name}.</p>
        <p>Log in to the Bilvantis L&D portal to view your training schedule.</p>
        """
        _send_email(to_email, f"Training Invitation: {course_title}", body)
    except Exception as exc:
        raise self.retry(exc=exc)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def send_session_reminder_email(self, to_email: str, employee_name: str, session_title: str, scheduled_at: str):
    try:
        body = f"""
        <h2>Upcoming Training Session</h2>
        <p>Hi {employee_name},</p>
        <p>Reminder: <strong>{session_title}</strong> is scheduled for <strong>{scheduled_at}</strong>.</p>
        <p>Log in to the Bilvantis L&D portal for details.</p>
        """
        _send_email(to_email, f"Session Reminder: {session_title}", body)
    except Exception as exc:
        raise self.retry(exc=exc)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def send_mandatory_training_reminder(self, to_email: str, employee_name: str, course_title: str, due_date: str):
    try:
        body = f"""
        <h2>Mandatory Training Reminder</h2>
        <p>Hi {employee_name},</p>
        <p><strong>{course_title}</strong> is a mandatory training due by <strong>{due_date}</strong>.</p>
        <p>Please log in to the Bilvantis L&D portal to register.</p>
        """
        _send_email(to_email, f"Mandatory Training Due: {course_title}", body)
    except Exception as exc:
        raise self.retry(exc=exc)
