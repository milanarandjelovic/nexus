# Component library (`@nexus/ui`)

## Verified state

- `packages/ui/package.json`: export map `"./*": "./src/*.tsx"` → `@nexus/ui/button`. Source-consumed, no build. Deps `react`/`react-dom` only. Lint `@nexus/eslint-config/react-internal` with `--max-warnings 0`. tsconfig `react-library.json` (`jsx: react-jsx`), `strictNullChecks`.
- `src/button.tsx` (`'use client'`, `alert()`), `src/card.tsx` (template UTM link), `src/code.tsx` are **create-turbo stubs**. Only the starter `apps/web/src/app/page.tsx` uses `Button`.
- The `generate:component` script (`turbo gen react-component`) has no generator config in the repo, so it doesn't work as-is.

Replacing the stubs is a deliberate task (P1.1 shell), not a drive-by.

## Proposed structure (shadcn/ui: needs owner approval for the deps)

```text
packages/ui/
  components.json           shadcn config; css → ../../tooling/tailwind-config/style.css; aliases → @nexus/ui/*
  src/components/*.tsx      primitives + Nexus components (kebab-case files)
  src/lib/utils.ts          cn() = twMerge(clsx(...))
  src/hooks/*.ts            use-mobile, etc.
package.json exports        "./components/*": "./src/components/*.tsx", "./lib/*": "./src/lib/*.ts", "./hooks/*": "./src/hooks/*.ts"
deps                        radix-ui, class-variance-authority, clsx, tailwind-merge, lucide-react, sonner
```

Changing the export map from `./*` to `./components/*` breaks the starter import in `apps/web/src/app/page.tsx`, so fix it in the same change. shadcn components are **copied source we own**. Restyle them to ADR-014 tokens immediately, and don't keep stock shadcn looks.

## Catalogue (Figma snapshot 2026-12-03: confirm names and variants with `search_design_system`)

| Layer                   | Components                                                                                                                                                                                                                                                                                   | Code home                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Primitives              | Button (incl. destructive), Icon Button, Input, Textarea, Select, Checkbox, Toggle, Label, Dialog, Alert Dialog, Dropdown Menu, Popover, Tooltip, Sheet, Tabs, Skeleton, Toast                                                                                                               | `@nexus/ui`                                                                |
| Nexus data display      | **Status Badge**, **Status Tabs**, **Filter Chip**, **Table** / Table Header Row / Table Row / **Table Cell** (slots, `inset: page\|card`, row `state`), Detail Row, Summary Row (`surface: app\|paper`), Progress Bar, Section Header, List Item, Timeline Item, Group Heading, Empty State | `@nexus/ui` (presentational)                                               |
| Navigation & shell      | Sidebar + nav items, Workspace block (W0: name + logo or initials), Record Header (`layout: avatar\|meta`), user menu                                                                                                                                                                        | `@nexus/ui` primitives, assembled in `apps/web/src/app/(app)/_components/` |
| Overlays & creation     | **Quick Create Modal** (property chips), labelled form modal, ⌘K command bar                                                                                                                                                                                                                 | Primitives in `@nexus/ui`, app-aware wiring in `apps/web`                  |
| Time tracking           | Timer Bar, running-timer header chip, timesheet grid cells                                                                                                                                                                                                                                   | `apps/web` (they depend on app state). Visual parts in `@nexus/ui`         |
| Docs-only (don't build) | Flow Step, Flow Header, anything in the _Deprecated_ column                                                                                                                                                                                                                                  | —                                                                          |

Build only what the current screen needs. The catalogue is the naming map, not a backlog.

## What goes where

| Kind                                                                                           | Location                                                                                          |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Primitive or purely presentational Nexus component                                             | `@nexus/ui`                                                                                       |
| Shared component needing app context (routes, session, formatters bound to workspace settings) | `apps/web/src/components/shared/`                                                                 |
| Route-specific composition (`ClientTable`, `InvoiceEditor`)                                    | `apps/web/src/app/(app)/<route>/_components/`                                                     |
| Providers (theme, toasts)                                                                      | `apps/web/src/components/providers/`                                                              |
| Status → label/colour maps                                                                     | A constant map next to the component, or in `@nexus/constants` if the server needs the labels too |

Promote code into `@nexus/ui` only when it is design-system level **and** used or clearly reusable in a second place.

## Component API standards

- **Names match Figma** (Status Badge → `StatusBadge` in `status-badge.tsx`). Variant props use the Figma property names in camelCase, with lowercase values.
- **Composition over configuration:** use slots (`children`, `actions`, `icon`, sub-components like `Table.Row`) instead of boolean props. When a component has ~8 props or several booleans, split it.
- **Extend native props** and spread the rest (`React.ComponentProps<'button'>`), so `aria-*`, `type`, `disabled` and `form` work. React 19 passes `ref` as a regular prop.
- **Typed variants** via `cva` + `VariantProps`, mapped to tokens only. A sensible default for every variant.
- **Controlled and uncontrolled:** inputs support `value`/`onChange` and `defaultValue`. Overlays support `open`/`onOpenChange`.
- **`className` last**, merged with `cn()`, so callers can adjust layout (margin, width) but not re-skin the component.
- **`'use client'` only when needed** (state, effects, event handlers, Radix interactivity). Presentational components stay server-compatible.
- **No data access, no `auth()`, no fetch** in `@nexus/ui`. It takes DTOs and callbacks.
- **Formatting is injected or centralised:** money in the document currency (ADR-013), dates in the workspace timezone (ADR-017). Never `toFixed` on floats. Pass preformatted strings, or use the single app formatter.
- **Stable public surface:** exports are a contract for `apps/web`. Rename by adding the new one, migrating callers, then removing the old one.
- **Each component documents** its keyboard behaviour and required labelling in a short header comment.

## Definition of done for a component

- [ ] Matches the Figma variants and tokens (screenshot compared). No hex or arbitrary values
- [ ] All interactive states: hover, focus-visible (2 px `accent-400` ring), active, disabled, loading where relevant
- [ ] Keyboard and screen-reader behaviour per `accessibility-and-responsive.md`
- [ ] Exported, with an import check in `apps/web`. Lint (0 warnings) + check-types pass for `@nexus/ui` and `@nexus/web`
- [ ] Code Connect mapping added once Code Connect is set up (`figma-workflow.md`)

## Sources

`../../senior-fullstack-engineer/references/sources.md`: shadcn/ui, Radix Primitives, WAI-ARIA APG, React docs.
