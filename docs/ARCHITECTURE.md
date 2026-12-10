# Architecture

This document explains how the Rockfort Construction Platform is put together and why. It is
written for an engineer reviewing the codebase.

## 1. Shape of the system

```
┌────────────┐     REST (/api)        ┌──────────────┐     ┌──────────┐
│  React SPA │ ─────────────────────▶ │  Express API │ ──▶ │ MongoDB  │ (replica set)
│  (apps/web)│ ◀───────────────────── │  (apps/api)  │     └──────────┘
│            │     Socket.IO           │              │ ──▶ ┌──────────┐
└────────────┘ ◀═══════════════════▶  └──────────────┘     │  Redis   │ (cache)
                                                            └──────────┘
          ▲                                   ▲
          └────────── @rockfort/shared ───────┘
          (roles, permission matrix, enums, zod schemas, DTO types, lexorank)
```

An **npm workspaces** monorepo with three packages:

- `packages/shared` — the contract. Role enum + permission matrix, domain enums, Socket.IO event
  names, zod validation schemas, DTO interfaces, and the lexorank helper. Both the API and the web
  app import it, so the rules are defined exactly once and cannot drift.
- `apps/api` — Express + TypeScript + Mongoose + Socket.IO backend.
- `apps/web` — React + Vite SPA.

## 2. Backend module layout

Feature-module architecture. Each module owns its slice end to end:

```
apps/api/src/
├── config/      env (zod-validated) · db · redis · logger (pino)
├── common/      errors (AppError) · http envelope · scope · policy · serialize
│                · mongoose plugins · utils (asyncHandler, queryBuilder, tokens, password, transaction)
├── middleware/  auth · authorize · tenant · validate · errorHandler · rateLimit · upload (multer)
├── realtime/    socket (JWT handshake, rooms, state recovery) · emit helpers
├── modules/     organizations · users · projects(+milestones) · tasks · materials(+requests)
│                · approvals · contractors(+invoices) · expenses · documents · notifications
│                · activity · dashboard
├── db/seed/     deterministic seeder
├── app.ts       express assembly (helmet, cors, rate-limit, routes, error handler)
└── server.ts    http + socket.io bootstrap
```

A module is typically `model.ts` (Mongoose schema) · `service.ts` (business logic, the only place
that touches the DB) · `controller.ts` (thin HTTP adapter) · `routes.ts` (wiring + middleware).
Controllers never contain business logic; services never touch `req`/`res`.

### Request lifecycle

```
route → authenticate → resolveTenant → authorize(permission) → validate(zodSchema) → controller → service → model
                                                                                           │
                                                           errorHandler ◀── throws AppError ┘
```

- **authenticate** verifies the JWT access token and populates `req.user` (`{ id, organizationId,
  role }`).
- **resolveTenant** sets `req.tenantId` and, for non-super-admins, binds all subsequent queries to
  their organization.
- **authorize(permission)** checks the permission matrix for `req.user.role`.
- **validate(schema, 'body'|'query')** runs the shared zod schema; failures become a 400 with
  field errors via the central error handler.
- The service receives a **scope** object (`buildScope`/`buildReadScope`) carrying the tenant and
  actor, so it can apply both tenant and record-level filters.

## 3. Multi-tenancy & data isolation

Shared database, shared collections, every tenant document carries `organizationId`. Isolation is
enforced in **three layers** so a bug in one is backstopped by the next:

1. **Auth layer** — `organizationId` comes from the signed JWT, not from any client input.
2. **Tenant guard** — `resolveTenant` + `tenantFilter(req)` inject `organizationId` into every
   query for non-super-admins. Compound indexes lead with `organizationId`.
3. **Record-level policy** — `common/policy.ts` further restricts Site Engineers and Contractors
   to the projects/work assigned to them (`projectScopeFilter`, `assertProjectAccess`). A manager
   sees their org's projects; an engineer sees only assigned ones; a contractor only their work.

**Super Admin** is the only role that crosses org boundaries (`isCrossOrgRole`). The `isolation`
test suite asserts that a user from Org A receives 403/404 for Org B resources regardless of role.

## 4. RBAC

Five roles in `packages/shared/src/roles.ts`:

```
SUPER_ADMIN → ORG_ADMIN → PROJECT_MANAGER → SITE_ENGINEER → CONTRACTOR
```

A `PERMISSION_MATRIX: Record<Role, Permission[]>` maps each role to permission strings
(`project:create`, `task:update`, `material:request`, `material:approve`, `invoice:approve`,
`milestone:approve`, …). `authorize(permission)` enforces at the route; `roleHasPermission()` is
reused on the client (`useCan`) purely to hide UI the user can't use — the server remains the sole
source of truth. Approvals additionally check a **per-type** permission inside the service, so no
role can act on an approval stage it may not touch even though one route serves all types.

## 5. Tasks & the Kanban board

Task document: `project`, `phase`, `title`, `status`, `priority`, `assignees`, `dueDate`,
`dependencies[]`, `comments[]`, `attachments[]`, `rank`, `version`.

- **Ordering** uses **lexorank** (`rank` is a lexicographic string). Inserting a card computes a
  rank *between* its neighbours (`rankBetween`), so concurrent moves don't need to renumber a whole
  column — which matters under realtime.
- **Dependency rule** — a task cannot move to `DONE` while any dependency is not `DONE`
  (`assertDependenciesComplete`). Adding a dependency runs a DFS cycle check (`wouldCreateCycle`)
  and rejects circular graphs.
- **Optimistic concurrency** — every mutation carries the task's `version`. The update is a
  `findOneAndUpdate({ _id, version }, { …, $inc: { version: 1 } })`; a null result means someone
  else changed it first → **409 Conflict**, and the client refetches instead of clobbering.

On the client, a drag moves the card across columns in local state immediately (optimistic), then
persists the final position with neighbour ranks; on error it rolls back by re-syncing to the
authoritative server state.

## 6. Realtime (Socket.IO)

- **Handshake auth** — the socket authenticates with the same JWT access token; unauthenticated
  sockets are rejected.
- **Rooms** — `org:{id}`, `project:{id}`, `user:{id}`. Clients join a project room when viewing its
  board; the server broadcasts task/comment/material/approval/notification events to the relevant
  room only.
- **Conflict handling** — authoritative state always wins. Any task event re-syncs the board query;
  optimistic-version 409s keep concurrent editors consistent.
- **Recovery** — Socket.IO reconnection + `connectionStateRecovery`; on reconnect the client
  invalidates affected React Query caches to resync anything it missed while offline.

## 7. Inventory concurrency — the headline scenario

Material document tracks `totalQuantity`, `reservedQuantity`, `availableQuantity`,
`consumedQuantity`, with the invariant **`available = total − reserved − consumed`**.

Reservation is a single **document-atomic** conditional update:

```ts
Material.findOneAndUpdate(
  { _id, organizationId, availableQuantity: { $gte: qty } },  // guard
  { $inc: { reservedQuantity: qty, availableQuantity: -qty } },
  { new: true },
);
```

Because the `$gte` guard and the `$inc` happen atomically in one document, two simultaneous
requests can **never** both succeed past the available stock — the second sees the already-decremented
value and its guard fails, yielding a clean rejection (422) instead of a negative balance. The
multi-step "create request record **and** reserve stock" flow runs inside a **MongoDB transaction**
(`withTransaction`), which is why Mongo runs as a single-node replica set. On approval the reserved
quantity is converted to consumed; on rejection/cancel it is released back to available.

The `inventory` test suite proves it: e.g. two concurrent 60-of-100 requests → exactly one 201 and
one 422; twenty concurrent 10-unit requests against 100 stock → exactly ten succeed; a write-off
that would push stock negative is rejected.

## 8. Approvals

A generic approval model serves three types: `MATERIAL_REQUEST`, `CONTRACTOR_INVOICE`, `MILESTONE`.
Each carries an immutable `history[]` (`{ reviewerId, reviewerName, action, comment, at }`). A
single `/approvals/:id/decision` route handles all types; the service maps type → required
permission (`PERMISSION_BY_TYPE`) and dispatches the side effect (consume stock, mark invoice paid,
complete milestone) on approve, or releases/rejects otherwise.

## 9. Dashboard, search & indexes

- **Dashboard** metrics (projects, active sites, contractors, pending tasks, delayed milestones,
  material requests, estimated budget vs. actual expense, overall progress, budget-by-project,
  tasks-by-status, over-budget projects) are computed with MongoDB aggregation pipelines and cached
  in **Redis** with a short TTL keyed by org. The cache is null-safe — if Redis is down the API
  computes fresh.
- **Search / filter / pagination** — one reusable `paginate()` query-builder parses
  `search/sort/page/limit/filter[...]`, applied across projects, tasks, materials, contractors and
  activity, backed by text + org-leading compound indexes. List endpoints return a uniform
  `Paginated<T>` envelope.

## 10. Documents, notifications, audit

- **Documents** — multer upload with a mime whitelist (images, PDF, blueprints) and size limit;
  metadata in Mongo, bytes on a mounted volume. Downloads go through an **authenticated,
  access-checked** endpoint, not public static serving. Production swap (noted): S3/MinIO behind the
  same check.
- **Notifications** — persisted and pushed to the user's personal socket room; a realtime bell in
  the UI.
- **Audit log** — a central activity service writes immutable entries (actor, action, resourceType,
  resourceId, summary, org, timestamp) for meaningful mutations.

## 11. Testing

Jest + ts-jest + supertest + **mongodb-memory-server in replica-set mode** (so transactions work
without any external DB — CI needs nothing but Node). Suites: `auth`, `rbac`, `isolation`, `tasks`,
`inventory`, `approvals`. See the table in the README for exactly what each proves.

## 12. Build & deployment

- **API image** — multi-stage Node Alpine, non-root user, runs the compiled `dist`.
- **Web image** — builds the Vite bundle (vendor chunk-split), then serves it from nginx which
  reverse-proxies `/api` and `/socket.io` to the API container.
- **docker-compose** — Mongo (self-initializing single-node replica set via healthcheck), Redis,
  API, web, plus a one-shot `seed` service under the `tools` profile.
- **CI** (GitHub Actions) — install → build shared → lint → typecheck → test → build, with the
  MongoDB memory-server binary cached between runs.
