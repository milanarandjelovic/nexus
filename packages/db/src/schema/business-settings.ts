import { sql } from 'drizzle-orm'
import { check, pgTable, smallint, text, uuid } from 'drizzle-orm/pg-core'

import { timestamps } from './_columns'
import { workspaces } from './workspaces'

/**
 * Per-workspace business settings, 1:1 with `workspaces` (the workspace id is
 * the primary key).
 *
 * - `timezone`: IANA name (e.g. `Europe/Berlin`). Days, weeks and periods are
 *   computed in this zone. Validated as IANA in the app layer.
 * - `weekStartsOn`: ISO weekday, 1 = Monday … 7 = Sunday.
 * - `invoiceNumberFormat`: template for issued invoice numbers, e.g.
 *   `{YYYY}-{SEQ:4}` → `2026-0001`.
 */
export const businessSettings = pgTable(
  'business_settings',
  {
    workspaceId: uuid()
      .primaryKey()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    timezone: text().notNull().default('UTC'),
    weekStartsOn: smallint().notNull().default(1),
    invoiceNumberFormat: text().notNull().default('{YYYY}-{SEQ:4}'),
    ...timestamps(),
  },
  (t) => [
    check(
      'business_settings_week_starts_on_ck',
      sql`${t.weekStartsOn} BETWEEN 1 AND 7`,
    ),
    check(
      'business_settings_timezone_not_blank_ck',
      sql`btrim(${t.timezone}) <> ''`,
    ),
    check(
      'business_settings_invoice_number_format_ck',
      sql`${t.invoiceNumberFormat} LIKE '%{SEQ%'`,
    ),
  ],
)

export type BusinessSettings = typeof businessSettings.$inferSelect
export type NewBusinessSettings = typeof businessSettings.$inferInsert
