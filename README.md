<div align="center">

# DevSync

**Enterprise Engineering Intelligence & Unified Project Management Platform**

[![Next.js](https://img.shields.io/badge/Next.js-16.5-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2B-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma_ORM-7-2D3748?style=flat-square&logo=prisma)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

*One source of truth connecting Jira, GitLab, Scrum ceremonies, Sprint execution, deterministic Project Health scoring, Collaboration, and grounded AI Intelligence.*

</div>

---

## Why DevSync?

In modern engineering organizations, delivery context is fragmented across disconnected systems:
- **Jira** holds tickets and sprint scope, often stale because engineers forget manual status updates.
- **GitLab** holds commits, branches, Merge Requests, and CI pipelines without surfacing delivery impact to leadership.
- **Scrum Masters & Managers** chase standup updates, blockers, and release risks manually across chat threads.

**DevSync** consolidates the entire software delivery lifecycle into a single multi-tenant, RBAC-governed platform with role-tailored BI dashboards, two-way API synchronization, real-time webhooks, and zero-hallucination AI project diagnostics.

---

## System Architecture

```mermaid
flowchart TB
    Client["Next.js 16 App Router UI<br/>(8 Role-Tailored BI Dashboards · Dark/Light Theme)"]
    Proxy["Next.js 16 Proxy & JWT Auth<br/>(HTTP-Only Signed Cookies + 8-Role RBAC)"]
    API["Next.js Route Handlers<br/>(Zod Validation · Org-Level Tenant Isolation)"]

    subgraph Services["Domain & Integration Services"]
        Health["Deterministic Health Engine<br/>(Configurable Scoring Rules)"]
        Notif["Smart Alert & Dedupe Engine<br/>(Overdue · Stale · CI · Standup)"]
        JiraSvc["Jira Cloud REST v3 + Webhooks<br/>(Two-Way Task Sync)"]
        GitLabSvc["GitLab REST v4 + Webhooks<br/>(Auto Jira-Key Linking)"]
        AISvc["Grounded AI Intelligence<br/>(OpenAI / Gemini + DB Fallback)"]
    end

    DB[("PostgreSQL + Prisma ORM v7<br/>(23 Relational Models · AES-256-GCM Secrets)")]

    Client --> Proxy --> API
    API --> Health
    API --> Notif
    API --> JiraSvc
    API --> GitLabSvc
    API --> AISvc
    Services --> DB
```

---

## Role-Based Access Control (8 Enterprise Roles)

Every authenticated user receives a tailored dashboard view, role-filtered navigation, and strict server-side API authorization enforced via [src/lib/rbac.ts](src/lib/rbac.ts):

| Role | Dashboard & Functional Focus | Key Capabilities |
| :--- | :--- | :--- |
| **Super Admin** | Organization Command Center | Org governance, user & role provisioning, Jira/GitLab/AI integrations, health rules |
| **Project Owner** | Executive Portfolio Dashboard | Portfolio health, budget & utilization tracking, milestones, strategic risks |
| **Project Manager** | Delivery & Workload Hub | Overdue deadlines, team workload balance, milestones, task assignment |
| **Scrum Master** | Scrum & Agile Execution Hub | Standup compliance, missing-update reminders, blocker resolution, velocity, retros |
| **Team Lead** | Engineering & Code Review Hub | Open Merge Request queue, reviewer assignment, CI pipeline failures, dev throughput |
| **Developer** | Personal Engineering Cockpit | Assigned Jira tasks, inline status transitions, active MRs, personal standups |
| **QA Engineer** | Quality Assurance & Release Hub | Testing verification queue (`TESTING` → `DONE`), bug registry, CI stability |
| **Viewer** | Stakeholder Read-Only View | Permitted project health, delivery charts, and read-only reports (`403` on writes) |

---

## Core Engineering Highlights

- **Deterministic Project Health Engine** ([src/lib/health.ts](src/lib/health.ts)): Automatically computes a `0–100` score and classifies projects as `HEALTHY`, `AT_RISK`, `DELAYED`, or `CRITICAL` from overdue tasks, stale ticket inactivity, unresolved blockers, critical bugs, failing CI pipelines, and sprint pace variance—recording transparent penalty reasons.
- **Official Jira & GitLab Integrations** ([src/lib/integrations](src/lib/integrations)):
  - **Jira Cloud REST API v3**: Encrypted Basic Auth (`email:apiToken`), JQL issue sync, two-way task updates pushed back to Jira, and `/api/webhooks/jira`.
  - **GitLab REST API v4**: Syncs repositories, commits, Merge Requests, approvals, and pipeline statuses, automatically extracting Jira keys (`CORE-101`) from branches, commits, and MR titles, plus `/api/webhooks/gitlab`.
  - **Scheduled Sync Fallback**: `POST /api/integrations/cron` protected by `CRON_SECRET`.
- **Security by Design** ([src/lib/auth.ts](src/lib/auth.ts), [src/lib/crypto.ts](src/lib/crypto.ts)):
  - Password hashing with `bcryptjs` and signed HTTP-only JWT cookies via `jose`.
  - Strict organization-level (`organizationId`) query isolation on every endpoint.
  - External API tokens encrypted at rest using **AES-256-GCM** and masked on read; webhook secrets verified using timing-safe SHA-256 comparisons.
- **Scrum, Kanban & Collaboration**:
  - 7-column drag-and-drop Sprint Board (`Backlog`, `To Do`, `In Progress`, `In Review`, `Testing`, `Done`, `Blocked`) with Burndown & Velocity charts.
  - Daily Standups, Blocker Tracker, Retrospectives, threaded Discussions, `@username` mention notifications, and local attachment uploads/downloads.
- **Grounded AI Intelligence & Reporting**:
  - Aggregates live PostgreSQL metrics for OpenAI or Gemini synthesis, automatically falling back to deterministic database diagnostics when no external LLM key is configured—never fabricating data.
  - 9 operational/executive reports with **CSV** and **PDF** (`jsPDF` + `autoTable`) export.

---

## Project Structure

```text
DevSync/
├── .github/workflows/ci.yml       # Automated lint, typecheck, and Vitest CI pipeline
├── prisma/
│   ├── schema.prisma              # 23 PostgreSQL models with composite indexes
│   └── seed.ts                    # Clean role & workspace initializer (0 dummy data)
├── src/
│   ├── proxy.ts                   # Next.js 16 route protection proxy
│   ├── app/
│   │   ├── login/                 # Password-authenticated login & org registration
│   │   ├── (app)/                 # Authenticated shell & 14 workspace modules
│   │   │   ├── dashboard/         # 8 role-tailored BI dashboards
│   │   │   ├── workspace/         # Personal tasks, MRs & daily standup
│   │   │   ├── projects/[id]/     # Portfolio & Unified Project Overview
│   │   │   ├── tasks/             # Searchable Jira issue tracker & history drawer
│   │   │   ├── sprints/           # 7-column Kanban, burndown & velocity charts
│   │   │   ├── scrum/             # Standups, reminders, blockers & retrospectives
│   │   │   ├── gitlab/            # Multi-signal fair developer activity analytics
│   │   │   ├── merge-requests/    # MR review workflow, approvals & CI badges
│   │   │   ├── team/              # Squads, capacity, user provisioning & RBAC matrix
│   │   │   ├── collaboration/     # Discussions, announcements, @mentions & files
│   │   │   ├── reports/           # 9 reports with CSV & PDF export
│   │   │   ├── assistant/         # Grounded AI Project Intelligence chat
│   │   │   ├── integrations/      # Jira, GitLab, AI config & webhook endpoints
│   │   │   └── settings/          # Health rules, notifications & theme preferences
│   │   └── api/                   # RESTful route handlers (Auth, CRUD, Webhooks, Cron)
│   ├── components/
│   │   ├── dashboard/             # Role-specific BI views (RoleDashboards.tsx)
│   │   ├── layout/                # Collapsible sidebar, global search & notifications
│   │   ├── providers/             # Auth, RBAC, theme & toast context
│   │   └── ui/                    # Status badges, skeletons & RBAC route guards
│   └── lib/
│       ├── integrations/          # Modular Jira, GitLab & sync runner services
│       ├── __tests__/             # Vitest domain & security test suite
│       ├── ai.ts                  # Grounded AI context & LLM/fallback engine
│       ├── auth.ts                # JWT cookie sessions & password verification
│       ├── crypto.ts              # AES-256-GCM encryption & webhook hashing
│       ├── health.ts              # Deterministic Project Health scoring engine
│       ├── notifications.ts       # Deduplicated smart alert rule evaluator
│       ├── prisma.ts              # Shared PostgreSQL connection pool singleton
│       └── rbac.ts                # 8-role permission & navigation matrix
├── docker-compose.yml             # Local PostgreSQL 16 container setup
├── .env.example                   # Environment variable template
└── package.json
```

---

## Local Setup & Quick Start

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/mohitmahur/Devsync.git
cd Devsync
npm install
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Update `.env` with your PostgreSQL URL and random 32+ byte secrets for `AUTH_SECRET` and `ENCRYPTION_KEY`.

### 3. Start PostgreSQL & Initialize Schema

```bash
docker compose up -d
npx prisma generate
npm run db:push
npm run db:seed
```

### 4. Run the Application

```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## Clean Initial Role Accounts

Running `npm run db:seed` initializes a clean `DevSync Workspace` with **no dummy project records** and provisions 8 role accounts (default password **`DevSync@2026`**) so every RBAC perspective can be explored immediately, or you can register a brand-new isolated organization via **Create Org** on `/login`:

| Role | Email | Role | Email |
| :--- | :--- | :--- | :--- |
| Super Admin | `admin@devsync.local` | Team Lead | `lead@devsync.local` |
| Project Owner | `owner@devsync.local` | Developer | `dev@devsync.local` |
| Project Manager | `pm@devsync.local` | QA Engineer | `qa@devsync.local` |
| Scrum Master | `scrum@devsync.local` | Viewer | `viewer@devsync.local` |

---

## API Overview

| Domain | Endpoints |
| :--- | :--- |
| **Auth & Profile** | `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`, `GET/PATCH /api/auth/me` |
| **Projects & Tasks** | `GET/POST /api/projects`, `GET/POST /api/projects/[id]`, `GET/POST /api/tasks`, `GET/PATCH/DELETE /api/tasks/[id]` |
| **Sprints & Scrum** | `GET/POST /api/sprints`, `PATCH /api/sprints/[id]`, `GET/POST /api/scrum`, `PATCH /api/blockers/[id]` |
| **GitLab & MRs** | `GET /api/gitlab`, `GET /api/merge-requests`, `PATCH /api/merge-requests/[id]` |
| **Collaboration** | `GET/POST /api/collaboration`, `POST /api/uploads`, `GET /api/uploads/[id]`, `GET /api/search` |
| **BI, AI & Alerts** | `GET /api/dashboard`, `GET /api/reports`, `GET/POST /api/assistant`, `GET/POST/PATCH /api/notifications` |
| **Integrations** | `GET/POST /api/integrations`, `POST /api/integrations/[provider]/sync`, `POST /api/integrations/cron` |
| **Webhooks** | `POST /api/webhooks/jira`, `POST /api/webhooks/gitlab` |

---

## Scripts & Quality Checks

```bash
npm run dev        # Start development server
npm run build      # Production Next.js build
npm run start      # Start production server
npm run lint       # Run ESLint
npm run typecheck  # Run TypeScript compiler check
npm test           # Run Vitest unit tests
```

---

## License

This project is licensed under the [MIT License](LICENSE).
