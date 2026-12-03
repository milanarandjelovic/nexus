# Project status

_Last updated: 2026-12-02 — engineering review: ADR-015…025 (invoice integrity, money precision, timezone, jobs, storage, PDF, share links, DB-enforced tenancy, archive/concurrency/export, quality baseline, sign-in hardening); MVP cut; M0.1-H and M0.3 added. Phase 1c committed: rate overrides (ADR-026), project templates, income goal + capacity, calendar → time (ADR-027)_

**Awaiting owner decision:** ADR-018 (job runner), ADR-019 (storage provider), ADR-020 (PDF library), ADR-025 (drop magic links, add 2FA).

## Summary

Monorepo **foundation is in place** (Bun, Turborepo, `@nexus/web`, shared packages). **Database and auth are documented** per V1 product direction; **not yet implemented** in code.

## Product (documentation)

- [x] V1 scope: one owner, private login, one workspace, no team/client SaaS features ([vision.md](./vision.md))
- [x] SaaS-ready tenancy: `users`, `workspaces`, `workspace_members`, `business_settings`; `workspace_id` on business data
- [x] Roles & permissions: six roles + module matrix documented; **Owner only** in V1 ([architecture/ROLES_AND_PERMISSIONS.md](./architecture/ROLES_AND_PERMISSIONS.md), ADR-008)
- [x] Owner-only auth: `db:bootstrap`, `OWNER_EMAIL`, workspace resolver ([architecture/AUTHENTICATION_AND_SECURITY.md](./architecture/AUTHENTICATION_AND_SECURITY.md))
- [x] V1 IA + screens + workspace chrome ([product/IA_AND_SCREENS.md](./product/IA_AND_SCREENS.md)); logo = `business_settings`
- [x] Stack: PostgreSQL, Drizzle, Drizzle Kit, Auth.js, Zod

## Repository inspection

| Item                        | Finding                       |
| --------------------------- | ----------------------------- |
| Prisma                      | **Not installed**             |
| Drizzle ORM                 | **Not installed**             |
| `packages/db` (`@nexus/db`) | **Does not exist yet**        |
| Auth.js                     | **Not installed**             |
| Zod                         | **In use** — `@nexus/schemas` |
| SQL migrations              | **None**                      |

Implementation matches docs starting at **M0.1** ([planning/MASTER_IMPLEMENTATION_PLAN.md](./planning/MASTER_IMPLEMENTATION_PLAN.md)).

## Roadmap alignment

**Next:** [TASK_BREAKDOWN.md](./planning/TASK_BREAKDOWN.md) — start **M0.1-A** (scaffold `@nexus/db`), then B→C→D→E→F→G, then M0.2.
