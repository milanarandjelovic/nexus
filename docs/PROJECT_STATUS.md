# Project status

_Last updated: 2026-12-04 — M0.1-A done: `@nexus/db` scaffolded with Drizzle ORM, Drizzle Kit, postgres.js, Turbo `db:*` tasks and `db` client. Previously (2026-12-02): engineering review: ADR-015…025 (invoice integrity, money precision, timezone, jobs, storage, PDF, share links, DB-enforced tenancy, archive/concurrency/export, quality baseline, sign-in hardening); MVP cut; M0.1-H and M0.3 added. Phase 1c committed: rate overrides (ADR-026), project templates, income goal + capacity, calendar → time (ADR-027)_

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

| Item                        | Finding                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Drizzle ORM                 | **Installed** — `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11 (pinned) in `@nexus/db`                                    |
| postgres.js                 | **Installed** — `postgres` 3.4.10 (pinned) in `@nexus/db`                                                              |
| `packages/db` (`@nexus/db`) | **Exists** — source-consumed; `drizzle.config.ts` (snake_case), `db` client, env check via `databaseEnvSchema`         |
| Schema tables               | **None yet** — `src/schema/index.ts` is empty (M0.1-B)                                                                 |
| SQL migrations              | **None** — `drizzle/migrations/meta/_journal.json` only (M0.1-C)                                                       |
| `db:*` commands             | **Wired** — root `bun run db:generate \| db:migrate \| db:check \| db:studio`; Turbo tasks `db:generate`, `db:migrate` |
| `apps/web` → `@nexus/db`    | **Not wired** (M0.1-F)                                                                                                 |
| Auth.js                     | **Not installed**                                                                                                      |
| Zod                         | **In use** — `@nexus/schemas` (now also `databaseEnvSchema` for `DATABASE_URL`)                                        |

Implementation matches docs starting at **M0.1** ([planning/MASTER_IMPLEMENTATION_PLAN.md](./planning/MASTER_IMPLEMENTATION_PLAN.md)).

## Roadmap alignment

| Task group                           | Status                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------ |
| M0.1-A — Scaffold `@nexus/db`        | **Done** (A1–A5)                                                                           |
| M0.1-B — Core schema                 | Not started                                                                                |
| M0.1-C — First migration             | Not started                                                                                |
| M0.1-D — Workspace context queries   | Not started                                                                                |
| M0.1-E — Bootstrap owner + workspace | Not started — E1 partly done (`DATABASE_URL` in `@nexus/schemas`; `OWNER_EMAIL` remaining) |
| M0.1-F — Web package wiring          | Not started                                                                                |
| M0.1-H — Quality baseline            | Not started                                                                                |

**Next:** [TASK_BREAKDOWN.md](./planning/TASK_BREAKDOWN.md) — **M0.1-B** (core schema), then C→D/E/F (+H)→G, then M0.2.

**Open follow-up:** `DATABASE_URL` location — db scripts read `packages/db/.env` or the shell; [LOCAL_SETUP.md](./development/LOCAL_SETUP.md) says `apps/web/.env.local`. Settle when wiring web (M0.1-F) / verifying setup docs (M0.1-E4).
