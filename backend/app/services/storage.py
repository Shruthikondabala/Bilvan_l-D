import io

import boto3
from botocore.config import Config

from app.core.config import settings

_s3 = boto3.client(
    "s3",
    endpoint_url=settings.STORAGE_ENDPOINT,
    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
    config=Config(signature_version="s3v4"),
)


def ensure_bucket():
    try:
        _s3.head_bucket(Bucket=settings.STORAGE_BUCKET)
    except Exception:
        _s3.create_bucket(Bucket=settings.STORAGE_BUCKET)


def store_file(file_bytes: bytes, key: str, content_type: str = "application/octet-stream") -> str:
    """Upload file to MinIO and return the S3 key (not a URL)."""
    _s3.put_object(
        Bucket=settings.STORAGE_BUCKET,
        Key=key,
        Body=file_bytes,
        ContentType=content_type,
    )
    return key


def get_presigned_url(key: str, expires_in: int = 3600) -> str:
    """Generate a browser-accessible presigned URL for an S3 key."""
    url = _s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.STORAGE_BUCKET, "Key": key},
        ExpiresIn=expires_in,
    )
    # Replace Docker-internal hostname with browser-accessible public URL
    if settings.STORAGE_PUBLIC_URL and settings.STORAGE_ENDPOINT:
        url = url.replace(settings.STORAGE_ENDPOINT, settings.STORAGE_PUBLIC_URL, 1)
    return url


def upload_file(file_bytes: bytes, key: str, content_type: str = "application/octet-stream") -> str:
    """Upload file and return a browser-accessible presigned URL."""
    store_file(file_bytes, key, content_type)
    return get_presigned_url(key)


def get_file_stream(key: str):
    """Return the boto3 streaming body for a given S3 key."""
    obj = _s3.get_object(Bucket=settings.STORAGE_BUCKET, Key=key)
    return obj["Body"]


async def upload_text_as_pdf(markdown_content: str, key: str) -> str:
    """Render markdown content to PDF, upload to MinIO, and return the S3 key."""
    from reportlab.lib.pagesizes import A4
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    from reportlab.lib.styles import getSampleStyleSheet

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4)
    styles = getSampleStyleSheet()
    story = []
    for line in markdown_content.split("\n"):
        if line.startswith("# "):
            story.append(Paragraph(line[2:], styles["Heading1"]))
        elif line.startswith("## "):
            story.append(Paragraph(line[3:], styles["Heading2"]))
        elif line.strip():
            story.append(Paragraph(line, styles["Normal"]))
        story.append(Spacer(1, 4))
    doc.build(story)
    pdf_bytes = buffer.getvalue()
    store_file(pdf_bytes, key, "application/pdf")
    return key
