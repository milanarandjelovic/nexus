# @nexus/db

Server-only data layer for Nexus: PostgreSQL, Drizzle ORM, postgres.js, Drizzle Kit migrations.

**Status:** client, core schema and first migration (`0000_core_schema`) are in place. See [`docs/planning/TASK_BREAKDOWN.md`](../../docs/planning/TASK_BREAKDOWN.md).

## Pinned versions

| Package       | Version | Why this line                                                                        |
| ------------- | ------- | ------------------------------------------------------------------------------------ |
| `drizzle-orm` | 0.45.4  | Latest stable; `@auth/drizzle-adapter` 1.11 requires `^0.45.2` (1.0 is still beta)   |
| `drizzle-kit` | 0.31.11 | Release paired with `drizzle-orm` 0.45; adapter requires `^0.31.10`                  |
| `postgres`    | 3.4.10  | Drizzle tests its `postgres-js` driver on v3; v4 (Oct 2026) not yet adopted upstream |

Upgrade `drizzle-orm` and `drizzle-kit` together.

## Scripts

From the repo root:

```sh
bun run db:generate   # bun --filter (keeps a terminal for rename prompts)
bun run db:migrate    # Turbo task (DATABASE_URL declared in turbo.json)
bun run db:check
bun run db:studio
```

Or from this package: `bun run <script>`.

| Script         | Needs `DATABASE_URL`  | Does                                                                |
| -------------- | --------------------- | ------------------------------------------------------------------- |
| `db:generate`  | no                    | Diff `src/schema` → new SQL file in `drizzle/migrations`            |
| `db:check`     | no                    | Validate the migration history                                      |
| `db:migrate`   | yes                   | Apply pending migrations                                            |
| `db:studio`    | yes                   | Open Drizzle Studio                                                 |
| `db:bootstrap` | yes (+ `OWNER_EMAIL`) | Create the V1 owner, workspace, membership and settings; idempotent |

There is deliberately no `db:push`: schema changes go through reviewed migrations ([MIGRATION_STRATEGY.md](../../docs/database/MIGRATION_STRATEGY.md)). Commit `drizzle/migrations/` including `meta/`.

**`DATABASE_URL`:** put it in `packages/db/.env` (gitignored), or export it in your shell. Turbo does not load `.env` files; Bun loads `packages/db/.env` when it runs the script, and Turbo's strict env mode passes a shell `DATABASE_URL` through because `db:migrate` declares it in `turbo.json`.

**Rename prompts:** when `db:generate` asks whether a column was renamed or recreated, it needs a terminal. Run it directly (`bun run --filter=@nexus/db db:generate`), not through the Turbo TUI.

**Casing:** `drizzle.config.ts` sets `casing: 'snake_case'`, so TS keys are camelCase and SQL columns snake_case. The runtime client must use the same setting.

## Schema

`src/schema/`, one domain per file, re-exported with relations from `src/schema/index.ts`:

| File                   | Tables                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `users.ts`             | `users` - Auth.js user model + `password_hash`; email unique and lowercase                                          |
| `auth.ts`              | `accounts`, `sessions`, `verification_tokens` (Auth.js adapter)                                                     |
| `workspaces.ts`        | `workspaces` - tenancy root                                                                                         |
| `workspace-members.ts` | `workspace_members` (PK `workspace_id, user_id`), enum `workspace_role` (six values; only `owner` is written today) |
| `business-settings.ts` | `business_settings` - PK `workspace_id` (1:1), `timezone`, `week_starts_on` (ISO 1–7), `invoice_number_format`      |
| `_columns.ts`          | Shared builders: `id()`, `timestamptz()`, `timestamps()`                                                            |
| `_tenancy.ts`          | Business-table helpers: `workspaceId()`, `workspaceKey()`, `workspaceForeignKey()`                                  |

Column names are omitted in the builders; snake_case casing derives them from the TS keys. Auth.js adapter tables keep the TS keys the adapter expects (`userId`, `providerAccountId`, `refresh_token`, …).

`drizzle-kit export` ignores `casing` and prints camelCase SQL; review migrations with `db:generate`, which applies it.

## Using it (public API)

```ts
import { resolveWorkspaceContextForUser, scoped } from '@nexus/db'

const ctx = await resolveWorkspaceContextForUser(session.user.id) // userId from the session only
const workspace = await scoped(ctx).workspace.get()
```

`@nexus/db` exports `resolveWorkspaceContextForUser`, `scoped`, `WorkspaceContextError`, `pingDatabase` and row types. Tables and the raw `db` client are **not** exported.

- **`pingDatabase(timeoutMs = 2000)`** runs `SELECT 1` and resolves `true`/`false`; it never throws or exposes the error. Used by the web health check. Unscoped on purpose: it reads no workspace data.

- **`resolveWorkspaceContextForUser(userId, conn?)`** returns a frozen `WorkspaceContext` (`userId`, `workspaceId`, `role`). It throws `WorkspaceContextError` with `reason` `invalid_user_id`, `no_membership` (e.g. bootstrap not run) or `multiple_memberships` (V1 allows one).
- **`WorkspaceContext` is branded**: only the resolver can create one, so a context can't be assembled from request input.
- **`scoped(ctx, conn?)`** is the only way to workspace data. Pass a transaction handle as `conn` to run queries in a caller's transaction.

## Bootstrap

`bun run db:bootstrap -- [--workspace-name <name>] [--timezone <IANA zone>]` (root) runs `src/scripts/bootstrap.ts`, a thin CLI over `bootstrapOwner()` in `src/queries/bootstrap.ts`:

- One transaction, serialized with a Postgres advisory lock, so concurrent runs can't create two owners.
- Results: `created`, `already_bootstrapped` (no changes), `repaired` (added missing `business_settings`), or `refused` (`another_owner_exists` / `inconsistent_state`) - the CLI exits 1 on refusal.
- `OWNER_EMAIL` is validated and lowercased by `ownerEnvSchema` (`@nexus/schemas`).
- Not exported from `@nexus/db`: the web app never provisions tenancy.

## Query conventions (ADR-022)

- One factory per domain in `src/queries/<domain>.ts`, taking `(ctx, conn)`, added to `scoped()`.
- `workspace_id` comes only from `ctx`: every read, update and delete filters by it; inserts set it from `ctx`. Never accept it as a parameter.
- Load a parent through the same `ctx` before writing a child, so a foreign id is a clean not-found; the composite FK is the backstop.
- Every business table: `workspaceId()`, `workspaceKey(table, t)` (`UNIQUE (workspace_id, id)`), and `workspaceForeignKey(name, [t.workspaceId, t.parentId], parent)` for each parent.
- Table imports are allowed only in `src/queries/`, `src/schema/`, `src/testing/` and `src/client.ts`. ESLint (`no-restricted-imports`, `--max-warnings 0`) fails anywhere else.

## Client (internal)

- `getDb()` in `src/client.ts` creates the client **on first use, not on import**, so `next build` works without `DATABASE_URL`. At that first use it validates `DATABASE_URL` (via `databaseEnvSchema` in `@nexus/schemas`) and throws if it is missing or not a `postgres://` URL. The error names the key, never the value.
- One postgres.js pool per process (`max: 10`), cached on `globalThis` outside production so Next.js hot reload doesn't leak pools. No connection is opened until the first query.
- Query helpers default `conn` to `getDb()`, so they stay lazy too.
- Behind a transaction-mode pooler (PgBouncer, serverless poolers), pass `prepare: false`.
- Do not add `import 'server-only'` here (it breaks scripts, tests and drizzle-kit); guard the `apps/web` modules that import `@nexus/db`.

## Tests

Integration tests (`*.int.test.ts`) run against real Postgres with `bun test`:

```sh
bun run --filter=@nexus/db test
```

- The preload `src/testing/setup.ts` points `DATABASE_URL` at `<name>_test` (`nexus` → `nexus_test`). Create that database once (see `docs/development/LOCAL_SETUP.md`).
- `src/testing/db.ts`: `resetTestDatabase()` (migrate once, truncate all tables) and `makeWorkspaceOwner()`. It refuses to touch a database whose name doesn't end in `_test`.
- The preload's global `afterAll` closes the shared pool once per run, so test files must not close it themselves. Cleanup that runs in a file's `afterAll` needs its own short-lived connection (see `src/schema/_tenancy.int.test.ts`).
- `src/schema/_tenancy.int.test.ts` builds throwaway tables with the tenancy helpers, generates their SQL with Drizzle Kit, and proves a cross-workspace reference is rejected by the composite FK.
- From the repo root, `bun run test` runs every package's tests through Turbo (uncached).

Source-consumed (no build step), like `@nexus/types`. Never import from client components.

```sh
bun x turbo run lint check-types --filter=@nexus/db
```
