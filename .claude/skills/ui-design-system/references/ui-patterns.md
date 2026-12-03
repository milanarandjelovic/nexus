# UI patterns

Product patterns from `docs/product/IA_AND_SCREENS.md` → "UI patterns" (Decided), with implementation guidance (Recommended). Reuse them, and don't invent a per-module variant.

## App shell (S1 + W0 + S2)

- Persistent **left sidebar**. A **workspace block** at the top shows the workspace name and `business_settings` logo, or initials from the workspace name. There is never a workspace switcher.
- **11 nav items in fixed order** (ADR-012): Dashboard · Clients · Pipeline · Projects · Time · Proposals · Contracts · Invoices · Expenses · Reports (`/finance`) · Settings.
- **Header:** page title, running-timer chip (app-wide), and a user menu (owner email, Account, Logout).
- The active nav item uses `aria-current="page"`. The sidebar is a `nav` landmark with a label.

## Lists (C1, L1, P1, I1, E1)

- **Filter Chip:** an empty dashed chip means no filter ("All"). An applied chip shows "Label: Value" plus a clear button. **Filters live in the URL** (`searchParams`), so the rows shown always match the chips and links are shareable.
- **Archive** (ADR-023): archived rows are hidden unless the _Archived_ chip is applied.
- Tables use the composable Table components (`inset="page"` on full pages, `"card"` inside cards). Rows linking to details make the primary cell a real link (keyboard and middle-click work), not an `onClick` on `tr`.
- Status columns use **Status Badge**, which always shows text, never colour only.
- Sort and pagination state also live in the URL, and pagination is bounded server-side.

## Detail pages (C2, P2, I2 …)

- **Detail header:** title, Status Badge, **one state-driven primary action** (e.g. draft invoice → _Issue_, issued → _Record payment_), secondary actions beside it, and destructive or rare actions in the **⋯ menu**.
- Issued invoices show _Void_ / _Issue credit note_ in ⋯, never _Delete_ (ADR-015).
- Use Record Header (`layout="avatar"` for clients, `"meta"` for projects) where the design does.

## Creating and editing

| Pattern                 | Use for                                                            | Rules                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Labelled form modal** | Structured records: client C3, project P3, payment PY2, expense E2 | Form Row = label + control + helper/error. **Validate on submit.** Focus the first invalid field                                                   |
| **Quick create modal**  | Fast capture: task T2, time TM2, opportunity L3, activity O2       | Title required. Property chips open pickers. Enter submits                                                                                         |
| **Global quick create** | Sidebar button or `C` → ⌘K bar in _Create_ mode                    | Shortcuts are ignored while focus is in an input. Results reachable by arrow keys                                                                  |
| **Full-page editor**    | Invoices, proposals, contracts                                     | Autosave with version check. On failure: red doc-bar status + _Retry_, edits kept locally, persistent error toast, Send/Export blocked until saved |
| **Destructive confirm** | Delete or void                                                     | Alert dialog naming the record and the consequence. Focus starts on Cancel                                                                         |

**Conflicts (ADR-023):** on a 409, show "Changed in another tab — reload" inline. Never overwrite silently.

## State coverage (every data view)

| State    | Pattern                                                                                                                |
| -------- | ---------------------------------------------------------------------------------------------------------------------- |
| Loading  | Skeleton with the **final layout's dimensions** (no layout shift). Pending state on submit buttons                     |
| Empty    | Empty State: "No clients yet" + one CTA. Filtered-empty is different: "No results for these filters" + Clear filters   |
| Error    | Inline message for expected errors. Segment `error.tsx` with retry for unexpected ones. Calm copy, no technical detail |
| Success  | Toast for background confirmations. For the timer switch: "Stopped <entry> · <duration> saved" with **Undo**           |
| Disabled | Explain why (tooltip or helper text) when the reason isn't obvious (e.g. Send blocked until saved)                     |

## Content and copy

- Use the domain words: Opportunity (not Lead), Activity (not Outreach), Issue, Void, Credit note, Billing model.
- Sentence case. Buttons are verbs ("Record payment"). Money shows its currency code or symbol in the document currency.
- Dates and times show in the workspace timezone (ADR-017).
