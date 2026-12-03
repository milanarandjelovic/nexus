# Performance and scalability

Context matters: V1 serves **one owner** with one workspace, so data volumes are small (hundreds of clients, tens of thousands of time entries over years). Optimise for **correctness and simple, predictable queries**, and avoid speculative work. The schema is SaaS-ready, so don't write queries that would only scale for one tenant either.

## Database (Decided rules + Recommended practice)

- **Indexes (Decided):** `workspace_id` on every business table; `UNIQUE (workspace_id, id)`; `time_entries (workspace_id, started_at)` and `(workspace_id, project_id, task_id)`; partial unique `(workspace_id) WHERE ended_at IS NULL`. Every new query filtering or sorting on other columns should lead with `workspace_id` in a composite index. Phase 2 includes an index review.
- **N+1:** load relations with a join or Drizzle relational query (`with: {…}`), or batch by id list (`inArray`). Never query inside a `.map()` over rows. Aim for one round-trip per list.
- **Select only needed columns** for lists. Snapshots (jsonb) and rich text don't belong in list queries.
- **Aggregates in SQL** (`sum`, `count`, `date_trunc` with `AT TIME ZONE`), not in JS over fetched rows. Totals for dashboards and reports should be single grouped queries.
- **Pagination:** bound `pageSize` (≤100), deterministic `ORDER BY … , id`. Offset is fine at V1 scale. Switch to keyset if a list grows past a few thousand rows. Always return `total` only when the UI needs it (a `count(*)` costs a query).
- **Transactions:** keep them short. Do PDF rendering, S3 upload, and email **outside** row locks (`document_sequences … FOR UPDATE` must not be held while rendering).
- **Connections (Decided, DEPLOYMENT.md):** one postgres.js client per process (module singleton in `@nexus/db`). Use a pooler or PgBouncer in transaction mode for serverless.

## Rendering and bundles

- Server Components by default means less client JS. Keep `'use client'` boundaries at the leaves.
- Lazy-load heavy client-only widgets (`next/dynamic`), such as the invoice editor, charts on Reports, and the ⌘K palette if large.
- Use `next/image` for images (verified in the starter page) and `next/font/local` for Geist (verified in `layout.tsx`).
- `@nexus/constants` sets `sideEffects: false`, so tree-shaking works. Keep packages side-effect free and avoid giant barrels with server-only code mixed in.
- Streaming: wrap slow sections (dashboard queues, reports) in `<Suspense>` with skeletons so the shell renders immediately.

## Client behaviour

- The timer derives elapsed time from `started_at` on the client (ADR-009). No per-second server calls.
- Debounce search inputs and autosave. Autosave sends `version` and handles 409.
- Avoid refetch storms: revalidate the specific path or tag after a mutation, not the whole app.

## Background work

Anything slow or scheduled goes through a job (ADR-018, Proposed): PDF exports, full data export (P1.X-2), retainer drafts, calendar sync, and reminder emails. Jobs are idempotent so retries are safe.

## How to measure (do this before and after any optimisation)

| What                 | How                                                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Query plan           | `EXPLAIN (ANALYZE, BUFFERS) <query>` on seeded realistic data. Look for Seq Scans on large tables, row-estimate mismatches, sorts spilling to disk |
| Slow queries in prod | `pg_stat_statements` (if the host enables it): top by total and mean time                                                                          |
| Server latency       | `durationMs` in structured logs per action or route (`error-handling-and-observability.md`)                                                        |
| Bundle               | `next build` output (route sizes, first-load JS). Compare before and after                                                                         |
| Core Web Vitals      | `useReportWebVitals` + Lighthouse on a production build (`frontend-architecture.md`)                                                               |
| Load                 | Not needed for a single owner. If ever needed, a short k6 or autocannon run against a staging deploy, never production                             |

Record the numbers in your report.

## When to optimise

Only with evidence: a slow query (`EXPLAIN ANALYZE`), a measured bundle increase (`next build` output), or a clear scaling cliff in the design (an unbounded list, a query in a loop). Note the evidence in your report. Don't add caches, memoisation, or denormalised columns "just in case". Stored `base_total` and snapshots exist for **correctness** (ADR-013/015), not speed.

## Sources

`sources.md`: PostgreSQL `EXPLAIN` / `pg_stat_statements` / indexes docs, web.dev Core Web Vitals, Next.js bundled `02-guides/lazy-loading.md`, `memory-usage.md`.
