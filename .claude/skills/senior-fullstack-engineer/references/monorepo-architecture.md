# Monorepo architecture

## Verified layout

| Path                        | Package                    | Built?                     | Entry / exports                                     | Notes                                                    |
| --------------------------- | -------------------------- | -------------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `apps/web`                  | `@nexus/web`               | `next build`               | Next.js App Router in `src/app/`                    | Depends only on `@nexus/ui` today                        |
| `packages/constants`        | `@nexus/constants`         | `tsup` → `dist/` (esm+cjs) | `types: ./src/index.ts`, `import: ./dist/index.mjs` | `sideEffects: false`                                     |
| `packages/schemas`          | `@nexus/schemas`           | `tsup` → `dist/`           | same pattern; `zod` external                        | `zod ^3.25.0`                                            |
| `packages/types`            | `@nexus/types`             | **not built**              | `types`/`default` → `./src/index.ts`                | Type-only, source-consumed                               |
| `packages/ui`               | `@nexus/ui`                | **not built**              | `"./*": "./src/*.tsx"` → `@nexus/ui/button`         | Starter stubs only                                       |
| `tooling/eslint-config`     | `@nexus/eslint-config`     | —                          | `./base`, `./next-js`, `./react-internal`           |                                                          |
| `tooling/prettier-config`   | `@nexus/prettier-config`   | —                          | `.`                                                 | sort-imports + tailwind plugins                          |
| `tooling/tailwind-config`   | `@nexus/tailwind-config`   | —                          | `./style.css`                                       | Tailwind v4 CSS-first theme; **not consumed by web yet** |
| `tooling/typescript-config` | `@nexus/typescript-config` | —                          | `base.json`, `nextjs.json`, `react-library.json`    |                                                          |

Root `package.json`: `packageManager: bun@1.3.8`, `engines.node >=24`, `typescript 7.0.2`, `turbo ^2.11.13`, `prettier 3.9.6`. Internal deps use `workspace:*`.

**Stale artifact (verified):** `apps/web/node_modules/@repo/*` remains from the create-turbo template. Nothing imports `@repo/*`. Do not use it.

## Planned packages (Decided, not yet created)

| Package                         | Purpose                                                                                                                                 | Source                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `packages/db` → `@nexus/db`     | **Directory exists, empty.** PostgreSQL + Drizzle ORM + postgres.js + Drizzle Kit; layout and scaffold in `database-and-data-models.md` | ADR-002, ADR-005, `docs/architecture/DATABASE_SCHEMA.md` |
| `packages/jobs` → `@nexus/jobs` | Job handlers + worker (pg-boss proposed)                                                                                                | ADR-018 (**Proposed**)                                   |
| possibly `@nexus/documents`     | PDF templates                                                                                                                           | ADR-020 (**Proposed**)                                   |

When creating a package, copy the shape of an existing one. Use `packages/schemas` for a built library and `packages/types` for a source-only one. That means `package.json` scripts (`build`, `dev`, `lint`, `check-types`, `clean`, `format`), `tsconfig.json` extending `@nexus/typescript-config/base.json` with `module: ESNext` / `moduleResolution: Bundler`, `eslint.config.mjs` using `@nexus/eslint-config/base`, `.prettierrc.mjs` spreading `@nexus/prettier-config`, and `.prettierignore`.

## Dependency boundaries

**Decided** (`docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/development/WORKFLOW.md`):

```text
@nexus/types, @nexus/constants  →  @nexus/schemas  →  @nexus/db  →  @nexus/web
                                                     (@nexus/jobs → @nexus/db)
```

- `@nexus/db` must not depend on apps.
- Shared packages must not import from `apps/*` or use the `@/` alias.
- `@nexus/ui` is presentation only: no data access, no server-only code.
- Server-only packages (`@nexus/db`, future jobs/storage) must never reach a client bundle. **Recommended:** add `import 'server-only'` at their app-facing entry points once they exist.

## Turborepo tasks (verified `turbo.json`)

| Task          | Config                                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| `build`       | `dependsOn: ["^build"]`, inputs `$TURBO_DEFAULT$` + `.env*`, outputs `.next/**` (minus cache/dev) and `dist/**` |
| `lint`        | `dependsOn: ["^lint"]`                                                                                          |
| `check-types` | `dependsOn: ["^check-types"]`                                                                                   |
| `dev`         | `cache: false`, `persistent: true`                                                                              |
| `clean`       | `cache: false`                                                                                                  |

There is **no `test` task, no `globalEnv`, and no per-task `env` yet**. When adding them (M0.1-H1, env vars):

- Add a `test` task, e.g. `dependsOn: ["^build"]` with explicit `inputs`.
- Declare env vars that affect build output under the task's `env` (or `globalEnv`). Otherwise Turbo's cache can serve a stale build, and `turbo/no-undeclared-env-vars` (set to warn in `tooling/eslint-config/base.js`) will flag them.
- Before changing `turbo.json`, read the docs bundled with the installed Turbo, as AGENTS.md requires. Resolve the path with `node -p "require.resolve('turbo/package.json')"` from the root (currently `node_modules/.bun/turbo@2.11.13/node_modules/turbo/docs/`).

## Commands (verified scripts)

```sh
bun install
bun x turbo run dev                                   # everything persistent
bun x turbo run dev --filter=@nexus/web               # web only (port 3000)
bun x turbo run lint check-types build --filter=@nexus/web
bun run format                                        # prettier --write **/*.{ts,tsx,md}
bun run clean
```

Baseline on 2026-12-03: `bun x turbo run lint check-types build --filter=@nexus/web` → **5/5 tasks successful**.

`@nexus/web` `check-types` runs `next typegen && tsc --noEmit`, so route types are generated before type-checking.

## Built-package gotcha

`@nexus/constants` and `@nexus/schemas` point `types` at `src` but runtime `import` at `dist/index.mjs`. Type-checks pass without a build, but **runtime (Next dev/build) needs `dist/`**. Turbo's `^build` covers `build`. For `dev`, the packages' own `dev` task (`tsup --watch`) must run, which `bun x turbo run dev` does. If an app import fails at runtime with "module not found" for these packages, build them first.

`apps/web` does **not** yet depend on `@nexus/constants`, `@nexus/types` or `@nexus/schemas`. Add the `workspace:*` dependency when first importing them, then run `bun install`. Never import a workspace package that is not declared in the consumer's `package.json`.

## Environment

- **Verified:** `.env`, `.env.local`, `.env.*.local` are gitignored. There is no `.env.example` yet. `packages/schemas/src/env.ts` defines `serverEnvSchema` (`NODE_ENV`, `APP_URL`), but nothing parses it yet.
- **Decided** (`docs/development/LOCAL_SETUP.md`): env lives in `apps/web/.env.local`. Variables: `DATABASE_URL`, `AUTH_SECRET`, `OWNER_EMAIL`, `APP_URL`, `GOOGLE_CLIENT_ID`/`SECRET`, `EMAIL_FROM` + transport, `STORAGE_*`, `SENTRY_DSN`.
- **Recommended:** parse env once at server start (e.g. `apps/web/src/env.ts` calling `serverEnvSchema.parse(process.env)`) and import the typed object. Do not scatter `process.env.X!`. Keep client-exposed vars to `NEXT_PUBLIC_*` with a separate client schema. Add a `.env.example` listing **names only**.

## Dependency management

- Add deps only to the package that uses them (`bun add <pkg> --cwd packages/x` or edit `package.json` + `bun install`). Do not install dependencies without the user's go-ahead.
- Version style is mixed today: exact pins for core (`next`, `react`, `eslint`, `typescript`) and carets for others. Match the neighbouring entries.
- Do not add a library that duplicates one already chosen: Zod for validation; Drizzle ORM on PostgreSQL for data access; `bun test` and Playwright for tests (ADR-024).
- **Recommended:** husky + lint-staged + commitlint (Conventional Commits, types in `development-workflow.md`). Nexus has none of these yet. CI (M0.1-H4), Docker, environments and release live in the **`devops-release-engineer`** skill.

## Sources

`sources.md`: Turborepo docs (bundled in `node_modules/.bun/turbo@*/node_modules/turbo/docs/`), Bun workspaces docs, TypeScript project configuration.
