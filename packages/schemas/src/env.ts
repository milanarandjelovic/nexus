import { z } from 'zod'

import { nonEmptyString } from './helpers'

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  APP_URL: nonEmptyString.pipe(z.url()),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

/** Env for `@nexus/db`. Kept separate so DB scripts don't need app-only vars. */
export const databaseEnvSchema = z.object({
  DATABASE_URL: nonEmptyString.pipe(
    z.url({
      protocol: /^postgres(ql)?$/,
      error: 'must be a postgres:// or postgresql:// URL',
    }),
  ),
})

export type DatabaseEnv = z.infer<typeof databaseEnvSchema>

/**
 * The only account allowed to sign in (V1). Normalized to lowercase, the same
 * way `users.email` is stored, so comparisons are exact.
 */
export const ownerEnvSchema = z.object({
  OWNER_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
})

export type OwnerEnv = z.infer<typeof ownerEnvSchema>
