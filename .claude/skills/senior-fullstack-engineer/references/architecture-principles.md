# Architecture principles

How Nexus is shaped, and how to reason about changing it. Product facts come from `docs/architecture/SYSTEM_ARCHITECTURE.md` and `docs/DECISIONS.md`. The rest of this page is **Recommended** engineering guidance that applies them.

## Style: a modular monolith (Decided)

One Next.js app (`apps/web`) plus shared packages, one PostgreSQL database, and an optional worker (`@nexus/jobs`, ADR-018 **Proposed**). That is the right size for a single-owner product. The goal is **clear module boundaries inside one deployable**, not distribution.

```text
apps/web (delivery: routes, actions, UI)
   │  calls
   ▼
@nexus/db  (persistence + transactional use cases, scoped(ctx))      @nexus/jobs (worker, later)
   │  uses                                                                 │ calls @nexus/db
   ▼                                                                       ▼
@nexus/schemas (Zod contracts, pure domain maths)  ←  @nexus/types / @nexus/constants
```

Dependencies point **downward only**. Packages never import apps. `@nexus/ui` never imports data code.

## Modules = product domains (DDD-lite)

Use the IA navigation as **bounded contexts**. Each module owns its tables, queries, schemas and routes:

| Module               | Tables (aggregate root first)                                                     | Notes                                                                        |
| -------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Workspace & settings | `workspaces`, `business_settings`, `workspace_members`                            | Tenancy root                                                                 |
| CRM                  | `clients`, `opportunities`, `activities`                                          | Clients are records, not users                                               |
| Delivery             | **`projects`** → `tasks`, `milestones`; `time_entries`                            | Billing model lives on the project (ADR-010)                                 |
| Billing              | **`invoices`** → `invoice_items`; `payments`, `document_sequences`, `share_links` | Invoice + lines form one aggregate: change them together, in one transaction |
| Sales docs           | `proposals`, `contracts`                                                          | Snapshot on send (ADR-015)                                                   |
| Finance              | `expenses`, `tax_profiles`, `exchange_rates`                                      | Reports read `base_total`                                                    |
| Audit                | `activity_logs`                                                                   | Written inside the transaction of the change it records                      |

Rules that follow:

- **Aggregates guard their invariants.** Lines of an issued invoice are changed only through invoice use cases (`issue`, `void`, `createCreditNote`), never by updating `invoice_items` directly.
- **Cross-module reads are fine. Cross-module writes go through the owning module's function**, e.g. billing marks time entries invoiced by calling a delivery query, not by writing to `time_entries` from billing code.
- **Ubiquitous language:** name code after the IA and ADR terms (Opportunity, Activity, Issue, Void, Credit note, Billing model, Retainer draft). Don't invent synonyms.

## Layers inside a feature

| Layer                                                                    | Responsibility                                                                 | Must not                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------ |
| Route / Server Component                                                 | Auth, ctx, read and render                                                     | Hold business rules      |
| Server Action / Route Handler                                            | Parse input (Zod), call a use case, map the result to the envelope, revalidate | Touch tables directly    |
| Use case (`@nexus/db` queries, or an app service when orchestrating I/O) | Enforce invariants, transactions, audit log                                    | Know about HTTP or React |
| Pure domain functions (`@nexus/schemas`)                                 | Money, tax, FX, durations, numbering format                                    | Do I/O                   |

## SOLID applied pragmatically

- **Single responsibility:** one module per domain, and one reason to change per file. Split a file when two unrelated reasons start changing it, not before.
- **Open/closed:** extend with new variants through discriminated unions and exhaustive `switch` (e.g. `billing_model`), not by flag parameters.
- **Dependency inversion where it buys testability:** inject the clock, storage, mailer and PDF renderer as parameters or small interfaces. Don't wrap Drizzle in a repository interface, because `scoped(ctx)` already is the seam and integration tests use real Postgres.
- **Interface segregation:** components and functions take the narrow DTO they need, not whole rows.

## Patterns: when each is justified

| Pattern                           | Status in Nexus                                | Justified when                                                                                                    |
| --------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Background jobs + idempotency     | **Planned** (ADR-018 Proposed)                 | Work is slow, scheduled or retried (PDF, email, retainer drafts, export, calendar sync)                           |
| Read models / denormalised totals | Only for correctness (`base_total`, snapshots) | Reports measurably slow (`EXPLAIN` evidence). Prefer SQL aggregates or a materialised view first                  |
| Domain events (in-process)        | Not now                                        | Three or more side effects hang off one action. Until then, call them explicitly                                  |
| Outbox table                      | Not now                                        | A job must be enqueued **atomically** with a DB change. pg-boss on the same DB can enqueue inside the transaction |
| CQRS / event sourcing             | **No**                                         | Not justified for a single-owner CRUD + ledger app. `activity_logs` gives the audit trail                         |
| Microservices                     | **No**                                         | Independent scaling or team ownership. Neither exists                                                             |
| GraphQL                           | **No**                                         | Many heterogeneous clients. There is one first-party UI using RSC and actions                                     |
| NoSQL store                       | **No**                                         | Postgres covers it (jsonb for snapshots)                                                                          |
| RBAC/ABAC enforcement             | **Post-V1** (ADR-008)                          | Product ships team features. Matrix in `docs/architecture/ROLES_AND_PERMISSIONS.md`                               |
| Public API + versioning           | **No** (share links only)                      | Third-party integrations are a product decision. Then version under `/api/v1`                                     |

If a request asks for a "No" pattern, explain the cost, offer the simpler alternative, and proceed only on an explicit owner decision recorded as an ADR.

## Technical debt

- Name debt when you take it on: a `// DEBT(<task-id>): why + exit condition` comment **and** a line in your report.
- Don't take debt on tenancy, money, auth or migrations. Those are fixed properly or not shipped.
- Refactor in separate, behaviour-preserving changes with tests green before and after (see `development-workflow.md`).

## Sources

See `sources.md`: Next.js architecture guides (bundled `02-guides/backend-for-frontend.md`, `data-security.md`), Martin Fowler on bounded contexts and the monolith-first approach.
