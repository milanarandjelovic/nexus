# Example: implementing a Phase 1 domain slice (P1.2 Clients)

A worked walkthrough of the S1–S5 slice. Code is **illustrative**: it shows the shape the docs require. Before copying any API, check the installed Drizzle/Next/Zod versions. Prerequisites (M0.1 `@nexus/db`, `scoped(ctx)`; M0.2 auth) must exist first. If they don't, stop and say so.

## 1. Investigate

- `TASK_BREAKDOWN.md` → P1.2 row, slice template S1–S5.
- `DATABASE_SCHEMA.md` → `clients.ts` (records, not users; `billing_currency`). ADR-023 → `archived_at`, `version`. ADR-022 → `UNIQUE (workspace_id, id)`. ADR-026 (Phase 1c, later) → `default_hourly_rate`, so don't add it yet.
- `IA_AND_SCREENS.md` → C1 list (filters, Archived chip, empty state "No clients yet" + CTA), C2 detail (activity timeline is P1.8, so not now), C3 labelled form modal (validate on submit).
- Code check: does `packages/db/src/queries/scoped.ts` exist? How are other domains registered on it? Match that.

## 2. Plan

```text
Goal: P1.2 Clients S1–S5
Layers: db schema, migration, queries, schemas, actions, UI, tests
Files:
  packages/db/src/schema/clients.ts            (new)
  packages/db/src/schema/index.ts              (export + relations)
  packages/db/drizzle/migrations/XXXX_*.sql    (generated, reviewed)
  packages/db/src/queries/clients.ts           (new; registered in scoped.ts)
  packages/schemas/src/clients.ts              (new; re-export in index.ts)
  apps/web/src/app/(app)/clients/{page,loading,error}.tsx, actions.ts, _components/*
Reuse: scoped(ctx), requireWorkspaceContext(), apiResponse envelope, nonEmptyString
Security: workspace from ctx only; 404 for foreign ids; version check → 409
Tests: tenancy (2 workspaces), version conflict, schema edge cases
Risks: archive vs delete rule (delete only if unreferenced; no references exist yet)
```

## 3. S1: schema

```ts
// packages/db/src/schema/clients.ts
export const clients = pgTable(
  'clients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    name: text('name').notNull(),
    email: text('email'),
    billingCurrency: char('billing_currency', { length: 3 }).notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('clients_workspace_idx').on(t.workspaceId),
    unique('clients_workspace_id_id_uq').on(t.workspaceId, t.id), // ADR-022 target for composite FKs
  ],
)
export type Client = typeof clients.$inferSelect
```

## 4. S2: migration

`bun run --filter=@nexus/db db:generate`, then open the SQL and check: the `workspace_id` FK + index, the composite unique, `timestamptz`, and no destructive statements. Then `db:migrate` locally. Commit schema + SQL together.

## 5. S3: scoped queries

```ts
// packages/db/src/queries/clients.ts
export const clientQueries = (ctx: WorkspaceContext) => ({
  list: ({ archived = false } = {}) =>
    db
      .select({
        id: clients.id,
        name: clients.name,
        email: clients.email,
        billingCurrency: clients.billingCurrency,
      })
      .from(clients)
      .where(
        and(
          eq(clients.workspaceId, ctx.workspaceId),
          archived ? isNotNull(clients.archivedAt) : isNull(clients.archivedAt),
        ),
      )
      .orderBy(asc(clients.name), asc(clients.id)),

  get: (id: string) =>
    db.query.clients.findFirst({
      where: and(eq(clients.workspaceId, ctx.workspaceId), eq(clients.id, id)),
    }),

  create: (input: CreateClientInput) =>
    db
      .insert(clients)
      .values({ ...input, workspaceId: ctx.workspaceId })
      .returning({ id: clients.id }),

  update: async (id: string, version: number, input: UpdateClientInput) => {
    const rows = await db
      .update(clients)
      .set({
        ...input,
        version: sql`${clients.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(clients.workspaceId, ctx.workspaceId),
          eq(clients.id, id),
          eq(clients.version, version),
        ),
      )
      .returning({ id: clients.id })
    return rows.length === 1 ? 'ok' : 'conflict_or_missing' // caller distinguishes via get(): missing → 404, else 409
  },
})
```

`workspaceId` is never part of `input`. It always comes from `ctx`.

## 6. S4: Zod + server actions

```ts
// packages/schemas/src/clients.ts
export const createClientSchema = z.object({
  name: nonEmptyString.max(200),
  email: z
    .string()
    .trim()
    .email()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  billingCurrency: z.string().trim().length(3).toUpperCase(),
})
export type CreateClientInput = z.infer<typeof createClientSchema>
export const updateClientSchema = createClientSchema.extend({
  id: z.string().uuid(),
  version: z.number().int().positive(),
})
```

```ts
// apps/web/src/app/(app)/clients/actions.ts
'use server'
export async function updateClient(
  raw: unknown,
): Promise<ApiResponse<{ id: string }>> {
  const ctx = await requireWorkspaceContext()
  const parsed = updateClientSchema.safeParse(raw)
  if (!parsed.success)
    return {
      data: null,
      error: { code: 'VALIDATION', message: 'Check the highlighted fields' },
    }
  const { id, version, ...input } = parsed.data
  const q = scoped(ctx).clients
  const result = await q.update(id, version, input)
  if (result !== 'ok') {
    const exists = await q.get(id)
    return {
      data: null,
      error: exists
        ? { code: 'CONFLICT', message: 'Changed in another tab — reload' }
        : { code: 'NOT_FOUND', message: 'Client not found' },
    }
  }
  revalidatePath('/clients')
  return { data: { id }, error: null }
}
```

## 7. S5: UI

- `page.tsx` (Server Component): read `searchParams` (Promise) → `archived` flag → `scoped(ctx).clients.list()` → render `ClientTable` or `ClientsEmpty`.
- `loading.tsx`: table skeleton. `error.tsx`: client boundary with retry that reports to error tracking.
- `_components/client-form.tsx` (`'use client'`): labelled form modal, `useActionState(updateClient)`, field errors on submit, pending state on the submit button, 409 banner.
- Filter chip "Archived" drives the `?archived=1` URL param, so chips always match the rows.
- Keyboard: modal focus trap, Esc closes, Enter submits.

## 8. Tests

- Tenancy: ctx A cannot `get`/`update` a client created under ctx B (returns undefined / `conflict_or_missing` → 404).
- Version: two updates with the same version → second returns conflict.
- Schema: empty name, whitespace-only name, bad currency length, invalid email.

## 9. Verify + report

Run lint/check-types/build for `@nexus/db`, `@nexus/schemas`, `@nexus/web`; the tests; `db:migrate` on a clean DB; and a manual smoke of C1/C3. Report with the template in `references/development-workflow.md`. Update `PROJECT_STATUS.md`.
