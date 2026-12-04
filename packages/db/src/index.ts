/**
 * @nexus/db - server-only data access (PostgreSQL + Drizzle ORM).
 *
 * `db` is exported for initial wiring (bootstrap, health check). Once `scoped(ctx)`
 * lands, app code goes through it and raw `db` access is restricted.
 */
export { db, type Db } from './client'
