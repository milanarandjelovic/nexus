# Local development setup

## Prerequisites

- **Bun** (see root `packageManager` in `package.json`)
- **Node** ≥ 24 (engines)
- **PostgreSQL** — local install or Docker (standard Postgres)

## Monorepo bootstrap

```sh
bun install
bun x turbo run dev   # all persistent dev tasks
```

For the web app only:

```sh
bun x turbo run dev --filter=@nexus/web
```

## Environment variables

Use `apps/web/.env.local` (gitignored). Extend `@nexus/schemas` env validation when adding:

| Variable                                                                                      | Purpose                                                                     |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                | postgres.js connection string (when DB is wired)                            |
| `AUTH_SECRET`                                                                                 | Auth.js session signing                                                     |
| `OWNER_EMAIL`                                                                                 | Only account allowed to sign in (V1); must match bootstrapped `users.email` |
| `APP_URL`                                                                                     | Canonical app URL (redirects / Auth.js)                                     |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                                                   | Google OAuth (when auth is wired)                                           |
| `EMAIL_FROM` + mail transport vars                                                            | Magic links and sending documents — SMTP or provider API (e.g. Resend)      |
| `STORAGE_ENDPOINT` / `STORAGE_BUCKET` / `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY` | Object storage (M0.3); MinIO locally                                        |
| `SENTRY_DSN`                                                                                  | Error tracking (optional locally)                                           |

For local **email/password** and **Google**, configure the matching Auth.js providers once `apps/web` auth is implemented. Magic links need a reachable `APP_URL` and working outbound email (or a dev-only mail catcher).

Run typecheck after env changes:

```sh
bun x turbo run lint check-types build --filter=@nexus/web
```

## PostgreSQL (local)

Example with Docker:

```sh
docker run --name nexus-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=nexus \
  -p 5432:5432 \
  -v nexus-pgdata:/var/lib/postgresql/data \
  -d postgres:16-alpine
```

The named volume keeps data if the container is removed. If port 5432 is already used (another Postgres), map a different host port, e.g. `-p 5433:5432`, and use it in `DATABASE_URL`.

Put the URL in `packages/db/.env` (gitignored) — the `db:*` commands read it from there:

```sh
DATABASE_URL=postgres://postgres:postgres@localhost:5432/nexus
```

Later: `docker start nexus-postgres` after a reboot.

Create the test database once (used by `bun test` in `@nexus/db`; tests truncate every table, so they never touch `nexus`):

```sh
docker exec nexus-postgres psql -U postgres -c "CREATE DATABASE nexus_test"
```

### Object storage (local, from M0.3)

```sh
docker run --name nexus-minio \
  -e MINIO_ROOT_USER=minio -e MINIO_ROOT_PASSWORD=minio12345 \
  -p 9000:9000 -p 9001:9001 \
  -d minio/minio server /data --console-address ":9001"
```

Set `STORAGE_ENDPOINT=http://localhost:9000`, create a `nexus` bucket in the console (port 9001).

## Database & migrations

Schema lives in `packages/db/src/schema/`; migrations in `packages/db/drizzle/migrations/`. From the repo root:

```sh
bun run db:migrate    # apply pending migrations (run after every pull)
bun run db:bootstrap  # once, after the first migrate: create the owner (see below)
bun run db:generate   # after editing the schema: create a new migration, then review its SQL
bun run db:check      # validate migration history
bun run db:studio     # browse the database
```

Database tests: `bun run --filter=@nexus/db test` (runs against `nexus_test`).

Workflow and rules: [../database/MIGRATION_STRATEGY.md](../database/MIGRATION_STRATEGY.md).

The web app reads `DATABASE_URL` from `apps/web/.env.local` (Next.js loads it), so set it there too — same value as `packages/db/.env`. `next build` does not need it; the first database query does.

Check the connection with the running app:

```sh
curl localhost:3000/api/health           # liveness: {"status":"ok"}
curl "localhost:3000/api/health?ready=1" # readiness: pings the DB; 503 {"status":"degraded"} if unreachable
```

### V1 owner bootstrap

After `db:migrate`, provision the single owner. Add the owner email to `packages/db/.env`:

```sh
OWNER_EMAIL=you@example.com
```

Then run, from the repo root:

```sh
bun run db:bootstrap -- --workspace-name "My Studio" --timezone Europe/Berlin
```

- Creates, in one transaction: the `users` row for `OWNER_EMAIL` (stored lowercase), one workspace, its `workspace_members` row (`role: owner`) and `business_settings` (with the given timezone).
- Flags are optional: `--workspace-name` defaults to `My workspace`, `--timezone` to `UTC` (must be an IANA zone). Both can be changed later in Settings.
- **Safe to re-run:** for the same owner it does nothing (or only adds missing `business_settings`). It **refuses** if a different user already exists — V1 has exactly one owner. To start over locally, drop and recreate the database, then `db:migrate` and `db:bootstrap` again.
- No password is set yet; sign-in arrives with Auth.js.
- Login UI does **not** create tenancy; Auth.js callbacks enforce owner-only sign-in ([../architecture/AUTHENTICATION_AND_SECURITY.md](../architecture/AUTHENTICATION_AND_SECURITY.md)).

## Quality checks

The same checks CI runs (`.github/workflows/ci.yml`), from the repo root:

```sh
bun x turbo run lint check-types build   # all packages
bun run db:migrate                         # migrations apply
bun run test                               # unit + DB integration tests (needs nexus_test, see above)
bun run format                             # write formatting
```

## Related docs

- [DEPLOYMENT.md](./DEPLOYMENT.md)
- [../README.md](../README.md)
