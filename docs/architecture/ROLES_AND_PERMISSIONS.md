# Roles and permissions

Future-facing access model for multi-user SaaS. **V1 uses only the Owner role in code and product UI** — other roles and the matrix below are **architectural preparation**, not work to ship in V1.

See [AUTHENTICATION_AND_SECURITY.md](./AUTHENTICATION_AND_SECURITY.md) (V1 enforcement) and [../DECISIONS.md](../DECISIONS.md) (ADR-007, ADR-008).

## Recommended roles

| Role           | Purpose                                            | V1                                    |
| -------------- | -------------------------------------------------- | ------------------------------------- |
| **Owner**      | Full control over the business and workspace       | **Active** — only role assigned in V1 |
| **Admin**      | Manages workspace and settings                     | Future                                |
| **Manager**    | Manages clients, projects, and tasks               | Future                                |
| **Member**     | Works on assigned projects and tasks               | Future                                |
| **Accountant** | Accesses invoices, expenses, and financial reports | Future                                |
| **Viewer**     | Read-only access                                   | Future                                |

**V1 rule:** The provisioned owner account is the **only** `workspace_members` row. Store `role = owner`. Do **not** implement invites, role pickers, permission checks per module, or user management UI.

### Schema hook

`workspace_members.role` should use a stable enum (or constrained text) including: `owner`, `admin`, `manager`, `member`, `accountant`, `viewer`. V1 migrations may define the enum; only **`owner`** is ever written in V1.

## Permission levels (future)

When roles are enforced, use these access levels per module:

| Level        | Meaning (implementation guidance)                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------- |
| **Full**     | Create, read, update, delete all records in the module for the workspace                          |
| **Limited**  | Read broadly; create/edit with narrower scope (module-specific rules)                             |
| **Assigned** | Access only to projects/tasks explicitly assigned to the user                                     |
| **Own**      | Access only to records created by or attributed to the user (e.g. own time entries, own expenses) |
| **Read**     | Read-only list/detail; no mutations                                                               |
| **None**     | Module hidden or all requests denied                                                              |

Exact rules per module are enforced in `@nexus/db` queries and server handlers **after** V1.

## Permission matrix (target state — not V1)

| Module              | Owner | Admin | Manager | Member   | Accountant | Viewer |
| ------------------- | ----- | ----- | ------- | -------- | ---------- | ------ |
| **Dashboard**       | Full  | Full  | Full    | Limited  | Limited    | Read   |
| **Clients**         | Full  | Full  | Full    | Limited  | Read       | Read   |
| **Projects**        | Full  | Full  | Full    | Assigned | Read       | Read   |
| **Time tracking**   | Full  | Full  | Full    | Own      | Read       | Read   |
| **Invoices**        | Full  | Full  | Read    | None     | Full       | Read   |
| **Payments**        | Full  | Full  | Read    | None     | Full       | Read   |
| **Expenses**        | Full  | Full  | None    | Own      | Full       | Read   |
| **Finance**         | Full  | Full  | None    | None     | Full       | Read   |
| **Proposals**       | Full  | Full  | Full    | None     | Read       | Read   |
| **Settings**        | Full  | Full  | None    | None     | None       | None   |
| **User management** | Full  | Full  | None    | None     | None       | None   |

**Finance** aggregates reporting views (P&L, tax summaries, etc.) — not necessarily a separate schema module; map to queries/UI when built.

**Settings** includes `business_settings` and workspace configuration. **User management** covers invites, `workspace_members`, and role changes (post-V1).

**Contracts** (schema module) follow the same access pattern as **Proposals** when contract features ship.

## V1 vs future enforcement

| Layer               | V1                                                                               | Future                                         |
| ------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------- |
| Workspace isolation | **Always** — `workspace_id` on every business query                              | Same                                           |
| Role checks         | **None** — owner has implicit full access                                        | `canAccess(module, action)` from role + matrix |
| API errors          | [API_ARCHITECTURE.md](./API_ARCHITECTURE.md) — 404 for bad scope; 403 rare in V1 | 403 when role denies action                    |

## Implementation notes (post-V1)

- Centralize permission logic in `@nexus/db` (e.g. `permissions.ts` + helpers) or a dedicated `packages/authz` package if it grows — avoid duplicating matrix checks in UI.
- Define stable **`Module`** identifiers in `@nexus/constants` aligned with the permission matrix (e.g. `clients`, `invoices`) — use the same keys in server `canAccess(module, action)`.
- **Member** “Assigned” requires assignment data (e.g. project members table) — add via migration when shipping team features.
- Do not copy the full matrix into client bundles; server is source of truth.

## Appendix — schema → permission module (post-V1 RBAC)

Drizzle schema files map to permission **modules** when enforcing the matrix. V1 does not enforce this mapping.

| Schema / domain (`packages/db/src/schema/`)           | Permission module                         | Notes                                                                                              |
| ----------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| (aggregation / home UI)                               | **Dashboard**                             | Action queues across workspace (KPIs on Reports)                                                   |
| `clients.ts`                                          | **Clients**                               |                                                                                                    |
| `opportunities.ts`, `activities.ts`                   | **Clients** (or future **CRM** submodule) | Same matrix row as Clients until split                                                             |
| `projects.ts`, `tasks.ts`, `milestones.ts`            | **Projects**                              |                                                                                                    |
| `time-entries.ts`                                     | **Time tracking**                         |                                                                                                    |
| `invoices.ts`, `invoice-items.ts`                     | **Invoices**                              |                                                                                                    |
| `payments.ts`                                         | **Payments**                              |                                                                                                    |
| `expenses.ts`                                         | **Expenses**                              |                                                                                                    |
| `tax-profiles.ts`, `exchange-rates.ts` + reporting UI | **Finance**                               | Reports / tax / FX — not separate matrix rows today                                                |
| `proposals.ts`                                        | **Proposals**                             |                                                                                                    |
| `contracts.ts`                                        | **Proposals**                             | Same access as proposals (see above)                                                               |
| `business-settings.ts`, workspace prefs UI            | **Settings**                              |                                                                                                    |
| `workspace_members` + invites UI                      | **User management**                       | Post-V1                                                                                            |
| `automations.ts`                                      | **Settings** or future **Automations**    | Treat as Full **Settings** for Owner/Admin until a matrix row exists                               |
| `activity-logs.ts`                                    | (none)                                    | Audit: readable by roles with module **Read** where logging applies; no dedicated row in V1 matrix |

When adding RBAC, extend the matrix or constants if a schema domain needs its own row (e.g. **CRM**, **Automations**).

## Related docs

- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — `workspace_members.role`
- [API_ARCHITECTURE.md](./API_ARCHITECTURE.md)
- [../vision.md](../vision.md)
- [../roadmap.md](../roadmap.md) — “Later — SaaS expansion”
