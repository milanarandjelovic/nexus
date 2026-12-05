import { count, eq, sql } from 'drizzle-orm'

import { getDb } from '../client'
import {
  businessSettings,
  users,
  workspaceMembers,
  workspaces,
} from '../schema'
import type { DbOrTx } from './types'

export type BootstrapInput = {
  /** Already normalized (lowercase), e.g. via `ownerEnvSchema`. */
  ownerEmail: string
  workspaceName: string
  timezone: string
}

export type BootstrapResult =
  | { kind: 'created'; userId: string; workspaceId: string }
  | { kind: 'already_bootstrapped'; userId: string; workspaceId: string }
  | { kind: 'repaired'; userId: string; workspaceId: string }
  | {
      kind: 'refused'
      reason: 'another_owner_exists' | 'inconsistent_state'
      detail: string
    }

/** Arbitrary constant: serializes concurrent bootstrap runs. */
const BOOTSTRAP_LOCK_KEY = 4_242_001

/**
 * Provisions the V1 owner: one `users` row, one workspace, an `owner`
 * membership and `business_settings` - all in one transaction.
 *
 * Idempotent: re-running for the same owner changes nothing (or only adds
 * missing `business_settings`). It never creates a second user or workspace.
 * Unscoped on purpose: it runs before any workspace context can exist.
 */
export async function bootstrapOwner(
  input: BootstrapInput,
  conn: DbOrTx = getDb(),
): Promise<BootstrapResult> {
  return conn.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${BOOTSTRAP_LOCK_KEY})`)

    const [owner] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.ownerEmail))

    const [{ users: userCount } = { users: 0 }] = await tx
      .select({ users: count() })
      .from(users)

    const [{ workspaces: workspaceCount } = { workspaces: 0 }] = await tx
      .select({ workspaces: count() })
      .from(workspaces)

    if (!owner) {
      if (userCount > 0) {
        return {
          kind: 'refused',
          reason: 'another_owner_exists',
          detail: `${userCount} other user(s) exist; V1 allows a single owner. Did OWNER_EMAIL change?`,
        }
      }
      if (workspaceCount > 0) {
        return {
          kind: 'refused',
          reason: 'inconsistent_state',
          detail: `${workspaceCount} workspace(s) exist without an owner`,
        }
      }

      const [user] = await tx
        .insert(users)
        .values({ email: input.ownerEmail })
        .returning({ id: users.id })
      const [workspace] = await tx
        .insert(workspaces)
        .values({ name: input.workspaceName })
        .returning({ id: workspaces.id })
      if (!user || !workspace) throw new Error('bootstrapOwner: insert failed')

      await tx.insert(workspaceMembers).values({
        workspaceId: workspace.id,
        userId: user.id,
        role: 'owner',
      })
      await tx
        .insert(businessSettings)
        .values({ workspaceId: workspace.id, timezone: input.timezone })

      return { kind: 'created', userId: user.id, workspaceId: workspace.id }
    }

    const memberships = await tx
      .select({
        workspaceId: workspaceMembers.workspaceId,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.userId, owner.id))
    const [membership] = memberships

    if (
      userCount !== 1 ||
      workspaceCount !== 1 ||
      memberships.length !== 1 ||
      !membership ||
      membership.role !== 'owner'
    ) {
      return {
        kind: 'refused',
        reason: 'inconsistent_state',
        detail: `expected 1 user, 1 workspace and 1 owner membership; found ${userCount} user(s), ${workspaceCount} workspace(s), ${memberships.length} membership(s)`,
      }
    }

    const [settings] = await tx
      .select({ workspaceId: businessSettings.workspaceId })
      .from(businessSettings)
      .where(eq(businessSettings.workspaceId, membership.workspaceId))
    if (!settings) {
      await tx.insert(businessSettings).values({
        workspaceId: membership.workspaceId,
        timezone: input.timezone,
      })
      return {
        kind: 'repaired',
        userId: owner.id,
        workspaceId: membership.workspaceId,
      }
    }

    return {
      kind: 'already_bootstrapped',
      userId: owner.id,
      workspaceId: membership.workspaceId,
    }
  })
}
