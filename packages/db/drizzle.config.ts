import { defineConfig } from 'drizzle-kit'

/**
 * Drizzle Kit config.
 *
 * - `casing: 'snake_case'` maps camelCase TS keys to snake_case SQL columns.
 *   The runtime `drizzle()` client must use the same casing.
 * - `strict` + `verbose`: print SQL and ask before applying anything that
 *   talks to a database. There is deliberately no `db:push` script.
 * - `DATABASE_URL` is only needed by commands that connect (`migrate`,
 *   `studio`, `check` does not). `generate` works offline.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle/migrations',
  casing: 'snake_case',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
  strict: true,
  verbose: true,
})
