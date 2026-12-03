# Deployment and release

**Decided** (`docs/development/DEPLOYMENT.md`): a Node-compatible Next.js deploy for **one owner**. Generic PostgreSQL with daily backups. Drizzle Kit migrations once per release, serialized, before traffic shifts. Never `drizzle-kit push` in production. **Undecided (Proposed):** hosting platform. Get an ADR before committing to one, because it determines the job runner (ADR-018), storage (ADR-019) and caching behaviour.

## Hosting options (for the ADR)

| Option                                                 | Fits when                             | Consequences                                                                                                                                                         |
| ------------------------------------------------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Managed Next platform (e.g. Vercel) + managed Postgres | Least ops for one person              | No long-running worker, so jobs via cron → authenticated route (ADR-018 fallback). Use the provider's pooler (postgres.js `prepare: false`). Migrations as a CI step |
| Single container host (VM or PaaS) + managed Postgres  | Want pg-boss worker, predictable cost | You run the image, worker and TLS/proxy. Migrations as a release command                                                                                             |
| Fully self-hosted (VM + own Postgres)                  | Cost or data-residency needs          | You also own backups, upgrades and monitoring of Postgres, which is the highest ops burden                                                                           |

Recommendation to put in the ADR: **managed Postgres in every case** (backups and PITR handled), with the app host chosen by the job-runner decision.

## Environments

| Env        | Database                                              | Data                                                                  | Secrets                            |
| ---------- | ----------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------- |
| Local      | Docker `nexus` + `nexus_test`                         | Seeded/bootstrap only                                                 | `apps/web/.env.local` (gitignored) |
| CI         | Service container `nexus_test`                        | Created per run                                                       | Dummy, non-secret values           |
| Preview    | **Isolated** DB per preview, or one shared preview DB | Synthetic only, **never copies of production** (client PII, invoices) | Separate from production           |
| Production | Dedicated managed Postgres with backups               | Real                                                                  | Platform secret store              |

- Every env validates its config at boot (Zod in `@nexus/schemas`). A misconfigured deploy fails fast.
- `OWNER_EMAIL`, `AUTH_SECRET` and the Google OAuth client differ per environment. Google redirect URIs are registered per environment `APP_URL`.
- The production DB URL used by the app is the **app role**. The migrator role URL is available only to the migration step.

## Release flow

```text
merge to main (CI green)
  → build artifact/image once (immutable, tagged with git SHA)
  → run migrations ONCE with the migrator role (serialized; fail = stop the release)
  → deploy app (+ worker) with the same SHA
  → smoke check: /api/health ready, login page loads, error tracker shows no new errors
  → done; record SHA + migration id in the release note
```

- **Migration runner in production:** `drizzle-kit` is a devDependency. Options are (a) a CI or release job that has dev deps and runs `db:migrate` against production, or (b) a small script using Drizzle's programmatic migrator (`drizzle-orm/postgres-js/migrator`, which checks the installed API) bundled into a one-off command. Either way, run **one** runner at a time. Drizzle records applied migrations in its migrations table.
- **Order matters:** schema first, code second. That only works because every migration is backward compatible with the currently running code (expand/contract).
- **Data backfills** run as idempotent, batched scripts or jobs after the expand migration, never inside the migration if they're slow.

## Rollback

| Failure                                 | Action                                                                                                                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bad app code, schema fine               | Redeploy the previous SHA. Safe because migrations are backward compatible                                                                                       |
| Bad migration caught before code deploy | Write a **new forward** migration that reverts it. Never edit or delete the applied file                                                                         |
| Data damaged                            | Stop writes (maintenance mode or scale to 0), then restore with point-in-time recovery to just before the incident (`operations-and-recovery.md`), and reconcile |

Never run `DROP` or destructive contract steps in the same release that introduces their replacement.

## Pre-release checklist

- [ ] CI green on the exact SHA being deployed
- [ ] Migrations reviewed (hub `database-and-data-models.md` checklist), backward compatible, tested on an empty DB **and** on a restored copy of production-like data when risky
- [ ] New env vars added to the schema **and** to every environment's secret store (names in the PR, values never)
- [ ] Backup taken or verified recent (before any risky migration)
- [ ] Rollback path written in the PR
- [ ] After deploy: health, login and a key flow smoke-tested, error tracker quiet

## Before the first real invoice (ADR-024 gate)

Production backups are running **and a restore has been tested**. Error tracking and alerting are live. CI is required on `main`. This is a release blocker, not a nice-to-have.
