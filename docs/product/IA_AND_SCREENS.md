# Information architecture & screens (V1)

Product/UX reference for **Nexus V1** — solo freelancer, **Owner** only, one workspace. Use with [../vision.md](../vision.md) for Figma or UI implementation prompts.

**Not in V1 UI:** public registration, client portal, team invites, user management, role pickers, billing/subscriptions, **workspace switcher** (multiple workspaces).

**Include in design:** **Workspace** as the freelancer’s business container — name, branding, and settings visible in the shell and on exported documents (V1 = exactly **one** personal workspace).

---

## Workspace in the product (V1)

| Concept              | V1 UX                                                                                         | Data (docs)                             |
| -------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------- |
| **Workspace**        | The business you run inside Nexus — shown by **name** in the app chrome                       | `workspaces`                            |
| **Business profile** | Legal name, currency, invoice defaults, **logo** — used on PDFs/emails **and** sidebar avatar | `business_settings` (per workspace)     |
| **Owner**            | Personal account menu (email, logout, security) — distinct from workspace                     | `users` + `workspace_members` (`owner`) |
| **Tenancy**          | All module data belongs to this workspace — **no** workspace picker in V1                     | `workspace_id` (backend)                |

**Design principle:** Users should always know **which business** they are managing. Do not blend “account” and “workspace” into one settings blob — show both, but keep **workspace** primary in the shell.

### Workspace chrome (all authenticated screens)

Include in Figma for **S1**:

| Element               | Placement                  | Content (V1)                                                                    |
| --------------------- | -------------------------- | ------------------------------------------------------------------------------- |
| **Workspace block**   | Top of sidebar (above nav) | Workspace **name** + brand mark (see logo rule below); subtle “Workspace” label |
| **Workspace context** | Header (optional subtitle) | e.g. “Acme Freelance” or page title only                                        |
| **User menu**         | Header right               | Owner name/email, **Account** link, Logout                                      |
| **No switcher**       | —                          | Do not show “Switch workspace” or workspace list                                |

**Logo / brand mark (single source of truth):** Use **`business_settings.logo`** for the sidebar workspace block **and** for invoice/proposal/contract PDF/email headers. If no logo is set, show **initials derived from the workspace name**. Do not store a separate “sidebar-only” logo on `workspaces`.

Exported/sent **invoices, proposals, contracts** should reflect **business_settings** (logo, legal name, address) — design PDF/email preview components with that branding (ST4).

---

## Design constraints (V1)

| Topic            | Choice                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Audience**     | One owner (freelancer) — professional, calm B2B tone                                                                               |
| **Layout**       | **Desktop-first** web app (Next.js); responsive collapse acceptable, mobile not primary                                            |
| **Navigation**   | Persistent **left sidebar** (workspace block + nav) + top bar (page title, user menu)                                              |
| **Workspace**    | One personal workspace — identity in sidebar; name and business details under **Settings → Business**                              |
| **Density**      | Data-heavy lists (tables), clear primary actions, minimal marketing chrome                                                         |
| **Auth**         | Login only — Google, magic link, email/password ([AUTHENTICATION_AND_SECURITY.md](../architecture/AUTHENTICATION_AND_SECURITY.md)) |
| **Deliverables** | Invoices, proposals, contracts: **Send / Export** (email, PDF, share link) — no client login                                       |

**Visual identity ([ADR-014](../DECISIONS.md#adr-014--nexus-visual-identity-and-accessibility-baseline)):** Figma variable mode **Nexus** — Tailwind zinc neutrals (page `zinc-950`, cards `zinc-900`, borders `zinc-800`), blue accent (`accent-500` #2563eb for primary actions, `accent-400` for links and focus), **Geist** type (13 px base), radii 4 / 8 / 10. Muted text `zinc-500` is #84848e (not Tailwind’s #71717a) so meta text passes AA. Accessibility rules (contrast, focus, keyboard) live in Figma page _02 Design System › Accessibility · audit H4_.

---

## Primary navigation (V1)

Single sidebar — **Owner sees all items** (no RBAC hiding in V1).

| Order | Label     | Area                | Notes                                                        |
| ----- | --------- | ------------------- | ------------------------------------------------------------ |
| 1     | Dashboard | Home                | Action queues: Chase, Bill, Follow up, Waiting on            |
| 2     | Clients   | CRM                 | Client records + activity timeline                           |
| 3     | Pipeline  | CRM                 | Opportunities (formerly “Leads”)                             |
| 4     | Projects  | Delivery            | Projects, tasks, milestones, billing model                   |
| 5     | Time      | Delivery            | Live timer, time entries, weekly timesheet                   |
| 6     | Proposals | Sales               | + send/export, Mark accepted → set up work                   |
| 7     | Contracts | Sales               | Same UX pattern as proposals                                 |
| 8     | Invoices  | Finance             | Tabs: **Invoices** · **Payments**                            |
| 9     | Expenses  | Finance             |                                                              |
| 10    | Reports   | Finance             | P&L-style summary, aging, VAT, FX context (route `/finance`) |
| 11    | Settings  | Workspace & account | Business (incl. workspace name), Finance (tax/FX), Account   |

**Omit from nav (V1):** User management, Billing, Automations (optional hidden until built — or under Settings later). **Outreach** and **Payments** are not nav items ([ADR-012](../DECISIONS.md#adr-012--navigation-11-items-outreach-and-payments-folded-in)): outreach is the activity timeline on clients and opportunities; payments is a tab under Invoices.

---

## Screen inventory

Routes are indicative (`apps/web` App Router). One **list** + **detail** (+ **create/edit**) per entity unless noted.

### Auth (unauthenticated)

| ID  | Screen          | Route (example)      | Purpose                                              |
| --- | --------------- | -------------------- | ---------------------------------------------------- |
| A1  | Login           | `/login`             | Email/password, Google, magic link; **no** “Sign up” |
| A2  | Magic link sent | `/login/check-email` | Confirm email sent (optional step)                   |

### Shell (authenticated)

| ID  | Screen           | Route          | Purpose                                                                           |
| --- | ---------------- | -------------- | --------------------------------------------------------------------------------- |
| S1  | App layout       | `/(app)/*`     | Sidebar (workspace block + nav) + header + content                                |
| S2  | User menu        | header         | Owner email, Account settings, Logout                                             |
| W0  | Workspace chrome | sidebar header | Workspace name + `business_settings.logo` or name initials (not a separate route) |

### Dashboard

| ID  | Screen    | Route               | Purpose                                                                         |
| --- | --------- | ------------------- | ------------------------------------------------------------------------------- |
| D1  | Dashboard | `/` or `/dashboard` | “What needs me today”: four action queues + one-line summary linking to Reports |

**D1 queues (one action per row):**

| Queue          | Shows                                                                                                                             | Row action                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| **Chase**      | Invoices past due                                                                                                                 | Send reminder                     |
| **Bill**       | Ready to invoice, per billing model: completed milestones (fixed fee), unbilled time (hourly), billable expenses, retainer drafts | Invoice / Create invoice / Review |
| **Follow up**  | Activities with a due follow-up date (clients + opportunities)                                                                    | Done                              |
| **Waiting on** | Sent proposals, contracts and invoices not yet answered                                                                           | Remind / Follow up                |

**Summary line (Phase 1c):** when a monthly income goal is set, the one-line summary includes goal progress — e.g. “€4,200 of €6,000 invoiced this month · €900 ready to bill”.

**Day one (no data):** three setup steps (business details → first client → first project) above the four queues, each with a one-line explanation. This replaces the setup banners: setup progress is shown **only** here (no sidebar banner, no Settings checklist). KPI cards live on Reports.

### Clients & CRM

| ID  | Screen             | Route                 | Purpose                                                                                                   |
| --- | ------------------ | --------------------- | --------------------------------------------------------------------------------------------------------- |
| C1  | Client list        | `/clients`            | Search, table, “New client”                                                                               |
| C2  | Client detail      | `/clients/[id]`       | Profile, linked projects, invoices, proposals; KPI **effective rate**; **Activity** tab = shared timeline |
| C3  | Client create/edit | modal (labelled form) | Labelled two-column form; **billing currency** sets invoice currency                                      |
| L1  | Pipeline           | `/pipeline`           | Opportunities grouped by stage (New, Contacted, Proposal, Won, Lost)                                      |
| L2  | Opportunity detail | `/pipeline/[id]`      | Activity timeline; Convert (new company) or linked client; Won → Create proposal                          |
| L3  | Opportunity create | quick modal           | Optional existing client; contact, source, est. value, next step                                          |
| O2  | Log activity       | quick modal           | Email / call / meeting + note + follow-up date, on a client or opportunity                                |

**Opportunities ([ADR-011](../DECISIONS.md#adr-011--pipeline-of-opportunities-and-a-shared-activity-timeline)):** an opportunity is a piece of work you might win. It can belong to an **existing client** (repeat work) or to a new company; **Convert** only creates a client record for new companies.

**Activity timeline (replaces the Outreach page O1):** one list on C2 and L2 that merges what the owner logs (O2) with system events written automatically — sent, viewed, reminder, payment received, contract signed — so nothing is logged twice. A due follow-up is pinned on top and appears in the D1 _Follow up_ queue.

### Projects & time

| ID    | Screen                    | Route                               | Purpose                                                                                   |
| ----- | ------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------- |
| P1    | Project list              | `/projects`                         | Filter by client, status; **Eff. rate** column (amber below target)                       |
| P2    | Project detail            | `/projects/[id]`                    | Overview, milestones, tasks; aside **Ready to bill** card (by billing model)              |
| P2-TM | Project time tab          | tab on P2                           | Timer scoped to project, time by task vs estimate, recent entries                         |
| P3    | Project create/edit       | modal (labelled form)               | Client required; **billing model** chosen first (fields depend on it)                     |
| T1    | Task list/board           | `/projects/[id]/tasks` or tab on P2 | Tasks for project                                                                         |
| T2    | Task create/edit          | modal                               |                                                                                           |
| M1    | Milestones                | tab on P2                           | Timeline or list                                                                          |
| TM1   | Time entries              | `/time`                             | Timer bar + list grouped by day + weekly summary; filter project/task; ▶ resume per entry |
| TM1-W | Timesheet                 | `/time?view=week`                   | Week grid: project × task rows, Mon–Sun editable cells, daily/week totals                 |
| TM2   | Log time                  | modal                               | Manual entry: duration, project, task, notes                                              |
| TM3   | Running timer (global)    | App Header chip                     | Visible on every screen while a timer runs; click → `/time`, ■ stops                      |
| TM1-C | Capacity (1c)             | `/time?view=capacity`               | Next 8 weeks: available vs booked vs logged hours; time-off editor                        |
| TM1-S | Calendar suggestions (1c) | strip on TM1                        | _From your calendar_ above yesterday’s entries: Accept · Edit · Dismiss                   |

#### Time tracking behaviour (V1)

Keeping time per project is a core V1 feature. Figma: page **09 Projects & Time** — frames _TM1 — Time /time_, _TM1 · Timesheet — week grid_, _P2 · Time tab_; components _Timer Bar_, _Header Timer Chip_, _View Switch_, _Timesheet Cell_ (Design System → Time tracking).

- **One running timer per workspace.** Starting a new timer stops the current one first, and the stopped timer is saved as an entry.
- **Start:** from the Timer Bar (description + project/task + billable, Enter or ▶), from ▶ on any entry row (**resume**: same project/task/notes, new entry), or from ▶ on a task in P2-TM.
- **Stop:** ■ in the Timer Bar, the header chip, or the running row. This saves `ended_at`. The running row shows _Not saved_ until it is stopped.
- **Project is required**, task is optional. Billable defaults from the project (non-billable projects such as Admin default off).
- **Timesheet cells** accept `2.5`, `2:30` or `2h 30m`. Editing a cell creates or adjusts a manual entry for that project + task + day. Clearing a cell deletes manual entries for that day, after confirmation if there is more than one.
- **Totals:** daily, weekly and per project/task. P2-TM compares logged time with the task and project estimates (amber when over).
- **Invoice link:** entries show _Uninvoiced_ / _Invoiced_. Only time on **hourly** projects (and retainer overage) is billable; time on **fixed-fee** projects is effort only and never offered for invoicing. Billing starts from P2 _Ready to bill_, the timesheet footer, or I3 _Add unbilled items_.
- **Mixed timesheet cells:** a cell that holds timer entries (or a running timer) opens a popover listing its entries instead of accepting a typed total, so tracked time is never silently overwritten. Cells with only manual entries stay directly editable.
- **Switching timers:** starting a timer while another runs shows a toast “Stopped <entry> · <duration> saved” with **Undo**.
- **Time format:** durations display as `h:mm` everywhere; decimals only as invoice-line quantity.
- Elapsed time is computed client-side from `started_at`. The server is the source of truth, so the timer survives a reload or a second tab.

#### Rate overrides (Phase 1c)

Per [ADR-026](../DECISIONS.md#adr-026--rate-overrides-by-work-type-and-client).

- **Work types** (Settings › Finance) label tasks and time: T2, TM2, the Timer Bar and timesheet rows get a _Work type_ chip. An entry inherits its task’s work type.
- **Where rates are set:** C3 _Default hourly rate_ (pre-fills new projects); C2 _Rates by work type_; P3/P2 _Rates by work type_ under the hourly rate.
- **Which rate applies** (hourly projects): project × work type → client × work type → project hourly rate. The I3 drawer and P2 _Ready to bill_ show the rate next to each entry, with a tooltip naming its source (“Client rate · Design”).
- Invoice lines are grouped by project × work type × rate.

#### Project templates (Phase 1c)

- **P3** opens with _Start from template_ (or _Blank project_). A template fills billing model, rate/estimate, tasks (with work types and estimates) and milestones (fixed fee: % of budget; due dates as offsets from the start date). Everything stays editable before saving.
- **P2 ⋯ → Save as template** copies structure only (no time, invoices or dates).
- **PR2-SET** offers a template for the project it creates; proposal pricing lines still win for milestone amounts.
- **ST6 Templates** (Settings › Templates): list, edit, duplicate, archive.

#### Income goal and capacity (Phase 1c)

- **Income goal** (Settings › Finance, base currency). Reports shows an _Income goal_ tile: invoiced this month (issued invoices’ `base_total`, net of credit notes) vs goal, plus _Ready to bill_ and retainer drafts as a lighter projected bar. The D1 summary line shows the same numbers.
- **Capacity** (TM1-C). Per week: **available** = weekly capacity × working days not off ÷ working days per week; **booked** = retainer included hours for the week + for each active project with an estimate and end date, remaining estimate ÷ remaining weeks; **logged** for past and current weeks. Amber when booked > available. Time off is added on the same view.
- Weekly capacity and working days live in Settings › Finance.

#### Calendar → time (Phase 1c)

Per [ADR-027](../DECISIONS.md#adr-027--calendar--time-suggestions-google-calendar-read-only).

- **Connect** on ST3: _Connect Google Calendar_ → choose calendars → optional keyword rules (“standup” → Project X). Clients get an _Email domains_ field on C3 for matching.
- **TM1 strip** _From your calendar (3)_ above yesterday’s group: each row shows time range, event title, suggested client/project (or _No match_). **Accept** logs it (`source = calendar`, billable from the project); **Edit** opens TM2 pre-filled; **Dismiss** hides it for good. _Accept all matched_ for rows with a project.
- Nothing is logged without a click. Events overlapping already-logged time are not suggested.

#### Profitability and tax set-aside (V1)

- **Effective rate** = billed (fixed fee: budget) ÷ hours logged, in base currency. Shown on P1 (column), P2 _Ready to bill_, C2 (KPI) and Reports › _Profitability by client_. Hidden (“—”) until 20% of a project’s estimate is logged. Amber when below the **target hourly rate** (Settings › Finance), always with a legend.
- **Tax set-aside** = net profit × the flat percentage set in Settings › Finance. Shown on Reports as an estimate, labelled “not tax advice”.

#### Billing models (V1)

Every project has exactly one billing model ([ADR-010](../DECISIONS.md#adr-010--project-billing-models-fixed-fee-hourly-retainer)). It decides what P2 _Ready to bill_, the timesheet footer, the I3 drawer and the D1 _Bill_ queue offer.

| Model         | Set up in P3                                         | What becomes billable                                                                                                                      |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Fixed fee** | Budget, estimate, milestones (with amounts)          | Milestones (normally when done; can invoice early). Time = effort + effective hourly rate.                                                 |
| **Hourly**    | Rate, optional budget cap (warns at 80% / 100%)      | Unbilled billable time × rate, billable expenses                                                                                           |
| **Retainer**  | Monthly fee, included hours, overage rate, draft day | A monthly **draft** invoice (shown as _Scheduled_ until its issue date) + overage hours above the included ones. Never sent automatically. |

### Sales documents

| ID      | Screen                 | Route             | Purpose                                                                                                          |
| ------- | ---------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| PR1     | Proposal list          | `/proposals`      | Status                                                                                                           |
| PR2     | Proposal detail/editor | `/proposals/[id]` | Content + **Send / Export**; state-driven primary action                                                         |
| PR2-SET | Set up the work        | dialog on PR2     | After **Mark accepted**: create project, milestones, contract draft, deposit invoice draft, mark opportunity Won |
| CT1     | Contract list          | `/contracts`      |                                                                                                                  |
| CT2     | Contract detail/editor | `/contracts/[id]` | **Send / Export**; Sent → primary **Mark as signed**                                                             |

**Primary action follows the document state:** Draft → _Send_ · Sent/Viewed proposal → _Mark accepted_ (_Mark declined_ in ⋯, asks for a reason) · Accepted → _Open project_ · Sent contract → _Mark as signed_ · Sent invoice → _Record payment_. Resend is always secondary.

**Set up the work (PR2-SET):** one dialog, everything pre-filled from the proposal and individually untickable — project (client, dates, budget, **billing model**), one milestone per pricing line, contract draft from a template, optional deposit invoice (%), opportunity → Won. _Just mark accepted_ skips setup. Nothing is sent to the client. Afterwards PR2 is locked and its aside links to the created records.

### Invoicing & payments

| ID  | Screen                | Route                          | Purpose                                                                        |
| --- | --------------------- | ------------------------------ | ------------------------------------------------------------------------------ |
| I1  | Invoice list          | `/invoices`                    | Tabs **Invoices · Payments**; status tabs; retainer drafts show as _Scheduled_ |
| I2  | Invoice detail/editor | `/invoices/[id]`               | Line items, client, totals, tax; **Add unbilled items** drawer                 |
| I3  | Invoice create        | `/invoices/new`                | Same editor, empty                                                             |
| I4  | Send invoice          | action on I2                   | Email/PDF/link — external delivery                                             |
| PY1 | Payments              | `/invoices?tab=payments`       | Payment ledger (tab under Invoices, not a nav item)                            |
| PY2 | Record payment        | modal (labelled form), from I2 | Invoice, amount (defaults to balance due), date, method, reference             |

**Add unbilled items (I2/I3 drawer):** everything billable for the invoice’s client, grouped by source — milestones (fixed fee), time (hourly projects only), billable expenses. Items already on the invoice show checked and disabled. One line per item.

**Invoice currency ([ADR-013](../DECISIONS.md#adr-013--invoice-currency)):** an invoice is issued in the client’s **billing currency** (all amounts on the editor and PDF). The Currency field shows that currency (default from the client, changeable per invoice). The base-currency equivalent at the ST5 rate appears once under the total and feeds Reports.

**Issued invoices ([ADR-015](../DECISIONS.md#adr-015--issued-invoices-sequential-numbers-immutability-snapshots)):** the number is assigned on **Issue/Send**, not on draft (drafts show “Draft”). After issue the editor is read-only; ⋯ offers **Void** (asks for a reason) and **Issue credit note** (opens a new credit-note editor pre-filled from the original) — never _Delete_. I1 status tabs: Draft · Scheduled · Issued · Overdue · Paid · Void; credit notes appear in the list with a _Credit note_ badge and negative totals. The PDF shown and resent is the one stored on issue.

**Concurrent edits (I2, PR2, CT2, forms):** if the record changed in another tab, saving shows “Changed in another tab — Reload” instead of overwriting ([ADR-023](../DECISIONS.md#adr-023--records-archive-optimistic-concurrency-full-export)).

**Autosave failure (I2, PR2, CT2):** doc-bar status turns red with _Retry_; edits are kept locally; an Error toast persists until a save succeeds; Send/Export is blocked until the latest version is saved.

### Expenses & finance

| ID  | Screen              | Route                                        | Purpose                                                                                                                                                        |
| --- | ------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Expense list        | `/expenses`                                  |                                                                                                                                                                |
| E2  | Expense create/edit | modal (labelled form)                        | Receipt drop zone first; amount + currency (base equivalent shown); category; optional client/project; billable                                                |
| F1  | Reports             | `/finance`                                   | Nav label **Reports**. Income vs expenses, aging, P&L, VAT; **Set aside for tax** tile; **Profitability by client** (effective rate); dashboard KPIs live here |
| F2  | Tax / FX settings   | `/settings/finance` (Settings › Finance tab) | `tax-profiles`, `exchange-rates` — **not** under `/finance`                                                                                                    |

### Workspace & settings

| ID  | Screen                     | Route                | Purpose                                                                                                                                                                                                                                              |
| --- | -------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ST0 | Settings                   | `/settings`          | Redirects to the **Business** tab. Tabs: **Business** · Finance (tax/FX) · Templates (Phase 1c) · Account. No hub list, no setup checklist                                                                                                           |
| ST2 | Business (incl. workspace) | `/settings/business` | Workspace **display name** (W0, greetings) + `business_settings`: legal name, address, currency, tax id, invoice footer, **logo upload** (feeds W0 + PDFs), **timezone**, **week starts on**, **invoice number format** (preview of the next number) |

ST1 (separate Workspace page) is **retired**: the workspace name is the first field on ST2.
| ST3 | Account / security | `/settings/account` | Owner: linked providers (Google), password, second factor (if ADR-025 accepted) — not workspace data. **Export all data** (zip, emailed/downloaded when ready). **Google Calendar** connection (Phase 1c) |
| ST4 | Document branding preview | panel on ST2 or modal | Preview invoice/PDF header with **same** logo + legal name as W0 |
| ST5 | Finance (F2) | `/settings/finance` | Settings › Finance tab: **target hourly rate**, **tax set-aside %**, tax profiles, exchange rates; Reports (F1) links here. Phase 1c: **default hourly rate**, **work types**, **monthly income goal**, **weekly capacity**, **working days** |
| ST6 | Templates (1c) | `/settings/templates` | Settings › Templates tab: project templates — list, edit, duplicate, archive |

### System (optional V1)

| ID  | Screen       | Route                       | Purpose                     |
| --- | ------------ | --------------------------- | --------------------------- |
| AL1 | Activity log | `/activity` or Settings tab | Audit list (if P1.13 ships) |

---

## Critical user flows (V1)

Numbered for prompts and acceptance tests.

1. **Login** — Owner opens app → `/login` → success → Dashboard (S1). Failed/stranger email rejected.
2. **First-run workspace setup** — After login, D1 day-one state → step 1 _Open settings_ → ST2 (workspace name, legal name, address, logo, currency) → D1 shows the step done.
3. **Onboard business** — ST2 complete so invoices/proposals can use correct branding on I4 / PR2 send.
4. **Client → project** — Clients C1 → C3 create → C2 → P3 create project linked to client (choose billing model) → P2.
5. **Time → invoice** — Track time (TM1, P2-TM, TM2, TM1-W) on an **hourly** project → entries _Uninvoiced_ → P2 _Ready to bill_ / timesheet footer / D1 _Bill_ → I3 with _Add unbilled items_ drawer → I4 send externally (branding from ST2) → entries marked _Invoiced_.
6. **Opportunity → client** — L1 Pipeline → L3 create (optionally on an existing client) → L2 log activity → Won → (new company) Convert → C2.
7. **Proposal → work set up** — PR2 compose → Send → Viewed → **Mark accepted** → PR2-SET creates project + milestones + contract draft + deposit invoice draft → PR2 Accepted → P2.
8. **Invoice → payment** — I2 sent → _Record payment_ → PY2 → I2 shows paid/partial; the payment appears under Invoices › Payments.
9. **Track a work session** — Any screen → TM1 Timer Bar (or ▶ on an entry / P2-TM task) → timer runs, header chip visible app-wide → ■ stop → entry appears under today with duration; week totals update.
10. **Fixed-fee billing** — P2 _Ready to bill_ shows the milestone → _Invoice milestone_ → I3 drawer pre-selects it → I4 send.
11. **Retainer billing** — On the draft day a retainer creates a draft (_Scheduled_ in I1 before that) with the monthly fee + overage hours → owner reviews in I2 → I4 send.
12. **Correct an issued invoice** — I2 issued → ⋯ _Issue credit note_ → credit-note editor pre-filled → Issue → original shows linked credit note; Reports net both. (Or ⋯ _Void_ with a reason if it was never sent.)
13. **Calendar → time (1c)** — Next morning TM1 shows _From your calendar_ → Accept matched meetings → entries appear under yesterday as `calendar` source → billable at the resolved work-type rate.
14. **Project from template (1c)** — P3 _Start from template_ → adjust → save → P2 has tasks and milestones from the template.

---

## UI patterns (repeat across modules)

| Pattern                   | Use                                                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **List + filters**        | Clients, pipeline, projects, invoices, expenses. One **Filter Chip** pattern: empty dashed chip = no filter (“All”), applied chip = “Label: Value” + clear. Filters must match the rows shown |
| **Detail header**         | Title, status badge, **one** state-driven primary action; secondary actions beside it, destructive in ⋯                                                                                       |
| **Workspace branding**    | Logo + legal block on invoice/proposal/contract preview and send dialogs                                                                                                                      |
| **Labelled form modal**   | Structured records: client (C3), project (P3), payment (PY2), expense (E2). Form Row = label + control + helper/error; validate on submit                                                     |
| **Quick create modal**    | Fast capture with property chips: task (T2), time (TM2), opportunity (L3), activity (O2). Each chip opens a picker; title required                                                            |
| **Quick create (global)** | Sidebar button or `C` opens the ⌘K bar in _Create_ mode: New invoice, Log time, Add expense, then records                                                                                     |
| **Full-page editor**      | Invoices, proposals, contracts (richer content)                                                                                                                                               |
| **Empty state**           | “No clients yet” + CTA                                                                                                                                                                        |
| **Destructive**           | Confirm dialog                                                                                                                                                                                |
| **Archive**               | Clients, projects, tasks, opportunities with linked records are **archived**, not deleted; lists hide archived rows unless the _Archived_ filter chip is applied                              |

---

## Figma / MCP prompt checklist

When generating designs, include in the prompt:

1. Paste **V1 scope** from [vision.md](../vision.md) (no signup, no client portal).
2. Paste **Workspace in the product (V1)** and **workspace chrome** requirements (sidebar workspace block, no switcher).
3. Paste **nav order** from this file.
4. Name **screen IDs** (e.g. “A1, S1+W0, D1, ST0/ST2–ST5, C1–C3, I1–I4”).
5. Note: **one logo** from business settings for sidebar + documents.
6. **Exclude:** registration, team, billing, client portal, workspace switcher.
7. Phase: **shell + workspace chrome** first, then **settings (ST0, ST2–ST5)**, then one module.

---

## Related docs

- [../roadmap.md](../roadmap.md) — Phase 1 modules
- [../planning/TASK_BREAKDOWN.md](../planning/TASK_BREAKDOWN.md) — implementation slices
- [../architecture/ROLES_AND_PERMISSIONS.md](../architecture/ROLES_AND_PERMISSIONS.md) — nav maps to permission modules (Owner = all visible in V1)
- [../database/DATA_RELATIONSHIPS.md](../database/DATA_RELATIONSHIPS.md) — `workspaces`, `business_settings`, entities behind screens
- [../architecture/DATABASE_SCHEMA.md](../architecture/DATABASE_SCHEMA.md) — workspace tenancy
