import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

import { getDb } from '../client'
import {
  businessSettings,
  users,
  workspaceMembers,
  workspaces,
  type WorkspaceRole,
} from '../schema'

const migrationsFolder = new URL('../../drizzle/migrations', import.meta.url)
  .pathname

function assertTestDatabase() {
  const name = new URL(process.env.DATABASE_URL ?? '').pathname.slice(1)
  if (!name.endsWith('_test')) {
    throw new Error(
      `[@nexus/db tests] Refusing to reset "${name}": not a _test database`,
    )
  }
}

let migrated = false

/** Applies pending migrations once per test process, on a short-lived quiet connection. */
async function migrateOnce() {
  if (migrated) return
  const client = postgres(process.env.DATABASE_URL ?? '', {
    max: 1,
    onnotice: () => {}, // "already exists, skipping" on re-runs
  })
  try {
    await migrate(drizzle(client), { migrationsFolder })
  } finally {
    await client.end({ timeout: 5 })
  }
  migrated = true
}

/** Applies pending migrations, then empties every table in `public`. */
export async function resetTestDatabase() {
  assertTestDatabase()
  await migrateOnce()
  const rows = await getDb().execute<{ tablename: string }>(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  )
  if (rows.length === 0) return
  const tables = rows.map((r) => `"${r.tablename}"`).join(', ')
  await getDb().execute(sql.raw(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`))
}

let sequence = 0

/** Inserts a user with a workspace, membership and settings (like bootstrap). */
export async function makeWorkspaceOwner(
  overrides: {
    email?: string
    workspaceName?: string
    role?: WorkspaceRole
  } = {},
) {
  sequence += 1
  return getDb().transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ email: overrides.email ?? `owner${sequence}@example.test` })
      .returning({ id: users.id })
    const [workspace] = await tx
      .insert(workspaces)
      .values({ name: overrides.workspaceName ?? `Workspace ${sequence}` })
      .returning({ id: workspaces.id })
    if (!user || !workspace)
      throw new Error('makeWorkspaceOwner: insert failed')
    await tx.insert(workspaceMembers).values({
      workspaceId: workspace.id,
      userId: user.id,
      role: overrides.role ?? 'owner',
    })
    await tx.insert(businessSettings).values({ workspaceId: workspace.id })
    return { userId: user.id, workspaceId: workspace.id }
  })
}

/** Closes the pool so `bun test` can exit. */
export async function closeTestDatabase() {
  await getDb().$client.end({ timeout: 5 })
}

export { getDb }
