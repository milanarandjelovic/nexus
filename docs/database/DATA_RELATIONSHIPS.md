# Data relationships

Nexus uses **workspace-scoped** business data. Physical FKs and indexes live in Drizzle schema and migrations.

## Core entities (identity + tenancy)

```text
users
  ├── Auth.js adapter (auth.ts): sessions, accounts, verification_tokens
  └── workspace_members
          └── workspaces
                └── business_settings (1:1 per workspace in V1)
```

| Entity              | V1                      | Future (schema-ready)                                                                                |
| ------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `users`             | One owner               | Many users                                                                                           |
| `workspaces`        | One personal workspace  | Many workspaces                                                                                      |
| `workspace_members` | One row, `role = owner` | Other roles per [../architecture/ROLES_AND_PERMISSIONS.md](../architecture/ROLES_AND_PERMISSIONS.md) |
| `business_settings` | One row                 | Per-workspace configuration                                                                          |

**Authorization:** User may access business data only for workspaces where a `workspace_members` row exists. V1: that is always the single personal workspace.

## Business data (always `workspace_id`)

```text
workspaces
  ├── clients
  ├── opportunities
  ├── activities
  ├── projects
  │     ├── milestones
  │     ├── tasks
  │     └── time-entries
  ├── tax-profiles
  ├── exchange-rates
  ├── invoices
  │     └── invoice-items
  ├── payments
  ├── expenses
  ├── proposals
  ├── contracts
  ├── automations
  └── activity-logs
```

### CRM

```text
clients (workspace_id, billing_currency)
  ├── opportunities (optional client link — repeat work)
  ├── activities (also on opportunities; follow_up_at)
  ├── proposals (optional → opportunity)
  └── contracts

projects (workspace_id, → client, billing_model, optional → proposal)
  ├── milestones (amount → invoice_item when billed)
  └── time-entries (billable only on hourly / retainer overage)
```

**Clients are not users.** There is no `users` row or login for a client in V1.

### Financial

```text
invoices (workspace_id, → client, currency, kind: standard | deposit | retainer | credit_note)
  ├── invoice-items ← time-entries / milestones / expenses (invoice_item_id)
  ├── credit notes (credited_invoice_id → invoices)
  └── pdf_file_id → files

work-types ← tasks / time-entries (work_type_id)                 [Phase 1c]
billing-rates (→ work_type, → client XOR → project)              [Phase 1c]
project-templates ├── template-tasks └── template-milestones     [Phase 1c]
time-off                                                          [Phase 1c]
calendar-connections → accounts (Google)                          [Phase 1c]
calendar-suggestions (→ client?, → project?, → time_entry?)       [Phase 1c]

document-sequences (workspace_id, document_type, period_key)
share-links (workspace_id → invoice | proposal | contract)
files (workspace_id; logos, receipts, PDFs, exports)

payments (workspace_id, → invoice / client)
expenses (workspace_id, optional → client / project, billable)
tax-profiles (workspace_id)
```

Invoice/proposal/contract **delivery** is external (email/PDF/link) — no client portal FK to `users`.

## Query rules

1. Resolve **session user** from Auth.js.
2. Resolve **allowed workspace IDs** from `workspace_members` (V1: one ID).
3. For every business read/write, filter by **`workspace_id`** from step 2 — **never** trust `workspace_id` from the client alone.
4. On create, set `workspace_id` from server context; verify parent rows (e.g. `client_id`) belong to the same `workspace_id`.

## Cross-workspace references

**Forbidden:** any operation where a child row’s `workspace_id` does not match its parent’s `workspace_id`. Enforced by the database with **composite FKs** `(workspace_id, parent_id) → parent (workspace_id, id)`, and checked again in `queries/` for clean 404s ([ADR-022](../DECISIONS.md#adr-022--workspace-isolation-enforced-by-the-database)).

## Future SaaS (not V1)

Documented for planning only — **do not implement in V1**:

- Additional `workspace_members` and **roles/permissions** ([ROLES_AND_PERMISSIONS.md](../architecture/ROLES_AND_PERMISSIONS.md))
- **Subscriptions** and billing tables
- **Client portal** users (would be a new ADR)

Schema should allow adding these via migrations without renaming the tenancy model.

## Related docs

- [DATABASE_SCHEMA.md](../architecture/DATABASE_SCHEMA.md)
- [AUTHENTICATION_AND_SECURITY.md](../architecture/AUTHENTICATION_AND_SECURITY.md)
- [../DECISIONS.md](../DECISIONS.md) — ADR-006, ADR-007
