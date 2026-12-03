# Error handling and observability

**Verified:** nothing exists yet. There is no logger, no error tracking and no `instrumentation.ts`. `@nexus/constants` has `APPLICATION_FEATURES_TOGGLE.SENTRY_LOGGING = false`. **Decided** (ADR-024): error tracking ("Sentry or equivalent") and structured server logs from the first deploy. The vendor and logger library are **Proposed** below. Confirm them before installing anything.

## Error model

Distinguish **expected outcomes** from **bugs**.

| Kind                                                                                | Representation                                                           | Handling                                                        |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Expected business outcome (not found, conflict, invoice already issued, validation) | A **typed result** returned from the use case: `{ kind: 'not_found' }` … | Map to a status and code at the entry point. Don't log as error |
| Infrastructure failure (DB down, timeout, provider 5xx)                             | Thrown `Error`, possibly wrapped with `cause`                            | Catch at the entry point, log with context, report, generic 500 |
| Programmer error (impossible state)                                                 | Throw, and use `assertNever` for exhaustiveness                          | Same as above. Fix the bug                                      |

```ts
// Recommended: discriminated results for use cases (no exceptions for control flow)
type IssueResult =
  | { kind: 'ok'; number: string }
  | { kind: 'not_found' }
  | { kind: 'conflict' } // stale version (ADR-023)
  | { kind: 'already_issued' } // ADR-015

// entry point
switch (result.kind) {
  case 'ok':
    return ok({ number: result.number })
  case 'not_found':
    return fail('NOT_FOUND', 'Invoice not found', 404)
  case 'conflict':
    return fail('CONFLICT', 'Changed in another tab — reload', 409)
  case 'already_issued':
    return fail('INVOICE_ISSUED', 'Issued invoices cannot be changed', 409)
  default:
    return assertNever(result)
}
```

- **Error codes** are a closed, stable set shared by server and UI. Define them once as an `as const` object in `@nexus/constants` (e.g. `ERROR_CODES`). The status mapping lives in `api-conventions.md`.
- **Postgres errors → outcomes.** Map known SQLSTATEs at the `@nexus/db` boundary. Never pass a raw driver error up:

| SQLSTATE | Meaning               | Typical mapping                                                    |
| -------- | --------------------- | ------------------------------------------------------------------ |
| `23505`  | unique_violation      | `conflict` (duplicate name, second running timer)                  |
| `23503`  | foreign_key_violation | `not_found` (a parent in another workspace fails the composite FK) |
| `23514`  | check_violation       | `validation` (should have been caught by Zod; log it)              |
| `40001`  | serialization_failure | retry the transaction (bounded), then 409/500                      |
| `40P01`  | deadlock_detected     | retry once, then investigate lock ordering                         |

- **Wrap with context, keep the cause:** `throw new Error('issueInvoice failed', { cause: err })`.
- **Never swallow.** Returning `[]` or `null` on an infrastructure error turns an outage into wrong data.
- **UI:** expected errors become inline messages or banners (409 "Changed in another tab"). Unexpected ones hit the segment `error.tsx`, which reports and offers `reset`. Copy is calm and actionable, and has no technical detail.

## Structured logging (Recommended, logger library Proposed)

Log **one JSON object per line** to stdout. Hosting platforms collect stdout.

```ts
// apps/web/src/lib/logger.ts (or a small package if the worker needs it too)
type LogFields = {
  level: 'debug' | 'info' | 'warn' | 'error'
  msg: string
  requestId?: string
  route?: string // 'action:clients.update', 'GET /api/health'
  workspaceId?: string
  durationMs?: number
  code?: string // error code
  err?: { name: string; message: string; stack?: string } // stack only server-side
}
```

- **Proposed choice:** start with a ~30-line wrapper over `console` that emits JSON (no dependency). Move to `pino` only if volume or performance demands it, and check Next's `serverExternalPackages` guidance first.
- **Never log** passwords, hashes, session or OAuth tokens, share-link tokens, `.env` values, full request bodies, invoice line contents or client personal data. Log ids, not contents.
- **Levels:** `error` = someone must act. `warn` = degraded but handled (retry succeeded, rate limit hit). `info` = business events worth auditing in logs (invoice issued, job ran). `debug` = off in production.
- **Request correlation:** generate a `requestId` per request (in `proxy.ts`, or at the start of each action), pass it through log calls, and include it in error reports. The worker uses the job id.

## Error tracking (Proposed vendor: Sentry, per ADR-024)

- Wire it through Next's **`instrumentation.ts`** (`register()` runs once per server instance, and `onRequestError` captures server errors). See bundled `01-app/03-api-reference/03-file-conventions/instrumentation.md` and `02-guides/instrumentation.md`. Client errors go through `instrumentation-client.ts` and `global-error.tsx`.
- Gate it with `APPLICATION_FEATURES_TOGGLE.SENTRY_LOGGING` + `SENTRY_DSN`, so it is a no-op locally.
- Scrub PII: drop cookies, auth headers and request bodies. Set the user context to the owner id only.
- Add tags for `route`, `requestId` and error `code`, never secrets.

## Tracing and metrics

Not needed in V1 beyond `durationMs` in logs. If latency work demands it, Next supports OpenTelemetry (bundled `02-guides/open-telemetry.md`). That is a Proposed addition.

## Alerting (with `devops-release-engineer`)

Alert on: any new error type in error tracking, a 5xx rate above baseline, a failed job after retries, a backup failure, a health check failing. One owner means alerts go to one inbox, so keep them few and actionable.

## Checklist

- [ ] Use cases return typed results for expected outcomes, and the entry point maps them exhaustively
- [ ] Known SQLSTATEs mapped in `@nexus/db`, and no raw driver errors cross the package boundary
- [ ] Unexpected errors logged once (at the entry point) with `requestId`, `route` and `code`, then reported
- [ ] No PII or secrets in logs or reports
- [ ] UI shows an actionable message, and `error.tsx` exists for the segment

## Sources

`sources.md`: PostgreSQL error codes appendix, the Next.js instrumentation docs (bundled), OWASP Logging Cheat Sheet.
