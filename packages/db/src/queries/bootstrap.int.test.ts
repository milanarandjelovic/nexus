import { beforeEach, describe, expect, test } from 'bun:test'
import { count, eq } from 'drizzle-orm'

import {
  businessSettings,
  users,
  workspaceMembers,
  workspaces,
} from '../schema'
import { getDb, resetTestDatabase } from '../testing/db'
import { bootstrapOwner, type BootstrapInput } from './bootstrap'
import { resolveWorkspaceContextForUser } from './workspace-context'

beforeEach(resetTestDatabase)

const input: BootstrapInput = {
  ownerEmail: 'owner@example.test',
  workspaceName: 'Studio',
  timezone: 'Europe/Berlin',
}

const rowCounts = async () => {
  const db = getDb()
  const [[u], [w], [m], [s]] = await Promise.all([
    db.select({ n: count() }).from(users),
    db.select({ n: count() }).from(workspaces),
    db.select({ n: count() }).from(workspaceMembers),
    db.select({ n: count() }).from(businessSettings),
  ])
  return { users: u?.n, workspaces: w?.n, members: m?.n, settings: s?.n }
}

describe('bootstrapOwner', () => {
  test('creates exactly one owner, workspace, membership and settings', async () => {
    const result = await bootstrapOwner(input)

    expect(result.kind).toBe('created')
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      members: 1,
      settings: 1,
    })

    if (result.kind !== 'created') throw new Error('unreachable')
    const ctx = await resolveWorkspaceContextForUser(result.userId)
    expect(ctx.workspaceId).toBe(result.workspaceId)
    expect(ctx.role).toBe('owner')

    const [settings] = await getDb()
      .select({ timezone: businessSettings.timezone })
      .from(businessSettings)
    expect(settings?.timezone).toBe('Europe/Berlin')
    const [workspace] = await getDb()
      .select({ name: workspaces.name })
      .from(workspaces)
    expect(workspace?.name).toBe('Studio')
  })

  test('is idempotent: a second run changes nothing', async () => {
    const first = await bootstrapOwner(input)
    const second = await bootstrapOwner({
      ...input,
      workspaceName: 'Other name',
    })

    expect(second).toEqual({
      kind: 'already_bootstrapped',
      userId: (first as { userId: string }).userId,
      workspaceId: (first as { workspaceId: string }).workspaceId,
    })
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      members: 1,
      settings: 1,
    })
    const [workspace] = await getDb()
      .select({ name: workspaces.name })
      .from(workspaces)
    expect(workspace?.name).toBe('Studio')
  })

  test('concurrent runs still create a single owner', async () => {
    const results = await Promise.all([
      bootstrapOwner(input),
      bootstrapOwner(input),
    ])

    expect(results.map((r) => r.kind).sort()).toEqual([
      'already_bootstrapped',
      'created',
    ])
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      members: 1,
      settings: 1,
    })
  })

  test('refuses a different OWNER_EMAIL once an owner exists', async () => {
    await bootstrapOwner(input)

    const result = await bootstrapOwner({
      ...input,
      ownerEmail: 'someone@else.test',
    })

    expect(result).toMatchObject({
      kind: 'refused',
      reason: 'another_owner_exists',
    })
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      members: 1,
      settings: 1,
    })
  })

  test('adds missing business settings for an existing owner', async () => {
    const first = await bootstrapOwner(input)
    await getDb().delete(businessSettings)

    const result = await bootstrapOwner(input)

    expect(result).toMatchObject({
      kind: 'repaired',
      workspaceId: (first as { workspaceId: string }).workspaceId,
    })
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      members: 1,
      settings: 1,
    })
  })

  test('refuses when the owner has no membership', async () => {
    await bootstrapOwner(input)
    await getDb().delete(workspaceMembers)

    const result = await bootstrapOwner(input)

    expect(result).toMatchObject({
      kind: 'refused',
      reason: 'inconsistent_state',
    })
  })

  test('refuses when a workspace exists without any user', async () => {
    await getDb().insert(workspaces).values({ name: 'Orphan' })

    const result = await bootstrapOwner(input)

    expect(result).toMatchObject({
      kind: 'refused',
      reason: 'inconsistent_state',
    })
    const [owner] = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.ownerEmail))
    expect(owner).toBeUndefined()
  })
})
