# Example: architectural decisions

How to reason when a request, a shortcut, or a pattern from elsewhere collides with the Nexus architecture. Format: situation → existing pattern → problem → options → decision → what to tell the user.

---

## 1. "Just pass `workspaceId` from the client, it's simpler"

- **Existing pattern:** ctx from `auth()` → `resolveWorkspaceContextForUser` (ADR-007/022, API_ARCHITECTURE.md).
- **Problem:** the client controls the value, so any guessed id leaks or corrupts data once a second workspace exists. The rule is explicit in AGENTS.md.
- **Decision:** refuse the shortcut. Implement `requireWorkspaceContext()` once and use it everywhere.
- **Tell the user:** "Workspace is resolved server-side per AGENTS.md / ADR-022. I've added a single helper so every action gets it in one line."

## 2. Reading data with TanStack Query + `/api/*` routes

- **Existing pattern (Nexus):** Server Components read via `scoped(ctx)`, and Server Actions mutate.
- **Problem:** it adds a dependency, a duplicate HTTP layer, a client bundle, and caching/hydration pitfalls (e.g. a module-scope `QueryClient`), all for data the server already has.
- **Options:** (a) RSC + actions; (b) add TanStack Query for one interactive screen; (c) adopt it app-wide.
- **Decision:** (a) by default. Consider (b) only for a demonstrably interactive screen (timesheet grid), and record it in the report. Reject (c).

## 3. Building on a **Proposed** ADR (jobs: pg-boss vs cron)

- **Situation:** P1.X-2 data export wants a background job. ADR-018 is **Proposed**.
- **Problem:** picking pg-boss silently commits deployment architecture (it needs a long-running worker).
- **Decision:** stop and ask. Offer the trade-off in two lines (pg-boss: no new infra, needs a worker process; Vercel Cron → authenticated route: no worker, coarser scheduling). Meanwhile build the export logic as a pure, idempotent function that either runner can call.

## 4. Request conflicts with V1 scope ("add a Team page / invite a collaborator")

- **Existing pattern:** ADR-006/008: single owner, no invites, no role enforcement, schema-ready only.
- **Decision:** don't implement it. Point to `docs/roadmap.md` "Later — SaaS". If the owner insists, it needs a new ADR amending ADR-006, and that ADR comes before any code.

## 5. Floats for invoice totals ("just use `Number` and `toFixed(2)`")

- **Problem:** binary float drift and wrong rounding mode break ADR-016 (per-line half-up, sum of rounded lines). Invoices are legal documents (ADR-015).
- **Decision:** decimal-string maths in one module in `@nexus/schemas`, with table-driven unit tests. Drizzle `numeric` stays a string end to end. Whether to use a small decimal library or hand-rolled integer-cents maths is a dependency choice: propose it, don't add it silently.

## 6. Adopting shadcn/ui in `@nexus/ui`

- **Existing:** `@nexus/ui` is starter stubs. shadcn + Tailwind v4 + `cn()` is a proven fit for this monorepo shape.
- **Problem:** it means new deps (Radix, cva, tailwind-merge, lucide, sonner) and an export-map change (`./*` → `./components/*`), which breaks the current `@nexus/ui/button` import.
- **Decision:** a good fit, but it's a structural change, so confirm with the owner. Do it as one focused PR: wire Tailwind into web, update `style.css` to the ADR-014 palette, add primitives, fix the import. No feature work mixed in.

## 7. `middleware.ts` vs `proxy.ts`

- **Situation:** most examples and training data use `middleware.ts`.
- **Verified:** the Next 16.3.8 bundled docs say `middleware` is deprecated and renamed to `proxy`.
- **Decision:** use `proxy.ts`, keep it to coarse redirects, and enforce auth in every server entry point anyway.

## 8. A query needs data from two workspaces (e.g. "admin overview")

- **Decision:** not in V1. If an unscoped query is genuinely required (share-link token lookup, bootstrap), make it a named, documented function in `@nexus/db` that returns minimal data, and explain why in a code comment. Never bypass `scoped(ctx)` inline in the app.

## 9. "The Reports page is slow, let's add caching / turn on Cache Components"

- **Existing:** dynamic per-request rendering, Cache Components **off** (`next.config.js` is empty).
- **Problem:** caching owner data adds invalidation risk (stale totals on an invoice-related page are a correctness bug), and enabling `cacheComponents` changes the rendering model app-wide.
- **Options:** (a) measure: `EXPLAIN ANALYZE` the report queries, add the missing composite index or rewrite as one grouped SQL aggregate; (b) stream the slow section with `<Suspense>`; (c) cache reference data only (exchange rates); (d) enable Cache Components.
- **Decision:** (a) + (b) first, with numbers before and after in the report. (c) if a remote rate fetch is the cost. (d) only via an ADR, never inside a feature task.

## 10. "Add Kubernetes / microservices so it scales"

- **Problem:** a single owner, a small dataset and one Postgres. These add operational burden with no matching need (`references/architecture-principles.md` → "when each is justified").
- **Decision:** decline with reasons. Point to the real scaling levers: indexes, query shape, pooling, one more app instance. Hosting choices go through the `devops-release-engineer` skill and an ADR.

---

## Template for your own decisions

```markdown
**Decision:** <one line>
**Context:** <what exists; which ADR/doc applies>
**Options:** <a / b / c, one line each with the main trade-off>
**Chosen:** <option> because <reason tied to repo constraints>
**Consequences:** <what changes; follow-ups; ADR needed? (if durable → add to docs/DECISIONS.md)>
```
