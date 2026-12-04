import { databaseEnvSchema, type DatabaseEnv } from '@nexus/schemas'

/**
 * Validates the DB env. Throws with the failing keys only - never echoes
 * values, since `DATABASE_URL` contains credentials.
 */
export function parseDatabaseEnv(
  source: Record<string, string | undefined> = process.env,
): DatabaseEnv {
  const result = databaseEnvSchema.safeParse(source)

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ')

    throw new Error(`[@nexus/db] Invalid database environment - ${issues}`)
  }

  return result.data
}
