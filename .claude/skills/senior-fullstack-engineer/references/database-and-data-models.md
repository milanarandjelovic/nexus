# Database and data models

**Verified (2026-12-03):** `packages/db/` exists but is **empty**. There is no `package.json`, no Drizzle and no migrations. Re-check with `ls packages/db` before you start. Building it is **M0.1-A**. **Source of truth** for tables and columns: `docs/architecture/DATABASE_SCHEMA.md` and `docs/database/DATA_RELATIONSHIPS.md`. This page holds the **rules and techniques**. It doesn't copy the schema, so read those docs for any schema task.

## Stack (the only data stack)

| Piece      | Choice                                                                               |
| ---------- | ------------------------------------------------------------------------------------ |
| Database   | **PostgreSQL 16**: Docker locally, any managed or self-hosted Postgres in production |
| ORM        | **Drizzle ORM** (`drizzle-orm/pg-core`), schema in TypeScript                        |
| Driver     | **postgres.js** (`postgres`)                                                         |
| Migrations | **Drizzle Kit**: generated SQL committed under `packages/db/drizzle/migrations/`     |
| Package    | `@nexus/db`, the **only** code that talks to the database                            |

No other ORM, query builder or hosted-database SDK. Isolation comes from `scoped(ctx)` + composite FKs, not host features like RLS. Never `drizzle-kit push` against a shared or production DB.

**Versions:** pin `drizzle-orm` and `drizzle-kit` to **exact, matching** versions. Before writing code, read the installed package's docs or types (or use context7), because the `drizzle()` signature and relational-query `where` syntax differ between 0.x and 1.x. Every snippet here is illustrative.

## Scaffolding `packages/db` (M0.1-A)

Ask the owner before installing dependencies. Layout (Decided names, Recommended details):

```text
packages/db/
  package.json           @nexus/db, "type": "module", source-consumed: exports → ./src/*.ts (like @nexus/types)
  tsconfig.json          extends @nexus/typescript-config/base.json; module ESNext, moduleResolution Bundler
  eslint.config.mjs      @nexus/eslint-config/base        .prettierrc.mjs → @nexus/prettier-config
  drizzle.config.ts      dialect 'postgresql', schema './src/schema/index.ts', out './drizzle/migrations'
  drizzle/migrations/    generated SQL + meta/ (commit both; never edit applied files)
  src/index.ts           public API: scoped, resolveWorkspaceContextForUser, inferred types (not raw tables)
  src/client.ts          postgres.js + drizzle singleton
  src/env.ts             parses DATABASE_URL with a Zod schema from @nexus/schemas
  src/errors.ts          SQLSTATE → domain outcome mapping (error-handling-and-observability.md)
  src/schema/_columns.ts shared column helpers
  src/schema/<kebab>.ts  one domain per file; index.ts re-exports + relations
  src/queries/workspace.ts   resolveWorkspaceContextForUser(userId)
  src/queries/scoped.ts      scoped(ctx) → { clients: clientQueries(ctx), … }
  src/queries/<domain>.ts    per-domain factories taking ctx (and optional tx)
  src/scripts/bootstrap.ts   db:bootstrap (idempotent)
  src/testing/               factories + test-db helpers (imported only by tests)
```

Scripts: `db:generate` (`drizzle-kit generate`), `db:migrate` (`drizzle-kit migrate`), `db:bootstrap` (`bun src/scripts/bootstrap.ts`), `db:studio`, `lint`, `check-types`, `test` (`bun test`). Run with `bun run --filter=@nexus/db <script>`. Add the `db:*` turbo tasks with `cache: false` and `DATABASE_URL` in `env` (read the installed Turbo docs first). Deps: `drizzle-orm` and `postgres` in `dependencies`, `drizzle-kit` in `devDependencies`. Then `apps/web` adds `"@nexus/db": "workspace:*"`.

### Client: one per process

```ts
// src/client.ts — illustrative
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { env } from './env'
import * as schema from './schema'

const globalForDb = globalThis as unknown as {
  pg?: ReturnType<typeof postgres>
}
const pg = globalForDb.pg ?? postgres(env.DATABASE_URL, { max: 10 })
if (process.env.NODE_ENV !== 'production') globalForDb.pg = pg // survive Next dev hot reload

export const db = drizzle(pg, { schema }) // check the installed drizzle() signature
```

**Do not `import 'server-only'` inside `@nexus/db`.** That package throws outside Next's react-server build, which would break `bun test`, `db:bootstrap`, drizzle-kit and the future worker. Put the `server-only` guard in the `apps/web` modules that import `@nexus/db` (e.g. `src/lib/auth.ts`, `src/lib/data/*.ts`). Behind a transaction-mode pooler (PgBouncer, serverless poolers), set `prepare: false` on postgres.js.

### Column helpers and composite FKs (ADR-022)

```ts
export const id = () => uuid('id').primaryKey().defaultRandom()
export const workspaceId = () =>
  uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id)
export const timestamps = () => ({
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})
export const money = (name: string) =>
  numeric(name, { precision: 12, scale: 2 }) // string in TS
export const fxRate = (name: string) =>
  numeric(name, { precision: 18, scale: 8 })

export const projects = pgTable(
  'projects',
  {
    id: id(),
    workspaceId: workspaceId(),
    clientId: uuid('client_id').notNull(),
    ...timestamps(),
  },
  (t) => [
    index('projects_workspace_idx').on(t.workspaceId),
    unique('projects_workspace_id_id_uq').on(t.workspaceId, t.id),
    foreignKey({
      columns: [t.workspaceId, t.clientId],
      foreignColumns: [clients.workspaceId, clients.id],
    }),
  ],
)
```

Every business table has `UNIQUE (workspace_id, id)`. Children reference parents through `(workspace_id, parent_id)`, never `id` alone. Name constraints explicitly, so migrations and error mapping stay readable.

### `scoped(ctx)`

```ts
export type WorkspaceContext = {
  userId: string
  workspaceId: string
  role: WorkspaceRole
}
export const scoped = (ctx: WorkspaceContext, tx: Db | Tx = db) => ({
  clients: clientQueries(ctx, tx),
  projects: projectQueries(ctx, tx),
})
```

- `src/index.ts` exports `scoped`, `resolveWorkspaceContextForUser` and types only. Table imports outside `src/queries/` become a lint error (M0.1-D4).
- **Sanctioned unscoped functions** (share-link token lookup, bootstrap, the Auth.js adapter) are named, live in `src/queries/`, return minimal data, and carry a comment saying why they are unscoped.

## Tenancy rules (single home for these rules)

1. Core tables: `users` (shared with the Auth.js adapter, plus nullable `password_hash`), the adapter tables, `workspaces`, `workspace_members` (role enum with 6 values; V1 writes only `owner`), and `business_settings` (unique `workspace_id`).
2. Every business table: a `workspace_id` FK + index, `UNIQUE (workspace_id, id)`, and composite parent FKs.
3. Never scope workspace-owned rows by `user_id`.
4. Inserts take `workspace_id` from `ctx`. Every `UPDATE` and `DELETE` has `workspace_id` in its `WHERE`.
5. Queries still check the parent, so the response is a clean 404 (the DB constraint is the backstop).
6. Integration tests prove isolation with two seeded workspaces (`testing-strategy.md`).

## Column conventions

UUID PKs. `timestamptz` for instants, `date` for calendar dates (ADR-017). Money `numeric(12,2)`, FX `numeric(18,8)`, invoice-line hours `numeric(10,2)` (ADR-016). `archived_at` on clients, projects, tasks and opportunities: list queries default to `IS NULL`, and hard delete is allowed only when the row is unreferenced (ADR-023). Integer `version` on form-edited rows (ADR-023). Postgres enums for closed sets. Drizzle returns `numeric` as a **string**, so keep it a string end-to-end and do the maths in the money module.

Domain invariants (timer, billing models, invoices, currency, rates, share links, files) are specified per table in `DATABASE_SCHEMA.md` and ADR-009/010/013/015/021/026. Enforce each one **in the database** (constraint, partial index, trigger) **and** in the query, where possible.

## PostgreSQL techniques Nexus relies on

| Need                                        | Technique                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| One running timer per workspace (ADR-009)   | Partial unique index `ON time_entries (workspace_id) WHERE ended_at IS NULL`                         |
| Gap-free invoice numbers (ADR-015)          | Row lock: `SELECT … FROM document_sequences WHERE … FOR UPDATE` inside the issue transaction         |
| Issued invoices immutable                   | Query guard **plus** a `BEFORE UPDATE` trigger rejecting changes when status ∉ (`draft`,`scheduled`) |
| Model-dependent columns (ADR-010)           | `CHECK` constraints, e.g. `billing_model <> 'hourly' OR hourly_rate IS NOT NULL`                     |
| `client_id` xor `project_id` (ADR-026)      | `CHECK (num_nonnulls(client_id, project_id) = 1)`                                                    |
| Case-insensitive unique names               | Unique index on `(workspace_id, lower(name))`                                                        |
| Array lookups (`clients.email_domains`)     | GIN index on the `text[]` column                                                                     |
| Day/week grouping in workspace TZ (ADR-017) | `date_trunc('day', started_at AT TIME ZONE $tz)`, with `$tz` from `business_settings`                |
| Job queue (if pg-boss is accepted)          | `FOR UPDATE SKIP LOCKED` (handled by pg-boss itself)                                                 |

### Transactions and concurrency

- Default isolation is **READ COMMITTED**. Make correctness explicit with row locks (`FOR UPDATE`) or constraints rather than raising isolation globally. Use `SERIALIZABLE` only for a specific transaction that needs it, with a bounded retry on `40001`.
- **Lock order:** always lock the document row first (`invoices … FOR UPDATE`, to check its status and version), then the `document_sequences` row, and parents before children. One consistent order everywhere avoids deadlocks (`40P01`).
- **State transitions lock the row they guard:** read with `FOR UPDATE` before checking `status` or `version`, or put the guard in the `UPDATE … WHERE status = 'draft' AND version = $v`. A plain read followed by a write is a race.
- Keep transactions short. No network I/O (PDF render, S3, email) while holding locks. Do it after commit or in a job.
- Optimistic concurrency: `UPDATE … WHERE id = $1 AND workspace_id = $2 AND version = $3 RETURNING id`. Zero rows means a conflict or a missing row, so the caller does a `get` to decide between 409 and 404.

### Query hygiene

- Parameterise everything. Drizzle's `sql` template binds values. **Never** `sql.raw()` with any input. Use it only for constant identifiers.
- Select explicit columns for lists. Joins or relational queries over N+1 loops. Aggregates in SQL.
- Check plans with `EXPLAIN (ANALYZE, BUFFERS)` on realistic data for list, report and dashboard queries (`performance-and-scalability.md`).

## Migrations

Workflow (Decided, `docs/database/MIGRATION_STRATEGY.md`): edit schema → `db:generate` → **read the SQL** → `db:migrate` locally → commit schema + migration together → migrate once per release before traffic shifts (`devops-release-engineer`).

SQL review checklist:

- [ ] `workspace_id` FK + index, `UNIQUE (workspace_id, id)`, composite parent FKs
- [ ] `numeric` precision, `timestamptz` vs `date`, `NOT NULL` + defaults
- [ ] Named constraints and indexes
- [ ] No destructive statement (`DROP`, type narrowing, `SET NOT NULL` on populated columns) without the expand/contract plan below
- [ ] Enum changes are additive (`ADD VALUE`). Removing a value needs a new type

**Expand/contract for breaking changes** (worked example in `examples/migration-expand-contract.md`):

1. **Expand:** add the new nullable column or table. Deploy code that writes both.
2. **Backfill** in batches (a script or job, not one giant `UPDATE` on large tables).
3. **Switch reads** to the new shape.
4. **Contract:** add `NOT NULL` and constraints, and drop the old column, in a later release.

`CREATE INDEX CONCURRENTLY` can't run inside a transaction block. Check how the installed drizzle-kit wraps migrations before using it. At V1 data sizes a plain `CREATE INDEX` is normally fine.

## Roles and access (Decided: least privilege)

Use separate Postgres roles. The **migrator** owns the schema and runs DDL. The **app** role gets only `SELECT/INSERT/UPDATE/DELETE` on the tables and `USAGE` on sequences. The app never runs DDL at runtime.

## Bootstrap

`db:bootstrap` is a script, not a migration. It idempotently inserts the owner `users` row for `OWNER_EMAIL`, the workspace, `workspace_members (owner)` and `business_settings`, all in one transaction. Login never creates tenancy.

## Anti-patterns

- A privileged client passed around, with ownership checked only after fetching.
- `as Table` / `as any` on results. Use `$inferSelect` / `$inferInsert`.
- Converting `numeric` to `Number`.
- Business logic that relies on app-side checks alone where a constraint could enforce it.
- Editing applied migrations, or using `push` outside a throwaway local DB.

## Sources

`sources.md`: PostgreSQL 16 docs (constraints, indexes, explicit locking, transaction isolation, error codes, `AT TIME ZONE`), Drizzle ORM and Drizzle Kit docs, postgres.js README.
