# Backend architecture

There is **no separate backend service**. Server logic lives in `apps/web` (Server Components, Server Actions, Route Handlers) on top of `@nexus/db`. A worker (`@nexus/jobs`) is proposed for background work.

**Verified today:** none of this is implemented. `apps/web` has no `api/` routes, no actions, no auth. Everything below is **Decided** (docs/ADRs) unless marked Recommended.

## Layers (Decided: `docs/architecture/SYSTEM_ARCHITECTURE.md`)

```text
Presentation   apps/web pages/components, @nexus/ui          (no Drizzle in client code)
Application    Server Action / Route Handler / RSC loader
               auth() → resolveWorkspaceContextForUser → Zod parse → scoped(ctx).<domain>.<op>
Data access    @nexus/db: schema/, queries/ via scoped(ctx), transactions
Database       PostgreSQL; composite FKs enforce same-workspace parents (ADR-022)
Jobs           @nexus/jobs worker or cron route (ADR-018, Proposed)
Storage        S3-compatible behind a small storage module (ADR-019, Proposed)
```

## The request pipeline (every server entry point)

`docs/architecture/API_ARCHITECTURE.md`: **authenticate → resolve workspace → validate (Zod) → authorize → query → DTO**.

```ts
// apps/web/src/app/(app)/clients/actions.ts  — illustrative shape, not existing code
'use server'

import { requireWorkspaceContext } from '@/lib/auth' // wraps auth() + resolveWorkspaceContextForUser
import { scoped } from '@nexus/db'
import { createClientSchema } from '@nexus/schemas'

export async function createClient(input: unknown) {
  const ctx = await requireWorkspaceContext() // 401/redirect if no session
  const parsed = createClientSchema.safeParse(input) // 400 on failure
  if (!parsed.success)
    return { data: null, error: { code: 'VALIDATION', message: '…' } }
  const client = await scoped(ctx).clients.create(parsed.data) // workspace_id from ctx, never input
  revalidatePath('/clients')
  return { data: { id: client.id }, error: null }
}
```

- `workspaceId` comes **only** from `ctx`. If the input schema contains `workspaceId`, that is a bug.
- Authorization in V1 is "member of this workspace". There are no role checks (ADR-008). Do not add `canAccess()` in V1.
- **Recommended:** one helper, `requireWorkspaceContext()` in `apps/web/src/lib/auth.ts`, so no entry point can skip a step. Server Actions are public HTTP endpoints, so each one must call it.

## Where business logic lives

| Kind of logic                                                                           | Home                                                                    | Why                                                        |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| Tenancy-scoped CRUD, transactions, locking (`FOR UPDATE`), activity log writes          | `@nexus/db` `queries/` via `scoped(ctx)`                                | Single enforcement point (ADR-022)                         |
| Pure domain maths: money, tax, FX, rounding, duration parsing, invoice numbering format | `@nexus/schemas` or `@nexus/constants` (ADR-016 names `@nexus/schemas`) | Pure, unit-testable, shared client/server                  |
| Orchestration across db + storage + PDF + email (e.g. `issueInvoice`)                   | `@nexus/db` transaction + an app-level service module                   | Keep side effects out of the DB transaction where possible |
| HTTP/action concerns (status, revalidate, redirect)                                     | `apps/web` action/route                                                 | Thin adapters                                              |

**Recommended:** keep orchestration in `apps/web/src/services/<domain>/` (`<domain>.ts` + `constants.ts` + `types.ts`), exporting pure functions so they can be unit-tested. Use `apps/web/src/services/<domain>/` for cross-system orchestration only. CRUD belongs in `@nexus/db`.

## Transactions (Decided)

- `db.transaction()` for any invoice, payment, or other financial multi-write. The `activity_logs` row is written **in the same transaction** (DATABASE_SCHEMA.md).
- Issue invoice = one transaction: lock `document_sequences` row (`SELECT … FOR UPDATE`) → assign number → snapshot seller/buyer → totals/FX/`base_total` → `activity_logs` (ADR-015).
- Timer start stops any running timer **in the same transaction**. A partial unique index guarantees one running timer (ADR-009).
- Do slow I/O (PDF render, S3 upload, email) outside long-held locks. Prefer rendering after commit, or as a job with an idempotency key.

## Background jobs (ADR-018, **Proposed**: confirm before building)

pg-boss on the same Postgres, or Vercel Cron → authenticated route. Every job is **idempotent** (retainer drafts unique on `(project_id, period_start)`, emails keyed). Jobs never send to clients unless the owner enabled the rule. Jobs that create records write `activity_logs`.

## External integrations (Decided / Proposed)

| Integration               | Status                           | Notes                                                            |
| ------------------------- | -------------------------------- | ---------------------------------------------------------------- |
| Google OAuth (Auth.js)    | Decided                          | Redirect URIs locked to `APP_URL`                                |
| Google Calendar read-only | Decided (ADR-027, Phase 1c)      | Incremental scope on Connect only; refresh token never to client |
| Email transport           | Decided (provider open)          | Magic links (unless ADR-025 drops them), document sending        |
| Object storage            | Proposed (R2/S3/MinIO)           | Signed URLs, random keys                                         |
| PDF                       | Proposed (`@react-pdf/renderer`) | Render once on issue, store                                      |

**Recommended:** wrap each external API in its own small module (`client.ts`, `constants`, `types`). Start as an `apps/web/src/lib/<service>.ts` module. Extract a package only once a second consumer (e.g. `@nexus/jobs`) needs it.

### Integration resilience (Recommended)

- **Timeouts on every outbound call** (`AbortSignal.timeout(ms)` with `fetch`). Never wait unbounded inside a request.
- **Retries** only for idempotent operations, with exponential backoff and jitter, and only in jobs. In a user request, fail fast and show a retry option.
- **Validate provider responses** with Zod before use, because external data is untrusted input.
- Keep provider SDK types inside the wrapper module. The rest of the app sees Nexus types.
- Webhook-style inbound calls (none in V1): verify signatures, then make them idempotent.

## Error handling and logging

Use cases return typed outcomes. Entry points map them to the envelope and status (`api-conventions.md`), and log and report unexpected errors once. Full model, SQLSTATE mapping, log format and error tracking: `error-handling-and-observability.md`. Never swallow errors into "empty" results.

## Sources

`sources.md`: Next.js bundled `02-guides/server-actions.md`, `backend-for-frontend.md`, `data-security.md`; PostgreSQL transaction docs.
