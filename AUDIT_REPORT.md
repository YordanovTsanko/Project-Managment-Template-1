# ProjectTemplate — Final Audit Report

Audit date: 2026-11-27 · Environment: Linux, **Node.js 26.8.2**, **npm 12.2.3**, **MongoDB 8.0.23** (single-node replica set, transactions enabled), Google Chrome 153 for browser tests.

Every check below was **actually executed** after a clean reinstall (`rm -rf node_modules && npm ci`) in both applications.

Legend: **PASS** – successfully tested · **FIXED** – issue found and corrected · **FAIL** – still broken · **NOT TESTED** – could not be verified

| # | Check | Status | Result |
| --- | --- | --- | --- |
| A | Frontend dependency installation (`npm ci`) | PASS | Installed from lockfile, 0 vulnerabilities (`npm audit`) |
| B | Backend dependency installation (`npm ci`) | PASS | Installed from lockfile, 0 vulnerabilities (`npm audit`) |
| C | Installed dependency versions | PASS | See the table below |
| D | Frontend TypeScript (`npm run typecheck`) | FIXED → PASS | E2E tsconfig lacked DOM types; fixed |
| E | Backend TypeScript (`npm run typecheck`) | FIXED → PASS | 3 initial type errors fixed during development |
| F | Frontend lint (`npm run lint`) | FIXED → PASS | 0 errors, 0 warnings (new React-Hooks v7 rules satisfied by refactoring, not disabling) |
| G | Backend lint (`npm run lint`) | PASS | 0 errors, 0 warnings |
| H | Frontend tests (`npm test`) | PASS | 5 files, **30 tests** passed |
| I | Backend tests (`npm test`) | PASS | 9 files, **56 tests** passed against real MongoDB (incl. transactions, Socket.IO) |
| J | Frontend production build (`npm run build`) | PASS | `tsc -b && vite build` — no warnings |
| K | Backend production build (`npm run build`) | PASS | `dist/` built; started with `NODE_ENV=production node dist/server.js` and served requests |
| L | End-to-end tests (`npm run test:e2e`) | PASS | **17 Playwright tests** passed (real API + MongoDB + Vite, two browser sessions) |
| M | Remaining issues | — | See “Not tested / limitations” |

## Feature verification

| Area | Status | How it was verified |
| --- | --- | --- |
| Frontend ↔ backend integration | PASS | E2E through the Vite proxy; manual browser session |
| MongoDB persistence | PASS | Kanban move survives page reload (E2E); every API test reads back from MongoDB |
| Three user roles | PASS | Backend authorization tests; E2E for PM, Member and Admin |
| Workspace & project permissions / isolation | PASS | Outsiders get 404 on every resource; members can’t manage; managers can |
| Task create / edit / assign / delete | PASS | Backend tests + E2E |
| Kanban drag-and-drop + persistence | PASS | Real pointer drag in Chrome (E2E) + reorder/rebalance API tests |
| Comments & activity log | PASS | Backend tests + E2E (live comment, activity entries) |
| Socket.IO real-time | PASS | socket.io-client tests (auth, rooms, revocation) + two-browser E2E |
| Notifications | PASS | Creation rules, deadline job (once per due date), unread count, mark read/all |
| Search, filters, sorting, pagination | PASS | Backend combinations/validation tests, UI unit tests, E2E |
| File upload configuration | PASS (validation) | 503 when Cloudinary missing; type/extension/signature/size validation; storage via a test double |
| Responsive layouts 375/390/768/1366/1920 | FIXED → PASS | Found a 4 px overflow (hidden tooltips) and a clipped 4th Kanban column; fixed; E2E asserts zero horizontal overflow on 11 screens per width |
| Backend wake-up loader | PASS | Unit tests (backoff, bounded retries, manual retry) + E2E with failing `/api/health` |
| Seed idempotency | PASS | Ran twice: 6 users / 3 workspaces / 7 projects / 38 tasks both times |

## Issues found and fixed during the audit

1. Request logger wrote response headers — including the refresh-token cookie — to the logs → now logs only method, URL and status.
2. Member edit permissions compared a populated document with an id → assignees couldn’t edit their own tasks; fixed with `idOf()`.
3. Dashboard 14-day trend mixed local time and UTC buckets → unified on UTC.
4. Attachment sub-documents had no `id` in JSON → added.
5. Show-password button was inside the `<label>` and avatar images duplicated option names → accessibility fixed.
6. Hidden tooltips caused horizontal overflow; 4th Kanban column clipped at 1366 px → fixed.
7. React-Hooks v7 “setState in effect” violations → refactored (fresh-mounted forms, keyed editors, render-time state adjustment).
8. TypeScript 7.0 is incompatible with typescript-eslint (`<6.1.0`) → TypeScript 6.0.3 used.
9. Vite 8 refuses a second dev server for the same project → E2E server uses `--bypass-lock` on its own port.

## Not tested / limitations

| Item | Status | Reason |
| --- | --- | --- |
| Real Cloudinary uploads | NOT TESTED | No Cloudinary credentials available. Upload validation and the 503 “not configured” path are tested; the provider is replaced by a clearly-labelled in-memory test double only inside tests. |
| Real SMTP email delivery | NOT TESTED | No SMTP server available. The “not configured” path (no email claimed, dev link shown) is tested end-to-end. |
| `npm test` without `MONGODB_TEST_URI` (auto-started mongodb-memory-server) | NOT TESTED | This sandbox blocks the MongoDB binary download; tests were run with `MONGODB_TEST_URI` pointing to a real MongoDB 8 replica set. On a normal machine the binary downloads automatically on first run. |
| Playwright’s bundled Chromium | NOT TESTED | Browser download blocked here; E2E ran with installed Google Chrome (`PW_CHANNEL=chrome`). Run `npm run test:e2e:install` once on your machine. |
| Safari / Firefox, real touch devices | NOT TESTED | Only Chromium was available. |
| Board data limit | Known limit | The board loads up to 500 tasks per project (list view is fully paginated server-side). |

## Installed dependency versions

**Runtime:** Node.js 26.8.2 · npm 12.2.3 · MongoDB 8.0.23 (tested)

### Backend

| Package | Version | | Package | Version |
| --- | --- | --- | --- | --- |
| express | 5.3.0 | | typescript | 6.0.3 |
| mongoose | 9.13.1 | | tsx | 4.23.15 |
| socket.io | 4.8.4 | | vitest | 5.1.2 |
| jsonwebtoken | 9.0.3 | | supertest | 7.3.2 |
| bcrypt | 6.0.0 | | socket.io-client | 4.8.4 |
| multer | 2.5.0 | | mongodb-memory-server | 11.4.0 |
| cloudinary | 2.11.0 | | eslint | 10.15.0 |
| zod | 4.6.7 | | @eslint/js | 10.0.1 |
| helmet | 8.3.0 | | typescript-eslint | 8.74.0 |
| cors | 2.8.6 | | globals | 17.14.0 |
| express-rate-limit | 8.7.5 | | prettier | 3.10.1 |
| cookie-parser | 1.4.7 | | pino-pretty | 13.2.0 |
| pino | 10.4.0 | | @types/node | 26.6.11 |
| pino-http | 11.0.0 | | @types/express | 5.0.6 |
| nodemailer | 10.6.1 | | @types/jsonwebtoken | 9.0.10 |
| | | | @types/bcrypt 6.0.0 · @types/multer 2.3.0 · @types/cors 2.8.19 · @types/cookie-parser 1.4.10 · @types/nodemailer 8.0.2 · @types/supertest 7.2.1 | |

### Frontend

| Package | Version | | Package | Version |
| --- | --- | --- | --- | --- |
| react / react-dom | 19.3.1 | | vite | 8.4.0 |
| react-router | 8.5.3 | | @vitejs/plugin-react | 6.3.0 |
| @tanstack/react-query | 5.108.4 | | typescript | 6.0.3 |
| axios | 1.21.1 | | sass | 1.108.2 |
| react-hook-form | 7.92.0 | | vitest | 5.1.2 |
| @hookform/resolvers | 7.0.9 | | jsdom | 31.0.1 |
| zod | 4.6.7 | | @testing-library/react | 16.3.3 |
| socket.io-client | 4.8.4 | | @testing-library/dom | 10.4.2 |
| bootstrap | 5.3.9 | | @testing-library/user-event | 14.6.13 |
| lucide-react | 1.81.0 | | @testing-library/jest-dom | 8.0.0 |
| @dnd-kit/core | 6.3.1 | | @playwright/test | 1.65.1 |
| @dnd-kit/sortable | 10.0.0 | | eslint | 10.15.0 |
| @dnd-kit/utilities | 3.2.2 | | typescript-eslint | 8.74.0 |
| recharts | 3.11.1 | | eslint-plugin-react-hooks | 7.1.1 |
| date-fns | 4.4.0 | | eslint-plugin-react-refresh | 0.5.8 |
| sonner | 2.0.8 | | prettier 3.10.1 · globals 17.14.0 · @eslint/js 10.0.1 · @types/react 19.3.3 · @types/react-dom 19.3.0 · @types/node 26.6.11 | |

### Version decisions

- **TypeScript 6.0.3** instead of the `latest` 7.0.2: `typescript-eslint` supports only `<6.1.0`.
- **@dnd-kit/core 6.3.1 + sortable 10.0.0**: the stable dnd-kit line (React 19 compatible, keyboard + touch accessible). `@dnd-kit/react` is still `0.x`, so it was not used, per the no-pre-release rule.
- **Node 26** is the current LTS line; `@types/node` 26 matches it. Vitest 5, jsdom 31, React Router 8 and npm 12 all support it.
- `dotenv` was removed in favour of Node’s built-in `process.loadEnvFile()`; Bootstrap’s JavaScript and Popper are not used (custom dropdowns/modals).
