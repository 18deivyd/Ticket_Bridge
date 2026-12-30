# TicketBridge — Agent Rules

Source of truth for coding agents working inside `Ticket_Bridge`. Read this file before editing code or running mutating commands.

## Stack & Architecture
- **Backend:** Django 5 + Django REST Framework + SimpleJWT (`project/`, `tickets/`) served via Gunicorn.
- **Service Layer:** Keep email/IMAP/SMTP/OAuth2 logic in `tickets/services/email_service.py`, RBAC visibility & analytics in `tickets/services/ticket_service.py`, and upload validation in `tickets/validators.py`. Keep `tickets/views.py` thin.
- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS 4 (`cliente-tickets/`). Centralized API client in `cliente-tickets/src/lib/api.js`.
- **Database:** MySQL 8.0 (`PyMySQL`) in production/Docker; SQLite in-memory automatically during `pytest`.
- **Infrastructure:** Multi-stage non-root Dockerfiles (`Dockerfile`, `cliente-tickets/Dockerfile`), `docker-compose.yml`, and GitHub Actions (`.github/workflows/ci.yml`).

## Non-Negotiable Constraints
- **Never hardcode secrets, passwords, tokens, or corporate hostnames** in source files; always load from environment variables and document them in `.env.example` or `cliente-tickets/.env.local.example`.
- **Never run migrations inside Gunicorn worker startup paths**; migrations run once in `entrypoint.sh` before `exec gunicorn`.
- **Preserve RBAC boundaries:** All ticket reads, updates, replies, analytics, and user management endpoints must enforce group and role scoping via `tickets/services/ticket_service.py` and serializer validation. Public `/api/register/` must always default to least-privilege `cliente` role.
- **Never delete real user data** in `media/` or `.env*` files. Tests must use isolated temporary `MEDIA_ROOT` (configured via `conftest.py`).
- **Bounded Git & Docker commands only:** Never run `git reset --hard`, `git push`, `git push --force`, or `docker compose down -v` without explicit user approval.
- Do not invent file paths, endpoints, or env vars; verify existing files before referencing them.

## Verification Commands
- **Backend checks:**
  ```bash
  DB_ENGINE=sqlite .venv/bin/python manage.py check
  DB_ENGINE=sqlite .venv/bin/python manage.py makemigrations --check --dry-run
  ```
- **Backend tests & coverage:**
  ```bash
  .venv/bin/python -m pytest -v --cov=tickets --cov-report=term-missing
  ```
- **Frontend checks (inside `cliente-tickets/`):**
  ```bash
  npm run lint
  npx tsc --noEmit
  npm run build
  ```
- **Docker validation:**
  ```bash
  docker compose config
  ```
