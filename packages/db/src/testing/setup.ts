/**
 * `bun test` preload (see `bunfig.toml`). Points `DATABASE_URL` at the test
 * database before any test imports the client: `_test` is appended to the
 * database name (`…/nexus` → `…/nexus_test`) unless it already ends in `_test`
 * (e.g. CI sets `DATABASE_URL` to the test database directly).
 *
 * The test helpers truncate every table, so tests never run against a
 * database whose name does not end in `_test`.
 */
import { afterAll } from 'bun:test'

const source = process.env.DATABASE_URL

if (!source) {
  throw new Error('[@nexus/db tests] Set DATABASE_URL (packages/db/.env)')
}

const url = new URL(source)
const name = url.pathname.replace(/^\//, '')
if (!name) {
  throw new Error('[@nexus/db tests] DATABASE_URL has no database name')
}
if (!name.endsWith('_test')) url.pathname = `/${name}_test`

process.env.DATABASE_URL = url.toString()

// One pool is shared by every test file in the run; close it once at the end.
afterAll(async () => {
  const { closeTestDatabase } = await import('./db')
  await closeTestDatabase()
})
