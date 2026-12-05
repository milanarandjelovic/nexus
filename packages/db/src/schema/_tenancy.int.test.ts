/**
 * Proves the tenancy helpers produce constraints that make
 * cross-workspace references impossible at the database level.
 *
 * Two throwaway tables are built with the helpers, turned into SQL by Drizzle
 * Kit (the same generator as `db:generate`), created, exercised and dropped.
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test'
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import { sql } from 'drizzle-orm'
import { pgTable, text, uuid } from 'drizzle-orm/pg-core'
import postgres from 'postgres'

import { getDb, makeWorkspaceOwner, resetTestDatabase } from '../testing/db'
import { id } from './_columns'
import { workspaceForeignKey, workspaceId, workspaceKey } from './_tenancy'
import { workspaces } from './workspaces'

const parents = pgTable(
  'zz_tenancy_parents',
  { id: id(), workspaceId: workspaceId(), name: text().notNull() },
  (t) => [workspaceKey('zz_tenancy_parents', t)],
)

const children = pgTable(
  'zz_tenancy_children',
  { id: id(), workspaceId: workspaceId(), parentId: uuid() },
  (t) => [
    workspaceKey('zz_tenancy_children', t),
    workspaceForeignKey(
      'zz_tenancy_children_parent_fk',
      [t.workspaceId, t.parentId],
      parents,
    ),
  ],
)

/**
 * Uses its own short-lived connection: the shared pool is closed by the global
 * `afterAll` in the test preload, which may run before this file's hooks.
 */
async function dropTables() {
  const client = postgres(process.env.DATABASE_URL ?? '', {
    max: 1,
    onnotice: () => {},
  })
  try {
    await client`drop table if exists zz_tenancy_children, zz_tenancy_parents`
  } finally {
    await client.end({ timeout: 5 })
  }
}

const ddl = await generateMigration(
  generateDrizzleJson({ workspaces }, undefined, undefined, 'snake_case'),
  generateDrizzleJson(
    { workspaces, parents, children },
    undefined,
    undefined,
    'snake_case',
  ),
)

const pgError = async (promise: Promise<unknown>) => {
  try {
    await promise
    return null
  } catch (e) {
    const cause = (e as { cause?: { code?: string; constraint_name?: string } })
      .cause
    return { code: cause?.code, constraint: cause?.constraint_name }
  }
}

beforeAll(async () => {
  await resetTestDatabase()
  await dropTables()
  for (const statement of ddl) await getDb().execute(sql.raw(statement))
})
beforeEach(resetTestDatabase)
afterAll(dropTables)

describe('tenancy helpers', () => {
  test('generate UNIQUE (workspace_id, id) and a composite FK', () => {
    const all = ddl.join('\n')
    expect(all).toContain(
      'CONSTRAINT "zz_tenancy_parents_workspace_id_id_uq" UNIQUE("workspace_id","id")',
    )
    expect(all).toContain(
      'FOREIGN KEY ("workspace_id","parent_id") REFERENCES "public"."zz_tenancy_parents"("workspace_id","id")',
    )
  })

  test('allow a child to reference a parent in the same workspace', async () => {
    const a = await makeWorkspaceOwner()
    const [parent] = await getDb()
      .insert(parents)
      .values({ workspaceId: a.workspaceId, name: 'P' })
      .returning()

    const insert = getDb()
      .insert(children)
      .values({ workspaceId: a.workspaceId, parentId: parent?.id })
    expect(await pgError(insert)).toBeNull()
  })

  test('reject a child that points at a parent in another workspace', async () => {
    const a = await makeWorkspaceOwner()
    const b = await makeWorkspaceOwner()
    const [parentOfB] = await getDb()
      .insert(parents)
      .values({ workspaceId: b.workspaceId, name: 'B' })
      .returning()

    const crossWorkspace = getDb()
      .insert(children)
      .values({ workspaceId: a.workspaceId, parentId: parentOfB?.id })
    expect(await pgError(crossWorkspace)).toEqual({
      code: '23503',
      constraint: 'zz_tenancy_children_parent_fk',
    })
  })

  test('reject moving a child to another workspace away from its parent', async () => {
    const a = await makeWorkspaceOwner()
    const b = await makeWorkspaceOwner()
    const [parent] = await getDb()
      .insert(parents)
      .values({ workspaceId: a.workspaceId, name: 'P' })
      .returning()
    await getDb()
      .insert(children)
      .values({ workspaceId: a.workspaceId, parentId: parent?.id })

    const move = getDb().update(children).set({ workspaceId: b.workspaceId })
    expect((await pgError(move))?.code).toBe('23503')
  })

  test('allow a child without a parent (nullable parent column)', async () => {
    const a = await makeWorkspaceOwner()
    const insert = getDb()
      .insert(children)
      .values({ workspaceId: a.workspaceId, parentId: null })
    expect(await pgError(insert)).toBeNull()
  })
})
