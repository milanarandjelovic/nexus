# Architecture decisions

Record of significant technical decisions. When reversing a decision, add a new entry and cross-link rather than deleting history.

## ADR-001 — PostgreSQL as the system of record

- **Status:** Accepted
- **Context:** Nexus needs relational data, strong constraints, and decimal-safe money fields.
- **Decision:** Use **native PostgreSQL** (self-hosted, managed Postgres, or equivalent). No Supabase-specific database features as a requirement.
- **Consequences:** Connection strings and migrations are app-owned; authorization is enforced in application code, not assumed from the host.

## ADR-002 — Drizzle ORM (replaces Prisma in planned architecture)

- **Status:** Accepted (2025-12-01)
- **Context:** Early planning considered Prisma for schema and migrations. The stack is now finalized before substantial application schema landings.
- **Decision:**
  - **ORM:** Drizzle ORM with TypeScript schema definitions.
  - **Driver:** postgres.js.
  - **Migrations:** Drizzle Kit; SQL migrations in version control under `packages/db/drizzle/migrations/`.
  - **Do not** introduce Prisma or Prisma migrations in new work.
- **Rationale:** Schema-as-TypeScript, explicit SQL migrations, light runtime, and alignment with Zod-heavy validation in `@nexus/schemas`.
- **Consequences:**
  - Implement `@nexus/db` (`packages/db/`) per [architecture/DATABASE_SCHEMA.md](./architecture/DATABASE_SCHEMA.md).
  - Financial writes use transactions and `NUMERIC` columns.
  - No automatic row-level security from the ORM; see [architecture/AUTHENTICATION_AND_SECURITY.md](./architecture/AUTHENTICATION_AND_SECURITY.md).

**Historical note:** Prisma may appear in external references or old notes; it is **not** part of the official Nexus stack and is **not** installed in this repository as of the Drizzle decision.

## ADR-003 — Auth.js for authentication

- **Status:** Accepted (updated: sign-in methods + V1 access model)
- **Decision:** Use **Auth.js** for sign-in and sessions in `@nexus/web`, with the **Drizzle adapter** on PostgreSQL (`@nexus/db`).
- **Sign-in methods:**
  1. **Google OAuth** — `Google` provider.
  2. **Magic links** — passwordless **Email** provider + verification tokens via adapter.
  3. **Email / password** — **Credentials** provider; passwords stored as strong hashes on the user record (never plaintext).
- **V1 access:** **Private login only** — **public registration disabled**. Owner provisioned via **`db:bootstrap`**; `OWNER_EMAIL` + Auth.js **`signIn`** / **`createUser`** guards block extra users (Google/Email must not auto-register strangers).
- **Consequences:**
  - Auth tables and user linkage live in `@nexus/db`; config and routes in `apps/web`.
  - Authorization and workspace isolation remain in server-side query layers (Auth.js does not replace them).
  - Outbound email required for magic links outside purely local dev.
- **Details:** [architecture/AUTHENTICATION_AND_SECURITY.md](./architecture/AUTHENTICATION_AND_SECURITY.md)

## ADR-004 — Zod for validation

- **Status:** Accepted (in use)
- **Decision:** Validate env, API payloads, and forms with Zod in `@nexus/schemas`.
- **Consequences:** Drizzle insert/select types complement Zod at boundaries; do not duplicate business rules only in UI.

## ADR-005 — Database package (`@nexus/db`)

- **Status:** Accepted
- **Decision:** Dedicated workspace package `packages/db` (`@nexus/db`) with `src/schema/`, `src/queries/`, `drizzle.config.ts`, and `drizzle/migrations/`.
- **Consequences:** Apps consume `@nexus/db` on the server only; see [database/MIGRATION_STRATEGY.md](./database/MIGRATION_STRATEGY.md).

## ADR-006 — Nexus V1 product scope (solo freelancer)

- **Status:** Accepted
- **Decision:** V1 is a **private freelancer business management app** for **one owner**: one user, one workspace, full module access, no team, no client logins, no SaaS billing.
- **Access model:** “Full module access” means the sole **`owner`** role ([ADR-008](#adr-008--roles-and-permissions-documented-not-enforced-in-v1)); permission matrix is not enforced in V1.
- **Client-facing artifacts:** Invoices, proposals, and contracts are shared **externally**; clients are **data records**, not application users.
- **Consequences:** Product and UI must not assume multi-user or subscription flows in V1. Roadmap items for team/SaaS live under “Later”.
- **Details:** [vision.md](./vision.md), [roadmap.md](./roadmap.md)

## ADR-007 — Workspace tenancy (SaaS-ready, minimal V1)

- **Status:** Accepted
- **Context:** Future needs multiple users, workspaces, memberships, roles, and subscriptions without a schema rewrite.
- **Decision:**
  - Model **tenancy at the workspace**, not at “user owns rows directly.”
  - **Core tables:** `users`, `workspaces`, `workspace_members`, `business_settings` (1:1 with workspace unless spec says otherwise).
  - **Every business-related table** includes **`workspace_id`** FK and is queried with server-resolved workspace context.
  - **V1 behavior:** Create exactly one workspace and one `workspace_members` row (`role = owner`) for the provisioned user; no invite UI, **no permission enforcement**, no subscription tables.
- **Future (documented, not V1):** Additional members, roles/permissions, multiple workspaces per user, billing — extend schema via migrations when product ships those phases.
- **Consequences:** See [database/DATA_RELATIONSHIPS.md](./database/DATA_RELATIONSHIPS.md) and query rules in [architecture/AUTHENTICATION_AND_SECURITY.md](./architecture/AUTHENTICATION_AND_SECURITY.md).

## ADR-008 — Roles and permissions (documented, not enforced in V1)

- **Status:** Accepted
- **Decision:** Define six workspace roles (**Owner, Admin, Manager, Member, Accountant, Viewer**) and a module permission matrix for future multi-user SaaS. **Owner** is the only active role in V1; others are schema/product preparation only.
- **V1:** No role-based checks in queries or UI; owner has implicit full access within the workspace.
- **Future:** Enforce matrix in server layer per [architecture/ROLES_AND_PERMISSIONS.md](./architecture/ROLES_AND_PERMISSIONS.md).

## ADR-009 — Live timer stored as an open time entry

- **Status:** Accepted
- **Context:** Time tracking per project is a core V1 feature. The owner needs a start/stop timer that survives reloads and multiple tabs, as well as manual and timesheet entry.
- **Decision:** A running timer is a `time_entries` row with `ended_at IS NULL`. A partial unique index enforces **one running timer per workspace**. Starting a timer stops any running one in the same transaction. Elapsed time is derived from `started_at` on the client. There is no separate timers table.
- **Consequences:** Lists and totals must handle open entries (they count `now() - started_at`). Timesheet edits write `source = timesheet` entries. Invoicing links entries through `invoice_item_id`.
- **Details:** [product/IA_AND_SCREENS.md](./product/IA_AND_SCREENS.md#time-tracking-behaviour-v1), [architecture/DATABASE_SCHEMA.md](./architecture/DATABASE_SCHEMA.md)

## ADR-010 — Project billing models (fixed fee, hourly, retainer)

- **Status:** Accepted (2026-12-02, UX audit H3)
- **Context:** Every project used to offer “Create invoice from time”, which double-bills fixed-price work and gives retainers no path at all.
- **Decision:** `projects.billing_model` is one of `fixed_fee` | `hourly` | `retainer`, chosen when the project is created (P3 or “Set up the work”).
  - **Fixed fee:** invoiced by milestone (`milestones.amount`). Time is effort only — never offered for invoicing; used for an effective hourly rate.
  - **Hourly:** billable time × `projects.hourly_rate`; optional `budget_cap` warns at 80% / 100%.
  - **Retainer:** a monthly **draft** invoice (`monthly_fee`) on `retainer_draft_day`, plus overage hours above `included_minutes` at `overage_rate`. Drafts are never sent automatically.
  - Billable expenses can go on any invoice for the same client.
- **Consequences:** P2 “Ready to bill”, the timesheet footer, the I3 “Add unbilled items” drawer and the D1 “Bill” queue all read the billing model. Milestones and expenses get `invoice_item_id` like time entries. Details: [product/IA_AND_SCREENS.md](./product/IA_AND_SCREENS.md#billing-models-v1), [architecture/DATABASE_SCHEMA.md](./architecture/DATABASE_SCHEMA.md#projects-billing-columns-planned).

## ADR-011 — Pipeline of opportunities and a shared activity timeline

- **Status:** Accepted (2026-12-02, UX audit H3)
- **Context:** Leads, clients and outreach were three separate entities. The same company appeared as a lead and a client, and repeat work for an existing client had no home.
- **Decision:**
  - `leads` becomes **`opportunities`** (UI: **Pipeline**). An opportunity has an optional `client_id`; when set, it is new work for an existing client. **Convert** creates a client only for a new company.
  - `outreach` becomes **`activities`**: owner-logged email / call / meeting / note on a client or opportunity, with an optional `follow_up_at`.
  - The C2 / L2 **Activity** tab merges `activities` with system events from `activity_logs` (sent, viewed, reminder, payment, signed).
  - Proposals reference `client_id` and optionally `opportunity_id` (no separate “lead” picker).
- **Not chosen (possible V2):** a single Company record with a Prospect → Client → Past stage.
- **Consequences:** The Outreach page is removed; follow-ups surface in the D1 “Follow up” queue.

## ADR-012 — Navigation: 11 items, Outreach and Payments folded in

- **Status:** Accepted (2026-12-02, UX audit H3)
- **Decision:** Sidebar = Dashboard · Clients · Pipeline · Projects · Time · Proposals · Contracts · Invoices · Expenses · Reports · Settings. Outreach lives as the activity timeline (ADR-011). Payments is a tab under Invoices (`/invoices?tab=payments`); payments are still recorded from the invoice. “Finance” is labelled **Reports** (route stays `/finance`). Settings opens the Business tab; the separate Workspace page and Settings hub list are retired.
- **Consequences:** `payments` table is unchanged; only routing and nav change. Permission-module names in [architecture/ROLES_AND_PERMISSIONS.md](./architecture/ROLES_AND_PERMISSIONS.md) stay as they are (future use).

## ADR-013 — Invoice currency

- **Status:** Accepted (2026-12-02)
- **Decision:** An invoice is issued in the client’s `billing_currency` (copied to `invoices.currency`, changeable per invoice — e.g. a client who wants EUR). On issue, store `fx_rate_to_base` (from `exchange_rates`) and `base_total` in the workspace currency (`business_settings.currency`, EUR) for Reports and the Dashboard. The PDF shows only the invoice currency.
- **Consequences:** Reports, the Dashboard and profitability figures always use `base_total`; payments are recorded in the invoice currency.

## ADR-014 — Nexus visual identity and accessibility baseline

- **Status:** Accepted (2026-12-02, UX audit H4)
- **Context:** The Figma design system started as a copy of Linear’s community file, including Linear’s palette (#5E6AD2 accent, bluish #181921 background), Inter at 13 px and Linear component names. The owner chose to give Nexus its own look.
- **Decision:**
  - Colour: Tailwind **zinc** neutrals (matches the `zinc-*` classes in code) with a **blue accent** (`accent-500` #2563eb, `accent-400` #60a5fa, `accent-600` #1d4ed8). Status colours use Tailwind emerald / amber / red / sky. Filled destructive buttons use `red-600` (#dc2626).
  - Muted text `zinc-500` is **#84848e** (lighter than Tailwind’s #71717a) so 12–13 px meta text meets WCAG AA (5.3:1 on zinc-950, 4.8:1 on zinc-900). It is not used on zinc-800 surfaces; use zinc-400 there.
  - Type: **Geist** (already bundled in `apps/web`), same sizes as before.
  - Radii: 2 / 4 / 8 / 10 / 14 (`rounded-sm` … `rounded-xl`).
  - Focus: 2 px `accent-400` ring on every interactive element; keyboard patterns documented in Figma (_Accessibility · audit H4_).
  - The previous Linear values are kept in the Figma variable mode “Linear (archived)”.
- **Consequences:** `@nexus/ui` / Tailwind config should define `accent` (blue), override `zinc-500`, add `red-600` for destructive fills, and load Geist. Component names follow Nexus concepts (Status Badge, Status Tabs, Quick Create Modal, Filter Chip, Table Cell).

---

_ADR-015 … ADR-024 come from the senior engineering review of the docs (2026-12-02). **Accepted** ones are correctness rules. **Proposed** ones pick a vendor or change an earlier decision and wait for the owner’s confirmation._

## ADR-015 — Issued invoices: sequential numbers, immutability, snapshots

- **Status:** Accepted (2026-12-02)
- **Context:** Invoices are legal documents. The plan covered drafts and payments but not numbering, corrections, or what happens to old invoices when business or client details change.
- **Decision:**
  - **Numbering:** a gap-free sequence per workspace and document type, assigned **on issue** (not on draft) inside the issue transaction from `document_sequences` (`SELECT … FOR UPDATE`). Format from `business_settings.invoice_number_format` (e.g. `{YYYY}-{SEQ:4}`); optional yearly reset.
  - **Immutability:** once issued, an invoice’s lines, totals, parties and number never change. Corrections are a **credit note** (`kind = credit_note`, references the original, negative totals, own sequence) or **Void** (status `void`, number kept, `voided_at` + reason). Drafts stay freely editable and deletable.
  - **Snapshot on issue:** copy the seller block (legal name, address, tax id, logo key, footer), buyer block (client name, address, tax id), tax rates per line, `fx_rate_to_base` and `base_total` onto the invoice. Render the PDF once and store it (ADR-019); resends use the stored file.
  - The same rules apply to proposals and contracts once **sent** (content snapshot + stored PDF); they do not need gap-free numbers.
- **Consequences:** I2 shows _Void_ and _Issue credit note_ in ⋯ for issued invoices, not _Delete_. Payments can only target issued, non-void invoices. Reports net credit notes against invoices.

## ADR-016 — Money precision and rounding

- **Status:** Accepted (2026-12-02)
- **Decision:**
  - Amounts: `numeric(12,2)` in the document currency. FX rates: **`numeric(18,8)`** (not 2 decimals).
  - Tax is computed **per line** and rounded half-up to 2 decimals; the invoice total is the sum of rounded lines. Hour quantities on lines: `numeric(10,2)` hours derived from `duration_seconds`.
  - All money maths runs in one module in `@nexus/schemas` (or `@nexus/constants`) on decimal strings / a decimal library — never JS floats — with unit tests.
- **Consequences:** `base_total = round(total × fx_rate_to_base, 2)` is computed once on issue and stored.

## ADR-017 — Workspace timezone and week start

- **Status:** Accepted (2026-12-02)
- **Decision:** `business_settings.timezone` (IANA, e.g. `Europe/Berlin`) and `business_settings.week_starts_on` (default Monday). “Today”, timesheet days, weekly totals, due dates, retainer draft days and report periods are all computed in the workspace timezone. Timestamps are stored as `timestamptz` (UTC); calendar dates (`due_date`, `period_start`) as `date`.
- **Consequences:** ST2 gets Timezone and Week starts on fields. Day grouping in queries uses `AT TIME ZONE`.

## ADR-018 — Background jobs

- **Status:** Proposed (2026-12-02) — owner to confirm the runner
- **Context:** Retainer drafts on their draft day, reminder emails, follow-up due dates, outbound email and PDF rendering all need work outside a request.
- **Decision (proposed):** **pg-boss** on the existing Postgres (no new infrastructure), with job handlers in a `@nexus/jobs` package run by a small worker process. If the app is hosted where a long-running worker is not possible (e.g. Vercel only), use **Vercel Cron** calling an authenticated route that runs due work instead.
  - Every job is **idempotent**: retainer drafts are unique on `(project_id, period_start)`; emails keep an idempotency key.
  - Jobs never send anything to a client automatically unless the owner enabled that rule (consistent with ADR-010: drafts are never sent).
- **Consequences:** Deployment needs a worker process (or cron). Jobs appear in `activity_logs` when they create records.

## ADR-019 — File storage

- **Status:** Proposed (2026-12-02) — owner to confirm the provider
- **Decision (proposed):** S3-compatible object storage (**Cloudflare R2** recommended; AWS S3 or MinIO locally) behind a small `storage` module (`put`, `getSignedUrl`, `delete`). A `files` table (`workspace_id`, `key`, `content_type`, `size`, `sha256`, `kind`: `logo` \| `receipt` \| `document_pdf`) holds metadata. Downloads use short-lived signed URLs; keys never contain guessable ids alone.
- **Consequences:** `business_settings.logo` becomes `logo_file_id`. E2 receipt upload and ADR-015 stored PDFs use it. New env vars `STORAGE_*`.

## ADR-020 — PDF rendering

- **Status:** Proposed (2026-12-02) — owner to confirm
- **Decision (proposed):** **`@react-pdf/renderer`** for invoices, credit notes, proposals and contracts — React components shared with the ST4 preview, no headless browser, runs in a Node route or job. Revisit headless Chromium only if proposal/contract layouts need full HTML/CSS.
- **Consequences:** Document templates live in `apps/web` (or a `@nexus/documents` package); rendering runs on issue/send and the result is stored (ADR-015, ADR-019).

## ADR-021 — Public share links

- **Status:** Accepted (2026-12-02)
- **Decision:** A `share_links` table (`workspace_id`, `document_type`, `document_id`, `token_hash`, `expires_at`, `revoked_at`, `last_viewed_at`, `view_count`). The URL holds a random 32-byte token; only its SHA-256 hash is stored. Public routes are rate-limited, `noindex`, show only the stored snapshot/PDF, and write a `viewed` event to `activity_logs` (first view per day). The owner can revoke or regenerate a link. No `workspace_id` or document id in the URL.
- **Consequences:** The _Viewed_ state and timeline events come from this table.

## ADR-022 — Workspace isolation enforced by the database

- **Status:** Accepted (2026-12-02) — strengthens ADR-007
- **Context:** Isolation relied on every query remembering to check `workspace_id` and parent ownership.
- **Decision:**
  - **Composite foreign keys:** every business table has `UNIQUE (workspace_id, id)`; child tables reference parents with `FOREIGN KEY (workspace_id, parent_id) REFERENCES parent (workspace_id, id)`. A row can then never point at a parent in another workspace.
  - **One entry point:** queries are reached through `scoped(ctx)` (e.g. `scoped(ctx).clients.list()`), built from `resolveWorkspaceContextForUser`; raw table access outside `@nexus/db/queries` is a lint error.
  - Integration tests assert cross-workspace reads and writes fail (two seeded workspaces).
- **Consequences:** Parent-ownership checks in queries remain for good 404s but are no longer the only guard.

## ADR-023 — Records: archive, optimistic concurrency, full export

- **Status:** Accepted (2026-12-02)
- **Decision:**
  - **Archive, don’t delete:** clients, projects, opportunities and tasks get `archived_at`. Hard delete only when nothing references the row (e.g. a client with no projects or invoices).
  - **Optimistic concurrency:** editable records carry an integer `version`. Saves send the version they loaded; a mismatch returns **409** and the editor shows “Changed in another tab — reload”.
  - **Data ownership:** Settings › Account offers a **full export** (JSON + CSV per table + stored files as a zip), so the owner can always leave.
- **Consequences:** List queries filter `archived_at IS NULL` by default with an “Archived” filter chip.

## ADR-024 — Quality baseline from M0.1 (tests, CI, backups, observability)

- **Status:** Accepted (2026-12-02) — moves items out of Phase 2
- **Decision:**
  - **Tests:** `bun test` for unit tests (money, tax, FX, duration parsing, numbering); integration tests against real Postgres (Testcontainers or a CI service container) for tenancy and transactions; **Playwright** for the critical flows in IA_AND_SCREENS.
  - **CI from M0.1:** lint, types, build, migrate on an empty database, tests.
  - **Backups before real data:** daily automated Postgres backups + a tested restore before the first real invoice is issued.
  - **Observability:** error tracking (Sentry or equivalent) and structured server logs from the first deploy.
- **Consequences:** Phase 2 keeps only the security pass, rate-limit tuning and index review.

## ADR-025 — Owner sign-in hardening

- **Status:** Proposed (2026-12-02) — would amend ADR-003; owner to decide
- **Context:** One person guards real financial data. Three sign-in methods mean three attack surfaces, and magic links add an email dependency to M0.2.
- **Decision (proposed):** Keep **Google** and **email/password**; add a **second factor** for password sign-in (passkey via WebAuthn, or TOTP); **drop magic links** from V1. Rate-limit and lock out failed attempts.
- **Consequences if accepted:** M0.2-C2 is removed and a 2FA task added; ADR-003 is marked amended.

## ADR-026 — Rate overrides by work type and client

- **Status:** Accepted (2026-12-02) — Phase 1c
- **Context:** One `projects.hourly_rate` cannot express “design is €80, development €100” or “this client pays a different rate for meetings”.
- **Decision:**
  - **Work types** (`work_types`, per workspace — e.g. Development, Design, Meetings) label tasks and time entries. A time entry’s work type defaults from its task and can be changed.
  - **Billing rates** (`billing_rates`) attach a rate to a work type **for one client or one project**. Rates are in the client’s `billing_currency`, so no FX is involved.
  - **Resolution** for a billable entry on an **hourly** project, most specific first:
    1. project × work type (`billing_rates.project_id`)
    2. client × work type (`billing_rates.client_id`)
    3. `projects.hourly_rate`
  - **Defaults, not resolution:** `clients.default_hourly_rate` pre-fills `projects.hourly_rate` in P3; `business_settings.default_hourly_rate` pre-fills new clients. Changing a default never changes existing projects.
  - Fixed-fee projects ignore rates (time is effort only, ADR-010). Retainer overage keeps `overage_rate`.
  - The resolved rate is written to the invoice line when billed (ADR-015 snapshot); later rate changes do not touch issued invoices or already-added draft lines.
- **Consequences:** The I3 drawer and P2 _Ready to bill_ show the resolved rate per entry and group lines by project × work type × rate. Effective rate (IA) is unchanged — it uses billed amounts.

## ADR-027 — Calendar → time suggestions (Google Calendar, read-only)

- **Status:** Accepted (2026-12-02) — Phase 1c
- **Context:** Meetings are the time freelancers most often forget to log. The owner already signs in with Google (ADR-003).
- **Decision:**
  - **Connect** Google Calendar from Settings › Account with an **incremental, read-only** scope (`calendar.events.readonly`) and offline access, on the owner’s existing Google `accounts` row. The owner picks which calendars to read.
  - A daily job (ADR-018) after midnight in the workspace timezone reads **yesterday’s** events and creates **suggestions**; “Check now” runs it on demand. Skip all-day, declined, cancelled and private events, and events that overlap time already logged.
  - **Matching:** attendee email domain → client (`clients.email_domains`), then title keyword rules → project. Unmatched events are still suggested without a project.
  - **Nothing is logged automatically.** Each suggestion is **Accept** (creates a `time_entries` row, `source = calendar`), **Edit & accept**, or **Dismiss**. Dismissed events are not suggested again.
  - **Data kept:** only event id, title, start/end and the match — no descriptions or attendee lists. Suggestions older than 14 days are deleted. Disconnecting revokes the token and deletes pending suggestions.
- **Setup note:** a Google OAuth app left in _Testing_ mode issues refresh tokens that expire after 7 days; set the consent screen to _In production_ (the unverified-app warning is acceptable for a single private user).
- **Not chosen (later):** Outlook / iCal (ICS URL) sources; writing to the calendar.
