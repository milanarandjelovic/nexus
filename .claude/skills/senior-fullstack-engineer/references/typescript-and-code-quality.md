# TypeScript and code quality

## Compiler settings (Verified: `tooling/typescript-config/base.json`)

`strict: true`, **`noUncheckedIndexedAccess: true`**, `isolatedModules: true`, `moduleDetection: force`, target ES2022, `skipLibCheck`. `nextjs.json` switches to `module: ESNext` / `moduleResolution: Bundler`, `jsx: preserve`, `noEmit`. Libraries use `module: ESNext` / `Bundler` in their own tsconfig. `@nexus/ui` uses `react-library.json` (`jsx: react-jsx`).

The repo uses **TypeScript 7.0.2** (root and packages). Check new syntax or compiler flags against that version.

Consequences:

- `arr[0]` is `T | undefined`, so handle it. Do not silence it with `!`.
- Use `import type` / `type` modifiers for type-only imports (`isolatedModules`). Existing code does this (`import { type JSX } from 'react'`, `import type { Metadata } from 'next'`).

## Rules

- **No `any`, no `as` casts to dodge types, no non-null `!` on external data.** `(row as any).items` and `process.env.X!` are the patterns to avoid. Narrow with Zod or type guards.
- **Infer, don't duplicate.** Wire types come from `z.infer<typeof schema>` (verified pattern: `ServerEnv = z.infer<typeof serverEnvSchema>` in `packages/schemas/src/env.ts`). DB types come from Drizzle `$inferSelect` / `$inferInsert`. Hand-written interfaces are only for things neither covers.
- **Shared helper types** (Verified, `@nexus/types`): `Brand<T, B>` for ids that must not mix (e.g. `Brand<string, 'ClientId'>`), `Nullable<T>`, `Optional<T>`, `ApiResponse<T>`, `PaginationParams`. Reuse them, don't redeclare.
- **Constants:** `as const` objects (Verified: `APPLICATION_FEATURES_TOGGLE`, `SUPPORTED_LOCALES`). Derive unions with `(typeof X)[keyof typeof X]` (e.g. `HttpStatusCode`). Prefer these over TS `enum`.
- **Validation lives in `@nexus/schemas`**, not inline in components or actions (ADR-004). Reusable primitives sit in `packages/schemas/src/helpers.ts` (verified: `nonEmptyString`).
- **Zod version:** `@nexus/schemas` pins `zod 4.6.7`. Use v4 idioms: top-level formats (`z.email()`, `z.url()`, `z.uuid()`, piped after `.trim()` when needed) and `error` instead of `message`.

## Where code goes

| Code                          | Package                                                          | File naming                                         |
| ----------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| Shared types                  | `@nexus/types` `src/<topic>.ts`, re-exported from `src/index.ts` | kebab/lowercase topic files (`api.ts`, `common.ts`) |
| Constants                     | `@nexus/constants` `src/<topic>.ts` + `index.ts` barrel          | `cookies.ts`, `locale.ts`, `features.ts`            |
| Zod schemas, env, money maths | `@nexus/schemas` `src/<domain>.ts` + barrel                      | `env.ts`, `helpers.ts`                              |
| DB schema / queries           | `@nexus/db` `src/schema/<kebab>.ts`, `src/queries/<domain>.ts`   | `time-entries.ts`, `workspace-members.ts`           |
| UI primitives                 | `@nexus/ui` `src/<kebab>.tsx` (export map `./*`)                 | `button.tsx`                                        |
| App-only helpers              | `apps/web/src/lib/`                                              | kebab-case                                          |
| Components                    | kebab-case files, PascalCase exports                             | `client-table.tsx` → `ClientTable`                  |

Barrels: packages expose `src/index.ts` with `export * from './x'` (verified). Inside `apps/web`, import specific files. Don't create app-level barrels.

## Naming

- Files and dirs: kebab-case. Components: PascalCase named exports (`export const Button`, `export function Card`). Next.js special files use `export default`.
- Constants: `SCREAMING_SNAKE_CASE` (`THEME_COOKIE_NAME`, `DEFAULT_LOCALE`). Cookie names are prefixed `__nexus_`.
- Zod schemas: camelCase + `Schema` (`serverEnvSchema`), with the inferred type in PascalCase (`ServerEnv`).
- DB: snake_case columns in SQL, camelCase in TS (Drizzle mapping). Tables are plural.

## Formatting and imports (Verified: `tooling/prettier-config/index.js`, `apps/web/.prettierrc.mjs`)

Prettier: **no semicolons**, single quotes, trailing commas everywhere, width 80, plus the `@ianvs/prettier-plugin-sort-imports` and `prettier-plugin-tailwindcss` plugins. `apps/web` import order:

```ts
import { ROUTES } from '@/constants/routes' //    then @/ aliases

//    (blank line)
import { Button } from '@nexus/ui/button' // 2. @nexus/*
import Image from 'next/image' // 1. third-party

//    (blank line)
import styles from './page.module.css' // 3. relative
```

Run `bun run format` (root, writes) before finishing. Package `format` scripts run `prettier --check`.

## Lint (Verified: `tooling/eslint-config/*`)

- The parser is `@babel/eslint-parser` with TS/React presets, **not** typescript-eslint, so there are no type-aware lint rules. Type safety comes from `tsc`, so always run `check-types`.
- `eslint-plugin-only-warn` turns every error into a warning. `apps/web` and `@nexus/ui` lint with `--max-warnings 0`, so **any warning fails** there. `constants`/`schemas`/`types` run `eslint src/` without that flag, so warnings pass. Fix warnings anyway.
- `no-unused-vars` and `no-undef` are off (TS handles them). `turbo/no-undeclared-env-vars` warns. Next rules: `core-web-vitals`. React hooks rules are on.
- Some config files don't follow the Prettier style: `tooling/eslint-config/next.js` and `react-internal.js` use double quotes and semicolons, and the `eslint.config.*` files in `apps/web` and `packages/ui` end with semicolons. They came from the template. Don't reformat them as a drive-by.

## Advanced patterns (Recommended)

- **Discriminated unions + exhaustiveness** for every closed set (`billing_model`, invoice `status`, use-case results):
  ```ts
  export function assertNever(x: never): never {
    throw new Error(`Unhandled: ${JSON.stringify(x)}`)
  }
  ```
  Add a new variant and the compiler shows every place to update.
- **Branded ids** (`Brand<string, 'InvoiceId'>` from `@nexus/types`) at module boundaries where mixing ids would be a real bug (e.g. `issue(invoiceId, …)` vs `projectId`). Brand inside the Zod parse (`.transform((s) => s as InvoiceId)`), never by casting arbitrary strings.
- **Derive, don't restate:** `z.infer`, `$inferSelect`/`$inferInsert`, `typeof X[keyof typeof X]`, `Pick`/`Omit` from row types for DTOs, and `satisfies` to check object literals without widening (`const ROUTES = {…} satisfies Record<string, …>`).
- **`unknown` at the edges:** action args, `JSON.parse`, `catch (err)`, provider responses. Narrow with Zod or type guards.
- **Readonly by default** for shared constants and props (`as const`, `Readonly<…>`). Avoid mutable module state outside the DB client singleton.
- **No overloaded booleans:** prefer `variant: 'primary' | 'ghost'` or an options object over `fn(a, true, false)`.
- **Generics only when the type varies for callers.** A generic used once is noise.

## Abstraction discipline

- Search first: `grep -r` across `packages/` and `apps/web/src` for an existing helper, type, or constant before adding one.
- The second use justifies a shared helper. The third justifies a package-level export. Don't create a package for one function.
- Keep functions pure where possible (money, parsing, rate resolution) so they're unit-testable.
- JSDoc: Nexus code has none yet. Add a short doc comment on exported package APIs and non-obvious logic, not on trivial components.

## Sources

`sources.md`: TypeScript Handbook (narrowing, `satisfies`, utility types), Zod docs, Prettier and ESLint docs.
