# Nexus

Documentation for **Nexus V1** — a **private freelancer business management** app (one owner, one workspace) on the `@nexus/*` monorepo. The database is **SaaS-ready** via `workspace_id`; team, client login, and billing are **not V1**.

## Start here

| Document                                  | Purpose                                       |
| ----------------------------------------- | --------------------------------------------- |
| [Vision](./vision.md)                     | V1 product scope, non-goals, success criteria |
| [Roadmap](./roadmap.md)                   | Phases and checkboxes                         |
| [Project overview](./PROJECT_OVERVIEW.md) | Product + stack summary                       |
| [Decisions](./DECISIONS.md)               | ADRs (stack, V1 scope, workspace tenancy)     |
| [Project status](./PROJECT_STATUS.md)     | What exists in the repo today                 |

## Product / UX

| Document                                         | Purpose                                      |
| ------------------------------------------------ | -------------------------------------------- |
| [IA & screens (V1)](./product/IA_AND_SCREENS.md) | Nav, screen list, flows — Figma / UI prompts |

## Architecture

| Document                                                                   | Purpose                                  |
| -------------------------------------------------------------------------- | ---------------------------------------- |
| [System architecture](./architecture/SYSTEM_ARCHITECTURE.md)               | Layers, owner-only V1                    |
| [Database schema](./architecture/DATABASE_SCHEMA.md)                       | `@nexus/db`, core + `workspace_id` rules |
| [Authentication & security](./architecture/AUTHENTICATION_AND_SECURITY.md) | Private login, workspace isolation       |
| [Roles & permissions](./architecture/ROLES_AND_PERMISSIONS.md)             | Role catalog + matrix (Owner only in V1) |
| [API architecture](./architecture/API_ARCHITECTURE.md)                     | Server flow, no client portal API        |

**Stack:** PostgreSQL, Drizzle ORM, postgres.js, Drizzle Kit, Auth.js, Zod.

## Database

| Document                                               | Purpose                                |
| ------------------------------------------------------ | -------------------------------------- |
| [Migration strategy](./database/MIGRATION_STRATEGY.md) | Drizzle Kit workflow                   |
| [Data relationships](./database/DATA_RELATIONSHIPS.md) | `users` → `workspaces` → business data |

## Development

| Document                                          | Purpose                                 |
| ------------------------------------------------- | --------------------------------------- |
| [Local setup](./development/LOCAL_SETUP.md)       | Bun, Postgres, env                      |
| [Development workflow](./development/WORKFLOW.md) | Implementation order, workspace queries |
| [Deployment](./development/DEPLOYMENT.md)         | Production Postgres and migrations      |

## Planning

| Document                                                               | Purpose                                      |
| ---------------------------------------------------------------------- | -------------------------------------------- |
| [Master implementation plan](./planning/MASTER_IMPLEMENTATION_PLAN.md) | Milestones and module order                  |
| [Task breakdown](./planning/TASK_BREAKDOWN.md)                         | Small related tasks (M0.1-A…, Phase 1 S1–S5) |

## Monorepo map (quick reference)

| Path                 | Package / app                           |
| -------------------- | --------------------------------------- |
| `apps/web`           | `@nexus/web` — owner app (`src/app/`)   |
| `packages/db`        | `@nexus/db` — Drizzle, tenancy, queries |
| `packages/schemas`   | `@nexus/schemas`                        |
| `packages/types`     | `@nexus/types`                          |
| `packages/constants` | `@nexus/constants`                      |
| `packages/ui`        | `@nexus/ui`                             |
| `tooling/*`          | Shared configs                          |

## Conventions

- Business data is isolated by **`workspace_id`** in server queries.
- V1: one owner, one workspace — do not build team/SaaS UX until a later phase.
- Product docs live in **`docs/`**; agent entry rules in root [`AGENTS.md`](../AGENTS.md).
