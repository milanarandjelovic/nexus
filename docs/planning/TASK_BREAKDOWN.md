# Task breakdown

Smaller, related tasks for delivery. Milestones and order follow [MASTER_IMPLEMENTATION_PLAN.md](./MASTER_IMPLEMENTATION_PLAN.md) and [../roadmap.md](../roadmap.md).

**Slice pattern (Phase 1):** schema → migration → queries → Zod → UI → verify (`turbo` lint/types/build).

---

## Phase 0 — M0.1 Database foundation

### M0.1-A — Scaffold `@nexus/db`

| ID      | Task                                                                                                      | Packages                      |
| ------- | --------------------------------------------------------------------------------------------------------- | ----------------------------- |
| M0.1-A1 | Create `packages/db` with `package.json` (`@nexus/db`), `tsconfig`, ESLint/Prettier aligned with monorepo | `@nexus/db`, `tooling/*`      |
| M0.1-A2 | Add deps: `drizzle-orm`, `drizzle-kit`, `postgres`; dev scripts stubs                                     | `@nexus/db`                   |
| M0.1-A3 | Add `drizzle.config.ts` pointing at `src/schema` and `drizzle/migrations`                                 | `@nexus/db`                   |
| M0.1-A4 | Wire Turbo tasks: `lint`, `check-types`, `db:generate`, `db:migrate`                                      | root, `@nexus/db`             |
| M0.1-A5 | Export `db` client from `src/index.ts` (env from `@nexus/schemas` once ready)                             | `@nexus/db`, `@nexus/schemas` |

**Depends on:** nothing. **Blocks:** all other M0.1 groups.

---

### M0.1-B — Core schema (TypeScript)

| ID      | Task                                                                                                     | Packages    |
| ------- | -------------------------------------------------------------------------------------------------------- | ----------- |
| M0.1-B1 | `users.ts` — Auth.js-compatible columns + `password_hash`                                                | `@nexus/db` |
| M0.1-B2 | `auth.ts` — adapter tables (`accounts`, `sessions`, `verification_tokens`, …)                            | `@nexus/db` |
| M0.1-B3 | `workspaces.ts`                                                                                          | `@nexus/db` |
| M0.1-B4 | `workspace-members.ts` — `user_id`, `workspace_id`, `role` enum (all six values; V1 writes `owner` only) | `@nexus/db` |
| M0.1-B5 | `business-settings.ts` — `workspace_id` unique; `timezone`, `week_starts_on`, `invoice_number_format`    | `@nexus/db` |
| M0.1-B6 | `schema/index.ts` — relations + re-exports                                                               | `@nexus/db` |

**Depends on:** M0.1-A. **Blocks:** M0.1-C.

---

### M0.1-C — First migration

| ID      | Task                                                                      | Packages    |
| ------- | ------------------------------------------------------------------------- | ----------- |
| M0.1-C1 | Local Postgres running; `DATABASE_URL` in `.env.local`                    | dev env     |
| M0.1-C2 | `db:generate` — review SQL (UUID, FKs, indexes, `workspace_members.role`) | `@nexus/db` |
| M0.1-C3 | `db:migrate` locally; commit migration under `drizzle/migrations/`        | `@nexus/db` |

**Depends on:** M0.1-B. **Blocks:** M0.1-D, E.

---

### M0.1-D — Workspace context queries

| ID      | Task                                                                                               | Packages                                        |
| ------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| M0.1-D1 | `resolveWorkspaceContextForUser(userId)` — load membership, return `{ userId, workspaceId, role }` | `@nexus/db`                                     |
| M0.1-D2 | Unit/integration smoke: user with membership returns workspace; no membership errors clearly       | `@nexus/db`                                     |
| M0.1-D3 | Document query convention: all future helpers are reached through `scoped(ctx)` (ADR-022)          | `@nexus/db` (docs comment or README in package) |
| M0.1-D4 | `scoped(ctx)` entry point + lint rule: no table imports outside `@nexus/db/queries`                | `@nexus/db`, `tooling/*`                        |
| M0.1-D5 | Convention + helper for composite FKs `(workspace_id, parent_id)`; `UNIQUE (workspace_id, id)`     | `@nexus/db`                                     |

**Depends on:** M0.1-C. **Blocks:** M0.2, Phase 1.

---

### M0.1-E — Bootstrap owner + workspace

| ID      | Task                                                                                                                     | Packages         |
| ------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| M0.1-E1 | Extend `@nexus/schemas` — `DATABASE_URL`, `OWNER_EMAIL`                                                                  | `@nexus/schemas` |
| M0.1-E2 | `db:bootstrap` script — insert user, workspace, `workspace_members` (owner), `business_settings`                         | `@nexus/db`      |
| M0.1-E3 | Optional: set initial `password_hash` via script flag for Credentials login                                              | `@nexus/db`      |
| M0.1-E4 | Document bootstrap in [LOCAL_SETUP.md](../development/LOCAL_SETUP.md) (already outlined — verify commands match scripts) | `docs`           |

**Depends on:** M0.1-C, E1. **Blocks:** M0.2.

---

### M0.1-F — Web package wiring

| ID      | Task                                                        | Packages     |
| ------- | ----------------------------------------------------------- | ------------ |
| M0.1-F1 | `@nexus/web` → `workspace:*` dependency on `@nexus/db`      | `@nexus/web` |
| M0.1-F2 | Optional: `/api/health` or server route — DB ping           | `@nexus/web` |
| M0.1-F3 | `turbo` lint + check-types for `@nexus/db` and `@nexus/web` | CI local     |

**Depends on:** M0.1-A, M0.1-C. **Can parallel:** with M0.1-D, E.

---

### M0.1-G — M0.1 done checklist

- [ ] Migrate on clean DB succeeds
- [ ] Bootstrap creates exactly one owner + one workspace
- [ ] `resolveWorkspaceContextForUser` returns workspace for bootstrapped user
- [ ] No business domain tables yet (by design)
- [ ] M0.1-H done: CI green on a clean checkout

---

### M0.1-H — Quality baseline ([ADR-024](../DECISIONS.md#adr-024--quality-baseline-from-m01-tests-ci-backups-observability))

| ID      | Task                                                                                               | Packages           |
| ------- | -------------------------------------------------------------------------------------------------- | ------------------ |
| M0.1-H1 | `bun test` wired as a Turbo `test` task; first unit tests                                          | root, all packages |
| M0.1-H2 | Integration test harness on real Postgres (Testcontainers or CI service) — migrate, seed, truncate | `@nexus/db`        |
| M0.1-H3 | Tenancy test: two seeded workspaces; cross-workspace read/write fails (ADR-022)                    | `@nexus/db`        |
| M0.1-H4 | CI workflow: install, lint, check-types, build, migrate on empty DB, test                          | root               |
| M0.1-H5 | Error tracking (Sentry or equivalent) + structured server logger                                   | `@nexus/web`       |
| M0.1-H6 | Playwright scaffold; first test = login flow (after M0.2)                                          | `@nexus/web`       |

**Depends on:** M0.1-A, C. **Can parallel:** with D, E, F.

---

## Phase 0 — M0.2 Auth.js (owner only)

**Prerequisite:** M0.1-E bootstrap completed.

### M0.2-A — Auth.js setup

| ID      | Task                                                                   | Packages                  |
| ------- | ---------------------------------------------------------------------- | ------------------------- |
| M0.2-A1 | Install Auth.js + Drizzle adapter in `@nexus/web`                      | `@nexus/web`              |
| M0.2-A2 | Configure adapter to shared `users` / auth tables in `@nexus/db`       | `@nexus/web`, `@nexus/db` |
| M0.2-A3 | Env: `AUTH_SECRET`, `APP_URL`, Google + email vars in `@nexus/schemas` | `@nexus/schemas`          |
| M0.2-A4 | Auth route handler(s) per App Router pattern                           | `@nexus/web`              |

**Depends on:** M0.1 complete.

---

### M0.2-B — Owner-only guards

| ID      | Task                                                                    | Packages                  |
| ------- | ----------------------------------------------------------------------- | ------------------------- |
| M0.2-B1 | `signIn` callback — reject if email ≠ `OWNER_EMAIL` or user row missing | `@nexus/web`              |
| M0.2-B2 | Block extra users — `createUser` or equivalent V1 guard                 | `@nexus/web`              |
| M0.2-B3 | Credentials provider — verify hash on bootstrapped user only            | `@nexus/web`, `@nexus/db` |

**Depends on:** M0.2-A.

---

### M0.2-C — Providers

| ID      | Task                                                                                                                                                | Packages                  |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| M0.2-C1 | Google provider — redirect URIs for `APP_URL`                                                                                                       | `@nexus/web`              |
| M0.2-C2 | Email provider (magic link) — dev mail catcher or SMTP/Resend. _Removed if [ADR-025](../DECISIONS.md#adr-025--owner-sign-in-hardening) is accepted_ | `@nexus/web`              |
| M0.2-C4 | _If ADR-025 accepted:_ second factor (passkey or TOTP) for password sign-in; failed-login lockout                                                   | `@nexus/web`, `@nexus/db` |
| M0.2-C3 | Smoke: each provider signs in as bootstrapped owner only; strangers rejected                                                                        | manual / test             |

**Depends on:** M0.2-B.

---

### M0.2-D — Login UX + session use

| ID      | Task                                                                                | Packages                  |
| ------- | ----------------------------------------------------------------------------------- | ------------------------- |
| M0.2-D1 | Login page only (no registration)                                                   | `@nexus/web`              |
| M0.2-D2 | Post-auth redirect (e.g. dashboard placeholder)                                     | `@nexus/web`              |
| M0.2-D3 | Server example: `auth()` → `resolveWorkspaceContextForUser` → workspace-scoped read | `@nexus/web`, `@nexus/db` |
| M0.2-D4 | Protected layout — unauthenticated → login                                          | `@nexus/web`              |

**Depends on:** M0.2-C.

---

### M0.2-G — M0.2 done checklist

- [ ] No public signup
- [ ] Wrong email / unknown user cannot sign in
- [ ] Session available server-side with correct `workspaceId`
- [ ] Tenancy not created on login

---

## Phase 0 — M0.3 Platform services

Must be done before P1.5 (invoicing). Can run in parallel with P1.1–P1.4.

### M0.3-A — Background jobs ([ADR-018](../DECISIONS.md#adr-018--background-jobs))

| ID      | Task                                                                              | Packages            |
| ------- | --------------------------------------------------------------------------------- | ------------------- |
| M0.3-A1 | Confirm runner (pg-boss worker vs Vercel Cron) — update ADR-018 status            | `docs`              |
| M0.3-A2 | `@nexus/jobs` package: queue setup, typed job definitions, idempotency-key helper | `@nexus/jobs`       |
| M0.3-A3 | Worker entry point (or authenticated cron route) + Turbo `dev` task               | `@nexus/jobs`, root |
| M0.3-A4 | Outbound email job (transport from env) used by later modules                     | `@nexus/jobs`       |

### M0.3-B — File storage ([ADR-019](../DECISIONS.md#adr-019--file-storage))

| ID      | Task                                                                       | Packages                 |
| ------- | -------------------------------------------------------------------------- | ------------------------ |
| M0.3-B1 | Confirm provider; `STORAGE_*` env in `@nexus/schemas`; MinIO for local dev | `@nexus/schemas`, `docs` |
| M0.3-B2 | `files` schema + migration                                                 | `@nexus/db`              |
| M0.3-B3 | `storage` module: `put`, `getSignedUrl`, `delete`; size/type limits        | `@nexus/web` (server)    |
| M0.3-B4 | Logo upload on ST2 → `business_settings.logo_file_id`                      | `@nexus/web`             |

### M0.3-C — PDF rendering ([ADR-020](../DECISIONS.md#adr-020--pdf-rendering))

| ID      | Task                                                                        | Packages     |
| ------- | --------------------------------------------------------------------------- | ------------ |
| M0.3-C1 | Confirm library; branded document header component shared with ST4 preview  | `@nexus/web` |
| M0.3-C2 | Render-and-store helper: render → `files` (`document_pdf`) → return file id | `@nexus/web` |

### M0.3-D — Backups ([ADR-024](../DECISIONS.md#adr-024--quality-baseline-from-m01-tests-ci-backups-observability))

| ID      | Task                                                                             | Packages |
| ------- | -------------------------------------------------------------------------------- | -------- |
| M0.3-D1 | Daily automated production backups (provider PITR or `pg_dump` job to storage)   | infra    |
| M0.3-D2 | Restore runbook in `docs/development/BACKUP_AND_RESTORE.md`; restore tested once | `docs`   |

---

## Phase 1 — Freelancer modules (repeat per domain)

Use the same **5-step slice** for each domain below. Split each domain into tasks **P1.x-S1 … P1.x-S5**.

| Domain                         | ID prefix | Schema file(s)                                 | Notes                                                                                                                                   |
| ------------------------------ | --------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| App shell + workspace settings | P1.1      | `workspaces`, `business-settings`              | Screens **S1, W0, ST0, ST2–ST5** (ST1 merged into ST2) ([IA_AND_SCREENS.md](../product/IA_AND_SCREENS.md)); logo on `business_settings` |
| Clients                        | P1.2      | `clients`                                      |                                                                                                                                         |
| Projects                       | P1.3      | `projects`, `tasks`, `milestones`              | Includes `billing_model` + billing columns (ADR-010); milestone amounts                                                                 |
| Time entries + timer           | P1.4      | `time-entries`                                 | Depends on projects/tasks; live timer, timesheet — see P1.4 below                                                                       |
| Invoicing                      | P1.5      | `invoices`, `invoice-items`                    | Transactions; PDF branding from `business_settings`                                                                                     |
| Payments                       | P1.6      | `payments`                                     | With P1.5; UI is a tab under Invoices (ADR-012)                                                                                         |
| Pipeline                       | P1.7      | `opportunities`                                | Formerly Leads; optional `client_id` (ADR-011)                                                                                          |
| Activity timeline              | P1.8      | `activities`                                   | Formerly Outreach; timeline on C2/L2 + D1 Follow up (ADR-011)                                                                           |
| Proposals + share              | P1.9      | `proposals`                                    | External share/export                                                                                                                   |
| Contracts + share              | P1.10     | `contracts`                                    | Same pattern as proposals                                                                                                               |
| Expenses                       | P1.11     | `expenses`                                     |                                                                                                                                         |
| Tax + FX                       | P1.12     | `tax-profiles`, `exchange-rates`               | UI at **`/settings/finance` (ST5/F2)**; Finance nav (F1) = reports                                                                      |
| Activity logs                  | P1.13     | `activity-logs`                                |                                                                                                                                         |
| Automations (optional)         | P1.14     | `automations`                                  | Defer if not needed                                                                                                                     |
| Rate overrides (1c)            | P1.15     | `work-types`, `billing-rates`                  | ADR-026 — see P1.15 below                                                                                                               |
| Project templates (1c)         | P1.16     | `project-templates`                            | See P1.16 below                                                                                                                         |
| Income goal + capacity (1c)    | P1.17     | `business-settings`, `time-off`                | See P1.17 below                                                                                                                         |
| Calendar → time (1c)           | P1.18     | `calendar-connections`, `calendar-suggestions` | ADR-027 — see P1.18 below                                                                                                               |

### Per-domain substeps (template)

| Step   | Task                                                                |
| ------ | ------------------------------------------------------------------- |
| **S1** | Drizzle schema + `workspace_id` + indexes                           |
| **S2** | `db:generate` — review migration — `db:migrate`                     |
| **S3** | `queries/*` — list/get/create/update/delete scoped by `workspaceId` |
| **S4** | Zod DTOs in `@nexus/schemas`; server actions or routes              |
| **S5** | Owner UI in `apps/web`; lint + types + manual smoke                 |

### P1.4 — Time tracking (detail)

Core V1 feature: keep time per project. UX spec: [IA_AND_SCREENS.md → Time tracking behaviour](../product/IA_AND_SCREENS.md#time-tracking-behaviour-v1).

| ID       | Task                                                                                                                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1.4-S1  | `time-entries` schema (columns in [DATABASE_SCHEMA.md](../architecture/DATABASE_SCHEMA.md#time_entries-planned-columns)); `estimate_minutes` on projects/tasks; partial unique index for one running timer |
| P1.4-S2  | Migration generate/review/migrate                                                                                                                                                                          |
| P1.4-S3a | Queries: list by week/day range, filter project/task/billable; totals per day, project, task                                                                                                               |
| P1.4-S3b | Timer queries: `getRunningTimer`, `startTimer` (stops any running one in the same transaction), `stopTimer`, `resumeFromEntry`                                                                             |
| P1.4-S3c | Timesheet upsert: set duration for project+task+day (create/adjust manual entry)                                                                                                                           |
| P1.4-S4  | Zod: duration parser (`2.5`, `2:30`, `2h 30m`), entry create/update, timer start/stop DTOs                                                                                                                 |
| P1.4-S5a | UI: Timer Bar on `/time` + header running-timer chip (app shell)                                                                                                                                           |
| P1.4-S5b | UI: TM1 list grouped by day, ▶ resume / ■ stop per row, weekly summary strip                                                                                                                               |
| P1.4-S5c | UI: TM1-W timesheet grid with editable cells, daily/week totals                                                                                                                                            |
| P1.4-S5d | UI: P2 Time tab — timer scoped to project, time by task vs estimate, recent entries                                                                                                                        |
| P1.4-S5e | UI: TM2 Log time modal (manual entry)                                                                                                                                                                      |

“Create invoice from time” is wired in P1.5 (invoice items reference entries).

Time grouping by day/week uses `business_settings.timezone` and `week_starts_on` (ADR-017).

### P1.5 — Invoicing (detail)

Rules: [ADR-015](../DECISIONS.md#adr-015--issued-invoices-sequential-numbers-immutability-snapshots), [ADR-016](../DECISIONS.md#adr-016--money-precision-and-rounding), [ADR-021](../DECISIONS.md#adr-021--public-share-links).

| ID       | Task                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| P1.5-S1a | `invoices`, `invoice-items` schema incl. number, status, snapshots, `pdf_file_id`, `version`, `kind = credit_note`   |
| P1.5-S1b | `document-sequences`, `share-links` schema; trigger rejecting edits on issued invoices                               |
| P1.5-S3a | Money module: line tax, rounding, totals, FX → `base_total` — unit tests first                                       |
| P1.5-S3b | `issueInvoice` transaction: lock sequence, number, snapshot, totals, FX, render + store PDF, `activity_logs` row     |
| P1.5-S3c | `voidInvoice`, `createCreditNote` (own sequence, references original)                                                |
| P1.5-S3d | Share link create / revoke / resolve; public route rate limit + `viewed` event                                       |
| P1.5-S4  | Zod DTOs; optimistic `version` check → 409                                                                           |
| P1.5-S5  | I1–I4 UI; ⋯ menu on issued invoices = Void / Issue credit note (no Delete); concurrency conflict banner              |
| P1.5-T   | Integration tests: numbers gap-free under concurrent issue; issued invoice cannot change; snapshot survives ST2 edit |

### P1.x — Cross-cutting (MVP cut)

| ID     | Task                                                                                                   |
| ------ | ------------------------------------------------------------------------------------------------------ |
| P1.X-1 | `archived_at` on clients/projects/tasks; Archived filter chip; delete only when unreferenced (ADR-023) |
| P1.X-2 | Full data export (JSON + CSV + files zip) from Settings › Account, built as a background job           |
| P1.X-3 | Playwright tests for critical flows 1, 4, 5, 8, 10 (IA_AND_SCREENS)                                    |

**MVP cut (Phase 1a):** P1.1 → P1.2 → P1.3 (hourly + fixed fee) → P1.4 → P1.5–P1.6 → D1 Chase + Bill → P1.X. Use it for a real month, then Phase 1b.

**Suggested order:** P1.1 (shell + ST0, ST2–ST5) → P1.2 → P1.3–P1.4 → P1.5–P1.6 → P1.X → _(Phase 1b)_ retainer billing → P1.7–P1.10 → P1.11–P1.12 → P1.13 → P1.14 (optional) → _(Phase 1c)_ P1.15 → P1.16 → P1.17 → P1.18.

---

## Phase 1c — Freelancer productivity

### P1.15 — Rate overrides ([ADR-026](../DECISIONS.md#adr-026--rate-overrides-by-work-type-and-client))

| ID        | Task                                                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------------------------------- |
| P1.15-S1a | `work_types` schema; `work_type_id` on `tasks` and `time_entries`                                                          |
| P1.15-S1b | `billing_rates` schema — check exactly one of `client_id` / `project_id`; unique per (scope, work type)                    |
| P1.15-S1c | `clients.default_hourly_rate`, `business_settings.default_hourly_rate`                                                     |
| P1.15-S3a | `resolveRate(entry)` — project × work type → client × work type → `projects.hourly_rate`; unit tests for every branch      |
| P1.15-S3b | Use `resolveRate` in P2 _Ready to bill_, I3 drawer, D1 _Bill_; group lines by project × work type × rate; snapshot on line |
| P1.15-S5a | Settings › Finance: work types list (add, rename, archive)                                                                 |
| P1.15-S5b | C3 default rate + _Rates by work type_ section on C2; P3/P2 project rates by work type                                     |
| P1.15-S5c | Work type picker on T2, TM2, Timer Bar and timesheet rows                                                                  |

### P1.16 — Project templates

| ID        | Task                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| P1.16-S1  | `project_templates`, `project_template_tasks`, `project_template_milestones` schema                                                 |
| P1.16-S3a | `createProjectFromTemplate` (one transaction): project + tasks + milestones; milestone amounts from % of budget; dates from offsets |
| P1.16-S3b | `saveProjectAsTemplate` from an existing project (copies structure, never time or invoices)                                         |
| P1.16-S5a | Settings › Templates (ST6): list, edit, duplicate, archive                                                                          |
| P1.16-S5b | P3 _Start from template_ picker; P2 ⋯ _Save as template_; PR2-SET template choice                                                   |

### P1.17 — Income goal and capacity

| ID        | Task                                                                                                                          |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| P1.17-S1a | `business_settings.monthly_income_goal` (base currency), `weekly_capacity_minutes`, `working_days`                            |
| P1.17-S1b | `time_off` schema (start date, end date, note)                                                                                |
| P1.17-S3a | Income query: month-to-date invoiced (`base_total` of issued invoices, net of credit notes) + ready to bill + retainer drafts |
| P1.17-S3b | Capacity query per week (next 8 weeks): available, booked, logged — rules in IA_AND_SCREENS                                   |
| P1.17-S5a | Settings › Finance: goal, weekly capacity, working days                                                                       |
| P1.17-S5b | Reports _Income goal_ tile + D1 summary line                                                                                  |
| P1.17-S5c | TM1-C capacity view (`/time?view=capacity`) with time-off editor                                                              |

### P1.18 — Calendar → time ([ADR-027](../DECISIONS.md#adr-027--calendar--time-suggestions-google-calendar-read-only))

| ID        | Task                                                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| P1.18-S1a | `calendar_connections` (selected calendar ids, last sync), `calendar_suggestions` schema; `time_entries.source` adds `calendar`  |
| P1.18-S1b | `clients.email_domains`; `calendar_rules` (keyword → project)                                                                    |
| P1.18-S3a | Google incremental consent (`calendar.events.readonly`, offline) on the owner’s `accounts` row; disconnect = revoke + purge      |
| P1.18-S3b | Daily sync job (workspace tz): fetch yesterday, filter, de-duplicate against logged time, match, upsert suggestions; “Check now” |
| P1.18-S3c | Accept / edit & accept / dismiss; 14-day cleanup job                                                                             |
| P1.18-S5a | ST3: Connect Google Calendar, choose calendars, keyword rules                                                                    |
| P1.18-S5b | TM1 _From your calendar_ strip above yesterday’s entries                                                                         |
| P1.18-T   | Tests with a mocked Calendar API: filters, overlap de-duplication, matching, idempotent re-sync                                  |

---

## Phase 2 — Hardening (split)

| ID   | Task                                                                         |
| ---- | ---------------------------------------------------------------------------- |
| P2.1 | ~~CI job~~ — moved to M0.1-H4                                                |
| P2.2 | ~~Backup/restore runbook~~ — moved to M0.3-D; repeat restore drill quarterly |
| P2.3 | Auth rate limits + share-link security review                                |
| P2.4 | Index audit on `workspace_id` FK columns                                     |

---

## Later — SaaS (not V1)

Track in [../roadmap.md](../roadmap.md) “Later”; do not break into V1 tasks.

---

## Related docs

- [MASTER_IMPLEMENTATION_PLAN.md](./MASTER_IMPLEMENTATION_PLAN.md)
- [../development/WORKFLOW.md](../development/WORKFLOW.md)
- [../architecture/DATABASE_SCHEMA.md](../architecture/DATABASE_SCHEMA.md)
