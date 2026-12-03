# API conventions

## Choosing the entry point (Decided: `docs/architecture/API_ARCHITECTURE.md`)

| Need                                                                                                             | Use                                                      |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Page/data reads                                                                                                  | Server Component calling `scoped(ctx)` directly          |
| Mutations from the owner UI                                                                                      | Server Action (`'use server'`)                           |
| Auth.js handlers, public share-link routes, cron/job triggers, file downloads, anything a non-React client calls | Route Handler `app/api/**/route.ts` (or `app/share/...`) |

Do not build a REST layer just so client components can `fetch` it. A Server Component or action is simpler and keeps `@nexus/db` server-side.

## Response envelope (Verified type: `packages/types/src/api.ts`)

```ts
type ApiSuccess<T> = { data: T; error: null }
type ApiError = { data: null; error: { code: string; message: string } }
type ApiResponse<T> = ApiSuccess<T> | ApiError
type PaginationParams = { page: number; pageSize: number }
```

Use this shape for Route Handlers **and** Server Action results so callers narrow with `if (res.error)`. Do **not** use a `{ success: true, data } | { success: false, error: string }` shape. It is a different contract.

**Recommended helper**, returning the Nexus envelope:

```ts
// apps/web/src/lib/api/response.ts (to create when the first route handler lands)
export const HttpStatus = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
} as const

export const apiResponse = {
  ok: <T>(data: T, status = HttpStatus.OK) =>
    NextResponse.json<ApiSuccess<T>>({ data, error: null }, { status }),
  error: (code: string, message: string, status: number) =>
    NextResponse.json<ApiError>(
      { data: null, error: { code, message } },
      { status },
    ),
}
```

Keep the `code` values stable and machine-readable (`UNAUTHENTICATED`, `VALIDATION`, `NOT_FOUND`, `CONFLICT`, `INVOICE_ISSUED`, `RATE_LIMITED`, `INTERNAL`). Define them once as `ERROR_CODES` (`as const`) in `@nexus/constants`, so server and UI share them. How use cases produce these outcomes is in `error-handling-and-observability.md`.

## Status policy (Decided; this is the single home for it, other files link here)

| Status | When                                                                                      |
| ------ | ----------------------------------------------------------------------------------------- |
| 401    | No valid session                                                                          |
| 400    | Zod/validation failure (message may list field issues; never echo raw input back)         |
| 404    | Not found **or** belongs to another workspace. Identical response, to prevent enumeration |
| 409    | Stale `version` (ADR-023) or a change to an issued invoice (ADR-015)                      |
| 403    | Rare in V1, reserved for post-V1 RBAC                                                     |
| 429    | Rate limit on public share routes and sign-in                                             |
| 500    | Unexpected. Generic message, details only in logs/error tracking                          |

Never return SQL errors, stack traces, password hashes, OAuth tokens, `token_hash`, or storage keys.

## Validation at the boundary

- Every input (body, params, search params, form data, action args) is parsed with a Zod schema from `@nexus/schemas` using `safeParse`. Server Action args are typed `unknown` until parsed.
- Coerce and bound query params. A bare `parseInt(searchParams.get('limit') ?? '20')` lets `limit=1e9` or `NaN` go straight to the DB. Use `z.coerce.number().int().min(1).max(100).default(20)`.
- Route `params` are Promises in Next 16 (`{ params }: { params: Promise<{ id: string }> }`). Validate ids as UUIDs before querying, and treat an invalid id as 404.
- Response DTOs: select only needed columns, or map rows to an explicit DTO with a typed mapper, not `as any`.

## Route handler shape (Recommended)

```ts
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await getWorkspaceContext() // null → 401
  if (!ctx) return apiResponse.error('UNAUTHENTICATED', 'Sign in required', 401)
  const parsed = idParam.safeParse(await params)
  if (!parsed.success) return apiResponse.error('NOT_FOUND', 'Not found', 404)
  try {
    const row = await scoped(ctx).invoices.get(parsed.data.id)
    if (!row) return apiResponse.error('NOT_FOUND', 'Not found', 404)
    return apiResponse.ok(toInvoiceDto(row))
  } catch (err) {
    captureServerException(err, { route: 'GET /api/invoices/[id]' })
    return apiResponse.error('INTERNAL', 'Something went wrong', 500)
  }
}
```

## Pagination

`PaginationParams` (`page`, `pageSize`) is the verified shared type. Bound `pageSize`, return `{ items, total }` or a cursor, and keep ordering deterministic (`ORDER BY created_at DESC, id DESC`).

## Public routes (ADR-021)

Share links: look up by `sha256(token)`. Unknown, expired, and revoked links all return the **same 404**. Pages are `noindex`. Rate-limit them. Serve only the stored snapshot/PDF, never live rows. Record the first `viewed` event per day in `activity_logs`. Never put `workspace_id` or the document id in the URL.

## Idempotency (Recommended)

Double-clicks, retries and flaky networks must not create duplicates or double-issue.

- **Natural keys first:** let unique constraints make repeats harmless, e.g. retainer drafts unique on `(project_id, period_start)` (ADR-018) and a partial unique index on running timers. Map `23505` to "already done" where that is the correct outcome.
- **State-machine guards:** `issue` on an already-issued invoice returns `already_issued` (409), never a second number.
- **Idempotency keys** for create actions that have no natural key (e.g. record payment): the client generates a UUID per form submission, and the server stores it in a unique column (or a small `idempotency_keys` table scoped by workspace), returning the original result on repeat.
- Disable submit buttons while pending (UX), but never rely on that for correctness.

## Rate limiting (Decided requirement, Proposed mechanism)

Required on sign-in (ADR-025 / AUTHENTICATION_AND_SECURITY.md), magic-link sends and public share routes (ADR-021).

- **In-memory counters don't work** once there is more than one instance or serverless invocations. Use shared storage.
- **Proposed default:** a Postgres fixed-window limiter, with no new infrastructure. Table `rate_limits (key text primary key, window_start timestamptz, count int)`, plus one upsert per request: `INSERT … ON CONFLICT (key) DO UPDATE SET count = CASE WHEN window_start < now() - interval '1 minute' THEN 1 ELSE rate_limits.count + 1 END, window_start = …`. Keys: `signin:<email-hash>`, `signin-ip:<ip-hash>`, `share:<ip-hash>`. Hash IPs and emails, never store raw. Clean up old rows with a job.
- Respond `429` with `Retry-After`, a generic message and the same body for every reason.
- If hosting provides an edge rate limiter or WAF, prefer it for public routes and record that decision in an ADR.

## Versioning and compatibility

- Server Actions and internal route handlers are versioned with the app deploy. Keep inputs **backward compatible across one deploy** (accept the old and new field shapes during expand/contract), because an open tab may submit an old form after a release.
- Public share URLs are a contract: never change their format in a way that breaks links already sent. Add new formats alongside.
- A public third-party API is out of V1 scope. If ever added, version it under `/api/v1` with an ADR (`architecture-principles.md`).

## Sources

`sources.md`: RFC 9110 (HTTP semantics, status codes, `Retry-After`), Next.js bundled route handler docs, OWASP REST Security Cheat Sheet.
