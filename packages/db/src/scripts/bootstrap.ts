/**
 * `db:bootstrap` - provisions the V1 owner, workspace, membership and
 * business settings for `OWNER_EMAIL`. Run after `db:migrate`. Safe to re-run.
 *
 *   bun run db:bootstrap [--workspace-name "Studio"] [--timezone Europe/Berlin]
 *
 * Reads `DATABASE_URL` and `OWNER_EMAIL` from the environment
 * (`packages/db/.env`).
 */
import { parseArgs } from 'node:util'

import { ownerEnvSchema } from '@nexus/schemas'

import { getDb } from '../client'
import { bootstrapOwner } from '../queries/bootstrap'

function fail(message: string): never {
  console.error(`✗ db:bootstrap: ${message}`)
  process.exit(1)
}

function isValidTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

function parseFlags() {
  try {
    return parseArgs({
      options: {
        'workspace-name': { type: 'string', default: 'My workspace' },
        timezone: { type: 'string', default: 'UTC' },
      },
      strict: true,
    }).values
  } catch (error) {
    return fail(
      `${(error as Error).message}. Usage: db:bootstrap [--workspace-name <name>] [--timezone <IANA zone>]`,
    )
  }
}

const values = parseFlags()

const env = ownerEnvSchema.safeParse(process.env)
if (!env.success) {
  fail(
    'OWNER_EMAIL is missing or not a valid email (set it in packages/db/.env)',
  )
}

const workspaceName = values['workspace-name'].trim()
if (!workspaceName) fail('--workspace-name must not be empty')

const timezone = values.timezone.trim()
if (!isValidTimezone(timezone)) {
  fail(`--timezone "${timezone}" is not an IANA time zone (e.g. Europe/Berlin)`)
}

try {
  const result = await bootstrapOwner({
    ownerEmail: env.data.OWNER_EMAIL,
    workspaceName,
    timezone,
  })

  switch (result.kind) {
    case 'created':
      console.log(
        `✓ Created owner ${env.data.OWNER_EMAIL} and workspace "${workspaceName}" (${timezone})`,
      )
      break
    case 'already_bootstrapped':
      console.log(
        `✓ Already bootstrapped for ${env.data.OWNER_EMAIL}; nothing to do`,
      )
      break
    case 'repaired':
      console.log(
        `✓ Owner existed; added missing business settings (${timezone})`,
      )
      break
    case 'refused':
      fail(`refused (${result.reason}): ${result.detail}`)
  }
} finally {
  await getDb().$client.end({ timeout: 5 })
}
