# Bilvantis L&D Portal

Internal Learning & Development portal with AI-powered curriculum generation, assessment creation, notes enhancement, and feedback synthesis.

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (TypeScript, Tailwind CSS) |
| Backend | FastAPI (Python 3.12) |
| Database | PostgreSQL 16 |
| AI | DeepSeek API |
| Storage | MinIO (S3-compatible) |
| Workers | Celery + Redis |
| Deploy | Docker Compose |

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) 24+ (includes Docker Compose v2)
- Git

---

## Setup & Run

### 1. Clone the repository

```bash
git clone https://github.com/Shruthikondabala/Bilvan_l-D.git
cd Bilvan_l-D
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in the required values:

| Variable | Required | Description |
|---|---|---|
| `DEEPSEEK_API_KEY` | Yes | DeepSeek API key for AI features |
| `SECRET_KEY` | Yes | Long random string for JWT signing |
| `SMTP_USER` | Optional | Gmail address for invitation emails |
| `SMTP_PASSWORD` | Optional | Gmail App Password |
| `ADMIN_EMAIL` | Yes | Email seeded as the first admin account |

> All other variables (PostgreSQL, MinIO, Redis) have working defaults and do not need to be changed for local development.

### 3. Build and start all services

```bash
docker compose up --build
```

First boot takes 3–5 minutes while Docker pulls base images and installs dependencies. Subsequent starts are fast.

### 4. Verify everything is running

```bash
docker compose ps
```

All six services should show `Up` or `healthy`:

```
bilvan_l-d-db-1        Up (healthy)   0.0.0.0:5432->5432/tcp
bilvan_l-d-redis-1     Up (healthy)
bilvan_l-d-minio-1     Up (healthy)   0.0.0.0:9000-9001->9000-9001/tcp
bilvan_l-d-backend-1   Up             0.0.0.0:8000->8000/tcp
bilvan_l-d-worker-1    Up
bilvan_l-d-frontend-1  Up             0.0.0.0:3000->3000/tcp
```

---

## Service URLs

| Service | URL | Notes |
|---|---|---|
| Frontend | http://localhost:3000 | Main application |
| Backend API | http://localhost:8000 | FastAPI |
| API Docs | http://localhost:8000/docs | Swagger UI |
| MinIO Console | http://localhost:9001 | `minioadmin` / `minioadmin` |

---

## Common Commands

```bash
# Start (detached)
docker compose up -d

# View logs for a specific service
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f worker

# Stop all services
docker compose down

# Stop and remove all data volumes (full reset)
docker compose down -v

# Rebuild a single service after code changes
docker compose build backend
docker compose up -d --no-deps backend
```

---

## Project Structure

```
Bilvan_l-D/
├── .env.example              # Environment variable template
├── docker-compose.yml        # Orchestrates all services
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── alembic/              # Database migrations
│   └── app/
│       ├── main.py           # FastAPI app entry point
│       ├── ai/
│       │   └── agents/       # AI agents (curriculum, assessment, notes, feedback, review)
│       ├── api/routes/       # auth, admin, trainer, employee
│       ├── core/             # config, database, security, RBAC
│       ├── models/           # SQLAlchemy models
│       ├── services/         # MinIO storage, Google OAuth
│       └── workers/          # Celery app + async tasks
└── frontend/
    ├── Dockerfile
    └── src/
        └── app/
            ├── admin/        # Admin Console
            ├── trainer/      # Trainer Studio
            ├── employee/     # Employee Portal
            └── auth/         # OAuth callback
```

---

## User Roles

| Role | Access |
|---|---|
| **Admin** | Full console — manage users, groups, courses, view reports |
| **Trainer** | Trainer Studio — create/publish courses, AI tools, view enrollments |
| **Employee** | Employee Portal — browse and enroll in courses, take assessments, notes |

The first admin account is seeded automatically on startup using `ADMIN_EMAIL` from `.env`.

---

## Switching to AWS S3 (Production)

Zero code changes needed — update these env vars:

```env
STORAGE_ENDPOINT=             # leave empty to use real AWS S3
AWS_ACCESS_KEY_ID=            # real AWS key
AWS_SECRET_ACCESS_KEY=        # real AWS secret
STORAGE_BUCKET=               # your S3 bucket name
```

---

## Troubleshooting

**Port already in use**
Stop any local PostgreSQL, Redis, or MinIO instances, or change the host ports in `docker-compose.yml`.

**Backend not starting**
Check logs with `docker compose logs backend`. Common cause: missing or invalid `DEEPSEEK_API_KEY` in `.env`.

**Frontend shows API errors**
Ensure the backend is healthy (`curl http://localhost:8000/health` returns `{"status":"ok"}`), then restart the frontend: `docker compose restart frontend`.
