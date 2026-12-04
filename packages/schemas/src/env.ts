import { z } from 'zod'
import { nonEmptyString } from './helpers'

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  APP_URL: nonEmptyString.url(),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

/** Env for `@nexus/db`. Kept separate so DB scripts don't need app-only vars. */
export const databaseEnvSchema = z.object({
  DATABASE_URL: nonEmptyString
    .url()
    .refine((value) => /^postgres(ql)?:\/\//.test(value), {
      message: 'must be a postgres:// or postgresql:// URL',
    }),
})

export type DatabaseEnv = z.infer<typeof databaseEnvSchema>
