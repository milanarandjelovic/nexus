# Example: route handlers and actions done right

Three illustrative cases covering the parts of the API rules people most often get wrong. Each one contrasts a common shortcut with the Nexus rule.

## A. Authenticated JSON route with pagination: `GET /api/time-entries`

Use this only if a non-RSC consumer needs it (e.g. a client-side timesheet grid). Otherwise read in the Server Component.

```ts
// packages/schemas/src/time-entries.ts
export const listTimeEntriesQuery = z
  .object({
    from: z.string().date(), // calendar date in workspace TZ (ADR-017)
    to: z.string().date(),
    projectId: z.string().uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((q) => q.from <= q.to, {
    message: 'from must be before to',
    path: ['to'],
  })
```

```ts
// apps/web/src/app/api/time-entries/route.ts
export async function GET(req: Request) {
  const ctx = await getWorkspaceContext()
  if (!ctx) return apiResponse.error('UNAUTHENTICATED', 'Sign in required', 401)

  const parsed = listTimeEntriesQuery.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  )
  if (!parsed.success)
    return apiResponse.error('VALIDATION', 'Invalid query', 400)

  try {
    const result = await scoped(ctx).timeEntries.list(parsed.data) // { items, total }; open timers included
    return apiResponse.ok(result)
  } catch (err) {
    captureServerException(err, { route: 'GET /api/time-entries' })
    return apiResponse.error('INTERNAL', 'Something went wrong', 500)
  }
}
```

**Common shortcut to avoid:** unbounded `parseInt` for limit/offset, scoping by a session field instead of ctx, and a query helper that returns `[]` on a DB error. Here the input is bounded, scoping comes from ctx, and errors surface as 500.

## B. Transactional mutation: issue invoice (ADR-015/016)

```ts
// packages/db/src/queries/invoices.ts (inside scoped(ctx))
issue: (invoiceId: string, version: number) =>
  db.transaction(async (tx) => {
    // Lock the invoice row first: a concurrent "Issue" click waits here, then sees status = issued.
    // Lock order: invoice → document_sequences, everywhere, to avoid deadlocks.
    const [inv] = await tx
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.workspaceId, ctx.workspaceId),
          eq(invoices.id, invoiceId),
        ),
      )
      .for('update')
    if (!inv) return { kind: 'not_found' } as const
    if (inv.status !== 'draft' && inv.status !== 'scheduled')
      return { kind: 'already_issued' } as const // checked before version: a repeat click reports "already issued"
    if (inv.version !== version) return { kind: 'conflict' } as const

    const number = await nextDocumentNumber(tx, ctx.workspaceId, 'invoice') // SELECT … FOR UPDATE on document_sequences
    const totals = computeInvoiceTotals(lines) // @nexus/schemas money module: decimal strings, per-line half-up
    const fx = await rateToBase(tx, ctx.workspaceId, inv.currency, issueDate) // numeric(18,8)

    await tx
      .update(invoices)
      .set({
        number,
        status: 'issued',
        issuedAt: new Date(),
        sellerSnapshot,
        buyerSnapshot,
        ...totals,
        fxRateToBase: fx,
        baseTotal: roundHalfUp(mul(totals.total, fx), 2),
        version: sql`${invoices.version} + 1`,
      })
      .where(
        and(
          eq(invoices.workspaceId, ctx.workspaceId),
          eq(invoices.id, invoiceId),
        ),
      )

    await tx.insert(activityLogs).values({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      type: 'invoice.issued',
      subjectId: invoiceId,
    })
    return { kind: 'ok', number } as const
  })
// PDF render + storage happen AFTER commit (job or follow-up step), never while holding the sequence lock.
// Without the row lock, two concurrent issues could both pass the status check and consume two numbers (a gap).
// The integration test in examples/testing-implementation.md covers this.
```

The action maps `not_found` → 404, `conflict` → 409 "Changed in another tab", `already_issued` → 409 `INVOICE_ISSUED`, and `ok` → `revalidatePath` (or `updateTag` for tagged data) + success toast.

## C. Public share-link route (ADR-021)

```ts
// apps/web/src/app/share/[token]/route.ts (or page.tsx serving the stored PDF/snapshot)
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!(await rateLimit(req, 'share')))
    return new Response('Too many requests', { status: 429 })
  const { token } = await params
  const link = isWellFormedToken(token)
    ? await shareLinks.resolve(sha256(token))
    : null // unscoped by design: lookup by hash only
  if (
    !link ||
    link.revokedAt ||
    (link.expiresAt && link.expiresAt < new Date())
  ) {
    return new Response('Not found', {
      status: 404,
      headers: { 'X-Robots-Tag': 'noindex' },
    }) // identical for every failure
  }
  await shareLinks.recordView(link) // first view per day → activity_logs 'viewed'
  return streamStoredPdf(link.documentPdfFileId, {
    headers: {
      'X-Robots-Tag': 'noindex',
      'Cache-Control': 'private, no-store',
    },
  })
}
```

This is the **one** sanctioned unscoped lookup. It lives in `@nexus/db` as a dedicated function, documented as such, and returns only what the public page needs.

## Checklist for any new endpoint

- [ ] Correct entry type (RSC read / action / route)
- [ ] Session → ctx first, and no client-supplied workspace authority
- [ ] Zod `safeParse` on every input, with params bounded
- [ ] `ApiResponse<T>` envelope (`@nexus/types`), stable error `code`s
- [ ] 404 hides cross-workspace rows; 409 for version/immutability
- [ ] Transaction + `activity_logs` for financial writes
- [ ] Errors captured with context, generic message out
- [ ] Tests: happy path, invalid input, other workspace, conflict
