import { sql } from 'drizzle-orm'
import { check, pgTable, text, unique } from 'drizzle-orm/pg-core'

import { id, timestamps, timestamptz } from './_columns'

/**
 * One table for both Auth.js (Drizzle adapter user model) and app identity.
 *
 * The adapter needs the TS keys `id`, `name`, `email`, `emailVerified`,
 * `image`; keep them. `passwordHash` is for the Credentials provider and is
 * only set on the bootstrapped owner. Never return it from a query.
 *
 * Emails are stored lowercase (`OWNER_EMAIL` is normalized the same way).
 */
export const users = pgTable(
  'users',
  {
    id: id(),
    name: text(),
    email: text().notNull(),
    emailVerified: timestamptz(),
    image: text(),
    passwordHash: text(),
    ...timestamps(),
  },
  (t) => [
    unique('users_email_uq').on(t.email),
    check('users_email_lowercase_ck', sql`${t.email} = lower(${t.email})`),
  ],
)

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
