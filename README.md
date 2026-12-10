# Rockfort Construction Platform

A production-grade, **multi-tenant Construction Site & Contractor Management Platform** —
companies coordinate sites, contractors, engineers, suppliers, materials and deadlines with
real-time collaboration. Built as a MERN + TypeScript monorepo with strict org-level data
isolation, role-based access control, a live Kanban board, and concurrency-safe inventory.

> Submitted for the Rockfort IT Infosoft MERN Developer practical (Round 1).

---

## Highlights

- **5-role RBAC** (Super Admin, Org Admin, Project Manager, Site Engineer, Contractor) with a
  single shared permission matrix enforced on every API route — never trusted from the client.
- **Multi-tenancy with hard data isolation** — three enforced layers (auth → tenant guard →
  record-level policy). Org A can never read or mutate Org B's data; proven by tests.
- **Concurrency-safe inventory** — two engineers requesting the same limited stock can never
  over-allocate. Reservation is a single atomic conditional update; multi-step flows run in a
  MongoDB transaction. This is the headline engineering scenario (see tests & demo script).
- **Realtime Kanban** — `@dnd-kit` drag-drop with optimistic updates + rollback, lexorank
  ordering, dependency rules (can't complete a task before its prerequisites), cycle detection,
  and optimistic-version conflict handling (stale writes → 409), all synced over Socket.IO.
- **Approval workflows** (material requests, invoices, milestones) with immutable history and
  per-type authorization.
- **Dashboard** aggregations (budget vs. actual, over-budget flags, tasks by status) cached in
  Redis; server-side search / filter / pagination backed by MongoDB indexes.
- **Document management** with mime/size validation and access-checked downloads.
- **Audit log + notifications**, seeder with deterministic demo data, automated tests, Docker,
  and GitHub Actions CI.

---

## Tech stack

| Layer      | Choice |
|------------|--------|
| Backend    | Node 20 · Express · TypeScript · Mongoose · Socket.IO · zod · pino |
| Auth       | JWT access token + httpOnly refresh cookie (rotation + token-version revocation) · bcrypt |
| Data       | MongoDB (single-node replica set for transactions) · Redis (cache) |
| Frontend   | React 18 · Vite · React Router · TanStack Query · Zustand · Tailwind + shadcn-style UI · Recharts · @dnd-kit |
| Shared     | `@rockfort/shared` — enums, roles, permission matrix, zod schemas, DTO types, lexorank (one source of truth for both ends) |
| Tooling    | npm workspaces · Jest + supertest + mongodb-memory-server · ESLint + Prettier · Docker · GitHub Actions |

---

## Quick start (Docker — recommended)

Everything (Mongo replica set, Redis, API, web) runs in containers. **Under 10 commands:**

```bash
git clone <this-repo-url> rockfort-it-practical
cd rockfort-it-practical
cp .env.example .env
docker compose up -d --build                     # mongo + redis + api + web
docker compose --profile tools run --rm seed     # demo data + prints test logins
```

Then open **http://localhost:5173** and log in with any account below.

| Service | URL |
|---------|-----|
| Web app | http://localhost:5173 |
| API     | http://localhost:4000/api (health: `/health`) |
| Mongo   | localhost:27018 (host-mapped) |
| Redis   | localhost:6380 (host-mapped) |

Tear down with `docker compose down` (add `-v` to also drop data volumes).

### Alternative: local dev (hot reload)

Run only the datastores in Docker and the apps on your host:

```bash
cp .env.example .env
# For host-run apps, point the datastores at the host-mapped ports:
#   MONGO_URI=mongodb://localhost:27018/rockfort?replicaSet=rs0&directConnection=true
#   REDIS_URL=redis://localhost:6380
docker compose up -d mongo redis
npm install
npm run seed            # builds shared, seeds demo data, prints logins
npm run dev             # api (:4000) + web (:5173) together
```

---

## Test logins

Every seeded account shares the password **`Password123!`** (from `SEED_PASSWORD`). The seeder
creates **3 organizations**; accounts below are for the first org, *Summit Infrastructure*.
Swap the slug for `keystone-builders` or `ironclad-constructions` to log into the others.

| Role            | Email                                   | Scope |
|-----------------|-----------------------------------------|-------|
| Super Admin     | `superadmin@rockfort.dev`               | Platform-wide (only cross-org role) |
| Org Admin       | `admin@summit-infrastructure.dev`       | One organization |
| Project Manager | `pm1@summit-infrastructure.dev`         | Org projects they manage |
| Site Engineer   | `engineer1@summit-infrastructure.dev`   | Assigned projects only |
| Contractor      | `contractor@summit-infrastructure.dev`  | Assigned work only |

The login screen also has one-click demo buttons for these accounts. Log in as two different
roles in two browser windows to see realtime sync and RBAC differences side by side.

---

## Seeded data

Deterministic (`faker.seed(42)`), dev-guarded (refuses `NODE_ENV=production`):
**3 organizations · 20 users · 10 projects · 100 tasks · 20 contractors · 50 materials ·
30 approval requests**, plus phases/milestones, expenses, documents, notifications and audit
logs. Re-running clears and re-seeds.

---

## Tests

```bash
npm test          # API suite via mongodb-memory-server (real replica set, no external DB)
```

Six suites covering exactly what the brief asks for:

| Suite | Proves |
|-------|--------|
| `auth` | Registration, login, refresh rotation, `/me` |
| `rbac` | Each role's allowed/denied endpoints |
| `isolation` | Org A cannot read or mutate Org B's resources |
| `tasks` | Dependency rule (can't complete before prerequisites) · cycle rejection · stale-version 409 |
| `inventory` | **No over-allocation under concurrent requests** · inventory never negative |
| `approvals` | Unauthorized role blocked · history recorded · transitions enforced |

The inventory suite is the headline: it fires simultaneous requests via `Promise.all` and
asserts that exactly the right number succeed and stock never goes negative.

---

## Architecture (in brief)

```
apps/
  api/   Express + Socket.IO backend  (feature modules: model · service · controller · routes)
  web/   React + Vite SPA             (feature folders + shared UI + lib/stores/hooks)
packages/
  shared/  enums, roles, permission matrix, zod schemas, DTOs, lexorank — imported by both ends
```

**Data isolation (3 layers).** (1) Auth puts `organizationId` + `role` on `req.user` from the
JWT. (2) A tenant guard hard-scopes every non-super-admin query to their own org, and every
tenant document carries `organizationId` with org-leading compound indexes. (3) Record-level
policy functions further restrict Site Engineers and Contractors to the projects/work assigned
to them. Super Admin is the only cross-org role.

**Inventory concurrency.** Reservation is a document-atomic conditional update
(`findOneAndUpdate({ availableQuantity: { $gte: qty } }, { $inc: … })`); a null result means
insufficient stock. The create-request + reserve steps run inside a MongoDB transaction
(hence the single-node replica set). The invariant `available = total − reserved − consumed`
can never break, so two concurrent requests for the same limited stock never over-allocate.

Full write-up: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Demo walkthrough (for the screen
recording): [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md).

---

## Decisions & trade-offs

- **npm workspaces monorepo**, not two repos — one `@rockfort/shared` package means the role
  matrix, zod schemas, enums and DTO types are defined **once** and can't drift between client
  and server. The web build aliases the shared package to its TS source (the published build is
  CommonJS, and Rollup can't statically see names re-exported through `export *`).
- **Single-node replica set** in Docker (not a standalone mongod) because multi-document
  transactions require one. A healthcheck runs `rs.initiate()` once on first boot.
- **JWT access + httpOnly refresh cookie** over sessions — stateless API, with a per-user token
  version so refresh tokens can be revoked (logout / forced logout) without server-side session
  storage.
- **Lexorank task ordering** instead of integer positions — concurrent drag-drops insert between
  neighbour ranks without renumbering the whole column, which pairs cleanly with realtime.
- **Optimistic concurrency** (a `version` field) for task edits/moves — a stale write is
  rejected with 409 and the client refetches, rather than silently clobbering a teammate's change.
- **Documents served through an access-checked endpoint**, not public static files. README-noted
  production swap: object storage (S3/MinIO) behind the same authorization check.
- **Redis is optional at runtime** — the cache layer is null-safe, so the API still boots and
  serves (uncached) if Redis is down; it degrades rather than failing.
- **Ports remapped** (Mongo 27018, Redis 6380) to avoid clashing with a default local mongod/redis.

### Security notes

- `.env.example` only — **no real secrets are committed**. Secrets come from the environment;
  the examples are clearly dev placeholders (`openssl rand -hex 48` suggested for real deploys).
- Helmet, CORS allow-list, rate limiting, zod input validation on every mutating route, bcrypt
  password hashing, and mime/size validation on uploads.
- **npm audit:** all critical/high advisories are resolved. One transitive advisory remains in
  the `mongodb` driver pinned by Mongoose 8; it concerns `mongodb+srv://` DNS SRV resolution and
  **does not apply** to this project's non-SRV `mongodb://…` connection string. The remaining
  moderate advisories are confined to dev-only toolchains (Jest/ESLint transitive deps) and never
  ship in the runtime image.

---

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Build shared, then run API + web together (hot reload) |
| `npm run build` | Build shared → api → web |
| `npm test` | Run the API test suite |
| `npm run seed` | Seed demo data + print test logins |
| `npm run lint` | ESLint across the monorepo |
| `npm run typecheck` | Build shared, then typecheck api + web |
| `npm run format` | Prettier write |

---

## Project layout

```
rockfort-it-practical/
├── apps/
│   ├── api/   src/{config,common,middleware,realtime,modules,db} · tests/ · Dockerfile
│   └── web/   src/{components,features,lib,stores,hooks} · Dockerfile · nginx.conf
├── packages/shared/   roles · enums · events · schemas · types · rank
├── docs/              ARCHITECTURE.md · DEMO_SCRIPT.md
├── .github/workflows/ci.yml
├── docker-compose.yml · .env.example
└── package.json  (npm workspaces root)
```
