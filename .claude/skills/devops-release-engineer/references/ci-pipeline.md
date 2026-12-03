# CI pipeline

**Decided** (ADR-024, M0.1-H4): lint, check-types, build, migrate on an empty database, tests. **Proposed:** GitHub Actions as the provider. The repo uses `gh` and GitHub conventions, but there is no `.github/` yet, so confirm before creating it.

## Pipeline shape

```text
pull_request / push to main
  └─ quality (one job, fast feedback)
       install (frozen lockfile) → lint → check-types → build → db:migrate on empty Postgres → test
  └─ e2e (after quality; once Playwright exists)
       build → start app → seed owner → playwright test (+ axe)
```

Start with **one job**. Split into parallel jobs only when it gets slow. Turbo already parallelises tasks within the job.

## Example workflow (Proposed: verify action versions and the Turbo docs before use)

```yaml
# .github/workflows/ci.yml
name: ci
on:
  pull_request:
  push:
    branches: [main]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  quality:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres # throwaway CI database, not a real secret
          POSTGRES_DB: nexus_test
        ports: ['5432:5432']
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 5s --health-timeout 5s --health-retries 10
    env:
      DATABASE_URL: postgres://postgres:postgres@localhost:5432/nexus_test
      NODE_ENV: test
    steps:
      - uses: actions/checkout@v4 # pin to the current major (or a commit SHA)
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version-file: package.json # reads packageManager; check the action supports it, else pin 1.3.8
      - uses: actions/setup-node@v4
        with:
          node-version: 24 # engines: node >= 24 (next build runs on Node)
      - uses: actions/cache@v4
        with:
          path: |
            .turbo
            apps/web/.next/cache
          key: ${{ runner.os }}-turbo-${{ hashFiles('bun.lock') }}-${{ github.sha }}
          restore-keys: ${{ runner.os }}-turbo-${{ hashFiles('bun.lock') }}-
      - run: bun install --frozen-lockfile
      - run: bun x turbo run lint check-types build
      - run: bun run --filter=@nexus/db db:migrate # once @nexus/db exists; proves migrations apply on an empty DB
      - run: bun x turbo run test # once a test task exists
      - run: bun audit # dependency advisories; decide fail-vs-report threshold
```

Notes:

- **Env for build:** if `@nexus/schemas` validates env at build time, CI needs **dummy, non-secret** values for required vars (e.g. `APP_URL=http://localhost:3000`). Never use real secrets in CI unless a deploy job needs them, and then only via `secrets.*` on protected branches.
- **Turbo cache:** keep `.turbo` local (as above), or use Turbo remote caching (a token in `secrets`). Read the bundled Turbo docs on CI before changing it. Declare build-affecting env in `turbo.json` so cache keys are correct.
- **Next cache:** persisting `apps/web/.next/cache` avoids the "No Cache Detected" warning (bundled `02-guides/ci-build-caching.md`).
- **Least privilege:** `permissions: contents: read` by default. Grant more per job only when needed.
- **Pin actions** to a major version at minimum. Pin to a commit SHA for third-party actions if supply-chain risk matters.

## Quality gates (must be green to merge)

| Gate               | Command / rule                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| Lint               | `turbo run lint`. `apps/web` and `@nexus/ui` fail on any warning (`--max-warnings 0`)                      |
| Types              | `turbo run check-types`                                                                                    |
| Build              | `turbo run build`                                                                                          |
| Migrations         | `db:migrate` on an empty DB succeeds                                                                       |
| Tests              | `turbo run test`. Coverage thresholds on critical modules (hub `testing-strategy.md`)                      |
| Format             | `prettier --check` (the root `format` script writes; add a check script or run `bun x prettier --check .`) |
| Dependencies       | `bun audit`: fail on high/critical once the baseline is clean                                              |
| E2E (when present) | Playwright critical flows + axe                                                                            |

**Branch protection (owner action):** require the `ci` checks on `main`, require PRs, and block force-pushes.

## Dependency updates (Recommended)

Dependabot (built into GitHub) or Renovate, weekly, grouping minor and patch updates, with CI as the gate. Review majors for Next, React, Drizzle, Auth.js and Zod by hand against their migration guides.

## E2E job (later, M0.1-H6)

Build once, run `next start` (not dev), migrate and seed a test owner, run Playwright with `storageState`, and upload the Playwright report and traces as artifacts on failure only.

## Verify before claiming CI works

- Run every `run:` step locally in order against a local `postgres:16` (with a `_test` database).
- Lint the workflow (`actionlint`, if installed).
- A green run on GitHub requires a push. Only push when the user asks, then report the run URL and result.
