# Database schema architecture

Nexus uses **Drizzle ORM** with **PostgreSQL**. Schema supports **V1 solo freelancer** use and **future SaaS** via **workspace tenancy** without a rewrite.

## Tenancy rules

| Rule                       | Detail                                                                                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Core identity**          | `users` — people who can log in (V1: one owner)                                                                                                                                                                    |
| **Tenancy root**           | `workspaces` — business data belongs to a workspace                                                                                                                                                                |
| **Membership**             | `workspace_members` — links `user_id` to `workspace_id` (V1: one owner row)                                                                                                                                        |
| **Settings**               | `business_settings` — per workspace (1:1 in V1)                                                                                                                                                                    |
| **Business rows**          | Every business-related table has **`workspace_id`** FK + index                                                                                                                                                     |
| **Same-workspace parents** | **Composite FKs** `(workspace_id, parent_id) → parent (workspace_id, id)`; every business table has `UNIQUE (workspace_id, id)` ([ADR-022](../DECISIONS.md#adr-022--workspace-isolation-enforced-by-the-database)) |
| **V1 simplicity**          | Do not add subscription/billing/permission tables until a later phase                                                                                                                                              |

**Do not** scope business data with `user_id` alone when the row is workspace-owned — use `workspace_id` and verify membership in queries.

## Directory layout (`packages/db` — `@nexus/db`)

```text
packages/db/
  package.json
  drizzle.config.ts
  drizzle/
    migrations/
  src/
    index.ts
    schema/
      auth.ts
      users.ts
      workspaces.ts
      workspace-members.ts
      business-settings.ts
      clients.ts
      opportunities.ts
      activities.ts
      projects.ts
      tasks.ts
      time-entries.ts
      milestones.ts
      tax-profiles.ts
      invoices.ts
      invoice-items.ts
      payments.ts
      expenses.ts
      proposals.ts
      contracts.ts
      exchange-rates.ts
      automations.ts
      activity-logs.ts
      document-sequences.ts
      share-links.ts
      files.ts
      index.ts
    queries/
      scoped.ts        # scoped(ctx) entry point (ADR-022)
```

Apps depend on `@nexus/db` via `workspace:*` and call query helpers from **server code only**.

## Implementation rules

- Define tables with Drizzle PostgreSQL builders; declare **relations** explicitly.
- Export inferred select/insert types.
- UUID primary keys; `timestamptz` for instants, `date` for calendar dates (due dates, periods).
- Money `numeric(12,2)`; FX rates `numeric(18,8)`; never float ([ADR-016](../DECISIONS.md#adr-016--money-precision-and-rounding)).
- **FKs, unique constraints, indexes** — include **`workspace_id`** on business tables; references to parents are **composite** `(workspace_id, parent_id)` ([ADR-022](../DECISIONS.md#adr-022--workspace-isolation-enforced-by-the-database)).
- **Queries** in `queries/` are reached through **`scoped(ctx)`**, built from the server-resolved context (and user id when needed for audit).

### Common columns

| Column        | On                                                                                  | Notes                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `archived_at` | clients, projects, tasks, opportunities                                             | Archive instead of delete when referenced ([ADR-023](../DECISIONS.md#adr-023--records-archive-optimistic-concurrency-full-export)) |
| `version`     | records edited in forms/editors (invoices, proposals, contracts, clients, projects) | Integer, incremented on every update; mismatch → 409                                                                               |

## Domain modules (schema files)

### Auth.js `users` table (single table)

Nexus uses **one** `users` table for both **Auth.js** (Drizzle adapter) and **app identity**. Do not maintain a separate “profile users” table in V1.

- `users.ts` defines columns required by the **Auth.js Drizzle adapter** (`id`, `name`, `email`, `emailVerified`, `image`, …) plus Nexus fields such as nullable **`password_hash`** (Credentials).
- `auth.ts` defines companion adapter tables: `accounts`, `sessions`, `verification_tokens` (names per adapter version).
- Business and tenancy tables reference `users.id`; **`workspace_id` lives on business rows**, not on `users`.

### Core (required before business domains)

| File                   | Purpose                                                                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.ts`              | Auth.js adapter tables (`accounts`, `sessions`, `verification_tokens`, …)                                                                                                                                                                         |
| `users.ts`             | **Same** `users` table as adapter user model + `password_hash`                                                                                                                                                                                    |
| `workspaces.ts`        | Workspace entity (name, slug optional, timestamps)                                                                                                                                                                                                |
| `workspace-members.ts` | `user_id`, `workspace_id`, `role` enum: `owner` \| `admin` \| `manager` \| `member` \| `accountant` \| `viewer` — V1: only **`owner`** is written; no role checks in queries (see [ROLES_AND_PERMISSIONS.md](./ROLES_AND_PERMISSIONS.md))         |
| `business-settings.ts` | Workspace business profile — legal name, defaults, currency, `logo_file_id`, **`timezone`** (IANA), **`week_starts_on`**, `invoice_number_format` (`workspace_id` unique) — [ADR-017](../DECISIONS.md#adr-017--workspace-timezone-and-week-start) |

### Business (all include `workspace_id`)

| File                               | Purpose                                                                                                                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clients.ts`                       | Client **records** (not user accounts); `billing_currency`                                                                                                             |
| `opportunities.ts`                 | Pipeline opportunities (formerly `leads`; optional `client_id`) — [ADR-011](../DECISIONS.md#adr-011--pipeline-of-opportunities-and-a-shared-activity-timeline)         |
| `activities.ts`                    | Logged email / call / meeting / note on a client or opportunity, optional `follow_up_at` (formerly `outreach`)                                                         |
| `projects.ts`                      | Projects; `billing_model` + billing columns (see below)                                                                                                                |
| `tasks.ts`                         | Tasks                                                                                                                                                                  |
| `time-entries.ts`                  | Time tracking — timer + manual entries (see below)                                                                                                                     |
| `milestones.ts`                    | Project milestones; `amount`, `status`, `invoice_item_id` (fixed-fee billing)                                                                                          |
| `tax-profiles.ts`                  | Tax configuration                                                                                                                                                      |
| `invoices.ts` / `invoice-items.ts` | Invoicing                                                                                                                                                              |
| `payments.ts`                      | Payments (transactional writes)                                                                                                                                        |
| `expenses.ts`                      | Expenses; `billable`, optional client/project, `invoice_item_id`                                                                                                       |
| `proposals.ts` / `contracts.ts`    | Sales documents (shared externally in V1); proposals: optional `opportunity_id`, `accepted_at`, `declined_at`, `decline_reason`                                        |
| `exchange-rates.ts`                | FX rates                                                                                                                                                               |
| `automations.ts`                   | Automation rules                                                                                                                                                       |
| `activity-logs.ts`                 | Audit feed (`workspace_id`; optional `user_id` for actor); written in the **same transaction** as the change it records                                                |
| `document-sequences.ts`            | Gap-free numbering per workspace + document type ([ADR-015](../DECISIONS.md#adr-015--issued-invoices-sequential-numbers-immutability-snapshots))                       |
| `share-links.ts`                   | Hashed public tokens for sent documents ([ADR-021](../DECISIONS.md#adr-021--public-share-links))                                                                       |
| `files.ts`                         | Object-storage metadata: logos, receipts, stored PDFs ([ADR-019](../DECISIONS.md#adr-019--file-storage))                                                               |
| `work-types.ts`                    | Phase 1c — labels for tasks/time (Development, Design…) ([ADR-026](../DECISIONS.md#adr-026--rate-overrides-by-work-type-and-client))                                   |
| `billing-rates.ts`                 | Phase 1c — rate per work type for one client or one project (ADR-026)                                                                                                  |
| `project-templates.ts`             | Phase 1c — `project_templates`, `project_template_tasks`, `project_template_milestones`                                                                                |
| `time-off.ts`                      | Phase 1c — days off for capacity                                                                                                                                       |
| `calendar.ts`                      | Phase 1c — `calendar_connections`, `calendar_suggestions`, `calendar_rules` ([ADR-027](../DECISIONS.md#adr-027--calendar--time-suggestions-google-calendar-read-only)) |

Relationships: [../database/DATA_RELATIONSHIPS.md](../database/DATA_RELATIONSHIPS.md).

### `time_entries` (planned columns)

A running timer is an entry with `ended_at IS NULL`. There is no separate timers table ([ADR-009](../DECISIONS.md#adr-009--live-timer-stored-as-an-open-time-entry)).

| Column                      | Type / notes                                                       |
| --------------------------- | ------------------------------------------------------------------ |
| `id`                        | uuid PK                                                            |
| `workspace_id`              | FK → `workspaces`, required                                        |
| `project_id`                | FK → `projects`, required                                          |
| `task_id`                   | FK → `tasks`, nullable (project-level time)                        |
| `description`               | text, nullable (“what are you working on?”)                        |
| `started_at`                | timestamptz, required                                              |
| `ended_at`                  | timestamptz, nullable — `NULL` = running                           |
| `duration_seconds`          | integer, nullable while running; set on stop or for manual entries |
| `billable`                  | boolean, default from project                                      |
| `source`                    | enum `timer` \| `manual` \| `timesheet` \| `calendar` (Phase 1c)   |
| `work_type_id`              | FK → `work_types`, nullable — defaults from task (Phase 1c)        |
| `invoice_item_id`           | FK → `invoice_items`, nullable — set when billed (_Invoiced_)      |
| `created_at` / `updated_at` | timestamptz                                                        |

Indexes / constraints:

- **Partial unique index** `(workspace_id) WHERE ended_at IS NULL`: at most one running timer per workspace.
- `(workspace_id, started_at)` for week/day ranges. `(workspace_id, project_id, task_id)` for roll-ups.
- Check: `ended_at IS NULL OR ended_at >= started_at`.

Related estimate fields used by P2 time roll-ups: `projects.estimate_minutes` (nullable) and `tasks.estimate_minutes` (nullable).

### `projects` billing columns (planned)

Per [ADR-010](../DECISIONS.md#adr-010--project-billing-models-fixed-fee-hourly-retainer). Money columns are `numeric(12,2)`; currency comes from the client’s `billing_currency`.

| Column                      | Type / notes                                                       |
| --------------------------- | ------------------------------------------------------------------ |
| `billing_model`             | enum `fixed_fee` \| `hourly` \| `retainer`, required               |
| `budget_amount`             | fixed fee: agreed price (sum of milestones by default)             |
| `hourly_rate`               | hourly (and retainer overage default)                              |
| `budget_cap`                | hourly: optional cap, warnings at 80% / 100%                       |
| `retainer_monthly_fee`      | retainer                                                           |
| `retainer_included_minutes` | retainer: hours included per month                                 |
| `overage_rate`              | retainer: rate for minutes above the included ones                 |
| `retainer_draft_day`        | retainer: day of month (1–28) the draft invoice is created         |
| `proposal_id`               | FK → `proposals`, nullable — set when created by “Set up the work” |

Check constraints keep the columns consistent with `billing_model` (e.g. `hourly_rate IS NOT NULL` when `hourly`). Time entries on `fixed_fee` projects default to `billable = false`.

Phase 1c adds `projects.template_id` (nullable FK → `project_templates`, informational only).

### Phase 1c tables (planned)

**Rate overrides ([ADR-026](../DECISIONS.md#adr-026--rate-overrides-by-work-type-and-client))**

| Table / column                          | Notes                                                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `work_types`                            | `name`, `archived_at`; unique `(workspace_id, lower(name))`                                                       |
| `billing_rates`                         | `client_id` xor `project_id` (check), `work_type_id` required, `rate numeric(12,2)`; unique per scope + work type |
| `tasks.work_type_id`                    | nullable                                                                                                          |
| `clients.default_hourly_rate`           | numeric(12,2), client currency — pre-fills P3                                                                     |
| `business_settings.default_hourly_rate` | numeric(12,2), base currency — pre-fills C3                                                                       |

**Project templates**

| Table                         | Columns                                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `project_templates`           | `name`, `description`, `billing_model`, `estimate_minutes`, `hourly_rate`, retainer fields, `archived_at`              |
| `project_template_tasks`      | `template_id`, `name`, `work_type_id`, `estimate_minutes`, `sort_order`                                                |
| `project_template_milestones` | `template_id`, `name`, `budget_percent numeric(5,2)` (fixed fee), `due_offset_days` (from project start), `sort_order` |

Templates are copied into a new project; editing a template never changes existing projects.

**Income goal and capacity**

| Table / column                              | Notes                                              |
| ------------------------------------------- | -------------------------------------------------- |
| `business_settings.monthly_income_goal`     | numeric(12,2), base currency, nullable             |
| `business_settings.weekly_capacity_minutes` | integer, e.g. 1800 (30 h)                          |
| `business_settings.working_days`            | smallint[] ISO weekdays, default Mon–Fri           |
| `time_off`                                  | `start_date`, `end_date` (date, inclusive), `note` |

**Calendar → time ([ADR-027](../DECISIONS.md#adr-027--calendar--time-suggestions-google-calendar-read-only))**

| Table / column          | Notes                                                                                                                                                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `calendar_connections`  | `account_id` → Auth.js `accounts` (Google), `calendar_ids text[]`, `last_synced_at`, `status`                                                                                                                                    |
| `calendar_suggestions`  | `external_event_id`, `calendar_id`, `title`, `started_at`, `ended_at`, `client_id?`, `project_id?`, `status` (`pending` \| `accepted` \| `dismissed`), `time_entry_id?`; unique `(workspace_id, calendar_id, external_event_id)` |
| `calendar_rules`        | `keyword`, `project_id` — title match → project                                                                                                                                                                                  |
| `clients.email_domains` | text[] — attendee domain → client                                                                                                                                                                                                |

No event descriptions or attendee lists are stored. Suggestions older than 14 days are deleted by a job.

### `invoices` additions (planned)

| Column                        | Type / notes                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `currency`                    | char(3), required — defaults from `clients.billing_currency` ([ADR-013](../DECISIONS.md#adr-013--invoice-currency)) |
| `fx_rate_to_base`             | **numeric(18,8)**, set on issue from `exchange_rates`                                                               |
| `base_total`                  | numeric(12,2), total in `business_settings.currency` for Reports                                                    |
| `kind`                        | enum `standard` \| `deposit` \| `retainer` \| `credit_note`                                                         |
| `status`                      | `draft` \| `scheduled` (retainer draft before its issue date) \| `issued` \| `partially_paid` \| `paid` \| `void`   |
| `period_start` / `period_end` | date, nullable — retainer billing period                                                                            |
| `number`                      | text, nullable until issued; `UNIQUE (workspace_id, kind, number)`                                                  |
| `issued_at` / `due_date`      | timestamptz / date                                                                                                  |
| `credited_invoice_id`         | composite FK → `invoices`, credit notes only                                                                        |
| `voided_at` / `void_reason`   | set by Void                                                                                                         |
| `seller_snapshot`             | jsonb — legal name, address, tax id, logo file, footer at issue time                                                |
| `buyer_snapshot`              | jsonb — client name, address, tax id at issue time                                                                  |
| `pdf_file_id`                 | FK → `files`, rendered once on issue                                                                                |
| `version`                     | integer, optimistic concurrency                                                                                     |

Rules ([ADR-015](../DECISIONS.md#adr-015--issued-invoices-sequential-numbers-immutability-snapshots)): issuing (assign number, snapshot, totals, FX, PDF) is one transaction; rows with status other than `draft` / `scheduled` reject edits to lines, parties and totals (enforced in queries and by a trigger). Retainer drafts are unique on `(project_id, period_start)`. `invoice_items` store `tax_rate` and rounded `tax_amount` per line.

### `document_sequences`

| Column          | Type / notes                                                     |
| --------------- | ---------------------------------------------------------------- |
| `workspace_id`  | FK → `workspaces`                                                |
| `document_type` | enum `invoice` \| `credit_note`                                  |
| `period_key`    | text — e.g. `2026` when numbering resets yearly, `all` otherwise |
| `next_value`    | integer                                                          |

Primary key `(workspace_id, document_type, period_key)`. Read with `SELECT … FOR UPDATE` inside the issue transaction so numbers have no gaps or duplicates.

### `share_links`

| Column                         | Type / notes                               |
| ------------------------------ | ------------------------------------------ |
| `id`, `workspace_id`           | uuid, FK                                   |
| `document_type`                | enum `invoice` \| `proposal` \| `contract` |
| `document_id`                  | uuid                                       |
| `token_hash`                   | bytea, SHA-256 of the URL token, unique    |
| `expires_at` / `revoked_at`    | timestamptz, nullable                      |
| `last_viewed_at`, `view_count` | for the _Viewed_ state                     |

### `files`

| Column                           | Type / notes                                            |
| -------------------------------- | ------------------------------------------------------- |
| `id`, `workspace_id`             | uuid, FK                                                |
| `kind`                           | enum `logo` \| `receipt` \| `document_pdf` \| `export`  |
| `storage_key`                    | text, unique — random path, not derived from record ids |
| `content_type`, `size`, `sha256` | metadata                                                |

## V1 bootstrap (conceptual)

When the owner is first provisioned:

1. Insert `users` (owner).
2. Insert `workspaces` (personal workspace).
3. Insert `workspace_members` (owner ↔ workspace).
4. Insert `business_settings` for that workspace.

No public registration flow creates these in V1 without controlled bootstrap logic.

## Financial operations

Use **`db.transaction()`** for invoice, payment, and related multi-table updates.

## What we do not use (V1)

- Prisma, Supabase ORM/client
- `drizzle-kit push` for production instead of reviewed migrations
- **Subscription / plan / invoice-for-SaaS** tables (future ADR when product ships)

## Related docs

- [MIGRATION_STRATEGY.md](../database/MIGRATION_STRATEGY.md)
- [AUTHENTICATION_AND_SECURITY.md](./AUTHENTICATION_AND_SECURITY.md)
- [../vision.md](../vision.md)
