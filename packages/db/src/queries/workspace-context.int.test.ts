import { beforeEach, describe, expect, test } from 'bun:test'

import { workspaceMembers } from '../schema'
import { getDb, makeWorkspaceOwner, resetTestDatabase } from '../testing/db'
import { scoped } from './scoped'
import {
  resolveWorkspaceContextForUser,
  WorkspaceContextError,
  type WorkspaceContextErrorReason,
} from './workspace-context'

beforeEach(resetTestDatabase)

const expectReason = async (
  promise: Promise<unknown>,
  reason: WorkspaceContextErrorReason,
) => {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(WorkspaceContextError)
  expect((error as WorkspaceContextError).reason).toBe(reason)
}

describe('resolveWorkspaceContextForUser', () => {
  test('returns the workspace and role for a user with a membership', async () => {
    const owner = await makeWorkspaceOwner()

    const ctx = await resolveWorkspaceContextForUser(owner.userId)

    expect(ctx).toEqual({
      userId: owner.userId,
      workspaceId: owner.workspaceId,
      role: 'owner',
    } as typeof ctx)
    expect(Object.isFrozen(ctx)).toBe(true)
  })

  test('rejects a user without a membership', async () => {
    const owner = await makeWorkspaceOwner()
    await getDb().delete(workspaceMembers)

    await expectReason(
      resolveWorkspaceContextForUser(owner.userId),
      'no_membership',
    )
  })

  test('rejects an unknown user id', async () => {
    await expectReason(
      resolveWorkspaceContextForUser('00000000-0000-4000-8000-000000000000'),
      'no_membership',
    )
  })

  test('rejects a malformed user id without querying', async () => {
    await expectReason(
      resolveWorkspaceContextForUser('not-a-uuid'),
      'invalid_user_id',
    )
    await expectReason(resolveWorkspaceContextForUser(''), 'invalid_user_id')
  })

  test('rejects a user with more than one membership (V1)', async () => {
    const a = await makeWorkspaceOwner()
    const b = await makeWorkspaceOwner()
    await getDb()
      .insert(workspaceMembers)
      .values({ workspaceId: b.workspaceId, userId: a.userId, role: 'member' })

    await expectReason(
      resolveWorkspaceContextForUser(a.userId),
      'multiple_memberships',
    )
  })
})

describe('scoped(ctx).workspace', () => {
  test('returns only the context workspace, with its settings', async () => {
    const a = await makeWorkspaceOwner({ workspaceName: 'A' })
    const b = await makeWorkspaceOwner({ workspaceName: 'B' })

    const ctxA = await resolveWorkspaceContextForUser(a.userId)
    const ctxB = await resolveWorkspaceContextForUser(b.userId)

    expect(await scoped(ctxA).workspace.get()).toEqual({
      id: a.workspaceId,
      name: 'A',
      businessSettings: {
        timezone: 'UTC',
        weekStartsOn: 1,
        invoiceNumberFormat: '{YYYY}-{SEQ:4}',
      },
    })
    expect((await scoped(ctxB).workspace.get())?.name).toBe('B')
  })

  test('runs inside a caller transaction', async () => {
    const owner = await makeWorkspaceOwner({ workspaceName: 'Tx' })
    const name = await getDb().transaction(async (tx) => {
      const ctx = await resolveWorkspaceContextForUser(owner.userId, tx)
      return (await scoped(ctx, tx).workspace.get())?.name
    })
    expect(name).toBe('Tx')
  })
})
