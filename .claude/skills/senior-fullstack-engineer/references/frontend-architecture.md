# Frontend architecture (`apps/web`)

## Verified state

- Next.js **16.3.8**, React **19.2.8**, App Router under `apps/web/src/app/`. ESM (`"type": "module"`), `next.config.js` is empty.
- `src/app/layout.tsx`: root layout loading Geist Sans/Mono via `next/font/local` from `src/app/fonts/*.woff`. Metadata is still the template default.
- `src/app/page.tsx`: the create-turbo starter page (CSS Modules in `page.module.css`, imports `Button` from `@nexus/ui/button`). It will be replaced.
- `src/app/globals.css`: template CSS variables. **Tailwind is not wired into `apps/web` yet** (no `postcss.config`, no `@nexus/tailwind-config` import).
- Path alias `@/*` → `apps/web/src/*` (`apps/web/tsconfig.json`).
- No providers, no auth, no data fetching, no error/loading files yet.

## Next.js docs for this exact version

Next 16 changed several conventions. Read the docs bundled with the installed version instead of relying on memory:

```sh
cd apps/web && dirname "$(node -p "require.resolve('next/package.json')")"
# → …/node_modules/next ; docs in dist/docs/01-app/…
```

Known differences that matter here (verified in the bundled docs):

- **`proxy.ts` replaces `middleware.ts`** (`dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`). Most examples online still use `middleware.ts`; do not copy that.
- Route `params` / `searchParams` are **Promises**. Await them: `{ params }: { params: Promise<{ id: string }> }`.
- `next typegen` generates route types and runs inside `check-types`.

## Planned route structure (Decided: `docs/product/IA_AND_SCREENS.md`)

```text
src/app/
  (auth)/login/page.tsx                 A1 (no sign-up)
  (auth)/login/check-email/page.tsx     A2 (if magic links survive ADR-025)
  (app)/layout.tsx                      S1 shell: sidebar (workspace block W0 + 11 nav items) + header (user menu S2)
  (app)/dashboard/…  clients/…  pipeline/…  projects/…  time/…
  (app)/proposals/…  contracts/…  invoices/… (?tab=payments)  expenses/…
  (app)/finance/…   (label "Reports")   settings/… (Business, Finance, Account tabs)
  api/auth/[...nextauth]/route.ts       Auth.js handlers
  api/**/route.ts                       only where a server action does not fit
  share/[token]/…                       public share links (ADR-021): noindex, rate-limited
```

Rules from the IA doc: **no workspace switcher**, nav order is fixed (ADR-012), Outreach and Payments are not nav items, and Settings opens the Business tab.

## Organisation (Recommended)

Colocate by route:

```text
src/app/(app)/clients/
  page.tsx                 server component: auth → ctx → scoped(ctx).clients.list()
  loading.tsx              skeleton for the segment
  error.tsx                segment error boundary ('use client')
  [clientId]/page.tsx
  _components/             route-private components (underscore = not a route)
    client-table.tsx
    clients-empty.tsx
    client-form.tsx        'use client'
  actions.ts               'use server' mutations for this route
src/components/            app-wide shared pieces (providers/, shared/)
src/lib/                   app-only helpers (auth.ts, env.ts, api/response.ts)
src/constants/routes.ts    typed route builders (e.g. ROUTES.CLIENTS.DETAIL(id))
```

- Imports from `_components` use the full alias (`@/app/(app)/clients/_components/client-table`).
- Promote a component to `src/components/shared` only when a second route needs it. Promote to `@nexus/ui` only when it is design-system level (see the `ui-design-system` skill → `../../ui-design-system/references/component-library.md`).

## Server vs client components

**Decided:** "No Drizzle in client components". Reads happen in Server Components through query helpers, and mutations go through Server Actions (`docs/architecture/API_ARCHITECTURE.md`).

- Default to **Server Components**. Add `'use client'` only for interactivity: forms, the timer, menus, ⌘K, optimistic UI.
- Keep `'use client'` at the leaves. Pass serialisable DTOs, never Drizzle rows that contain secrets or internal fields.
- Never import `@nexus/db`, `auth()` internals, or env secrets into a client module. **Recommended:** add the small `server-only` package (with approval) and `import 'server-only'` in the **`apps/web`** modules that touch secrets or data (`src/lib/auth.ts`, `src/env.ts`, `src/lib/data/*`). Never put it inside `@nexus/db`, which also runs in tests, scripts and the worker (`database-and-data-models.md`).
- Don't make whole pages client components that fetch `/api/*` with a client query library. Prefer server-rendered reads. See `state-management-and-data-fetching.md`.

## Loading, empty, error, success states (required for every screen)

| State   | Mechanism                                                                                                                                           |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading | `loading.tsx` per segment with `Skeleton`; `useFormStatus`/pending state on buttons (a `LoadingButton` primitive)                                   |
| Empty   | Dedicated `*-empty.tsx`: "No clients yet" + CTA (IA "Empty state")                                                                                  |
| Error   | `error.tsx` per route group (client, reports to error tracking, offers `reset`); `global-error.tsx` at root; `not-found.tsx` + `notFound()` for 404 |
| Success | Toast on mutation, then refresh data (`revalidatePath` / `updateTag`, see `state-management-and-data-fetching.md`) or redirect                      |

IA-specific behaviours to respect: the timer-switch toast with **Undo**; the autosave failure banner with Retry, which blocks Send/Export until saved; the "Changed in another tab — reload" message on a 409 (ADR-023); and filter chips that match the rows shown.

## Forms

- **Decided:** Zod schemas live in `@nexus/schemas` and are shared by client and server. The server always re-validates.
- **Recommended:** Nexus has not chosen a form library. Start with server actions + `useActionState` and the shared Zod schema. Adopt RHF only when a form genuinely needs field-level client validation (e.g. the invoice editor), and say so in your report.
- IA rule: labelled form modals validate **on submit**. A form row has a label, a control, and helper/error text.

## i18n

**Verified:** `@nexus/constants` has `DEFAULT_LOCALE = 'en'`, `SUPPORTED_LOCALES = ['en']`, `LOCALE_COOKIE_NAME`, and `@nexus/types` has `TranslateFunction`. No i18n library is installed. Do not add one without a decision. If one is added later, i18next with a dedicated translations package is a reasonable model.

## Accessibility

Target WCAG 2.2 AA (ADR-014). Rules, keyboard patterns, contrast and verification are owned by the **`ui-design-system`** skill (`../../ui-design-system/references/accessibility-and-responsive.md`). Apply them to every screen.

## Core Web Vitals (Recommended)

Targets at p75: **LCP < 2.5 s, INP < 200 ms, CLS < 0.1**. In Nexus, INP matters most (timesheet grid, editors, ⌘K).

- Measure with `useReportWebVitals` (bundled `03-api-reference/04-functions/use-report-web-vitals.md`) sending to logs or error tracking, plus Lighthouse or DevTools locally on a production build (`next build && next start`), never on `next dev`.
- INP: keep event handlers light, use `useTransition` for non-urgent updates, virtualise long tables only when measured as slow, and debounce autosave.
- CLS: skeletons must match final dimensions. Fonts come via `next/font` (already used).
- LCP: render the shell server-side, stream slow sections with `<Suspense>`, and avoid client-side data waterfalls.

## Responsiveness

Desktop-first, and responsive collapse is acceptable (IA). Layout rules are in the `ui-design-system` skill (`../../ui-design-system/references/accessibility-and-responsive.md`). Visual patterns for each state are in its `../../ui-design-system/references/ui-patterns.md`.

## Sources

`sources.md`: Next.js bundled docs (App Router, `proxy.md`, `use-report-web-vitals.md`), React docs, WCAG 2.2, web.dev Core Web Vitals.
