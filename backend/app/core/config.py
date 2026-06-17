from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database
    DATABASE_URL: str

    # JWT
    SECRET_KEY: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # DeepSeek
    DEEPSEEK_API_KEY: str
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com"

    # Storage (MinIO / S3-compatible)
    STORAGE_ENDPOINT: str | None = None  # None = real AWS S3
    STORAGE_PUBLIC_URL: str | None = None  # Browser-accessible URL (differs from STORAGE_ENDPOINT in Docker)
    STORAGE_BUCKET: str = "bilvantis-notes"
    AWS_ACCESS_KEY_ID: str
    AWS_SECRET_ACCESS_KEY: str

    # Redis / Celery
    REDIS_URL: str = "redis://localhost:6379/0"

    # Email
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str
    SMTP_PASSWORD: str
    EMAIL_FROM: str

    # Admin seed
    ADMIN_EMAIL: str = "admin@bilvantis.io"
    ADMIN_NAME: str = "Admin"


settings = Settings()
