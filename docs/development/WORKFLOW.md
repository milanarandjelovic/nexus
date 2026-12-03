# Development workflow

## Before you code

1. Read [vision.md](../vision.md) (V1 solo freelancer, workspace tenancy).
2. Read the relevant slice of [roadmap.md](../roadmap.md).
3. Skim root [AGENTS.md](../../AGENTS.md).

## Define the slice

In `docs/` or an issue:

- User story / acceptance criteria
- Affected packages
- Confirm **out of scope for V1** (team, client login, billing) if tempted to add them

## Implement bottom-up

```text
types / constants  →  schemas  →  @nexus/db  →  apps/web
```

For persisted features:

```text
schema (+ workspace_id)  →  migration  →  workspace-scoped queries  →  API/UI
```

### `@nexus/db` rules

- Core tables: `users`, `workspaces`, `workspace_members`, `business_settings`.
- **Every business table:** `workspace_id` FK + index.
- Queries take **server-resolved** `workspaceId` (from session + `workspace_members`).
- **V1:** do not build invite flows, role admin, or subscription checks — only schema hooks if needed (e.g. `role` column).

### Auth (V1)

- **`db:bootstrap`** before first login; **`OWNER_EMAIL`** + Auth.js callbacks block extra users ([AUTHENTICATION_AND_SECURITY.md](../architecture/AUTHENTICATION_AND_SECURITY.md)).
- Use **`resolveWorkspaceContextForUser`** from `@nexus/db` in server handlers ([API_ARCHITECTURE.md](../architecture/API_ARCHITECTURE.md)).

## Verify

```sh
bun install
bun x turbo run lint check-types build --filter=@nexus/web
```

Add `--filter=@nexus/db` when the db package exists and changed.

## What not to do (V1)

- Prisma / Supabase ORM
- `drizzle-kit push` for shared/production DBs
- Business queries without `workspace_id`
- Client portal or open signup endpoints
- Subscription tables or Stripe billing UX
- Enforcing the [roles/permissions matrix](../architecture/ROLES_AND_PERMISSIONS.md) in V1 (Owner-only)

## Related docs

- [LOCAL_SETUP.md](./LOCAL_SETUP.md)
- [MASTER_IMPLEMENTATION_PLAN.md](../planning/MASTER_IMPLEMENTATION_PLAN.md)
