# Example: tests that prove the hard guarantees

Illustrative `bun test` code for the guarantees Nexus can't afford to get wrong. Check the installed Bun and Drizzle APIs before copying. Helpers like `makeWorkspace` live in `packages/db/src/testing/`.

## 1. Test database helper (integration)

```ts
// packages/db/src/testing/db.ts
import { sql } from 'drizzle-orm'
import { db } from '../client'

export function assertTestDatabase(url = process.env.DATABASE_URL ?? '') {
  const name = new URL(url).pathname.slice(1)
  if (!name.endsWith('_test'))
    throw new Error(`Refusing to run tests against "${name}"`)
}

export async function truncateAll() {
  // Keep the list explicit and ordered; never truncate in a non-test DB (guard above).
  await db.execute(sql`TRUNCATE invoice_items, invoices, document_sequences, time_entries,
    projects, clients, business_settings, workspace_members, workspaces, users RESTART IDENTITY CASCADE`)
}
```

```ts
// packages/db/src/testing/factories.ts
export async function makeWorkspace(): Promise<WorkspaceContext> {
  /* insert user, workspace, owner membership, business_settings; return ctx */
}
export async function makeClient(
  ctx: WorkspaceContext,
  overrides: Partial<NewClient> = {},
) {
  return scoped(ctx).clients.create({
    name: 'Acme',
    billingCurrency: 'EUR',
    ...overrides,
  })
}
```

## 2. Tenancy isolation (ADR-022)

```ts
// packages/db/src/queries/clients.int.test.ts
import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'

beforeAll(() => assertTestDatabase())
beforeEach(() => truncateAll())

describe('clients tenancy', () => {
  it('does not return another workspace’s client', async () => {
    const a = await makeWorkspace()
    const b = await makeWorkspace()
    const bClient = await makeClient(b)

    const result = await scoped(a).clients.get(bClient.id)

    expect(result).toBeUndefined()
  })

  it('cannot update another workspace’s client', async () => {
    const a = await makeWorkspace()
    const b = await makeWorkspace()
    const bClient = await makeClient(b)

    const result = await scoped(a).clients.update(bClient.id, 1, {
      name: 'Hacked',
    })

    expect(result).not.toBe('ok')
    expect((await scoped(b).clients.get(bClient.id))?.name).toBe('Acme')
  })

  it('rejects a project whose client belongs to another workspace (composite FK)', async () => {
    const a = await makeWorkspace()
    const b = await makeWorkspace()
    const bClient = await makeClient(b)

    const result = await scoped(a).projects.create({
      clientId: bClient.id,
      name: 'X',
      billingModel: 'hourly',
      hourlyRate: '80.00',
    })

    expect(result.kind).toBe('not_found') // 23503 mapped at the @nexus/db boundary
  })
})
```

Write the same three tests (read, write, parent reference) for **every** new domain query module.

## 3. Concurrency: gap-free numbers and double-issue

```ts
it('issues concurrently without duplicates or gaps', async () => {
  const ctx = await makeWorkspace()
  const drafts = await Promise.all(
    Array.from({ length: 10 }, () => makeDraftInvoice(ctx)),
  )

  const results = await Promise.all(
    drafts.map((d) => scoped(ctx).invoices.issue(d.id, d.version)),
  )

  const numbers = results.map((r) => (r.kind === 'ok' ? r.number : null))
  expect(numbers.every(Boolean)).toBe(true)
  expect([...numbers].sort()).toEqual([
    '2026-0001',
    '2026-0002',
    /* … */ '2026-0010',
  ])
})

it('issuing the same invoice twice consumes one number', async () => {
  const ctx = await makeWorkspace()
  const d = await makeDraftInvoice(ctx)

  const [r1, r2] = await Promise.all([
    scoped(ctx).invoices.issue(d.id, d.version),
    scoped(ctx).invoices.issue(d.id, d.version),
  ])

  expect([r1.kind, r2.kind].sort()).toEqual(['already_issued', 'ok'].sort())
  // the next issue must get number 2 — no gap
})
```

The pool needs `max > 1`, otherwise the calls serialise and the test proves nothing. Pin the clock (below) so the `{YYYY}` part is deterministic.

## 4. Money module (unit, table-driven, ADR-016)

```ts
// packages/schemas/src/money.test.ts
import { describe, expect, it } from 'bun:test'
import { lineTotals } from './money'

describe('lineTotals', () => {
  const cases = [
    { qty: '1.00', unit: '0.10', rate: '19', net: '0.10', tax: '0.02' }, // 0.019 → 0.02 (half-up)
    { qty: '3.00', unit: '33.33', rate: '20', net: '99.99', tax: '20.00' }, // 19.998 → 20.00
    { qty: '0.50', unit: '0.05', rate: '0', net: '0.03', tax: '0.00' }, // 0.025 → 0.03
  ]
  for (const c of cases) {
    it(`qty ${c.qty} × ${c.unit} @ ${c.rate}%`, () => {
      expect(lineTotals(c.qty, c.unit, c.rate)).toEqual({
        net: c.net,
        tax: c.tax,
      })
    })
  }

  it('never uses floats (0.1 + 0.2 case)', () => {
    expect(lineTotals('1.00', '0.30', '0').net).toBe('0.30')
  })
})
```

## 5. Clock and timezone

```ts
import { afterEach, expect, it, setSystemTime } from 'bun:test'

afterEach(() => setSystemTime()) // reset to real time

it('groups a 23:30 UTC entry into the next day in Berlin', () => {
  setSystemTime(new Date('2026-03-28T23:30:00Z'))
  expect(workspaceDay(new Date(), 'Europe/Berlin')).toBe('2026-03-29')
})

it('handles the DST switch week (Europe/Berlin, 2026-03-29)', () => {
  expect(weekRange('2026-03-29', 'Europe/Berlin', 'monday')).toEqual({
    start: '2026-03-23',
    end: '2026-03-29',
  })
})
```

## 6. E2E with accessibility (Playwright, axe Proposed)

```ts
// apps/web/e2e/clients.spec.ts
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('owner creates a client from the empty state', async ({ page }) => {
  await page.goto('/clients')
  await expect(page.getByRole('heading', { name: 'Clients' })).toBeVisible()
  await page.getByRole('button', { name: 'Add client' }).click()
  await page.getByLabel('Name').fill('Acme GmbH')
  await page.getByLabel('Billing currency').fill('EUR')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('row', { name: /Acme GmbH/ })).toBeVisible()

  const a11y = await new AxeBuilder({ page }).analyze()
  expect(
    a11y.violations.filter((v) =>
      ['serious', 'critical'].includes(v.impact ?? ''),
    ),
  ).toEqual([])
})
```

The session comes from a `storageState` setup project that seeds the owner. Never drive Google OAuth in tests.
