/**
 * @nexus/db - server-only data access (PostgreSQL + Drizzle ORM).
 *
 * Public API: resolve a `WorkspaceContext` from the session user, then reach
 * data through `scoped(ctx)`. Tables and the raw `db` client are not exported.
 */
export * from './queries'
