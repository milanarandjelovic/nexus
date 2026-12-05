import { eq } from 'drizzle-orm'

import { workspaces } from '../schema'
import type { DbOrTx } from './types'
import type { WorkspaceContext } from './workspace-context'

/** Queries on the context's own workspace and its business settings. */
export const workspaceQueries = (ctx: WorkspaceContext, conn: DbOrTx) => ({
  /** The active workspace with its settings, or `null` if it no longer exists. */
  async get() {
    const workspace = await conn.query.workspaces.findFirst({
      where: eq(workspaces.id, ctx.workspaceId),
      columns: { id: true, name: true },
      with: {
        businessSettings: {
          columns: {
            timezone: true,
            weekStartsOn: true,
            invoiceNumberFormat: true,
          },
        },
      },
    })

    return workspace ?? null
  },
})
