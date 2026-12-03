# State management and data fetching

**Verified:** no data fetching, client state library, or providers exist in `apps/web` yet. **Decided** (`docs/architecture/API_ARCHITECTURE.md`): Server Components read via query helpers, and Server Actions handle mutations. Nothing in the docs chooses a client cache library.

## Default approach

| Concern                                                                   | Use                                                                                       | Notes                                                                                      |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Page data                                                                 | Async Server Component: `ctx` → `scoped(ctx).x.list(filters)`                             | No API round-trip, no client bundle cost                                                   |
| Mutations                                                                 | Server Action → refresh affected data (see "Caching") → return the `ApiResponse` envelope | Client uses `useActionState` / `useTransition` for pending + errors                        |
| URL state (filters, tabs, pagination, `?tab=payments`)                    | `searchParams` (server) / `useSearchParams` + `router.replace` (client)                   | IA filter chips must match rows shown, so the URL is the source of truth                   |
| Local UI state (open dialog, draft input)                                 | `useState`/`useReducer` in the leaf client component                                      |                                                                                            |
| Cross-tree UI state (running timer chip in header + timer bar on `/time`) | Server-rendered initial value + a small React context in the `(app)` layout               | Elapsed time is derived on the client from `started_at` (ADR-009). Don't poll every second |
| Optimistic UI                                                             | `useOptimistic` for quick toggles (timer start/stop, archive)                             | Reconcile with the action result. Roll back and toast on error                             |

Load-bearing details:

- **Concurrency (ADR-023):** forms send the `version` they loaded. On 409, show "Changed in another tab — reload". Never silently overwrite.
- **Autosave editors (IA I2/PR2/CT2):** keep edits locally on failure, show Retry in the doc bar, keep the error toast until a save succeeds, and block Send/Export until the latest version is saved.
- **Timer across tabs (ADR-009):** the DB row is the truth. Revalidate on focus (`visibilitychange`) to pick up a timer started in another tab.

## Caching (Next 16.3: verified against the bundled docs)

Next 16 has two caching models. **Verified:** `apps/web/next.config.js` is empty, so **Cache Components are off** and the "previous model" applies (`01-app/02-guides/caching-without-cache-components.md`). Turning on `cacheComponents: true` is an architecture decision that needs an ADR, so don't flip it inside a feature task.

Default for Nexus: authenticated pages read the session (cookies), so they render **dynamically per request**, and owner data is not cached. That is correct and fast enough at V1 scale. After a mutation:

| Situation                                                                               | API                                                                                                                    | Notes                                                                             |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Server Action changed data shown on known routes                                        | `revalidatePath('/clients')` (or the specific detail path)                                                             | Works in both models. Simplest choice                                             |
| Server Action, and the UI must show the user's own write immediately with tagged caches | `updateTag(tag)`                                                                                                       | **Only in Server Actions** (read-your-own-writes)                                 |
| Route handler or job invalidating tagged data                                           | `revalidateTag(tag, 'max')`                                                                                            | The single-argument form is **deprecated** in 16                                  |
| Re-render the current client router after an action                                     | `refresh()` from `next/cache`                                                                                          | Server Actions only                                                               |
| Caching an expensive, non-user-specific computation                                     | With Cache Components: `'use cache'` + `cacheTag`/`cacheLife`. Without them: `unstable_cache` (marked for replacement) | Reference data like exchange rates, never owner records unless keyed by workspace |

Rules:

- Never cache anything derived from `ctx` without the workspace id in the key or tag. When unsure, don't cache.
- Tags are namespaced: `ws:<workspaceId>:clients`, never a bare `clients`.
- Read the bundled `01-app/01-getting-started/08-caching.md` and `09-revalidating.md` before adding any caching.

## When TanStack Query is justified (Recommended, needs a decision)

Add `@tanstack/react-query` only if a real need appears: heavy client-side interaction over server data (e.g. the timesheet grid with many cell edits, ⌘K search-as-you-type). If adopted, avoid these pitfalls:

- Don't create the `QueryClient` at **module scope** and render `<HydrationBoundary state={dehydrate(queryClient)}>` in the same provider. Create the client per browser session with `useState(() => new QueryClient())`, and dehydrate on the server per request.
- Don't set a global mutation `onSuccess` toast. Toasts should be per mutation with a specific message.
- Don't hand-roll `fetch` + response checks in each page. Centralise the fetcher and type it with `ApiResponse<T>`.
- Query keys must include every input (`['clients', filters]` is right; `['clients']` with no filter or pagination params is not).

## Don't

- Fetch your own `/api/*` route from a Server Component. Call the query helper directly.
- Pass Drizzle rows with sensitive columns to client components. Map them to DTOs.
- Store server data in a global client store (Redux/Zustand). There is no case for it in V1. Introducing one needs an ADR.
- Read `workspaceId` from client state to authorise anything.

## Sources

`sources.md`: Next.js bundled docs (`01-getting-started/08-caching.md`, `09-revalidating.md`, `02-guides/caching-without-cache-components.md`, `04-functions/updateTag.md`, `refresh.md`), React docs (`useActionState`, `useOptimistic`, `useTransition`).
