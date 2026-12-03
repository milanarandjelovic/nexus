# Migration strategy

Drizzle Kit applies TypeScript schema from `packages/db/src/schema/`.

## Goals

- Reviewed SQL migrations in git
- Same migration order in dev and production
- Tenancy columns (`workspace_id`) present on business tables from the start

## Workflow

1. Edit schema in `packages/db/src/schema/`.
2. `db:generate` → new file in `packages/db/drizzle/migrations/`.
3. Review SQL: **`workspace_id` FKs and indexes**, `NUMERIC`, `timestamptz`, destructive ops.
4. `db:migrate` locally.
5. Commit schema + migration together.
6. Run migrate once per production deploy.

## Commands (when wired)

```sh
bun run --filter=@nexus/db db:generate
bun run --filter=@nexus/db db:migrate
```

## Initial bootstrap (first migrations)

Include in early migrations (before large business domains):

| Table                  | Purpose                                        |
| ---------------------- | ---------------------------------------------- |
| `users`                | Owner identity                                 |
| Auth.js adapter tables | Sessions, accounts, verification tokens        |
| `workspaces`           | Tenancy root                                   |
| `workspace_members`    | User ↔ workspace (V1: one owner row)           |
| `business_settings`    | Per-workspace settings (`workspace_id` unique) |

Then add business tables **each with `workspace_id`**.

After first migrate, run documented **`db:bootstrap`** (not a migration) to insert the V1 owner, workspace, member, and `business_settings` for `OWNER_EMAIL`.

**V1:** Do not add subscription/billing tables until a later product phase.

## Rules

| Do                                                         | Do not                                |
| ---------------------------------------------------------- | ------------------------------------- |
| Version migrations under `packages/db/drizzle/migrations/` | Delete applied migrations             |
| Review SQL before merge                                    | Use `push` for production             |
| Index `workspace_id` on business tables                    | Scope business data only by `user_id` |

## Related docs

- [DATABASE_SCHEMA.md](../architecture/DATABASE_SCHEMA.md)
- [DATA_RELATIONSHIPS.md](./DATA_RELATIONSHIPS.md)
- [LOCAL_SETUP.md](../development/LOCAL_SETUP.md)
