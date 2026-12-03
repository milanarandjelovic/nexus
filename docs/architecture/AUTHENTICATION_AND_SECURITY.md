# Authentication and security

## V1 access model

| Policy              | V1                                                 |
| ------------------- | -------------------------------------------------- |
| Who can log in      | **Owner only** (provisioned account)               |
| Public registration | **Disabled**                                       |
| Workspaces          | One personal workspace; full module access         |
| Client login        | **None** — clients exist as `clients` records only |
| Team / invites      | **None**                                           |

Auth.js provides **private login** for the owner, not a multi-tenant signup surface.

## Authentication — Auth.js

Sessions and sign-in live in `@nexus/web` with the Drizzle adapter on `@nexus/db` (`auth.ts`, `users.ts`).

### Supported sign-in methods (owner)

| Method               | Auth.js approach       | Notes                                    |
| -------------------- | ---------------------- | ---------------------------------------- |
| **Google OAuth**     | `Google` provider      | Tokens in adapter `accounts`.            |
| **Magic link**       | `Email` provider       | One-time link; `verification_tokens`.    |
| **Email / password** | `Credentials` provider | Hash on `users`; no plaintext passwords. |

**No public registration UI** and **no Auth.js-driven user creation in V1** beyond the single owner provisioned at bootstrap.

### Owner-only sign-in enforcement (V1)

Google and Email providers can create users by default. V1 **must not** allow that.

| Layer                                  | Rule                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Bootstrap (canonical)**              | Deploy-time or one-time `db:bootstrap` inserts the sole `users` row, workspace, `workspace_members`, and `business_settings` before the owner uses login UI. |
| **`OWNER_EMAIL`**                      | Env var (validated in `@nexus/schemas`). Normalized lowercase email of the only user allowed to sign in.                                                     |
| **`signIn` callback**                  | Reject sign-in if the candidate email ≠ `OWNER_EMAIL`, or if no `users` row exists for that email (OAuth/Email must not implicitly register strangers).      |
| **`createUser` / user creation hooks** | Reject or no-op in V1 so a second `users` row cannot be created through Auth.js.                                                                             |
| **Credentials**                        | Only the bootstrapped owner row has a `password_hash`. No “sign up” form.                                                                                    |

OAuth and magic link **link** to the existing owner row (`accounts` / verification flow) on first successful login — they do **not** create a new tenant or workspace.

Bootstrap details: [../planning/MASTER_IMPLEMENTATION_PLAN.md](../planning/MASTER_IMPLEMENTATION_PLAN.md) (M0.1 + M0.2).

### Identity

- One **Nexus user** per person who can log in (`users`).
- V1 expects **one** provisioned owner user.
- Provider linking via adapter `accounts` when using Google; email still normalized for the single owner account.

### Where code lives

| Piece            | Location                                            |
| ---------------- | --------------------------------------------------- |
| Auth.js config   | `apps/web`                                          |
| Adapter + tables | `@nexus/db`                                         |
| Sign-in UI       | `apps/web` — login only, not registration marketing |
| Env validation   | `@nexus/schemas`                                    |

### Session and cookies

HTTP-only, Secure in production, strong `AUTH_SECRET`.

### Provider-specific security

- **Google:** locked redirect URIs to `APP_URL`.
- **Magic links:** short TTL, single use, rate limits on send.
- **Email / password:** modern hash (bcrypt/argon2), generic failed-login messages, rate limits.

## Authorization — workspace isolation

Drizzle does not provide RLS. Nexus enforces access in **`@nexus/db` queries** and server handlers:

1. Resolve **authenticated user** from Auth.js session; reject if unauthenticated.
2. Load **memberships** from `workspace_members` for that user.
3. **V1:** user has one membership — use that `workspace_id` as the active workspace (no switcher required). Resolve via `@nexus/db` → `resolveWorkspaceContextForUser(userId)` (see [API_ARCHITECTURE.md](./API_ARCHITECTURE.md)).
4. **Every business query** includes `where eq(table.workspaceId, activeWorkspaceId)` (and equivalent joins).
5. **Never trust** `workspace_id` (or parent IDs) from request bodies without verifying the row belongs to an allowed workspace.
6. Inserts set `workspace_id` from server-resolved context, not from unvalidated client input.
7. Verify parent FKs (`client_id`, `project_id`, etc.) share the same `workspace_id`.

### V1 vs future

| Concern             | V1                                                | Later                                                                 |
| ------------------- | ------------------------------------------------- | --------------------------------------------------------------------- |
| Workspace selection | Implicit (only one)                               | Workspace switcher + multiple memberships                             |
| Roles               | Sole **`owner`** member; **no** permission checks | Enforce [ROLES_AND_PERMISSIONS.md](./ROLES_AND_PERMISSIONS.md) matrix |
| SaaS billing        | N/A                                               | Gate features by subscription (new tables + ADR)                      |

**V1:** The owner account has **implicit full access** to all modules. Six roles exist in product docs for schema alignment; only **`owner`** is assigned. Do **not** build user management, role pickers, or per-module ACL logic in V1.

### Child record safety

Plain FKs prevent orphans but not cross-workspace parent references. Nexus uses **composite FKs** `(workspace_id, parent_id) → parent (workspace_id, id)` so the database rejects them, and queries still verify the parent to return a clean 404 ([ADR-022](../DECISIONS.md#adr-022--workspace-isolation-enforced-by-the-database)). Integration tests cover cross-workspace access with two seeded workspaces.

## Public share links

Sent invoices, proposals and contracts are reachable without login only through `share_links` ([ADR-021](../DECISIONS.md#adr-021--public-share-links)):

- 32-byte random token in the URL; only its SHA-256 hash is stored.
- Optional expiry; owner can revoke or regenerate.
- Public route: rate-limited, `noindex`, serves the stored snapshot/PDF only, never live records.
- No `workspace_id` or record id in the URL; unknown/expired/revoked tokens all return the same 404.

## Google Calendar access (Phase 1c)

[ADR-027](../DECISIONS.md#adr-027--calendar--time-suggestions-google-calendar-read-only): incremental read-only scope (`calendar.events.readonly`) requested only when the owner clicks _Connect_ on ST3, stored on the owner’s Google `accounts` row (refresh token never sent to the client). Disconnect revokes the token at Google and deletes pending suggestions. The calendar scope is never requested at sign-in.

## Sign-in hardening (proposed)

[ADR-025](../DECISIONS.md#adr-025--owner-sign-in-hardening) (Proposed): drop magic links from V1, require a second factor (passkey or TOTP) for password sign-in, lock out after repeated failures. Until accepted, the three methods above stand.

## Data exposure

- No `db` or query modules in client bundles.
- No password hashes, tokens, or OAuth secrets in API responses.
- Validate APIs with **Zod** (`@nexus/schemas`).
- Least-privilege Postgres role in production.

## Secrets and environment

| Variable                                    | Used for                           |
| ------------------------------------------- | ---------------------------------- |
| `AUTH_SECRET`                               | Sessions                           |
| `APP_URL`                                   | Auth redirects                     |
| `OWNER_EMAIL`                               | Only email allowed to sign in (V1) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth                       |
| Email transport                             | Magic links                        |

See [../development/LOCAL_SETUP.md](../development/LOCAL_SETUP.md), [../development/DEPLOYMENT.md](../development/DEPLOYMENT.md).

## Financial integrity

Transactions for invoice/payment flows; **NUMERIC** for money.

## Related docs

- [API_ARCHITECTURE.md](./API_ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [../database/DATA_RELATIONSHIPS.md](../database/DATA_RELATIONSHIPS.md)
- [../vision.md](../vision.md)
- [ROLES_AND_PERMISSIONS.md](./ROLES_AND_PERMISSIONS.md)
- [../DECISIONS.md](../DECISIONS.md) — ADR-003, ADR-006, ADR-007, ADR-008
