# @nexus/db

Server-only data layer for Nexus: PostgreSQL, Drizzle ORM, postgres.js, Drizzle Kit migrations.

**Status:** scaffold, dependencies, Drizzle Kit config, Turbo tasks and `db` client are in place; no tables or migrations yet. See [`docs/planning/TASK_BREAKDOWN.md`](../../docs/planning/TASK_BREAKDOWN.md).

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

| Script        | Needs `DATABASE_URL` | Does                                                     |
| ------------- | -------------------- | -------------------------------------------------------- |
| `db:generate` | no                   | Diff `src/schema` → new SQL file in `drizzle/migrations` |
| `db:check`    | no                   | Validate the migration history                           |
| `db:migrate`  | yes                  | Apply pending migrations                                 |
| `db:studio`   | yes                  | Open Drizzle Studio                                      |

There is deliberately no `db:push`: schema changes go through reviewed migrations ([MIGRATION_STRATEGY.md](../../docs/database/MIGRATION_STRATEGY.md)). Commit `drizzle/migrations/` including `meta/`.

**`DATABASE_URL`:** put it in `packages/db/.env` (gitignored), or export it in your shell. Turbo does not load `.env` files; Bun loads `packages/db/.env` when it runs the script, and Turbo's strict env mode passes a shell `DATABASE_URL` through because `db:migrate` declares it in `turbo.json`.

**Rename prompts:** when `db:generate` asks whether a column was renamed or recreated, it needs a terminal. Run it directly (`bun run --filter=@nexus/db db:generate`), not through the Turbo TUI.

**Casing:** `drizzle.config.ts` sets `casing: 'snake_case'`, so TS keys are camelCase and SQL columns snake_case. The runtime client must use the same setting.

## Client

```ts
import { db } from '@nexus/db'
```

- Importing `@nexus/db` validates `DATABASE_URL` (via `databaseEnvSchema` in `@nexus/schemas`) and throws if it is missing or not a `postgres://` URL. The error names the key, never the value.
- One postgres.js pool per process (`max: 10`), cached on `globalThis` outside production so Next.js hot reload doesn't leak pools. No connection is opened until the first query.
- Behind a transaction-mode pooler (PgBouncer, serverless poolers), pass `prepare: false`.
- Raw `db` is for initial wiring (bootstrap, health check). Once `scoped(ctx)` exists, app code goes through it.
- Do not add `import 'server-only'` here (it breaks scripts, tests and drizzle-kit); guard the `apps/web` modules that import `@nexus/db`.

Source-consumed (no build step), like `@nexus/types`. Never import from client components.

```sh
bun x turbo run lint check-types --filter=@nexus/db
```
