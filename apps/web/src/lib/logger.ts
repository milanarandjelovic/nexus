import 'server-only'

/**
 * Structured server logger: one JSON object per line on stdout/stderr, which
 * hosting platforms collect as-is.
 *
 * Never log passwords or hashes, session/OAuth/share-link tokens, `.env`
 * values, request bodies or client personal data. Log ids, not contents.
 */
type Level = 'debug' | 'info' | 'warn' | 'error'

export type LogFields = {
  requestId?: string
  route?: string // e.g. 'GET /api/health', 'action:clients.update'
  workspaceId?: string
  durationMs?: number
  code?: string
  err?: unknown
} & Record<string, unknown>

const serializeError = (err: unknown) =>
  err instanceof Error
    ? {
        name: err.name,
        message: err.message,
        ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
      }
    : { name: 'NonError', message: String(err) }

function write(level: Level, msg: string, fields: LogFields = {}) {
  const { err, ...rest } = fields
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    msg,
    ...rest,
    ...(err !== undefined && { err: serializeError(err) }),
  })
  if (level === 'error' || level === 'warn') console.error(line)
  else console.log(line)
}

export const logger = {
  debug: (msg: string, fields?: LogFields) => write('debug', msg, fields),
  info: (msg: string, fields?: LogFields) => write('info', msg, fields),
  warn: (msg: string, fields?: LogFields) => write('warn', msg, fields),
  error: (msg: string, fields?: LogFields) => write('error', msg, fields),
}
