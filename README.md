![TicketBridge Demo](Sistema_Helpdesk.gif)

# TicketBridge — IT Helpdesk & Email Ticketing Platform

**TicketBridge** is a full-stack, multi-agent IT Helpdesk and incident management monorepo built with **Django + Django REST Framework** (backend API) and **Next.js App Router + Tailwind CSS** (frontend client). It bridges email channels (IMAP/SMTP and Microsoft Outlook XOAUTH2) with a role-based web dashboard for ticket lifecycle management, internal collaboration, and operational analytics.

---

## Architecture Overview

```mermaid
flowchart LR
    User["Web Client / Outlook Add-in"] -->|HTTPS / REST + JWT| Frontend["Next.js 16 (App Router)<br/>cliente-tickets/"]
    Frontend -->|JWT Bearer + REST API| Backend["Django 5 + DRF (Gunicorn)<br/>project/ + tickets/"]
    Backend -->|PyMySQL| DB[("MySQL 8.0<br/>Persistent Volume")]
    Backend -->|IMAP / SMTP / OAuth2| Mail["Corporate Mail / Gmail / Outlook"]
    Backend -->|Media Volume| Media[("Attachments & Images<br/>media/")]
```

### Design Highlights
- **Decoupled Monorepo:** Django REST API in the root (`project/`, `tickets/`) and Next.js frontend in `cliente-tickets/`.
- **Service-Layer Architecture:** Business logic for RBAC visibility, analytics aggregation (`tickets/services/ticket_service.py`), email ingestion/dispatch (`tickets/services/email_service.py`), and file upload validation (`tickets/validators.py`) is decoupled from DRF views.
- **Role-Based Access Control (RBAC):** Fine-grained permissions across `superuser`, `admin`, `agente`, and `cliente` roles with departmental group isolation (`tecnologia`, `legal`, `contabilidad`, etc.) and hidden internal notes for non-staff users.
- **Secure by Default:** Environment-driven configuration, JWT authentication (`SimpleJWT`), upload size/extension validation, least-privilege public registration, and non-root multi-stage Docker containers.
- **Operational Analytics:** Real-time daily, monthly, agent, and departmental reporting with Excel (`.xlsx`) and PDF export.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend API** | Python 3.12, Django 5, Django REST Framework, SimpleJWT, Gunicorn |
| **Frontend UI** | Next.js 16 (App Router), React 19, TypeScript/JavaScript, Tailwind CSS 4, Chart.js |
| **Database** | MySQL 8.0 (production / Docker), SQLite in-memory (automated test suite) |
| **Email Integrations** | Standard IMAP/SMTP, Microsoft MSAL (Outlook XOAUTH2), BeautifulSoup4 |
| **Testing & CI** | `pytest`, `pytest-django`, `pytest-cov`, ESLint, TypeScript (`tsc`), GitHub Actions |
| **Infrastructure** | Docker (multi-stage non-root builds), Docker Compose |

---

## Monorepo Structure

```text
Ticket_Bridge/
├── .github/workflows/
│   └── ci.yml                       # GitHub Actions CI (backend tests, frontend checks, Docker builds)
├── project/                         # Django core configuration (settings, urls, wsgi, asgi)
├── tickets/                         # Core Django application
│   ├── management/commands/
│   │   └── fetch_emails.py          # CLI command for batch IMAP email ingestion
│   ├── migrations/                  # Database schema migrations
│   ├── services/
│   │   ├── email_service.py         # IMAP/SMTP/Outlook sync & sanitization
│   │   └── ticket_service.py        # RBAC querysets & analytics aggregation
│   ├── tests/                       # Automated pytest suite (models, serializers, RBAC, lifecycle)
│   ├── models.py                    # Usuario, Ticket, RespuestaTicket, TicketAdjunto
│   ├── serializers.py               # DRF serializers & JWT customization
│   ├── validators.py                # Upload size & extension validators
│   ├── urls.py                      # API route definitions
│   └── views.py                     # Thin DRF views & ViewSets
├── cliente-tickets/                 # Next.js frontend application
│   ├── src/
│   │   ├── app/                     # App Router pages (dashboard, tickets, analisis, perfil, auth)
│   │   ├── hooks/                   # Custom React hooks (useTickets)
│   │   └── lib/                     # Centralized API client (api.js)
│   ├── .env.local.example           # Frontend environment template
│   ├── Dockerfile                   # Multi-stage Node 22 standalone build
│   └── package.json
├── conftest.py                      # Shared pytest fixtures (isolated media & RBAC personas)
├── pytest.ini                       # Pytest + pytest-django configuration
├── requirements.txt                 # Production Python dependencies
├── requirements-dev.txt             # Development & testing dependencies
├── Dockerfile                       # Multi-stage Python 3.12 non-root backend image
├── entrypoint.sh                    # Safe pre-Gunicorn migration entrypoint
├── docker-compose.yml               # Full stack: MySQL 8.0 + Django/Gunicorn + Next.js
├── .env.example                     # Backend & Compose environment template
├── AGENTS.md                        # Repository engineering conventions & verification commands
└── manage.py
```

---

## Environment Configuration

Copy the environment templates before running locally or with Docker Compose:

```bash
cp .env.example .env
cp cliente-tickets/.env.local.example cliente-tickets/.env.local
```

### Key Backend Variables (`.env`)

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `SECRET_KEY` | Django cryptographic secret key | *Required in production* |
| `DEBUG` | Enable Django debug mode | `False` |
| `ALLOWED_HOSTS` | Comma-separated allowed hostnames | `localhost,127.0.0.1` |
| `CORS_ALLOWED_ORIGINS` | Allowed frontend origins | `http://localhost:3000,http://127.0.0.1:3000` |
| `DB_ENGINE` | Database backend (`mysql` or `sqlite`) | `mysql` |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | MySQL connection parameters | `ticket_bridge`, `db`, `3306` |
| `MAX_UPLOAD_SIZE_MB` | Maximum attachment/image upload size (MB) | `10` |
| `IMAP_SERVER`, `IMAP_PORT`, `IMAP_USER`, `IMAP_PASSWORD` | IMAP credentials for `fetch_emails` / sync | — |
| `SMTP_SERVER`, `SMTP_PORT` | Outbound SMTP relay settings | `465` |
| `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_TENANT_ID` | Optional Microsoft OAuth2 credentials | `common` |

### Key Frontend Variables (`cliente-tickets/.env.local`)

| Variable | Description | Default |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Base URL for the Django REST API | `http://localhost:8000` |
| `NEXT_PUBLIC_APP_URL` | Public URL of the Next.js app (Outlook add-in links) | `http://localhost:3000` |

---

## Running with Docker Compose

Build and start the entire stack (`db`, `backend`, and `frontend`):

```bash
docker compose up -d --build
```

- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://localhost:8000/api/`
- **Health Check:** `http://localhost:8000/api/health/`
- **Django Admin:** `http://localhost:8000/admin/`

Database migrations run automatically once via `entrypoint.sh` before Gunicorn starts, and `db` / `backend` healthchecks coordinate startup order cleanly.

To create an initial superuser inside the running backend container:

```bash
docker compose exec backend python manage.py createsuperuser
```

To stop the stack while preserving database and media volumes:

```bash
docker compose down
```

---

## Local Development Setup

### Backend (Django / DRF)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt

# Quick local start with SQLite (or configure MySQL in .env)
DB_ENGINE=sqlite python manage.py migrate
DB_ENGINE=sqlite python manage.py runserver
```

### Frontend (Next.js)

```bash
cd cliente-tickets
npm ci
npm run dev
```

---

## Testing & Verification

### Backend Tests (`pytest` + coverage)

Automated tests run against an isolated in-memory SQLite database and temporary `MEDIA_ROOT` (never touching production MySQL or `media/`):

```bash
.venv/bin/python -m pytest -v --cov=tickets --cov-report=term-missing
```

Django integrity & migration drift checks:

```bash
DB_ENGINE=sqlite .venv/bin/python manage.py check
DB_ENGINE=sqlite .venv/bin/python manage.py makemigrations --check --dry-run
```

### Frontend Quality Checks

```bash
cd cliente-tickets
npm run lint
npx tsc --noEmit
npm run build
```

---

## CI Pipeline

Every push and pull request runs `.github/workflows/ci.yml`:
1. **Backend Tests:** Installs `requirements-dev.txt`, validates `manage.py check` and `makemigrations --check --dry-run`, and executes `pytest` with coverage.
2. **Frontend Checks:** Installs with `npm ci`, runs `npm run lint`, `npx tsc --noEmit`, and `npm run build`.
3. **Docker Builds:** Verifies both backend and frontend multi-stage Docker images build cleanly.
