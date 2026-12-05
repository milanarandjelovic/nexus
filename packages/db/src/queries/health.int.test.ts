import { expect, test } from 'bun:test'

import { pingDatabase } from './health'

test('pingDatabase reports a reachable database', async () => {
  expect(await pingDatabase()).toBe(true)
})
