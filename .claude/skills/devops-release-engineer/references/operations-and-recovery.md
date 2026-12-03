# Operations and recovery

**Decided** (ADR-024): daily automated Postgres backups and a **tested restore before the first real invoice**; error tracking + structured logs from the first deploy. M0.3-D adds the backup runbook. Logging format and error-tracking setup are in `../../senior-fullstack-engineer/references/error-handling-and-observability.md`.

## Health checks (M0.1-F2)

| Endpoint                                           | Checks                          | Use                                          |
| -------------------------------------------------- | ------------------------------- | -------------------------------------------- |
| `GET /api/health`                                  | Process up, no dependencies     | Liveness / platform health check             |
| `GET /api/health?ready=1` (or `/api/health/ready`) | `SELECT 1` with a short timeout | Readiness, post-deploy smoke, uptime monitor |

- Unauthenticated, `Cache-Control: no-store`, returns `{ status: 'ok' | 'degraded', commit: <sha> }` only. **No** env values, versions of dependencies or error details.
- The readiness check uses a timeout (e.g. 2 s) so a hung DB shows as degraded instead of hanging the probe.

## Monitoring and alerting (Recommended)

| Signal                               | Source                                  | Alert when                                |
| ------------------------------------ | --------------------------------------- | ----------------------------------------- |
| New or regressed error type          | Error tracker                           | First occurrence in production            |
| Readiness failing                    | External uptime monitor (Proposed tool) | 2 consecutive failures (1–5 min interval) |
| 5xx rate                             | Logs / platform metrics                 | Above baseline for 10 min                 |
| Job failed after retries             | Worker logs / pg-boss state             | Any (retainer drafts, emails, exports)    |
| Backup job failed or missing         | Provider / backup script                | Any                                       |
| DB storage or connections near limit | Managed Postgres metrics                | > 80%                                     |
| TLS certificate expiry (self-hosted) | Uptime monitor                          | < 14 days                                 |

Route everything to the owner's email (or one chat channel). If an alert fires and nobody needs to act, delete or tune it.

## Backups and disaster recovery

**Targets (Proposed for the ADR; single-owner scale):** RPO ≤ 24 h with daily backups, and **≤ 5 min with point-in-time recovery**, which is strongly recommended once real invoices exist. RTO ≤ 4 h.

- **Managed Postgres:** enable automated daily backups and PITR, and set retention to at least 14 days (longer if local bookkeeping law requires invoice records to be retained; that is an owner decision).
- **Self-hosted:** nightly `pg_dump --format=custom` to off-host object storage (encrypted, versioned bucket, separate credentials), plus WAL archiving if PITR is needed.
- **Stored files** (logos, receipts, invoice PDFs, ADR-019): enable bucket versioning, or replicate to a second bucket. The DB backup alone does not include them.
- **Secrets:** keep a copy of the production secret names and the rotation procedure (not the values) in the runbook. Losing `AUTH_SECRET` only signs the owner out. Losing storage credentials needs re-issue at the provider.

### Restore drill (do before the first real invoice, then quarterly)

```sh
# 1. restore the latest backup into a scratch database (never over production)
createdb nexus_restore_check
pg_restore --no-owner --dbname=nexus_restore_check <backup-file>
# 2. sanity checks
psql nexus_restore_check -c "select count(*) from invoices;"            # matches expectation
psql nexus_restore_check -c "select max(number) from invoices where kind = 'standard';"
# 3. point a local app build at it (read-only), log in, open the latest invoice PDF
# 4. record: backup timestamp, restore duration (actual RTO), issues found → runbook
dropdb nexus_restore_check
```

The restored data contains real client PII. Do it only on a trusted machine, and delete it afterwards.

## Runbooks (keep short, in `docs/development/RUNBOOK.md` once operations exist)

| Incident                               | First steps                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| App down                               | Check the platform status and `/api/health`. Redeploy the last good SHA. Check recent migrations                          |
| DB unreachable / connection exhaustion | Check provider status. Check pool size × instances vs DB limit. Use the pooler, and reduce `max`                          |
| Bad deploy                             | Roll back the app (`deployment-and-release.md`). Do not roll back migrations, write a forward fix                         |
| Data corruption                        | Stop writes, take a snapshot of the current state, PITR to before the incident into a new DB, diff, reconcile, switch     |
| Suspected credential leak              | Rotate the secret (DB role password, OAuth client secret, storage keys, `AUTH_SECRET`). Review logs for misuse. Record it |
| Job backlog                            | Check worker health and failed jobs. Jobs are idempotent, so re-run them                                                  |

## Infrastructure security

- TLS everywhere, including the DB connection (`sslmode=require` or the provider default).
- DB not publicly reachable where the provider allows network restrictions. Separate migrator and app roles.
- Storage bucket private. Access only via signed URLs.
- Platform accounts (hosting, DB, storage, DNS, Google Cloud) use 2FA. Store recovery codes offline.
- Secrets rotated on a schedule the owner can actually keep (e.g. yearly) and immediately on suspicion.
