# Authentication and security

**Verified (2026-12-03):** no auth code exists. There is no Auth.js, no sessions and no `proxy.ts`. Security-relevant code today: cookie-name constants (`packages/constants/src/cookies.ts`, `locale.ts`) and `serverEnvSchema` (`packages/schemas/src/env.ts`). Everything else is **Decided** in `docs/architecture/AUTHENTICATION_AND_SECURITY.md` and ADR-003/021/022/025/027. Read that doc before any auth task. Tenancy rules live in `database-and-data-models.md`, and the status policy in `api-conventions.md`.

## Threat model in one paragraph

One owner guards real financial and client data. The main threats are: an outsider signing in (provider misconfiguration, credential stuffing, auto-registration via OAuth or magic link); data reaching the wrong place (cross-workspace bugs once more workspaces exist, leaky DTOs, logs, client bundles); public share links being guessed or scraped; malicious uploads; and XSS through rich text in proposals and contracts. Every control below maps to one of these.

## Authentication (Decided, M0.2)

- Auth.js in `apps/web` with the **Drizzle adapter** on `@nexus/db`'s single `users` table + adapter tables.
- Providers: Google, Email (magic link), Credentials. **ADR-025 (check its Status)** would drop magic links and add 2FA (passkey or TOTP) for passwords. Don't build magic links while it is open.
- **Deny by default:**
  - The owner row exists only via `db:bootstrap`, never at first login.
  - `signIn` rejects unless the normalised email equals `OWNER_EMAIL` **and** a `users` row exists.
  - Adapter `createUser` throws in V1, so no implicit registration.
  - Credentials: argon2id (preferred) or bcrypt. Constant-time verify. The same generic message for unknown email and wrong password. Rate-limit and lock out (`api-conventions.md` → Rate limiting).
- **Sessions:** HTTP-only, `Secure` in production, `SameSite=Lax` or stricter, strong `AUTH_SECRET`, rotate on sign-in. Sign-out invalidates the server session.
- **Route protection:** `proxy.ts` gives a coarse redirect to `/login`, but **every** Server Component, Server Action and route handler checks the session and resolves ctx itself. The proxy is not the authorization boundary.
- **Provider tokens stay server-side.** Never put OAuth access or refresh tokens on the client session (ADR-027 for Calendar).

## Authorization (Decided)

V1: authenticated owner + `scoped(ctx)` workspace isolation, with **no role checks** (ADR-008). Post-V1 RBAC follows `docs/architecture/ROLES_AND_PERMISSIONS.md`: a central `canAccess(module, action)` on the server, with the server as the source of truth. Don't build it in V1, and don't scatter ad-hoc role checks.

## OWASP Top 10 mapping (2021 categories; check owasp.org/Top10 for the current edition)

| Risk                                | Nexus control                                                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A01 Broken access control           | `scoped(ctx)`, composite FKs, a 404 for foreign ids, a session check in every entry point, no client-supplied workspace authority, two-workspace tests |
| A02 Cryptographic failures          | TLS only. argon2id/bcrypt. SHA-256 share-token hashes. Secrets only in env. No secrets in URLs or logs                                                 |
| A03 Injection (SQL, XSS)            | Drizzle parameter binding (never `sql.raw` with input). React escaping, no `dangerouslySetInnerHTML` with user content, CSP                            |
| A04 Insecure design                 | Invariants in the DB (constraints, triggers), immutable issued invoices, ADR review of risky features                                                  |
| A05 Security misconfiguration       | Validated env at boot, security headers, no debug output in production, private bucket, least-privilege DB role                                        |
| A06 Vulnerable components           | Pinned versions, lockfile committed, `bun audit` in CI, Dependabot or Renovate (`devops-release-engineer`)                                             |
| A07 Identification & authentication | Owner-only sign-in, lockout, generic errors, 2FA if ADR-025 is accepted                                                                                |
| A08 Software & data integrity       | `bun install --frozen-lockfile` in CI, reviewed migrations, no unreviewed install scripts                                                              |
| A09 Logging & monitoring failures   | Structured logs + error tracking + alerts (`error-handling-and-observability.md`), with PII excluded                                                   |
| A10 SSRF                            | No user-supplied URLs fetched server-side in V1. If added, allowlist hosts and block private IP ranges                                                 |

## Input and output

- Zod-parse every input as `unknown`. Server Actions are public HTTP endpoints. Bound sizes (string `max`, array `max`, `pageSize ≤ 100`).
- DTOs never include `password_hash`, provider tokens, `token_hash` or storage keys.
- **Rich text** (proposals, contracts): prefer a constrained format (Markdown subset or structured blocks) rendered by trusted components. If HTML is unavoidable, sanitise server-side with an allowlist sanitiser. That is a dependency decision, so record it.
- Generated documents (PDF) are rendered from snapshots with escaped values.

## CSRF, headers, CSP

- Server Actions: Next compares `Origin` with `Host`/`X-Forwarded-Host` and aborts on mismatch (bundled `02-guides/data-security.md`). Behind a proxy with a different host, set `serverActions.allowedOrigins` rather than disabling checks.
- Route handlers that mutate accept only `POST/PUT/PATCH/DELETE` and rely on `SameSite` session cookies. Never mutate on `GET`.
- **Headers** (Recommended, via `next.config.js` `headers()`): `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, mic, geolocation off), and `frame-ancestors 'none'` in the CSP.
- **CSP:** follow bundled `02-guides/content-security-policy.md`. A nonce-based CSP is set in `proxy.ts` and forces dynamic rendering, which is acceptable for the authenticated app. Start with `default-src 'self'` and add only the hosts you need (error tracking, storage).
- Share pages also send `X-Robots-Tag: noindex` and `Cache-Control: private, no-store`.

## Public share links (ADR-021)

The URL carries 32 random bytes (`crypto.getRandomValues`), base64url-encoded. Only the SHA-256 is stored. There is optional expiry, plus revoke and regenerate. Unknown, expired and revoked links all return an identical 404. The route is rate-limited, serves only the stored snapshot or PDF, and puts no ids in the URL. The lookup-by-hash function is the one sanctioned unscoped query.

## File uploads (ADR-019 **Proposed**: storage provider not chosen)

- Enforce limits server-side: size, an allowlist of types (`image/png`, `image/jpeg`, `application/pdf`), and **content sniffing** of magic bytes (never trust the extension or the client `Content-Type`).
- Random storage keys (`files.storage_key`), never derived from names or ids. Record `sha256` and `size`.
- A private bucket. Downloads through short-lived signed URLs with `Content-Disposition: attachment` for anything not rendered inline.
- Never serve an uploaded SVG or HTML inline (stored XSS). Re-encode logos to PNG or keep them as downloads.
- Prefer direct-to-storage uploads via presigned `PUT` with constrained content type and length, then verify server-side before linking the file to a record.

## Secrets and environment

- Validated in `@nexus/schemas` and parsed once at boot. A missing or invalid value crashes at startup.
- Never read or print `.env*`, and never copy secret values into code, docs, tests, logs or commits. Server secrets never use `NEXT_PUBLIC_`.
- Rotation: `AUTH_SECRET` rotation signs the owner out, which is acceptable. Document the rotation steps in the ops runbook (`devops-release-engineer`).
- Production DB access uses the least-privilege app role (`database-and-data-models.md`).

## Dependencies

Add only with a clear need and owner approval. Pin versions and commit `bun.lock`. Run `bun audit` locally and in CI. Review the advisory before upgrading auth, crypto, parsing or PDF libraries. Prefer packages that are maintained, widely used and minimal in transitive dependencies.

## Security testing

- Integration: cross-workspace read and write attempts, a non-owner sign-in rejected, no user auto-created, a stale or forged share token returns 404, rate limits return 429.
- E2E: unauthenticated access to every `(app)` route redirects to login.
- Before release: run the built-in `/security-review` on the diff, and apply this checklist.

## Security review checklist

- [ ] Every new entry point checks the session and resolves ctx itself
- [ ] No `workspaceId` or `userId` accepted from the client as authority
- [ ] All inputs Zod-parsed with bounded sizes. No `sql.raw` with input
- [ ] Cross-workspace access returns 404, with no enumeration signal
- [ ] No secrets, hashes, tokens or PII in responses, logs or client bundles
- [ ] No `@nexus/db` or `server-only` module reachable from a `'use client'` module
- [ ] Uploads: type sniffing, size limit, random key, private storage, signed URLs
- [ ] Public routes rate-limited, `noindex`, identical failure responses
- [ ] New dependencies approved, pinned and audited

## Sources

`sources.md`: OWASP Top 10, ASVS, Cheat Sheets (Authentication, Session Management, CSRF, File Upload, Password Storage, Logging), Auth.js docs, Next.js bundled `data-security.md` / `authentication.md` / `content-security-policy.md`.
