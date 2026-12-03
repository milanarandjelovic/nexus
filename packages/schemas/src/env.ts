import { z } from 'zod'
import { nonEmptyString } from './helpers'

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  APP_URL: nonEmptyString.url(),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>
