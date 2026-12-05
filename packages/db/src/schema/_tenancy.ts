import { foreignKey, unique, uuid } from 'drizzle-orm/pg-core'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'

import { workspaces } from './workspaces'

/**
 * Tenancy helpers for business tables (ADR-022). A row can never point at a
 * parent in another workspace, because children reference parents through
 * `(workspace_id, parent_id)`, not `parent_id` alone.
 *
 * ```ts
 * export const projects = pgTable(
 *   'projects',
 *   { id: id(), workspaceId: workspaceId(), clientId: uuid().notNull(), ...timestamps() },
 *   (t) => [
 *     workspaceKey('projects', t),
 *     workspaceForeignKey('projects_client_fk', [t.workspaceId, t.clientId], clients),
 *   ],
 * )
 * ```
 */

/** Required `workspace_id` referencing `workspaces.id`. */
export const workspaceId = () =>
  uuid()
    .notNull()
    .references(() => workspaces.id)

/**
 * `UNIQUE (workspace_id, id)` - the target of children's composite FKs. Its
 * leading `workspace_id` column also serves "all rows in this workspace"
 * lookups, so business tables need no separate `workspace_id` index.
 */
export const workspaceKey = (
  table: string,
  t: { workspaceId: AnyPgColumn; id: AnyPgColumn },
) => unique(`${table}_workspace_id_id_uq`).on(t.workspaceId, t.id)

/**
 * `FOREIGN KEY (workspace_id, parent_id) REFERENCES parent (workspace_id, id)`.
 * A nullable parent column is fine: Postgres skips the check when it is NULL.
 */
export const workspaceForeignKey = (
  name: string,
  columns: [workspaceIdColumn: AnyPgColumn, parentIdColumn: AnyPgColumn],
  parent: { workspaceId: AnyPgColumn; id: AnyPgColumn },
) =>
  foreignKey({
    name,
    columns,
    foreignColumns: [parent.workspaceId, parent.id],
  })
