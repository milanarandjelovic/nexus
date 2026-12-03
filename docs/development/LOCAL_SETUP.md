# Local development setup

## Prerequisites

- **Bun** (see root `packageManager` in `package.json`)
- **Node** ≥ 24 (engines)
- **PostgreSQL** — local install or Docker (standard Postgres, not Supabase-specific tooling)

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
  -d postgres:16
```

Set `DATABASE_URL=postgres://postgres:postgres@localhost:5432/nexus`.

### Object storage (local, from M0.3)

```sh
docker run --name nexus-minio \
  -e MINIO_ROOT_USER=minio -e MINIO_ROOT_PASSWORD=minio12345 \
  -p 9000:9000 -p 9001:9001 \
  -d minio/minio server /data --console-address ":9001"
```

Set `STORAGE_ENDPOINT=http://localhost:9000`, create a `nexus` bucket in the console (port 9001).

## Database & migrations (after implementation milestone)

1. Scaffold `@nexus/db` and install Drizzle ORM, Drizzle Kit, and postgres.js there.
2. Add `packages/db` layout per [../architecture/DATABASE_SCHEMA.md](../architecture/DATABASE_SCHEMA.md).
3. Generate and apply migrations per [../database/MIGRATION_STRATEGY.md](../database/MIGRATION_STRATEGY.md).

Until that milestone lands, the app runs **without** a database dependency.

### V1 owner bootstrap (when auth + DB exist)

- Run **`db:bootstrap`** (M0.1) after migrate: creates sole `users`, `workspaces`, `workspace_members` (`role: owner`), `business_settings` for `OWNER_EMAIL`.
- Login UI does **not** create tenancy; Auth.js callbacks enforce owner-only sign-in.
- See [../planning/MASTER_IMPLEMENTATION_PLAN.md](../planning/MASTER_IMPLEMENTATION_PLAN.md) and [../architecture/AUTHENTICATION_AND_SECURITY.md](../architecture/AUTHENTICATION_AND_SECURITY.md).

## Quality checks

```sh
bun x turbo run lint check-types build --filter=@nexus/web
bun run format
```

## Related docs

- [DEPLOYMENT.md](./DEPLOYMENT.md)
- [../README.md](../README.md)
