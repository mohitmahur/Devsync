# DevSync — Enterprise Engineering Intelligence & Project Management Platform

**DevSync** unifies Jira tasks, GitLab repositories & Merge Requests, Scrum standups, sprint boards, deterministic project health scoring, collaboration threads, analytics/reporting, and grounded AI project intelligence into one RBAC-governed platform.

---

## Core Capabilities

- **8-Role RBAC & Organization Isolation**: `Super Admin`, `Project Owner`, `Project Manager`, `Scrum Master`, `Team Lead`, `Developer`, `QA Engineer`, and `Viewer` with role-filtered navigation, dashboards, and API enforcement.
- **Main Engineering Overview**: 12 real-time KPIs, 6 interactive Recharts analytics charts, project/team/sprint/date/user filters, live activity feed, and notifications.
- **Unified Project Overview**: Leadership, timeline, milestones, current sprint, task completion, GitLab activity, MR status, open bugs, blockers, upcoming deadlines, and deterministic Health Scoring (`Healthy`, `At Risk`, `Delayed`, `Critical`) with transparent breakdown reasons.
- **Jira Cloud Integration (REST API v3)**: Encrypted credentials (AES-256-GCM), project & JQL issue sync, two-way task updates pushed back to Jira, webhook handler (`/api/webhooks/jira`), stale-task & overdue reminders.
- **GitLab Integration (REST API v4)**: Sync repositories, commits, branches, Merge Requests, approvals, CI pipeline status, automatic Jira issue linking (`CORE-101`), webhook handler (`/api/webhooks/gitlab`), and multi-signal fair Developer Activity analytics.
- **Scrum & Sprint Management**: 7-column drag-and-drop Sprint Board (`Backlog`, `To Do`, `In Progress`, `In Review`, `Testing`, `Done`, `Blocked`), Burndown & Velocity charts, Daily Standups with missing-member reminders, Blocker Tracker, and Retrospectives.
- **Collaboration Workspace**: Project & sprint discussions, announcements, `@username` mention notifications, threaded replies, and file attachment upload/download.
- **Reports & Analytics**: 9 operational/executive reports with date filters and **CSV / PDF export**.
- **AI Project Intelligence**: Answers project status, delay, blocker, MR, and risk questions grounded strictly in PostgreSQL telemetry (supports OpenAI / Gemini APIs or deterministic DB diagnostics when unconfigured).

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons, jsPDF
- **Backend**: Next.js Route Handlers + Next.js 16 `proxy.ts`, Zod validation, Jose JWT sessions, bcryptjs, AES-256-GCM crypto
- **Database**: PostgreSQL + Prisma ORM v7 (`@prisma/adapter-pg`)

---

## Quick Start & Setup

### 1. Environment Variables

Copy `.env.example` to `.env` and configure your secrets and PostgreSQL connection string:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL`: PostgreSQL connection string (e.g. `postgresql://postgres:postgres@localhost:5432/devsync?schema=public`)
- `AUTH_SECRET`: Strong random secret for JWT session signing
- `ENCRYPTION_KEY`: Strong 32-byte key for AES-256-GCM encryption of Jira/GitLab/AI tokens
- `NEXT_PUBLIC_APP_URL`: App base URL (default `http://localhost:3000`)

Optional external API variables (can also be configured per-organization inside **Integrations**):
- `OPENAI_API_KEY` / `OPENAI_MODEL`
- `GEMINI_API_KEY` / `GEMINI_MODEL`
- `CRON_SECRET` (for `POST /api/integrations/cron` scheduled background sync)

### 2. Start PostgreSQL

Start PostgreSQL via Docker Compose (or connect your existing PostgreSQL server):

```bash
docker compose up -d
```

### 3. Push Schema & Initialize Clean Role Accounts

```bash
npm install
npx prisma generate
npm run db:push
npm run db:seed
```

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Clean Initial Role Accounts

Running `npm run db:seed` initializes a clean `DevSync Workspace` with **zero dummy/fake project data** and 8 RBAC role accounts (default password **`DevSync@2026`**), or you can register a brand-new organization directly on `/login` via **Create Org**:

| Role | Name | Email |
| :--- | :--- | :--- |
| Super Admin | Super Admin | `admin@devsync.local` |
| Project Owner | Project Owner | `owner@devsync.local` |
| Project Manager | Project Manager | `pm@devsync.local` |
| Scrum Master | Scrum Master | `scrum@devsync.local` |
| Team Lead | Team Lead | `lead@devsync.local` |
| Developer | Developer | `dev@devsync.local` |
| QA Engineer | QA Engineer | `qa@devsync.local` |
| Viewer | Stakeholder Viewer | `viewer@devsync.local` |

---

## Integration Setup (Jira, GitLab & AI)

### Jira Cloud REST API v3
1. Navigate to **Integrations** as a Super Admin.
2. Enter your Atlassian URL (`https://your-org.atlassian.net`), service account email, and Atlassian API Token.
3. Click **Test & Connect** (verifies via `/rest/api/3/myself`), then click the Sync icon to import projects and issues.
4. Optionally configure a Jira Webhook pointing to `/api/webhooks/jira?orgId=<ORG_ID>`.

### GitLab REST API v4
1. Navigate to **Integrations**.
2. Enter your GitLab URL (`https://gitlab.com` or self-hosted), Personal/Group Access Token (`read_api` scope), and optional Group Path.
3. Click **Test & Connect** (verifies via `/api/v4/user`), then trigger Sync to ingest repositories, commits, Merge Requests, approvals, and CI pipelines.
4. Optionally configure a GitLab Webhook (`Push`, `Merge Request`, `Pipeline` events) pointing to `/api/webhooks/gitlab?orgId=<ORG_ID>` with `X-Gitlab-Token`.

### Scheduled Background Sync
Configure a cron job or scheduler to send `POST /api/integrations/cron` with header `x-cron-secret: <CRON_SECRET>`.

---

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Production build
- `npm run start` — Start production server
- `npm run test` — Run Vitest unit & domain tests
- `npm run lint` — Run ESLint
- `npm run db:push` — Push Prisma schema to PostgreSQL
- `npm run db:seed` — Seed Demo Organization
