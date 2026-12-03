# Roadmap

High-level delivery plan. Update checkboxes as phases complete.

## Phase 0 — Foundation (current)

- [x] Monorepo layout (`apps/`, `packages/`, `tooling/`)
- [x] `@nexus/*` package scope
- [x] `constants` / `types` / `schemas` packages
- [x] Architecture docs — PostgreSQL + **Drizzle ORM** stack (see `DECISIONS.md`)
- [x] Product vision and V1 scope (`vision.md`)
- [ ] **M0.1 — Database foundation** — subtasks [M0.1-A … G](./planning/TASK_BREAKDOWN.md#phase-0--m01-database-foundation)
- [ ] **M0.1-H — Quality baseline**: tests, CI with Postgres, error tracking ([ADR-024](./DECISIONS.md#adr-024--quality-baseline-from-m01-tests-ci-backups-observability))
- [ ] **M0.2 — Auth.js** — subtasks [M0.2-A … D](./planning/TASK_BREAKDOWN.md#phase-0--m02-authjs-owner-only)
- [ ] **M0.3 — Platform services**: background jobs, file storage, PDF rendering, backups ([ADR-018](./DECISIONS.md#adr-018--background-jobs)–[ADR-020](./DECISIONS.md#adr-020--pdf-rendering))

## Phase 1a — MVP cut (use it for real work)

The smallest set that runs a real month of freelancing. Ship this, use it, then build Phase 1b.

- [ ] Settings (business, timezone, invoice numbering) + app shell
- [ ] Clients
- [ ] Projects — **hourly** and **fixed fee** only; tasks, milestones
- [ ] Time tracking (timer, entries, timesheet)
- [ ] Invoices + payments + PDF + share link — numbering, Void, credit notes ([ADR-015](./DECISIONS.md#adr-015--issued-invoices-sequential-numbers-immutability-snapshots))
- [ ] Dashboard — **Chase** and **Bill** queues only
- [ ] Full data export ([ADR-023](./DECISIONS.md#adr-023--records-archive-optimistic-concurrency-full-export))

**Exit criteria:** one month of real time logged and invoiced through Nexus; backups and restore tested.

## Phase 1b — Rest of V1

The remaining V1 modules below, in plan order.

## Phase 1c — Freelancer productivity

Committed 2026-12-02. Builds on Phase 1a/1b data; no change to the V1 scope rules (still one owner, no client login).

- [ ] **Rate overrides** — work types with rates per client or project ([ADR-026](./DECISIONS.md#adr-026--rate-overrides-by-work-type-and-client))
- [ ] **Project templates** — reuse tasks, milestones and billing setup in P3 and “Set up the work”
- [ ] **Income goal and capacity** — monthly income target vs. invoiced; hours booked vs. available per week
- [ ] **Calendar → time** — suggestions from yesterday’s Google Calendar events, accepted one by one ([ADR-027](./DECISIONS.md#adr-027--calendar--time-suggestions-google-calendar-read-only))

## Phase 1 — V1 Freelancer MVP (full module list)

User-visible outcomes for the **single owner** (one workspace, full module access).

**Note:** Owner + workspace + `business_settings` bootstrap is part of **M0.1 / M0.2** (`db:bootstrap`), not a separate Phase 1 project.

- [ ] **Clients** — CRM client records (not login accounts)
- [ ] **Projects**, **tasks**, **milestones**, **time tracking** (live timer per project/task, time entries, weekly timesheet); **billing model** per project — fixed fee, hourly, retainer ([ADR-010](./DECISIONS.md#adr-010--project-billing-models-fixed-fee-hourly-retainer))
- [ ] **Pipeline** (opportunities, optionally on existing clients) and the **activity timeline** (logged touches + system events) — [ADR-011](./DECISIONS.md#adr-011--pipeline-of-opportunities-and-a-shared-activity-timeline)
- [ ] **Invoices**, **invoice items**, **payments** (transactional writes; Payments is a tab under Invoices); retainer drafts; “Add unbilled items”
- [ ] **Expenses**, **tax profiles**, **exchange rates** (as needed for invoicing)
- [ ] **Proposals** and **contracts** — generate/share **externally** (no client portal); **Mark accepted → Set up the work** creates project, milestones, contract and deposit drafts
- [ ] **Activity logs** (minimal audit trail)
- [ ] **Automations** — optional; defer unless a minimal rule is required for V1

Each slice: Drizzle schema + migration → `@nexus/db` queries (`workspace_id`) → Zod → `apps/web` UI.

## Phase 2 — Hardening

CI, tests and backups moved to Phase 0 ([ADR-024](./DECISIONS.md#adr-024--quality-baseline-from-m01-tests-ci-backups-observability)).

- [ ] Rate limits and security pass on auth, share links and exports
- [ ] Restore drill repeated quarterly (runbook written in M0.3)
- [ ] Performance on hot `workspace_id` query paths

## Feature backlog (candidates, not committed)

Ideas that fit a solo freelancer. Promote an item into a phase only after a decision.

| Feature                           | Value / effort          | Notes                                                                                |
| --------------------------------- | ----------------------- | ------------------------------------------------------------------------------------ |
| EPC / SEPA QR code on invoice PDF | High / low              | Client scans to pay by bank transfer                                                 |
| Accountant export                 | High / low              | Monthly/quarterly zip: invoice PDFs, receipts, CSV ledger                            |
| Reminder schedule                 | High / low              | e.g. −3 d, due, +7 d; each reminder drafted for approval, nothing sent automatically |
| Forgotten-timer guard             | Medium / low            | Warn when a timer runs > 8 h; “Stop at last activity”                                |
| Recurring expenses                | Medium / low            | Software subscriptions                                                               |
| Bank statement import             | High / medium           | CSV / CAMT.053; match payments to invoices, suggest expenses                         |
| Cash-flow forecast                | High / medium           | Sent invoices + retainers + pipeline × `probability` (add column to `opportunities`) |
| Proposal / contract templates     | Medium / medium         | Variables (`{{client.name}}`, pricing table) feeding “Set up the work”               |
| Online payment link               | Medium / medium         | Stripe Payment Links per invoice, opt-in                                             |
| Receipt reading (LLM)             | Medium / medium         | Pre-fill E2 amount, date, currency, vendor                                           |
| Proposal draft from notes (LLM)   | Medium / medium         | From opportunity activity timeline                                                   |
| E-invoicing compliance            | Depends on jurisdiction | Peppol / EU ViDA or a national system — check early; affects invoice data model      |

## Later (not V1) — SaaS expansion

Prepared in schema and docs; **do not ship in V1**:

- Multiple users and workspace invites
- Role-based permissions per [architecture/ROLES_AND_PERMISSIONS.md](./architecture/ROLES_AND_PERMISSIONS.md) (Admin, Manager, Member, Accountant, Viewer)
- Multiple workspaces per user (switcher UX)
- Client portal / client logins
- Subscription plans and billing

See [planning/MASTER_IMPLEMENTATION_PLAN.md](./planning/MASTER_IMPLEMENTATION_PLAN.md).
