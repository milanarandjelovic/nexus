import { relations } from 'drizzle-orm'

import { accounts, sessions } from './auth'
import { businessSettings } from './business-settings'
import { users } from './users'
import { workspaceMembers } from './workspace-members'
import { workspaces } from './workspaces'

/**
 * Drizzle schema entry point - read by `drizzle.config.ts` and the client.
 * One domain per file; this file re-exports them and declares relations.
 */
export * from './auth'
export * from './business-settings'
export * from './users'
export * from './workspace-members'
export * from './workspaces'

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(accounts),
  sessions: many(sessions),
  workspaceMemberships: many(workspaceMembers),
}))

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}))

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}))

export const workspacesRelations = relations(workspaces, ({ many, one }) => ({
  members: many(workspaceMembers),
  businessSettings: one(businessSettings),
}))

export const workspaceMembersRelations = relations(
  workspaceMembers,
  ({ one }) => ({
    workspace: one(workspaces, {
      fields: [workspaceMembers.workspaceId],
      references: [workspaces.id],
    }),
    user: one(users, {
      fields: [workspaceMembers.userId],
      references: [users.id],
    }),
  }),
)

export const businessSettingsRelations = relations(
  businessSettings,
  ({ one }) => ({
    workspace: one(workspaces, {
      fields: [businessSettings.workspaceId],
      references: [workspaces.id],
    }),
  }),
)
