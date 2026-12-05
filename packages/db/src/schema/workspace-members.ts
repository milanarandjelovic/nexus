import { index, pgEnum, pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core'

import { timestamps } from './_columns'
import { users } from './users'
import { workspaces } from './workspaces'

/**
 * All six roles exist in the schema so adding members later needs no enum
 * migration. V1 writes only `owner` and performs no role checks.
 */
export const workspaceRole = pgEnum('workspace_role', [
  'owner',
  'admin',
  'manager',
  'member',
  'accountant',
  'viewer',
])

/** User ↔ workspace membership. V1: one row, the owner. */
export const workspaceMembers = pgTable(
  'workspace_members',
  {
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: workspaceRole().notNull(),
    ...timestamps(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.userId] }),
    index('workspace_members_user_id_idx').on(t.userId),
  ],
)

export type WorkspaceRole = (typeof workspaceRole.enumValues)[number]
export type WorkspaceMember = typeof workspaceMembers.$inferSelect
export type NewWorkspaceMember = typeof workspaceMembers.$inferInsert
