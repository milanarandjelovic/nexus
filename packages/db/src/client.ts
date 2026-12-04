import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { parseDatabaseEnv } from './env'
import * as schema from './schema'

/**
 * One postgres.js pool per process. In development the pool is kept on
 * `globalThis` so Next.js hot reloads don't open a new pool per reload.
 *
 * `casing` must match `drizzle.config.ts` (`snake_case`).
 *
 * Server-only: do not import `server-only` here (it breaks scripts, tests and
 * drizzle-kit). Guard the `apps/web` modules that import `@nexus/db` instead.
 */
const globalForDb = globalThis as unknown as {
  nexusPg?: ReturnType<typeof postgres>
}

const { DATABASE_URL } = parseDatabaseEnv()

const pg = globalForDb.nexusPg ?? postgres(DATABASE_URL, { max: 10 })

if (process.env.NODE_ENV !== 'production') {
  globalForDb.nexusPg = pg
}

export const db = drizzle(pg, { schema, casing: 'snake_case' })

export type Db = typeof db
