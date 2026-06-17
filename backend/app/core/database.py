from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.core.config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)

# NullPool engine for Celery worker tasks: avoids asyncpg connection-pool/event-loop
# conflicts that occur when Celery forks worker processes.
worker_engine = create_async_engine(settings.DATABASE_URL, echo=False, poolclass=NullPool)
WorkerSessionLocal = async_sessionmaker(worker_engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncSession:
    async with AsyncSessionLocal() as session:
        yield session
