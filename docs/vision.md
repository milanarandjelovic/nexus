# Vision

## Problem

Freelancers juggle clients, projects, time, invoices, and contracts across spreadsheets and disconnected tools. They need one place to run the **business** side of solo work without the complexity of team SaaS products.

## Solution

**Nexus V1** is a **private freelancer business management application** for **one person: the owner**. It centralizes clients, projects, time, a CRM-style pipeline of opportunities, invoicing, expenses, proposals, contracts, and related settings in a single logged-in app.

Clients and prospects are **records in the app**, not users. Invoices, proposals, and contracts are **delivered outside** the app (email, PDF, link) — there is no client login in V1.

## Who V1 is for

| In scope (V1)                                         | Out of scope (V1)                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------- |
| One owner account                                     | Multiple employees or team members                               |
| Private login only                                    | Public self-service registration                                 |
| One personal workspace                                | Client portal accounts                                           |
| Full access to all modules for the owner (Owner role) | Role-based permissions UI or enforcing Admin/Manager/Member/etc. |
|                                                       | Subscriptions or SaaS billing                                    |

## Non-goals (V1)

- **Public registration** — disabled; the owner account is provisioned deliberately (bootstrap / invite-only setup).
- **Team collaboration** — no invites, seats, or shared workspace membership beyond the single owner row.
- **Client authentication** — clients never sign in to Nexus.
- **Multi-workspace product UX** — one workspace in use even though the database supports more later.
- **SaaS monetization** — no plans, Stripe billing, or tenant onboarding flows.
- **Over-built tenancy** — no subscription tables, **permission enforcement**, user management, or admin consoles for V1 (role names may exist in schema/docs for future SaaS — see [architecture/ROLES_AND_PERMISSIONS.md](./architecture/ROLES_AND_PERMISSIONS.md)).

## SaaS-ready without building SaaS (V1)

The **database and authorization model** anticipate future SaaS (multiple users, workspaces, memberships, roles, billing). V1 **uses** only what a solo freelancer needs:

- Core entities: `users`, `workspaces`, `workspace_members`, `business_settings`.
- Every **business** row includes `workspace_id`; queries isolate data by workspace on the server.

See [DECISIONS.md](./DECISIONS.md) (ADR-006, ADR-007) and [database/DATA_RELATIONSHIPS.md](./database/DATA_RELATIONSHIPS.md).

## Success criteria (V1)

- Owner can sign in privately (Auth.js: Google, magic link, or email/password).
- One workspace exists with `business_settings` configured.
- Owner can manage clients, projects (fixed fee, hourly or retainer), time, pipeline opportunities, invoices, payments, expenses, proposals, and contracts within that workspace.
- All business reads/writes are scoped by `workspace_id` in `@nexus/db` queries — never by client-supplied workspace IDs alone.
- Financial operations use transactions and `NUMERIC` amounts.
- Documentation and schema reflect future team/SaaS expansion without implementing it.
