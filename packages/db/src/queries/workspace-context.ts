import { eq } from 'drizzle-orm'

import { getDb } from '../client'
import { workspaceMembers, type WorkspaceRole } from '../schema'
import type { DbOrTx } from './types'

declare const workspaceContextBrand: unique symbol

/**
 * The server-resolved workspace a request acts in. Only
 * `resolveWorkspaceContextForUser` can create one (the brand stops a plain
 * object literal - e.g. built from request input - from type-checking).
 */
export type WorkspaceContext = Readonly<{
  userId: string
  workspaceId: string
  role: WorkspaceRole
}> & { readonly [workspaceContextBrand]: true }

export type WorkspaceContextErrorReason =
  'invalid_user_id' | 'no_membership' | 'multiple_memberships'

/**
 * Thrown when a signed-in user has no usable workspace. In V1 this means
 * setup is wrong (bootstrap not run, or a second membership was created),
 * not a normal user outcome.
 */
export class WorkspaceContextError extends Error {
  override readonly name = 'WorkspaceContextError'

  constructor(readonly reason: WorkspaceContextErrorReason) {
    super(`[@nexus/db] Cannot resolve workspace context: ${reason}`)
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Resolves the workspace for an authenticated user from `workspace_members`.
 *
 * V1 has exactly one membership per user (the owner), so the workspace is
 * implicit. More than one is rejected until a workspace switcher exists.
 * `userId` must come from the server session, never from request input.
 */
export async function resolveWorkspaceContextForUser(
  userId: string,
  conn: DbOrTx = getDb(),
): Promise<WorkspaceContext> {
  if (!UUID_PATTERN.test(userId)) {
    throw new WorkspaceContextError('invalid_user_id')
  }

  const memberships = await conn
    .select({
      workspaceId: workspaceMembers.workspaceId,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, userId))
    .limit(2)

  const [membership] = memberships

  if (!membership) {
    throw new WorkspaceContextError('no_membership')
  }

  if (memberships.length > 1) {
    throw new WorkspaceContextError('multiple_memberships')
  }

  return Object.freeze({
    userId,
    workspaceId: membership.workspaceId,
    role: membership.role,
  }) as WorkspaceContext
}
