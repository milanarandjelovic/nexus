# Testing strategy

## Verified state (2026-12-03)

There are **no tests, no test config, no `test` scripts, no `test` turbo task and no CI.** Today the only automated checks are `lint`, `check-types` and `build`. Never claim tests ran. Re-check with `grep -rn '"test"' --include=package.json apps packages`.

## Toolchain

| Layer                         | Tool                                                                            | Status                                |
| ----------------------------- | ------------------------------------------------------------------------------- | ------------------------------------- |
| Unit                          | **`bun test`** (built into Bun, no dependency)                                  | **Decided** (ADR-024)                 |
| Integration (DB)              | `bun test` against **real PostgreSQL** (CI service container or Testcontainers) | **Decided**                           |
| E2E                           | **Playwright**                                                                  | **Decided**                           |
| Component (client components) | `bun test` + `@happy-dom/global-registrator` + `@testing-library/react`         | **Proposed**: new dev deps, ask first |
| Accessibility                 | `@axe-core/playwright` inside e2e                                               | **Proposed**                          |

**Don't introduce Vitest or Jest.** Async Server Components can't be unit-rendered meaningfully, so cover them through integration (data) and Playwright (rendering).

## The Nexus test pyramid

1. **Many unit tests** for pure logic: money, tax, FX, rounding, durations, numbering format, rate resolution, timezone day boundaries, Zod schemas.
2. **Integration tests** for every `@nexus/db` use case: tenancy, transactions, constraints, concurrency.
3. **Few e2e tests:** the critical flows 1, 4, 5, 8 and 10 in `docs/product/IA_AND_SCREENS.md` plus login, with an axe check on each page visited.

## What must be tested (priority order)

1. **Tenancy (ADR-022):** two workspaces. Every query: reads, updates and deletes from ctx A on B's ids return not-found or 0 rows, and inserts referencing B's parent fail on the composite FK.
2. **Money (ADR-016):** table-driven half-up per-line tax, total = sum of rounded lines, `base_total`, negative credit-note totals, no float drift.
3. **Invoice integrity (ADR-015):** gap-free numbers under **concurrent** issue, immutability (query **and** trigger), snapshots unchanged after a settings edit.
4. **Timer (ADR-009):** start stops the running timer atomically, and the partial unique index rejects a second open entry.
5. **Optimistic concurrency (ADR-023):** a stale version → conflict, no write.
6. **Auth (M0.2):** non-owner rejected, no auto-created user, unauthenticated → redirect or 401, lockout after N failures.
7. **Validation:** each schema accepts the valid shape and rejects each boundary (empty, whitespace, too long, wrong type, out of range).
8. **Regression:** every bug fix ships with a test that fails before the fix.

## Recipes

### Integration database

- One disposable database per test run: migrate on an empty DB (this also tests the migrations), then **truncate between test files** (`TRUNCATE … RESTART IDENTITY CASCADE`) or wrap each test in a transaction that rolls back. Rollback doesn't work for code that opens its own transactions or needs concurrency, so use truncate there.
- `DATABASE_URL` for tests points at a throwaway DB. Guard against accidents: the test helper refuses to run unless the database name ends in `_test`.
- Factories live in `packages/db/src/testing/` and always take a ctx: `makeWorkspace()`, `makeClient(ctx, overrides)`. A fixture can't exist without a workspace.

### Concurrency (gap-free numbering)

```ts
it('assigns unique, gap-free numbers under concurrent issue', async () => {
  const ctx = await makeWorkspace()
  const drafts = await Promise.all(range(10).map(() => makeDraftInvoice(ctx)))
  const results = await Promise.all(
    drafts.map((d) => scoped(ctx).invoices.issue(d.id, d.version)),
  )
  const numbers = results.map((r) => r.kind === 'ok' && r.number).sort()
  expect(new Set(numbers).size).toBe(10)
  expect(numbers).toEqual(expectedSequence(10)) // e.g. 2026-0001 … 2026-0010
})
```

The postgres.js pool must allow more than one connection, or the test serialises and proves nothing.

### Time and timezones

- Inject `now` into domain functions. In `bun test`, use `setSystemTime()` from `bun:test` for code that reads the clock, and reset it after each test.
- Test day and week boundaries in at least two IANA zones (e.g. `Europe/Berlin` and `America/Los_Angeles`) and across a DST change.

### Mocking

Mock only at external boundaries: email, storage, Google APIs, the PDF renderer and the clock. Pass them in as parameters or small interfaces (`architecture-principles.md`). **Never mock the database** for tenancy, transaction or constraint tests.

### Server Actions

Test the use case (integration) and the pure mapping (unit) separately. The action itself stays a thin adapter, and Playwright covers it end to end.

### E2E (Playwright)

- Config: `forbidOnly` in CI, `retries: 2` in CI, `trace: 'on-first-retry'`, and `webServer` running the **built** app (`next start`) in CI and `bun run dev` locally.
- Auth: seed the owner and create a session via `storageState` in a setup project. Don't drive Google OAuth.
- Selectors: `getByRole` / `getByLabel`. That also checks accessibility semantics.
- Each test seeds its own data through a helper and doesn't depend on other tests.
- Accessibility: run axe on each visited page and fail on serious or critical violations (ADR-014 baseline).

### Contract checks

There are no external API consumers, so no Pact-style contract tests. Instead, unit-test that route handlers and actions return the `ApiResponse<T>` envelope with the documented status and code for each outcome.

### Performance checks

For list, report and dashboard queries, an integration test (or script) seeds realistic volumes and asserts the `EXPLAIN` plan uses the intended index. Run it on demand, not on every commit (`performance-and-scalability.md`).

## Quality gates (Recommended, wire them in CI via `devops-release-engineer`)

- All tests green. Lint has zero warnings in `apps/web` and `@nexus/ui`. Type-check is clean.
- Coverage is gated **per critical module**, not globally: money, tax, numbering, rate resolution and tenancy queries ≥ 90% lines. Use `bun test --coverage`, with thresholds in `bunfig.toml` (check the installed Bun docs for the exact keys).
- Migrations apply on an empty DB.

## Conventions

- Colocate unit tests (`money.test.ts` next to `money.ts`). Integration tests go in `packages/db/src/**/*.int.test.ts`, or a `test/` folder per package. E2E goes in `apps/web/e2e/`. Be consistent within each package.
- `describe(<unit>)` → `it('<behaviour in plain words>')`, with arrange/act/assert separated by blank lines.
- Deterministic tests only: no real network, no wall-clock sleeps, fixed seeds.

## Wiring (M0.1-H1)

1. Add `"test": "bun test"` to each package that has tests.
2. Add a `test` task to `turbo.json` (read the installed Turbo docs first). Declare `DATABASE_URL` in its `env`.
3. Run `bun x turbo run test --filter=<pkg>` and report the real output.

Worked examples: `examples/testing-implementation.md`.

## Sources

`sources.md`: Bun test runner docs (`bun:test`, coverage, DOM testing), Playwright docs (auth, best practices), axe-core, Testing Library.
