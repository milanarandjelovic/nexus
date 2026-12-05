import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import { parseDatabaseEnv } from './env'
import * as schema from './schema'

/**
 * One postgres.js pool per process, created on first use - not on import, so
 * `next build` (which loads route modules) works without `DATABASE_URL`. The
 * env is validated at that first use and throws if it is missing or invalid.
 *
 * In development the pool is kept on `globalThis` so Next.js hot reloads don't
 * open a new pool per reload.
 *
 * `casing` must match `drizzle.config.ts` (`snake_case`).
 *
 * Server-only: do not import `server-only` here (it breaks scripts, tests and
 * drizzle-kit). Guard the `apps/web` modules that import `@nexus/db` instead.
 */
const createDb = (client: postgres.Sql) =>
  drizzle(client, { schema, casing: 'snake_case' })

export type Db = ReturnType<typeof createDb>

const globalForDb = globalThis as unknown as {
  nexusPg?: postgres.Sql
}

let instance: Db | undefined

export function getDb(): Db {
  if (instance) return instance

  let pg = globalForDb.nexusPg
  if (!pg) {
    const { DATABASE_URL } = parseDatabaseEnv()
    pg = postgres(DATABASE_URL, { max: 10 })
    if (process.env.NODE_ENV !== 'production') globalForDb.nexusPg = pg
  }

  instance = createDb(pg)
  return instance
}
