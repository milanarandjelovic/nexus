# Accessibility and responsive layout

**Target: WCAG 2.2 AA** (ADR-014 baseline). Keyboard paths and contrast notes are also documented in Figma, DS page → _Accessibility · audit H4_.

## Visual rules (tokens: `design-tokens-and-theming.md`)

- **Contrast:** text ≥ 4.5:1 and large text ≥ 3:1. UI component boundaries and focus indicators ≥ 3:1. That is why `zinc-500` is `#84848e` (5.3:1 on `zinc-950`, 4.8:1 on `zinc-900`). Don't use `zinc-500` text on `zinc-800`, use `zinc-400`. Check every new text/background pair.
- **Focus:** a visible 2 px `accent-400` ring on every interactive element (`focus-visible:ring-2 focus-visible:ring-ring` or equivalent). Never `outline-none` without a replacement.
- **Not colour alone:** status, errors and required fields have text or an icon too.
- **Motion:** respect `prefers-reduced-motion` (`motion-reduce:` variants).

## Behaviour rules (every screen)

- **Semantics first:** landmarks (`header`, `nav`, `main`), one `h1` per page, real `button` / `a` / `label` / `table` / `th scope`. ARIA only when no native element fits (follow the WAI-ARIA APG pattern when it is used).
- **Keyboard:** everything reachable and operable, with a logical tab order and no traps. Esc closes overlays, and focus returns to the trigger. Shortcuts (`C`, ⌘K) don't fire while typing.
- **Icons:** icon-only buttons get an `aria-label`. Decorative icons get `aria-hidden`.
- **Forms:** a visible label for every control (placeholder isn't a label). Errors are linked with `aria-describedby` and `aria-invalid`, and on submit focus moves to the first invalid field. Required fields are marked in text.
- **Dynamic updates:** toasts and autosave status use a polite live region. Destructive confirmations use the alert-dialog pattern.
- **Tables:** header cells use `th` with `scope`. Sortable headers are buttons announcing the sort state (`aria-sort`).
- **WCAG 2.2 additions:**
  - focus isn't hidden by the sticky header or sidebar (2.4.11);
  - targets are ≥ 24×24 px (2.5.8);
  - dragging has a non-drag alternative (2.5.7);
  - no re-entering information already provided (3.3.7);
  - no cognitive-test login (3.3.8; relevant if 2FA arrives with ADR-025).

## Responsive layout (Decided: desktop-first)

The IA says desktop-first: responsive collapse is acceptable, and mobile capture is out of scope.

- Below `md`, the sidebar collapses into a sheet (a hamburger in the header). Focus moves into the sheet and returns on close.
- Data tables scroll horizontally inside their container on narrow screens, with the first column sticky if the design does that. Don't reflow into cards unless a screen spec says so.
- The page body never scrolls horizontally. Content max-width follows Figma.
- Modals become near-full-width on narrow screens. They never exceed the viewport height (the body scrolls inside).

## Verification

- **Keyboard-only pass** on every new screen or component: tab order, visible focus, Esc, Enter/Space, arrows in menus and lists.
- **Automated:** axe via `@axe-core/playwright` (Proposed) in e2e, failing on serious or critical issues (`../../senior-fullstack-engineer/references/testing-strategy.md`).
- **Zoom:** 200% browser zoom without loss of content. At a 320 px-wide viewport, content reflows apart from data tables (1.4.10 allows two-dimensional scrolling for tables).
- **Screen reader spot check** (VoiceOver on macOS) for new composite widgets: dialogs, menus, ⌘K, the timesheet grid.

## Sources

`../../senior-fullstack-engineer/references/sources.md`: WCAG 2.2, WAI-ARIA Authoring Practices, axe-core, Playwright accessibility testing.
