# Example: a breaking schema change with expand/contract

**Scenario (illustrative):** ADR-019 (if accepted) replaces `business_settings.logo` (a URL string) with `logo_file_id` → `files.id`. Dropping and adding in one migration would break the running app between "migration applied" and "new code live", and it would lose data. So ship it in steps, each one deployable and reversible.

## Release 1: expand

```ts
// packages/db/src/schema/business-settings.ts
logoFileId: uuid('logo_file_id'), // nullable for now; composite FK below
// (t) => [ foreignKey({ columns: [t.workspaceId, t.logoFileId], foreignColumns: [files.workspaceId, files.id] }) ]
```

`db:generate`, then review the SQL: an `ADD COLUMN … NULL` plus the FK, **no** `DROP`. Code in this release:

- **Writes both:** uploading a logo creates a `files` row, sets `logo_file_id`, **and** keeps `logo` updated for old readers.
- **Reads old, falls back to new:** `logo ?? signedUrl(logoFileId)`. Either works.

## Release 1 (or a job): backfill

```ts
// packages/db/src/scripts/backfill-logo-files.ts — idempotent, batched, safe to re-run
for (;;) {
  const batch = await db
    .select({
      id: businessSettings.id,
      workspaceId: businessSettings.workspaceId,
      logo: businessSettings.logo,
    })
    .from(businessSettings)
    .where(
      and(
        isNotNull(businessSettings.logo),
        isNull(businessSettings.logoFileId),
      ),
    )
    .limit(100)
  if (batch.length === 0) break
  for (const row of batch) {
    const file = await importLogoToStorage(row) // download, sniff type, store under random key, insert files row
    await db
      .update(businessSettings)
      .set({ logoFileId: file.id })
      .where(
        and(
          eq(businessSettings.id, row.id),
          isNull(businessSettings.logoFileId),
        ),
      ) // idempotent guard
  }
}
```

Log counts (`info`) and failures (`warn`, with ids, not contents). Re-run until it reports 0 remaining.

## Release 2: switch reads

Read only from `logo_file_id`. Stop writing `logo`. Verify in production that the sidebar and PDFs render, and that no code still references `logo` (`grep -rn "\.logo\b"`).

## Release 3: contract

```sql
-- generated, reviewed
ALTER TABLE business_settings DROP COLUMN logo;
```

Only add `SET NOT NULL` if every row must have a logo (not true here: logo is optional, and initials are the fallback per IA).

## Review checklist for each step

- [ ] Each release runs with **both** the previous and the next schema (rolling deploys, open tabs)
- [ ] No destructive SQL before reads have fully switched
- [ ] Backfill is idempotent, batched and resumable
- [ ] Rollback plan stated: Release 1 → drop the unused column. Release 2 → redeploy Release 1 code
- [ ] `docs/DECISIONS.md` / `DATABASE_SCHEMA.md` updated when the contract step lands

## When you don't need this

For a brand-new table or a new nullable column that nothing reads yet: one migration. For pre-production data (no real invoices yet), a simpler change is fine. Say so explicitly in the report, and never apply that reasoning once real data exists (ADR-024 backups).
