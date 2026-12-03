# System architecture

Nexus V1 is a **private freelancer business app**: one owner signs in, operates one **workspace**, and manages clients, projects, time, and money. The stack is a Next.js app plus `@nexus/db` on PostgreSQL.

## High-level view

```mermaid
flowchart TB
  subgraph client [Client]
    Browser[Owner browser only in V1]
  end

  subgraph apps_web [apps/web]
    AppRouter[Next.js App Router]
    ServerActions[Server Actions / Route Handlers]
    AuthJS[Auth.js private login]
  end

  subgraph pkg_db [packages/db]
    DBModule["@nexus/db"]
    Queries["queries workspace scoped"]
    Schema[schema]
  end

  subgraph data [Data]
    PG[(PostgreSQL)]
    Store[(Object storage)]
  end

  subgraph pkg_jobs [packages/jobs]
    Worker["@nexus/jobs worker"]
  end

  subgraph packages [packages]
    Schemas["@nexus/schemas"]
    Types["@nexus/types"]
  end

  Browser --> AppRouter
  AppRouter --> ServerActions
  ServerActions --> AuthJS
  ServerActions --> Queries
  Queries --> DBModule
  DBModule --> Schema
  DBModule --> PG
  ServerActions --> Schemas
  DBModule --> Schemas
  ServerActions --> Store
  ServerActions -- enqueue --> PG
  Worker --> Queries
  Worker --> Store
```

**Not in V1:** client portal, team apps, billing webhooks, public signup.

## Layers

1. **Presentation** — `apps/web` + `@nexus/ui`. No Drizzle in client components.
2. **Application** — Auth.js session → `resolveWorkspaceContextForUser` (`@nexus/db`) → Zod → queries filtered by `workspace_id`.
3. **Data access** — Drizzle + postgres.js in `@nexus/db`; migrations in `packages/db/drizzle/`.
4. **Database** — PostgreSQL; tenancy via `workspaces` + `workspace_id` on business tables, enforced by composite FKs (ADR-022).
5. **Background jobs** — `@nexus/jobs` worker (or cron route): retainer drafts, emails, reminders, exports (ADR-018, Proposed).
6. **Object storage** — S3-compatible: logos, receipts, stored PDFs, exports (ADR-019, Proposed). PDFs rendered with `@react-pdf/renderer` (ADR-020, Proposed).

## Monorepo boundaries

| Package            | Role                                                |
| ------------------ | --------------------------------------------------- |
| `@nexus/web`       | Owner UI, Auth.js, server APIs                      |
| `@nexus/db`        | Schema, workspace-scoped queries, migrations        |
| `@nexus/schemas`   | Zod                                                 |
| `@nexus/types`     | Shared types                                        |
| `@nexus/constants` | Constants                                           |
| `@nexus/jobs`      | Background job definitions + worker (planned, M0.3) |

`@nexus/db` must not depend on apps.

## Cross-cutting rules

- **Transactions** for financial multi-writes.
- **Workspace isolation** on every business query (server-resolved `workspace_id`).
- **V1 simplicity:** one workspace in practice; schema supports more later.
- **External sharing** for invoices/proposals/contracts — not in-app client auth.

## Related docs

- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [AUTHENTICATION_AND_SECURITY.md](./AUTHENTICATION_AND_SECURITY.md)
- [API_ARCHITECTURE.md](./API_ARCHITECTURE.md)
- [../vision.md](../vision.md)
