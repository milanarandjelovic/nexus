import { sql } from 'drizzle-orm'

import { getDb } from '../client'

/**
 * Readiness probe: `SELECT 1` with a timeout, so a hung database reports
 * "not ready" instead of hanging the health check.
 *
 * Unscoped on purpose: it reads no workspace data. Returns `false` on any
 * failure and never exposes the error (health responses carry no details).
 */
export async function pingDatabase(timeoutMs = 2000): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs)
  })
  // Inside the promise chain, so a missing/invalid DATABASE_URL also reads as not ready.
  const ping = Promise.resolve()
    .then(() => getDb().execute(sql`select 1`))
    .then(
      () => true,
      () => false,
    )
  try {
    return await Promise.race([ping, timeout])
  } finally {
    clearTimeout(timer)
  }
}
