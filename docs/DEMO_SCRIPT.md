# Demo script (5–10 min screen recording)

A scene-by-scene walkthrough for the required screen recording. It is ordered to tell a story:
isolation → RBAC → realtime → **the concurrency scenario** → approvals → dashboard. Timings are a
guide; the whole thing fits comfortably in 8 minutes.

## Before you hit record

```bash
cp .env.example .env
docker compose up -d --build
docker compose --profile tools run --rm seed     # note the printed logins
```

- Open **http://localhost:5173**.
- Have **two browser windows** side by side (use a normal window + an incognito window so they hold
  separate sessions). Call them **Window A** and **Window B**.
- Keep a terminal visible for the concurrency scene.
- All demo accounts use password **`Password123!`**.

---

## Scene 1 — Login & roles (0:00–0:45)

- Show the login screen and the one-click demo buttons.
- In **Window A**, log in as **Org Admin** — `admin@summit-infrastructure.dev`.
- Point out the navigation: an admin sees Projects, Materials, Approvals, Contractors, Activity,
  Dashboard. Mention RBAC is driven by the shared permission matrix.

## Scene 2 — Multi-tenant isolation (0:45–1:45)

- As the Org Admin, open the **Projects** list — note these all belong to *Summit Infrastructure*.
- Copy a project's URL (it contains that project's id).
- In **Window B**, log in as an **Org Admin of a different org** —
  `admin@keystone-builders.dev` — and paste the Summit project URL.
- Show that it does **not** load (403/404). *"Isolation is enforced server-side across three layers,
  not just hidden in the UI — proven by the isolation test suite."*

## Scene 3 — RBAC differences (1:45–2:45)

- In **Window B**, log in as a **Site Engineer** — `engineer1@summit-infrastructure.dev`.
- Show the engineer sees only **assigned** projects, and that create/manage actions available to the
  admin are absent for the engineer.
- Open a project → **Task board**. Briefly show the Kanban columns and a card with a priority badge,
  assignees and a dependency count.

## Scene 4 — Realtime Kanban + optimistic updates (2:45–4:00)

- Put **Window A** (Org Admin or PM) and **Window B** (same project board) side by side.
- In **Window A**, drag a card from *To do* to *In progress*. It moves instantly (optimistic) and
  appears in **Window B** within a moment (Socket.IO broadcast). No refresh.
- Create a task in **Window A** with a **dependency** on another task (pick a prerequisite in the
  dialog). Show it appears live in Window B.
- Try to drag that dependent task to **Done** while its prerequisite isn't done → it's **rejected**
  with a toast. *"A task can't complete before its prerequisites; the rule lives on the server."*

## Scene 5 — ⭐ Inventory concurrency (4:00–5:30) — the headline

This is the scenario the brief centers on: two site engineers request the same limited stock at the
same time; the system must never over-allocate.

**Option A — in the UI (visual):**

- In **Window A**, go to **Materials**. Pick a material and note its *Available* quantity (say 100).
- Open the **Request** dialog in both windows for the **same** material, each asking for **60**.
- Submit both as fast as you can. One succeeds (stock reserved); the other is rejected ("insufficient
  stock"). Available never goes below zero.

**Option B — prove it under true concurrency (terminal):** show the test that fires simultaneous
requests and asserts no over-allocation:

```bash
npm test -w @rockfort/api -- inventory
```

Narrate the key assertion: *N* concurrent requests for the same limited stock → exactly the right
number succeed, the rest get a clean 422, and the quantity is never negative — because reservation
is a single atomic conditional `$inc` guarded by `availableQuantity >= qty`, with the multi-step flow
wrapped in a MongoDB transaction.

## Scene 6 — Approvals with history (5:30–6:30)

- The material request from Scene 5 created a **MATERIAL_REQUEST** approval.
- In **Window A** as Org Admin / PM, open **Approvals** → the pending item → **Approve**.
- Show the stock move from *reserved* to *consumed* back on the Materials page.
- Reopen the approval's **History** to show the immutable audit trail (who decided, when).
- Mention the same workflow covers contractor invoices and milestone completions, each with a
  per-type permission check.

## Scene 7 — Dashboard & budgets (6:30–7:15)

- Open the **Dashboard**. Walk through the stat tiles and the Recharts charts: budget vs. actual by
  project, tasks by status.
- Point out any **over-budget** project flagged in red. Mention these aggregations are cached in
  Redis.

## Scene 8 — Audit log + wrap (7:15–8:00)

- Open **Activity** to show the immutable audit log filling in from the actions just performed.
- Close by naming the engineering decisions: one shared contract package, three-layer tenant
  isolation, atomic + transactional inventory, lexorank + optimistic-version Kanban over realtime,
  and full test coverage of all of it.

---

## One-liners worth saying

- *"The permission matrix and zod schemas live in one shared package, so client and server can't
  disagree."*
- *"Isolation is three layers deep — a bug in one is caught by the next — and the tests prove Org A
  can't touch Org B."*
- *"Over-allocation is impossible because the reservation is a single atomic guarded `$inc`, not a
  read-then-write."*
- *"Stale edits get a 409 and refetch instead of silently overwriting a teammate."*
