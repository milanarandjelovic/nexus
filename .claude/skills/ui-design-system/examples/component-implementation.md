# Example: Status Badge from Figma to code, then used in a list

Illustrative. It assumes Tailwind is wired and the shadcn-style `@nexus/ui` structure has been approved (`cn`, `cva`). If not, do that first, as its own change.

## 1. Read the design

```text
create_session(fileKey: 9dd618EQygb6TXtP9S6mni, task: "Implement Status Badge in @nexus/ui")
search_design_system("Status Badge")            → component set node id + variant properties
(load skill figma:figma-design-to-code)
get_design_context(fileKey, nodeId)             → structure, variants, spacing
get_variable_defs(fileKey, nodeId)              → exact token names per variant (Nexus mode)
get_screenshot(fileKey, nodeId)                 → visual reference for the final check
```

Write down the variant property (say `Tone = Neutral | Info | Success | Warning | Danger | Purple`), padding, radius, type style, and each tone's bg/text variables. If the Figma tones don't match ADR-014 status colours (emerald/amber/red/sky + violet), flag it. Don't invent colours.

## 2. Map to tokens

| Figma tone | Background / text (from `get_variable_defs`) | Use (example)            |
| ---------- | -------------------------------------------- | ------------------------ |
| neutral    | zinc tokens                                  | Draft                    |
| info       | sky tokens                                   | Sent / Scheduled         |
| success    | emerald tokens                               | Paid / Accepted          |
| warning    | amber tokens                                 | Overdue / Partially paid |
| danger     | red tokens                                   | Void / Declined          |
| purple     | `violet-400` / `violet-200` (Nexus values)   | Viewed                   |

Any token missing from `style.css` is added there first (`design-tokens-and-theming.md`).

## 3. Component

```tsx
// packages/ui/src/components/status-badge.tsx
// Status Badge — Figma: 02 Design System › Data display. Presentational; server-compatible.
// A11y: renders text (never colour-only); decorative dot is aria-hidden.
import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '../lib/utils'

const statusBadge = cva(
  'inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'bg-zinc-800 text-zinc-300',
        info: 'bg-sky-950 text-sky-300',
        success: 'bg-emerald-950 text-emerald-300',
        warning: 'bg-amber-950 text-amber-300',
        danger: 'bg-red-950 text-red-300',
        purple: 'bg-violet-400/15 text-violet-200',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
) // ← the class values above are placeholders: use exactly what get_variable_defs returned

type StatusBadgeProps = React.ComponentProps<'span'> &
  VariantProps<typeof statusBadge>

export function StatusBadge({
  tone,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  return (
    <span className={cn(statusBadge({ tone }), className)} {...props}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  )
}
```

## 4. Domain mapping lives in the app, not in the badge

```ts
// apps/web/src/app/(app)/invoices/_components/invoice-status.ts
import type { StatusBadge } from '@nexus/ui/components/status-badge'
import type * as React from 'react'

type Tone = NonNullable<React.ComponentProps<typeof StatusBadge>['tone']>
export const INVOICE_STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  issued: { label: 'Issued', tone: 'info' },
  partially_paid: { label: 'Partially paid', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  void: { label: 'Void', tone: 'danger' },
} as const satisfies Record<InvoiceStatus, { label: string; tone: Tone }>
```

`satisfies` with the `InvoiceStatus` union means a new status fails the type-check until it is mapped.

## 5. Use it in a list (I1)

```tsx
<Table inset="page">
  <Table.Header>…</Table.Header>
  <Table.Rows>
    {invoices.map((inv) => (
      <Table.Row key={inv.id}>
        <Table.Cell>
          <Link href={ROUTES.invoice(inv.id)}>{inv.number ?? 'Draft'}</Link>
        </Table.Cell>
        <Table.Cell>{inv.clientName}</Table.Cell>
        <Table.Cell>
          <StatusBadge tone={INVOICE_STATUS[inv.status].tone}>
            {INVOICE_STATUS[inv.status].label}
          </StatusBadge>
        </Table.Cell>
        <Table.Cell className="text-right tabular-nums">
          {inv.totalFormatted}
        </Table.Cell>
      </Table.Row>
    ))}
  </Table.Rows>
</Table>
```

Plus `loading.tsx` (a skeleton table with the same columns and row height), an empty state ("No invoices yet" + _New invoice_), and a filtered-empty state ("No results for these filters" + Clear filters).

## 6. Verify

- `bun x turbo run lint check-types build --filter=@nexus/ui --filter=@nexus/web`
- Compare the rendered badge against `get_screenshot` for each tone. Check text contrast for each tone pair (≥ 4.5:1).
- Keyboard: the number link is focusable with a visible ring. The badge is not focusable (it isn't interactive).
- Report: tokens added, any Figma/ADR mismatch with node id, and the checks run.
