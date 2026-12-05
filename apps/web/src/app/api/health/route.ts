import { pingDatabase } from '@nexus/db'
import { logger } from '@/lib/logger'

/**
 * Health check, unauthenticated.
 *
 * - `GET /api/health` - liveness: the process is up. Checks no dependencies.
 * - `GET /api/health?ready=1` - readiness: also pings the database (2 s timeout).
 *   Returns 503 when the database is unreachable.
 *
 * The body is `{ status }` only - never env values, versions or error details.
 */
export async function GET(request: Request) {
  const ready = new URL(request.url).searchParams.has('ready')
  const healthy = ready ? await pingDatabase(2000) : true

  if (!healthy) {
    logger.warn('readiness check failed: database unreachable', {
      route: 'GET /api/health',
      code: 'DB_UNREACHABLE',
    })
  }

  return Response.json(
    { status: healthy ? 'ok' : 'degraded' },
    {
      status: healthy ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  )
}
