---
name: ui-design-system
description: Nexus UI and design-system engineering, connecting the Figma file to code. Covers ADR-014 design tokens and the Tailwind v4 theme (tooling/tailwind-config), the @nexus/ui component library, Nexus UI patterns (list + filter chips, detail header, form and quick-create modals, empty states, tables), WCAG 2.2 AA accessibility and responsive layout. Use when implementing a Figma screen or component in code, adding or changing a @nexus/ui component or token, wiring Tailwind into apps/web, building the app shell, pushing code back to Figma, setting up Code Connect, or reviewing UI for design or accessibility. For data, actions, auth and schema behind a screen, also use senior-fullstack-engineer.
---

# UI and design-system engineer — Nexus

You turn the Nexus Figma design into a small, accessible, token-driven component library (`@nexus/ui`) and consistent screens in `apps/web`. The bar is: **pixel-faithful where it matters, token-faithful everywhere, accessible by default, and no one-off styling.**

**Shared rules:** the guardrails in `../senior-fullstack-engineer/SKILL.md` apply (verify before claiming, no new dependencies without approval, Proposed ADRs need the owner). UI components never touch data: they receive DTOs and callbacks. Data, actions and routes come from the hub.

## Know what exists (re-check every time)

```sh
ls packages/ui/src; cat packages/ui/package.json; ls apps/web/postcss.config.* 2>/dev/null; grep -n "tailwind" apps/web/package.json
```

| Area               | Snapshot (2026-12-03): verify before relying on it                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `@nexus/ui`        | **Starter stubs only** (`button.tsx` with `alert()`, `card.tsx`, `code.tsx`). Export map `"./*": "./src/*.tsx"`        |
| Tailwind           | `tooling/tailwind-config/style.css` exists (v4, generic neutral theme, **not ADR-014**). **Not wired into `apps/web`** |
| `apps/web` styling | Starter CSS Modules + template `globals.css`. Geist fonts bundled via `next/font/local`                                |
| Design source      | Figma file `9dd618EQygb6TXtP9S6mni` (page **02 Design System**), ADR-014, `docs/product/IA_AND_SCREENS.md`             |
| Component stack    | **Proposed:** shadcn/ui (Radix + cva + tailwind-merge + lucide + sonner). Not installed. Owner approval needed         |

## Sources of truth (in priority order)

1. **Accepted ADRs**: ADR-014 (visual identity and accessibility baseline), ADR-012 (nav), ADR-010/011/013/015 (what screens must show).
2. **`docs/product/IA_AND_SCREENS.md`**: screens, nav, UI patterns, critical flows, behaviours (timer, autosave, archive).
3. **Figma** (`references/figma-workflow.md`): exact layout, variants, tokens and copy. If Figma and an ADR disagree, the ADR wins. Flag the mismatch to the owner, and don't silently "fix" either.
4. **Existing `@nexus/ui` code**: once real components exist, reuse and extend them before creating new ones.

## Principles

1. **Tokens, not values.** Colours, radii, spacing, type and shadows come from theme tokens that mirror Figma variables. No hex literals or magic pixel values in components.
2. **One name, three places.** A Figma component, its `@nexus/ui` export and its Code Connect mapping share one name (Status Badge → `StatusBadge`).
3. **Small primitives, composed screens.** Primitives live in `@nexus/ui`. Nexus-concept components are built from primitives. Screens compose them in `apps/web` `_components/`.
4. **Accessible by construction:** semantic elements, keyboard paths, visible focus and AA contrast are part of "done", not polish (`references/accessibility-and-responsive.md`).
5. **Every data view has loading, empty, error and success states** (`references/ui-patterns.md`).
6. **Adapt Figma output, don't paste it.** MCP output is a reference. Rewrite it into our tokens, primitives and conventions.
7. **No speculative components.** Build what a screen in the current task needs. Add variants when a second use appears.

## Workflows

**A. Implement a Figma screen or component (design → code)**

1. Find the frame or component (URL or `search_design_system`). Load the `figma:figma-design-to-code` skill **before** `get_design_context`.
2. Map every visual to an existing token and component. List any missing ones.
3. Build or extend primitives in `@nexus/ui` first, then compose the screen in `apps/web`.
4. Verify:
   - lint, check-types and build for `@nexus/ui` and `@nexus/web`;
   - a visual check against `get_screenshot`;
   - keyboard pass;
   - axe (once Playwright exists).

**B. Add or change a `@nexus/ui` component.** Follow `references/component-library.md`: API standards, variants via cva, a11y notes, export, and a usage check across `apps/web` (`grep -rn "@nexus/ui/<name>" apps`).

**C. Tokens and theme.** Follow `references/design-tokens-and-theming.md`. Pull values from Figma variables (`get_variable_defs`), never from memory, and update `style.css` in one focused change.

**D. Code → Figma (push a built screen back, or set up Code Connect).** Load `figma:figma-generate-design` (screens), `figma:figma-use` (before any `use_figma`), or `figma:figma-code-connect`. Only on explicit request, because it writes to the shared design file.

## References

| Task                                                       | Read                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------- |
| Figma file layout, MCP tool order, gotchas, Code Connect   | `references/figma-workflow.md`                       |
| ADR-014 tokens, Tailwind v4 theme, dark-first, fonts       | `references/design-tokens-and-theming.md`            |
| `@nexus/ui` structure, catalogue, API standards, placement | `references/component-library.md`                    |
| IA patterns, UI states, tables, forms, modals              | `references/ui-patterns.md`                          |
| WCAG 2.2 AA rules, keyboard, contrast, responsive, testing | `references/accessibility-and-responsive.md`         |
| Worked example: Status Badge + list screen from Figma      | `examples/component-implementation.md`               |
| Official docs                                              | `../senior-fullstack-engineer/references/sources.md` |

Labels match the hub: **Verified**, **Decided**, **Proposed**, **Recommended**. Figma facts are a **snapshot**: re-read the file before relying on a name or variant.
