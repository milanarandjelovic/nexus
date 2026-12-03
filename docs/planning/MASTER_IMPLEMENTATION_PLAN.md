# Master implementation plan

Aligns with [../roadmap.md](../roadmap.md) and [../vision.md](../vision.md) — **V1 solo freelancer**, **SaaS-ready schema**, **no V1 over-engineering**.

**Granular tasks:** [TASK_BREAKDOWN.md](./TASK_BREAKDOWN.md) (M0.1-A…H, M0.2-A…D, M0.3-A…D, Phase 1 per-domain S1–S5).

## Phase 0 — Foundation

| Step                      | Status   | Notes                                            |
| ------------------------- | -------- | ------------------------------------------------ |
| Monorepo, tooling         | Done     |                                                  |
| Stack + product docs      | Done     | Drizzle, workspace tenancy, V1 scope             |
| `@nexus/db` + core schema | **Next** | M0.1                                             |
| Quality baseline          | Planned  | M0.1-H — tests, CI, error tracking (ADR-024)     |
| Auth.js private login     | Planned  | M0.2 — owner-only enforcement                    |
| Platform services         | Planned  | M0.3 — jobs, storage, PDF, backups (ADR-018–020) |

### Milestone M0.1 — Database foundation

**Outcome:** Migrations apply locally; core tenancy model exists; bootstrap can seed the owner.

1. Scaffold `@nexus/db` with Drizzle, postgres.js, Drizzle Kit.
2. Schema + migration:
   - **`users`** (Auth.js adapter shape + `password_hash`)
   - **`auth` adapter** tables (`accounts`, `sessions`, `verification_tokens`, …)
   - **`workspaces`, `workspace_members` (`role` = `owner`; role enum documents future values — see [ROLES_AND_PERMISSIONS.md](../architecture/ROLES_AND_PERMISSIONS.md)), `business_settings`**
3. Implement `resolveWorkspaceContextForUser(userId)` and the `scoped(ctx)` query entry point in `@nexus/db` (ADR-022).
4. Add **`db:bootstrap`** (or documented script): idempotent or one-time insert of owner + workspace + member + settings; reads `OWNER_EMAIL` (+ optional initial password for Credentials).
5. Env: `DATABASE_URL`, `OWNER_EMAIL` in `@nexus/schemas`.
6. `@nexus/web` depends on `@nexus/db`; optional DB health check.

7. **Quality baseline (M0.1-H, ADR-024):** `bun test`, Postgres-backed integration tests, CI (lint, types, build, migrate on empty DB, tests), error tracking.

**Non-goals:** Full business domains, subscription tables, permission engine, Prisma.

### Milestone M0.2 — Auth.js (owner only)

**Outcome:** Owner signs in (Google / magic link / password); session + workspace context available on the server.

**Prerequisite:** M0.1 **`db:bootstrap`** has created the sole owner row and workspace (not created on first login).

1. Auth.js in `apps/web` + Drizzle adapter pointing at the shared **`users`** table.
2. **`signIn` callback:** deny if email ≠ `OWNER_EMAIL` or owner user missing.
3. Block **additional user creation** via Auth.js hooks (`createUser` no-op / throw in V1).
4. Login UI only (no registration); outbound email for magic links in non-local envs.
5. Server handlers use `auth()` → `resolveWorkspaceContextForUser`.

Tenancy is **never** created in a login callback in V1.

If [ADR-025](../DECISIONS.md#adr-025--owner-sign-in-hardening) is accepted: drop magic links, add a second factor (passkey or TOTP) for password sign-in.

### Milestone M0.3 — Platform services

**Outcome:** The services invoicing depends on exist before P1.5.

1. Background jobs (ADR-018 — pg-boss or cron; confirm first).
2. File storage + `files` table (ADR-019).
3. PDF rendering skeleton with one branded template (ADR-020).
4. Production backups + a tested restore runbook (ADR-024).

Can run in parallel with P1.1–P1.4; must finish before P1.5.

## Phase 1 — V1 freelancer modules

Pattern per module:

1. Drizzle schema with **`workspace_id`**
2. Reviewed migration
3. Workspace-scoped queries (accept `workspaceId` from resolver)
4. Zod in `@nexus/schemas`
5. Owner UI in `apps/web`

Suggested order. Steps 1–4 plus the Chase/Bill dashboard and data export are the **MVP cut (Phase 1a)** in [roadmap.md](../roadmap.md); use the app for real work before step 5.

1. App shell + workspace settings UX (`workspaces` name, `business_settings` incl. timezone and invoice numbering / ST0, ST2–ST5 — see [IA_AND_SCREENS.md](../product/IA_AND_SCREENS.md))
2. `clients`
3. `projects` (hourly + fixed fee first; retainer in Phase 1b), `tasks`, `milestones`, `time-entries`
4. `invoices`, `invoice-items`, `payments`, `document-sequences`, `share-links` — issue, Void, credit notes (ADR-015, ADR-021)
5. `opportunities`, `activities`, `proposals`, `contracts` (+ external share/export; proposal acceptance sets up the project — ADR-010/011)
6. `expenses`; tax/FX UI at `/settings/finance` (`tax-profiles`, `exchange-rates`)
7. `activity-logs`
8. **`automations`** — optional last; minimal rule set only if needed for V1

**Phase 1c — Freelancer productivity** (after Phase 1b):

9. `work-types`, `billing-rates` — rate overrides (ADR-026)
10. `project-templates` (+ tasks, milestones) — P3 _Start from template_, PR2-SET, _Save as template_
11. Income goal + capacity — `business_settings` fields, `time-off`; Reports tile, D1 summary, `/time?view=capacity`
12. `calendar-suggestions` — Google Calendar read-only sync job + TM1 suggestions (ADR-027; needs M0.3 jobs)

**V1 module rule:** Ship what a solo freelancer needs; skip team invites, role UI, billing, client portal.

## Phase 2 — Hardening

CI and backups moved to M0.1-H / M0.3 (ADR-024).

- Security review on auth, share links and exports
- Index review on `workspace_id`

## Later — SaaS (schema already aligned)

Implement only when product explicitly moves beyond V1:

- Invites and multiple `workspace_members`
- Roles and permissions enforcement per [ROLES_AND_PERMISSIONS.md](../architecture/ROLES_AND_PERMISSIONS.md)
- Multiple workspaces per user
- Subscription / billing tables and enforcement
- Client portal (new ADR)

## Documentation maintenance

Update [../DECISIONS.md](../DECISIONS.md) and [../PROJECT_STATUS.md](../PROJECT_STATUS.md) when scope or tenancy rules change.

## Related docs

- [../architecture/DATABASE_SCHEMA.md](../architecture/DATABASE_SCHEMA.md)
- [../architecture/AUTHENTICATION_AND_SECURITY.md](../architecture/AUTHENTICATION_AND_SECURITY.md)
- [../database/DATA_RELATIONSHIPS.md](../database/DATA_RELATIONSHIPS.md)
