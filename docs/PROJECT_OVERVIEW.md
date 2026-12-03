# Project overview

**Nexus** is a monorepo (`@nexus/*`) for a **V1 private freelancer business management application**: one owner, private login, one workspace, full access to business modules. The repo centers on `apps/web` (Next.js); data access lives in `packages/db`.

## Product direction (V1)

| Topic        | V1 choice                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Users        | One **owner** account (provisioned; no public signup)                                                                                                                          |
| Workspaces   | One **personal workspace**                                                                                                                                                     |
| Access       | Owner has full access to all modules                                                                                                                                           |
| Clients      | **Records only** — no client login                                                                                                                                             |
| Deliverables | Invoices, proposals, contracts sent **outside** the app                                                                                                                        |
| Team / SaaS  | **Not in V1** — schema is **SaaS-ready** via `workspace_id`; six roles documented, **Owner only** active ([ROLES_AND_PERMISSIONS.md](./architecture/ROLES_AND_PERMISSIONS.md)) |

Future expansion (multi-user, roles, subscriptions) is described in docs and schema shape only — not implemented in V1.

## Technical stack (official)

| Layer                     | Choice                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| Runtime / package manager | Bun workspaces + Turborepo                                             |
| Web app                   | Next.js (`apps/web`, `src/app/`)                                       |
| Database                  | Native PostgreSQL                                                      |
| ORM                       | **Drizzle ORM**                                                        |
| DB driver                 | postgres.js                                                            |
| Migrations                | Drizzle Kit                                                            |
| Authentication            | Auth.js — Google OAuth, magic links, email/password; **private login** |
| Validation                | Zod (`@nexus/schemas`)                                                 |

**Out of scope for the data layer:** Prisma, Supabase (as database/ORM platform).

## Where code lives

| Concern                          | Location                    |
| -------------------------------- | --------------------------- |
| UI & routes                      | `apps/web/src/app/`         |
| Database client, schema, queries | `packages/db` (`@nexus/db`) |
| Shared Zod schemas               | `packages/schemas`          |
| Shared types                     | `packages/types`            |
| Constants                        | `packages/constants`        |
| UI components                    | `packages/ui`               |

Database logic stays out of React components; server code calls `@nexus/db` query helpers scoped by **`workspace_id`**.

## Documentation map

See [README.md](./README.md). Product: [vision.md](./vision.md). Delivery: [roadmap.md](./roadmap.md), [planning/MASTER_IMPLEMENTATION_PLAN.md](./planning/MASTER_IMPLEMENTATION_PLAN.md).

## Current implementation status

See [PROJECT_STATUS.md](./PROJECT_STATUS.md).
