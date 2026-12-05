import { getDb } from '../client'
import type { DbOrTx } from './types'
import { workspaceQueries } from './workspace'
import type { WorkspaceContext } from './workspace-context'

/**
 * The single entry point for workspace data
 *
 * ```ts
 * const ctx = await resolveWorkspaceContextForUser(session.user.id)
 * const workspace = await scoped(ctx).workspace.get()
 * ```
 *
 * Conventions for every domain added here:
 * - One factory per domain in `src/queries/<domain>.ts`, taking `(ctx, conn)`.
 * - `workspace_id` comes only from `ctx`: filter every read, update and delete
 *   by it, and set it from `ctx` on insert. Never accept it as a parameter.
 * - Load parents through the same ctx before writing children, so a foreign id
 *   becomes a clean not-found; the composite FK is the backstop.
 * - Table imports are allowed only in `src/queries/`, `src/schema/`,
 *   `src/testing/` and `src/client.ts` (enforced by ESLint).
 */
export const scoped = (ctx: WorkspaceContext, conn: DbOrTx = getDb()) => ({
  workspace: workspaceQueries(ctx, conn),
})

export type Scoped = ReturnType<typeof scoped>
