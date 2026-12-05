import { describe, expect, test } from 'bun:test'

import { databaseEnvSchema, ownerEnvSchema } from './env'

describe('ownerEnvSchema', () => {
  test('normalizes OWNER_EMAIL to trimmed lowercase', () => {
    expect(
      ownerEnvSchema.parse({ OWNER_EMAIL: '  Owner@Example.COM ' }),
    ).toEqual({
      OWNER_EMAIL: 'owner@example.com',
    })
  })

  test.each([undefined, '', '   ', 'not-an-email', 'a@'])(
    'rejects %p',
    (value) => {
      expect(ownerEnvSchema.safeParse({ OWNER_EMAIL: value }).success).toBe(
        false,
      )
    },
  )
})

describe('databaseEnvSchema', () => {
  test('accepts postgres:// and postgresql:// URLs', () => {
    for (const url of [
      'postgres://u:p@localhost:5432/db',
      'postgresql://localhost/db',
    ]) {
      expect(databaseEnvSchema.safeParse({ DATABASE_URL: url }).success).toBe(
        true,
      )
    }
  })

  test.each([undefined, '', 'mysql://u:p@h/db', 'not a url'])(
    'rejects %p',
    (value) => {
      expect(databaseEnvSchema.safeParse({ DATABASE_URL: value }).success).toBe(
        false,
      )
    },
  )
})
