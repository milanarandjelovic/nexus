# Deployment

Nexus V1 targets deployment of `@nexus/web` as a **Node-compatible** Next.js application for **a single owner** (e.g. Vercel, container, or self-hosted). This is **not** multi-tenant SaaS hosting in V1 — one deployment serves one freelancer’s workspace.

## Infrastructure expectations

| Component          | Requirement                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **PostgreSQL**     | Managed or self-hosted; standard connection URL                                                                                                                          |
| **App runtime**    | Supports Next.js 16+ and Bun/Node build pipeline used in CI                                                                                                              |
| **Secrets**        | `DATABASE_URL`, `AUTH_SECRET`, `OWNER_EMAIL`, `APP_URL`, Google OAuth client, email provider, `STORAGE_*`, `SENTRY_DSN`                                                  |
| **Job worker**     | Long-running `@nexus/jobs` process, or a cron calling an authenticated route if the host has no workers ([ADR-018](../DECISIONS.md#adr-018--background-jobs))            |
| **Object storage** | S3-compatible bucket, private; access through signed URLs ([ADR-019](../DECISIONS.md#adr-019--file-storage))                                                             |
| **Backups**        | Daily automated backups **before the first real invoice**; restore tested ([ADR-024](../DECISIONS.md#adr-024--quality-baseline-from-m01-tests-ci-backups-observability)) |
| **Monitoring**     | Error tracking + structured logs from the first deploy                                                                                                                   |

Do **not** require Supabase as the deployment platform. Postgres is a generic dependency.

## Database migrations in deploy

1. Build the Next.js app.
2. Run **Drizzle Kit migrate** once per release (serialized job — not on every instance in parallel without coordination).
3. Roll traffic to new app version after migrations succeed.

Never use `drizzle-kit push` against production as the primary migration path. See [../database/MIGRATION_STRATEGY.md](../database/MIGRATION_STRATEGY.md).

## Connection pooling

Use the provider's pooler if available, or PgBouncer in transaction mode for serverless. Configure postgres.js for your hosting model (single long-lived server vs serverless — follow Drizzle/postgres.js guidance when implemented).

## Environment matrix

| Env        | `NODE_ENV`                    | Database                        |
| ---------- | ----------------------------- | ------------------------------- |
| Preview    | `production` or `development` | Isolated preview DB recommended |
| Production | `production`                  | Dedicated Postgres with backups |

## CI (recommended)

Required from M0.1 ([ADR-024](../DECISIONS.md#adr-024--quality-baseline-from-m01-tests-ci-backups-observability)):

- `bun x turbo run lint check-types build test`
- Ephemeral Postgres: `db:migrate` on an empty database + integration tests (tenancy, invoicing)
- Playwright for critical flows once the UI exists

## ORM stack in production

- **Drizzle ORM** + **postgres.js** only — no Prisma engines or Supabase client for core CRUD.

## Related docs

- [LOCAL_SETUP.md](./LOCAL_SETUP.md)
- [../architecture/SYSTEM_ARCHITECTURE.md](../architecture/SYSTEM_ARCHITECTURE.md)
