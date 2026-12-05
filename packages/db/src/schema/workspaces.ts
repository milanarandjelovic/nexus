import { pgTable, text } from 'drizzle-orm/pg-core'

import { id, timestamps } from './_columns'

/** Tenancy root: all business data belongs to a workspace. V1 has exactly one. */
export const workspaces = pgTable('workspaces', {
  id: id(),
  name: text().notNull(),
  ...timestamps(),
})

export type Workspace = typeof workspaces.$inferSelect
export type NewWorkspace = typeof workspaces.$inferInsert
