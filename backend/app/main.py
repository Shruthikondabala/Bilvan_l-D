from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from app.api.routes import admin, auth, employee, trainer
from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.models import *  # noqa: F401,F403  — registers all models with Base


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.core.database import Base
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Add columns introduced after initial schema creation (idempotent)
        await conn.execute(text(
            "ALTER TABLE sessions "
            "ADD COLUMN IF NOT EXISTS qr_token VARCHAR(64) UNIQUE, "
            "ADD COLUMN IF NOT EXISTS google_form_url VARCHAR(500), "
            "ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE"
        ))
        await conn.execute(text(
            "ALTER TABLE assessments "
            "ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES sessions(id) ON DELETE SET NULL, "
            "ADD COLUMN IF NOT EXISTS available_until TIMESTAMP WITH TIME ZONE"
        ))
        await conn.execute(text(
            "ALTER TABLE notes ADD COLUMN IF NOT EXISTS content_md TEXT"
        ))

    await _seed_admin()
    from app.services.storage import ensure_bucket
    ensure_bucket()
    yield


async def _seed_admin():
    from app.models.user import User, UserRole
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.role == UserRole.admin))
        if not result.scalar_one_or_none():
            db.add(User(name=settings.ADMIN_NAME, email=settings.ADMIN_EMAIL, role=UserRole.admin, status="active"))
            await db.commit()


app = FastAPI(title="Bilvantis L&D API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(trainer.router)
app.include_router(employee.router)


@app.get("/health")
async def health():
    return {"status": "ok"}
