# ProjectTemplate — Project Management SaaS

ProjectTemplate is a full-stack project management platform in the spirit of Linear and Asana. Teams organise work into **workspaces → projects → tasks**, plan it on a **drag-and-drop Kanban board**, a **list** or a **calendar**, and collaborate in **real time** with comments, activity logs and notifications.

It is built as two independent applications — a **React + TypeScript** frontend and an **Express + MongoDB** API — with authentication, role-based permissions and tenant isolation enforced on the server.

---

## Screenshots

| Dashboard | Kanban board |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Kanban board](docs/screenshots/board.png) |
| **Task details** | **Calendar** |
| ![Task drawer](docs/screenshots/task-drawer.png) | ![Calendar](docs/screenshots/calendar.png) |
| **Dark theme** | **Projects** |
| ![Dark board](docs/screenshots/board-dark.png) | ![Projects](docs/screenshots/projects.png) |

More in [`docs/screenshots/`](docs/screenshots) (login, dark dashboard, mobile). To refresh them, run the app with the seed data, sign in as `pm@projecttemplate.dev` and replace the PNG files with your own captures.

---

## Features

| Area | What you get |
| --- | --- |
| **Authentication** | Register, login, logout, profile editing, password change (signs out other sessions), avatar upload. bcrypt password hashing, short-lived JWT access tokens kept in memory, httpOnly refresh-token cookie, automatic silent refresh. |
| **Roles** | Platform roles: **Admin**, **Project Manager**, **Member**. Workspace roles: **Owner**, **Manager**, **Member**. Every protected operation is authorised on the server from the database — never from client-supplied role data. |
| **Workspaces** | Create / edit / delete (with cascading cleanup), logo, members, workspace switcher, multiple workspaces per user, strict data isolation (non-members get `404`). |
| **Invitations** | Email invitations with secure random tokens (only a SHA-256 hash is stored), 7-day expiry, single use, revocation, email-address binding, in-app acceptance. Honest development fallback when SMTP isn’t configured. |
| **Projects** | CRUD, archive / restore (read-only when archived), members, cover image or colour, start/due dates, status, live progress, overview dashboard, statistics, activity feed. |
| **Tasks** | Title, description, status, priority, assignee, creator, start/due dates, labels, comments, attachments, timestamps. Members may change status and edit tasks they own/are assigned; managers control everything else. |
| **Views** | **Board** (dnd-kit drag-and-drop with keyboard support, persisted ordering), **List** (server-side search, filters, sorting, pagination), **Calendar** (month view by due date). |
| **Dashboard** | Real aggregated stats: projects (total / active / completed), tasks (total / completed / overdue / assigned to me), 14-day created-vs-completed chart, status donut, priority bars, project progress, upcoming deadlines, recent activity. |
| **Real time** | Socket.IO with JWT-authenticated connections, per-user / per-workspace / per-project rooms with server-side authorisation on every join, automatic room re-join and token refresh on reconnect, revocation when access is removed. |
| **Notifications** | Task assigned, task updated, deadline within 24 h (background job), new comment, workspace invitation, member joined. Persisted in MongoDB, pushed live, unread badge, mark read / mark all read. |
| **Search & filters** | Projects, tasks and members. Task filters (status, priority, assignee, labels, due date) combine with search and sorting; filter state lives in the URL. |
| **Uploads** | Multer (memory) → Cloudinary. MIME + extension allow-lists, magic-number signature checks, size limits (2 MB images / 10 MB attachments), old files removed on replace/delete. |
| **UX** | Custom design system (SCSS tokens on Bootstrap 5), light & dark themes, collapsible sidebar + mobile drawer, breadcrumbs, custom accessible dropdowns, modals with focus trapping, skeletons, empty & error states, toasts, optimistic updates, tooltips, backend wake-up screen for sleeping free-tier hosts. |
| **Admin console** | Platform statistics, users (search, filter, change role, disable/activate — revokes sessions immediately), all workspaces, all projects, platform settings (registration on/off, default role, announcement banner). |

---

## Technology stack

**Frontend** — React 19, TypeScript 6, Vite 8, Bootstrap 5.3 + custom SCSS (Sass), React Router 8, TanStack Query 5, Axios, React Hook Form + Zod 4 (`@hookform/resolvers`), Socket.IO Client, Lucide icons, dnd-kit, Recharts, date-fns, Sonner.

**Backend** — Node.js 26, Express 5, TypeScript 6, MongoDB + Mongoose 9, JSON Web Tokens, bcrypt, Socket.IO 4, Multer 2, Cloudinary, Zod 4, Helmet, CORS, express-rate-limit, Pino, Nodemailer.

**Quality** — ESLint 10 + typescript-eslint, Prettier, Vitest 5, Supertest, React Testing Library, Playwright.

> **Why TypeScript 6.0 and not 7.0?** TypeScript 7.0 (the native Go compiler) is the npm `latest` tag, but `typescript-eslint@8.74.0` — required for linting — only supports `>=4.8.4 <6.1.0`. TypeScript **6.0.3** is therefore the newest version compatible with the whole toolchain.

---

## Project structure

```
projecttemplate/
├── README.md · .gitignore · .env.example · .nvmrc
├── backend/
│   ├── src/
│   │   ├── config/        env validation (Zod), MongoDB connection, transaction detection
│   │   ├── controllers/   thin HTTP handlers
│   │   ├── middleware/    auth, validation, uploads, rate limiting, error handling
│   │   ├── models/        User, Workspace, WorkspaceInvitation, Project, Task, Comment, Activity, Notification, PlatformSetting
│   │   ├── routes/        route table
│   │   ├── services/      business logic, access control, notifications, storage, mail, deadlines
│   │   ├── sockets/       Socket.IO server + realtime emitter
│   │   ├── validators/    Zod request schemas
│   │   ├── scripts/       seed script
│   │   ├── types/ utils/  shared types, errors, logger, helpers
│   │   ├── app.ts         Express app
│   │   └── server.ts      HTTP + Socket.IO bootstrap
│   └── tests/             Vitest + Supertest + socket.io-client (real MongoDB)
└── frontend/
    ├── src/
    │   ├── components/    UI kit (Button, Field, Select/Menu, Modal, Badges, Pagination…), BackendGate
    │   ├── context/       Auth, Theme, Workspace providers
    │   ├── features/      auth, dashboard, projects, tasks, team, invitations, notifications, profile, admin, workspaces
    │   ├── hooks/         query keys, realtime, focus trap, media queries…
    │   ├── layouts/       App shell, breadcrumbs, notifications menu
    │   ├── routes/        router + guards
    │   ├── services/      Axios client, API modules, socket client
    │   ├── styles/        design tokens, themes, layout, components (SCSS)
    │   ├── types/ utils/ pages/ tests/
    └── e2e/               Playwright end-to-end tests
```

---

## Prerequisites

- **Node.js 26** (current LTS line; `>= 26.0.0`) and **npm 12** — see `.nvmrc` (`nvm use`).
  Upgrade npm with `npm install -g npm@12`.
- **MongoDB 7 or 8.** A **replica set** is recommended so deletes run inside transactions (MongoDB Atlas is a replica set by default). A standalone server also works — the API detects it and falls back to ordered, non-transactional cleanup.

### MongoDB setup

Pick one:

```bash
# A) MongoDB Atlas (free M0 cluster): create a cluster, a database user and allow your IP,
#    then put the connection string into backend/.env as MONGODB_URI.

# B) Local single-node replica set (enables transactions):
mongod --dbpath ./data --replSet rs0 --bind_ip 127.0.0.1
mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"

# C) Docker:
docker run -d --name projecttemplate-mongo -p 27017:27017 mongo:8 --replSet rs0 --bind_ip_all
docker exec projecttemplate-mongo mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
```

Use `MONGODB_URI=mongodb://127.0.0.1:27017/projecttemplate?replicaSet=rs0` for B and C (or `?directConnection=true`).

---

## Installation

```bash
# 1. Backend
cd backend
npm ci
cp .env.example .env
# edit .env → set MONGODB_URI and two different random JWT secrets:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 2. Frontend
cd ../frontend
npm ci
cp .env.example .env    # optional in development
```

> npm 12 blocks dependency install scripts unless approved. The approvals are stored in each `package.json` under `allowScripts`
> (`bcrypt` and `esbuild` are allowed; `mongodb-memory-server` is denied — it downloads MongoDB lazily on first use instead).

### Seed the database

```bash
cd backend
npm run seed            # idempotent: safe to run repeatedly, never duplicates data
npm run seed -- --fresh # drops the whole database first
```

### Run in development

```bash
# terminal 1
cd backend && npm run dev        # http://localhost:4000  (API + Socket.IO)

# terminal 2
cd frontend && npm run dev       # http://localhost:5173  (proxies /api and /socket.io to :4000)
```

### Development test accounts

All seeded accounts use the password **`Password123!`**

| Role | Email | Notes |
| --- | --- | --- |
| Admin | `admin@projecttemplate.dev` | Admin console; owner of *Platform Ops* |
| Project Manager | `pm@projecttemplate.dev` | Owner of *Acme Product* and *Northwind Studio* |
| Member | `member@projecttemplate.dev` | Member in Acme Product and Northwind Studio |
| Member | `sofia@projecttemplate.dev` | **Manager** (workspace role) in Acme Product |
| Member | `liam@projecttemplate.dev` | Member in Acme; manager in Platform Ops |
| Member | `emma@projecttemplate.dev` | Member in Acme Product and Northwind Studio |

The seed also creates 7 projects (one archived), 38 tasks with realistic dates/labels, comments, activity history, notifications and a pending invitation.

---

## Environment variables

### `backend/.env`

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | | `development` | `development`, `test` or `production` |
| `PORT` | | `4000` | API port |
| `CLIENT_URL` | | `http://localhost:5173` | Allowed frontend origin(s), comma-separated. The first is used in invitation links. |
| `MONGODB_URI` | ✔ | `mongodb://127.0.0.1:27017/projecttemplate` | MongoDB connection string |
| `JWT_ACCESS_SECRET` | ✔ | — | ≥ 32 chars. Signs 15-minute access tokens |
| `JWT_REFRESH_SECRET` | ✔ | — | ≥ 32 chars, different from the access secret |
| `JWT_ACCESS_EXPIRES_IN` | | `15m` | Access-token lifetime |
| `JWT_REFRESH_EXPIRES_DAYS` | | `7` | Refresh-cookie lifetime |
| `BCRYPT_ROUNDS` | | `12` | bcrypt cost factor |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` | | `false` / `lax` | Use `true` / `none` when frontend and API are on different sites (always `secure` in production) |
| `TRUST_PROXY` | | `0` | Number of proxies in front of the API (set `1` on Render/Railway/Fly) |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` | | `900000` / `1000` / `30` | Global and credential-endpoint rate limits |
| `INVITATION_EXPIRES_DAYS` | | `7` | Invitation lifetime |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` / `CLOUDINARY_FOLDER` | | — / — / — / `projecttemplate` | File storage (see below) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | | — | Invitation emails (see below) |
| `DEADLINE_CHECK_INTERVAL_MS` | | `3600000` | How often to look for tasks due within 24 h (`0` disables) |
| `LOG_LEVEL` | | `info` | Pino log level |

### `frontend/.env`

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Base URL of the deployed API for production builds (e.g. `https://projecttemplate-api.onrender.com`). Leave empty in development. |
| `VITE_DEV_API_PROXY` | Where the dev server proxies `/api` and `/socket.io` (default `http://localhost:4000`). |

Only `VITE_*` variables reach the browser — no secrets live in the frontend.

### Cloudinary setup (file uploads)

1. Create a free account at cloudinary.com and open the dashboard.
2. Copy **Cloud name**, **API key** and **API secret** into `backend/.env`.
3. Restart the API. `GET /api/config` now reports `uploadsEnabled: true` and the upload buttons become active.

Without credentials the API **does not pretend uploads work**: upload endpoints answer `503 Service Unavailable` with an explanation, the server logs a warning on startup, and the UI disables upload controls with a tooltip. Files are never stored in MongoDB — only their Cloudinary URL and public id.

### Email (SMTP) setup

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` (any SMTP provider: Resend, Postmark, Mailgun, Gmail app password, Mailtrap…).

Without SMTP, invitations are still created but **no email is sent**, and the UI says exactly that. In development the API returns the invitation link to the inviting manager (and logs it) so you can open it locally. Existing users also see the invitation in-app under **Invitations** and in their notifications.

---

## Running tests

```bash
# Backend — 56 integration tests against a real MongoDB
cd backend
npm test                                   # starts an in-memory MongoDB replica set automatically
MONGODB_TEST_URI="mongodb://127.0.0.1:27017/?replicaSet=rs0" npm test   # or use your own server

# Frontend — 30 component/unit tests (Vitest + React Testing Library)
cd frontend
npm test

# End-to-end — 17 Playwright tests (real API + real MongoDB + Vite)
cd frontend
npm run test:e2e:install                   # once: downloads Playwright's Chromium
npm run test:e2e                           # seeds & uses the database "planora_e2e"
E2E_MONGODB_URI="mongodb://127.0.0.1:27017/planora_e2e?replicaSet=rs0" npm run test:e2e
PW_CHANNEL=chrome npm run test:e2e         # optional: use an installed Google Chrome
```

The E2E run requires a reachable MongoDB (it refuses to wipe a database whose name doesn’t contain `e2e`/`test`). It covers: login, creating a workspace and project, inviting and accepting, assigning a task, dragging it across columns with the mouse and verifying persistence after reload, live updates in a second browser session, comments, activity, notifications, search + filters, role restrictions, the admin console, the wake-up loader and horizontal-overflow checks at 375/390/768/1366/1920 px.

### Static checks

```bash
cd backend  && npm run typecheck && npm run lint
cd frontend && npm run typecheck && npm run lint
```

---

## Production builds

```bash
cd backend
npm run build        # → backend/dist
NODE_ENV=production npm start

cd frontend
VITE_API_URL=https://your-api.example.com npm run build   # → frontend/dist (static files)
npm run preview      # local preview of the production build
```

Deployment notes:

- Host `frontend/dist` on any static host (Vercel, Netlify, Cloudflare Pages) with an SPA fallback to `index.html`.
- Host the API on Render/Railway/Fly/a VPS. Set `CLIENT_URL` to the frontend origin and `TRUST_PROXY=1` behind a proxy.
- If the frontend and API are on **different sites**, set `COOKIE_SAMESITE=none` (cookies are always `Secure` in production). For the most robust setup, serve the API under the same site (e.g. a `/api` rewrite on your static host).
- On free tiers that sleep, the frontend shows a full-screen “Waking up the server…” screen, polls `GET /api/health` with exponential backoff (max 10 attempts), then continues normally.

---

## API overview

All responses share one shape: `{ "success": true, "data": …, "meta"?: { page, limit, total, totalPages } }` or `{ "success": false, "error": { "code", "message", "details"? } }`.

| Method & path | Description | Access |
| --- | --- | --- |
| `GET /api/health` | Real status (DB connection, uptime); `503` if MongoDB is down | Public |
| `GET /api/config` | Public flags: uploads/email enabled, registration open, announcement | Public |
| `POST /api/auth/register` · `/login` · `/refresh` · `/logout` | Session lifecycle (refresh via httpOnly cookie) | Public (rate-limited) |
| `GET/PATCH /api/auth/me` · `PATCH /api/auth/me/password` · `POST/DELETE /api/auth/me/avatar` | Profile & security | Signed in |
| `GET/POST /api/workspaces` | My workspaces / create | Create: Admin, Project Manager |
| `GET/PATCH/DELETE /api/workspaces/:id` · `POST/DELETE …/logo` | Workspace detail / edit / delete | Member / Manager / Owner |
| `GET /api/workspaces/:id/members[?q&role&page&limit]` · `GET/PATCH/DELETE …/members/:userId` | Members, profiles, roles, removal | Member / Manager |
| `GET/POST /api/workspaces/:id/invitations` · `DELETE …/:invitationId` | Invitations | Manager |
| `GET /api/invitations` · `POST /api/invitations/:id/accept|decline` | My pending invitations | Signed in |
| `GET /api/invitations/token/:token` · `POST …/accept` | Preview / accept by link | Public preview / signed in |
| `GET/POST /api/workspaces/:id/projects[?q&status&archived&sort&page&limit]` | List / create projects | Member (own projects) / Manager |
| `GET/PATCH/DELETE /api/projects/:id` · `POST …/archive|unarchive` · `POST/DELETE …/members[/:userId]` · `POST/DELETE …/cover` | Project management | Project member / Manager |
| `GET /api/projects/:id/stats` · `GET …/activity` | Statistics, activity log | Project member |
| `GET/POST /api/projects/:id/tasks[?q&status&priority&assignee&labels&due&dueFrom&dueTo&sort&order&page&limit]` | List (filter/search/sort/paginate) / create | Project member / Manager |
| `GET /api/tasks/mine?workspaceId=…` | Tasks assigned to me across visible projects | Signed in |
| `GET/PATCH/DELETE /api/tasks/:id` · `PATCH …/move` | Task detail, edit (field-level permissions), Kanban move, delete | Project member / Manager |
| `POST/DELETE /api/tasks/:id/attachments[/:attachmentId]` | Attachments | Project member |
| `GET/POST /api/tasks/:id/comments` · `PATCH/DELETE /api/comments/:id` | Comments (edit own; delete own or as manager) | Project member |
| `GET /api/dashboard?workspaceId=…` | Aggregated dashboard data | Workspace member |
| `GET /api/notifications` · `GET …/unread-count` · `PATCH …/:id/read` · `PATCH …/read-all` | Notifications | Owner of the notification |
| `GET /api/admin/stats|users|workspaces|projects` · `PATCH /api/admin/users/:id` · `GET/PATCH /api/admin/settings` | Admin console | Admin |

**Socket.IO** (`/socket.io`, auth: `{ token: <access token> }`) — client emits `workspace:join|leave` and `project:join|leave` (authorised against MongoDB, acknowledged with `{ ok }`); server emits `task:created|updated|deleted`, `comment:created|updated|deleted`, `activity:new`, `project:updated|deleted`, `notification:new`, `projects:changed`, `members:changed`, `workspace:updated|removed|deleted`.

---

## Security notes

- Passwords hashed with bcrypt; timing-equalised login; generic credential errors.
- Access token in memory only; refresh token in an httpOnly, SameSite cookie scoped to `/api/auth`; `tokenVersion` revokes sessions on password change or account disable.
- Users are reloaded from MongoDB on every request and socket connection — roles and `isActive` are never trusted from the client.
- Workspace isolation: every query is scoped by membership; outsiders receive `404`.
- Zod `strictObject` schemas reject unknown fields (mass assignment) and non-string operators (NoSQL injection); search input is regex-escaped.
- Helmet security headers, strict CORS allow-list, global and credential-specific rate limiting, JSON body size limits.
- Uploads: allow-listed MIME types and extensions, magic-number verification, size limits, Cloudinary storage only.
- Logs never include headers, cookies or bodies; errors never leak stack traces in production.
