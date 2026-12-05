# Project status

_Last updated: 2026-12-05 — M0.1-H mostly done: Turbo `test`, tenancy tests, GitHub Actions CI, structured logger; `bun audit` findings recorded. M0.1-E done: `db:bootstrap` (E3 password deferred). M0.1-F done: `@nexus/web` wired to `@nexus/db`, `/api/health`, lazy DB client. 2026-12-04 — M0.1-D done: workspace context resolver, `scoped(ctx)`, tenancy helpers, first integration tests. M0.1-C done: first migration `0000_core_schema` applied on local Postgres 16. M0.1-B done: core schema (users, Auth.js tables, workspaces, members, business settings). M0.1-A done: `@nexus/db` scaffolded with Drizzle ORM, Drizzle Kit, postgres.js, Turbo `db:*` tasks and `db` client. Previously (2026-12-02): engineering review: ADR-015…025 (invoice integrity, money precision, timezone, jobs, storage, PDF, share links, DB-enforced tenancy, archive/concurrency/export, quality baseline, sign-in hardening); MVP cut; M0.1-H and M0.3 added. Phase 1c committed: rate overrides (ADR-026), project templates, income goal + capacity, calendar → time (ADR-027)_

**Awaiting owner decision:** ADR-018 (job runner), ADR-019 (storage provider), ADR-020 (PDF library), ADR-025 (drop magic links, add 2FA).

## Summary

Monorepo **foundation is in place** (Bun, Turborepo, `@nexus/web`, shared packages). **`@nexus/db` package is scaffolded** (M0.1-A): dependencies, Drizzle Kit config, Turbo tasks and `db` client exist, but **no tables or migrations yet**, and the client has not yet run against a real Postgres. **Auth is documented, not implemented.**

## Product (documentation)

- [x] V1 scope: one owner, private login, one workspace, no team/client SaaS features ([vision.md](./vision.md))
- [x] SaaS-ready tenancy: `users`, `workspaces`, `workspace_members`, `business_settings`; `workspace_id` on business data
- [x] Roles & permissions: six roles + module matrix documented; **Owner only** in V1 ([architecture/ROLES_AND_PERMISSIONS.md](./architecture/ROLES_AND_PERMISSIONS.md), ADR-008)
- [x] Owner-only auth: `db:bootstrap`, `OWNER_EMAIL`, workspace resolver ([architecture/AUTHENTICATION_AND_SECURITY.md](./architecture/AUTHENTICATION_AND_SECURITY.md))
- [x] V1 IA + screens + workspace chrome ([product/IA_AND_SCREENS.md](./product/IA_AND_SCREENS.md)); logo = `business_settings`
- [x] Stack: PostgreSQL, Drizzle, Drizzle Kit, Auth.js, Zod

## Repository inspection

| Item                        | Finding                                                                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Drizzle ORM                 | **Installed** — `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11 (pinned) in `@nexus/db`                                                    |
| postgres.js                 | **Installed** — `postgres` 3.4.10 (pinned) in `@nexus/db`                                                                              |
| `packages/db` (`@nexus/db`) | **Exists** — public API is `resolveWorkspaceContextForUser` + `scoped(ctx)` + types; tables and raw `db` not exported                  |
| Schema tables               | **Migrated** — `users`, `accounts`, `sessions`, `verification_tokens`, `workspaces`, `workspace_members`, `business_settings`          |
| SQL migrations              | **`0000_core_schema`** — applied and verified on local Postgres 16                                                                     |
| `db:*` commands             | **Wired** — root `bun run db:generate \| db:migrate \| db:bootstrap \| db:check \| db:studio`; Turbo tasks `db:generate`, `db:migrate` |
| `apps/web` → `@nexus/db`    | **Wired** — `GET /api/health` (liveness) and `?ready=1` (DB ping, 503 when down); build needs no `DATABASE_URL`                        |
| Auth.js                     | **Not installed**                                                                                                                      |
| Zod                         | **In use** — `@nexus/schemas` (now also `databaseEnvSchema` for `DATABASE_URL`)                                                        |

Implementation matches docs starting at **M0.1** ([planning/MASTER_IMPLEMENTATION_PLAN.md](./planning/MASTER_IMPLEMENTATION_PLAN.md)).

## Roadmap alignment

| Task group                           | Status                                                                                                                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0.1-A — Scaffold `@nexus/db`        | **Done** (A1–A5)                                                                                                                                                                                                       |
| M0.1-B — Core schema                 | **Done** (B1–B6)                                                                                                                                                                                                       |
| M0.1-C — First migration             | **Done** (C1–C3); constraints and relations checked against real Postgres                                                                                                                                              |
| M0.1-D — Workspace context queries   | **Done** (D1–D5): `resolveWorkspaceContextForUser`, `scoped(ctx)`, import lint rule, composite-FK helpers; 7 integration tests on `nexus_test`                                                                         |
| M0.1-E — Bootstrap owner + workspace | **Done** (E1, E2, E4): `OWNER_EMAIL` schema, idempotent `db:bootstrap`. **E3 (initial password) deferred** — needs a password-hashing choice that works in Bun and Node                                                |
| M0.1-F — Web package wiring          | **Done** (F1–F3): `@nexus/web` depends on `@nexus/db`; `/api/health`; lint + types + build green for both                                                                                                              |
| M0.1-H — Quality baseline            | **Partly done**: H1 Turbo `test` task ✓, H2 harness ✓, H3 tenancy tests ✓, H4 CI workflow ✓ (not yet run on GitHub), H5 structured logger ✓ / **error tracking pending vendor decision**, H6 Playwright waits for M0.2 |

**Next:** push and get CI green on GitHub, decide error tracking (H5), then the **M0.1-G** checklist, then M0.2.

**Security:** `bun audit` (2026-12-05) reports **2 critical + 2 high**: Next.js 16.3.8 (unauthenticated RCE via image optimization with SVG and via `use cache` typed arrays; Server Actions DoS — fixed after 16.4.0, latest 16.5.0) and Zod 3.x (memory exhaustion; fixed only in Zod ≥ 4.6.6). CI audit step is report-only until resolved.

**Open follow-up:** `DATABASE_URL` is set in two local files — `packages/db/.env` (db scripts, tests) and `apps/web/.env.local` (Next.js). Documented in [LOCAL_SETUP.md](./development/LOCAL_SETUP.md); revisit if a single root `.env` is preferred.
