# API architecture

Nexus serves **owner-only** application logic through Next.js in `apps/web`. There is **no public registration API** and **no client-authenticated API** in V1.

## Patterns

| Pattern               | Use                                           |
| --------------------- | --------------------------------------------- |
| **Route Handlers**    | `app/api/**/route.ts`                         |
| **Server Actions**    | Mutations from forms and UI where appropriate |
| **Server Components** | Reads via query helpers                       |

Flow: **authenticate → resolve workspace → validate (Zod) → authorize → query (Drizzle)**.

## Request flow

```text
Request
  → Auth.js session (owner)
  → resolveWorkspaceContextForUser(userId) — @nexus/db
  → Zod parse — @nexus/schemas
  → @nexus/db queries (WHERE workspace_id = context.workspaceId)
  → Response DTO (no internal tokens / hashes)
```

Do not accept a client-supplied `workspace_id` as the sole authority for access.

## Workspace context (where it lives)

| Piece                                        | Location                                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **`resolveWorkspaceContextForUser(userId)`** | `@nexus/db` (e.g. `src/queries/workspace.ts`) — loads `workspace_members`, returns `{ userId, workspaceId, role }`; V1: one membership |
| **Server entry**                             | `apps/web` server actions / route handlers call the resolver after `auth()`; pass `workspaceId` into query helpers                     |

V1 does not expose a workspace switcher; handlers must not read `workspaceId` from the request body for authorization.

## Validation

- Zod for wire formats; Drizzle types for persistence shape.
- Client records, invoice line items, etc. validated at boundary — still scoped by workspace on write.

## Database access

- `@nexus/db` on the server only.
- Reach queries through **`scoped(ctx)`** (ctx from `resolveWorkspaceContextForUser`), not raw request fields ([ADR-022](../DECISIONS.md#adr-022--workspace-isolation-enforced-by-the-database)).
- Transactions for invoice/payment flows; `activity_logs` rows are written in the same transaction.
- Updates to editable records send the loaded `version`; a mismatch is a conflict ([ADR-023](../DECISIONS.md#adr-023--records-archive-optimistic-concurrency-full-export)).
- Slow or scheduled work (PDF rendering for exports, emails, retainer drafts) goes to background jobs ([ADR-018](../DECISIONS.md#adr-018--background-jobs)).

## External deliverables (V1)

Invoices, proposals, and contracts may be exported or linked for **email/PDF** delivery. Prefer:

- Signed or opaque **share links** without client login, or
- File download / email from server actions,

without creating Nexus `users` for clients. Share links follow [ADR-021](../DECISIONS.md#adr-021--public-share-links): hashed opaque tokens, expiry/revocation, no `workspace_id` in URLs, rate limits on public routes, stored snapshot only. **Must not** weaken workspace isolation on authenticated routes.

## Errors (V1 policy)

| Status  | When                                                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **401** | No valid session                                                                                                                |
| **400** | Zod / validation failure                                                                                                        |
| **404** | Resource id not found **or** id exists but not in the caller’s workspace (do not distinguish — avoids enumeration)              |
| **409** | Stale `version` on update, or a change to an issued invoice (ADR-015, ADR-023)                                                  |
| **403** | Rare in V1 (owner has full access); used when [ROLES_AND_PERMISSIONS.md](./ROLES_AND_PERMISSIONS.md) denies an action (post-V1) |

Do not return SQL or stack traces to clients in production.

## What we avoid (V1)

- Open signup endpoints
- Client session or client-scoped JWT
- Trusting `workspaceId` / `userId` from JSON without session checks
- Prisma / Supabase data clients

## Related docs

- [AUTHENTICATION_AND_SECURITY.md](./AUTHENTICATION_AND_SECURITY.md)
- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
- [../vision.md](../vision.md)
