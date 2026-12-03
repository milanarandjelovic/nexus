# Figma workflow

## The file (snapshot 2026-12-03; re-check with `get_metadata`)

- **File key `9dd618EQygb6TXtP9S6mni`** ("Nexus"): `https://www.figma.com/design/9dd618EQygb6TXtP9S6mni/Nexus`.
- **Page 02 Design System** (node `5:10`) holds the components, in category columns: _Icons · Actions · Overlays & feedback_ | _Form controls_ | _Data display · Tables_ | _Navigation & shell · Time tracking_ | _Brand · Deprecated · A11y_.
- **Pages 03–15** hold screens per module (e.g. page **09 Projects & Time**: _TM1 — Time /time_, _TM1 · Timesheet — week grid_, _P2 · Time tab_). **15 Prototype · H3 flows** holds copies of key screens.
- **Variable modes:** **Nexus** (current, ADR-014) and **Linear (archived)**. Always read the **Nexus** mode.
- Accessibility rules live in the DS page section _Accessibility · audit H4_ (keyboard paths, contrast, focus).
- Screen frames are named with IA screen IDs (A1, S1, W0, D1, C1–C3, P2, TM1, I1–I4, ST2…). Use the same IDs in code comments and PRs.

## Tool order (MCP)

1. **`create_session`** with the file key and a short task description, before any other file tool. Reuse the returned session id on later calls.
2. **Locate:** `search_design_system` (components, variables, styles) or `get_metadata` (page and frame tree, ids).
3. **Before `get_design_context`, load the `figma:figma-design-to-code` skill** (mandatory). Then `get_design_context` with `fileKey` + `nodeId` (convert `-` to `:` from URLs).
4. **Tokens:** `get_variable_defs` on the frame or component, to get the exact variable names and values.
5. **Visual check:** `get_screenshot` of the node, compared against your rendered result.
6. **Code Connect** (once components exist): `get_code_connect_map` / `get_code_connect_suggestions`, then `figma:figma-code-connect` before mapping.
7. **Writing to Figma** (`use_figma`, `generate_figma_design`): only on explicit request. Load `figma:figma-use` (and `figma:figma-generate-design` for screens) first.

If you had to correct or work around a Figma tool result, call `send_feedback` briefly, then carry on.

## Mapping Figma → code

| Figma                                               | Code                                                                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Variable (e.g. `zinc-950`, `accent-500`)            | Theme token in `tooling/tailwind-config/style.css` with the **same name** (`bg-zinc-950`, `bg-accent-500`)           |
| Semantic usage (page bg, card, border, muted text)  | Semantic CSS var (`--background`, `--card`, `--border`, `--muted-foreground`) pointing at the variable               |
| Component + variant properties                      | `@nexus/ui` component + `cva` variants with the same property names (`Inset=Page\|Card` → `inset: 'page' \| 'card'`) |
| Slots (e.g. Table → Header/Rows, Table Row → Cells) | `children` / named slot props (composition, not config)                                                              |
| Auto layout gap/padding                             | Tailwind spacing tokens. If a Figma value is off-scale, ask or round to the scale and note it                        |
| Text styles                                         | Type tokens (size/line-height/weight) defined once in the theme                                                      |
| Icons                                               | One icon library (Proposed: lucide via shadcn). Match by meaning. Decorative icons get `aria-hidden`                 |

Don't copy absolute positioning, fixed widths from mock data, or generated class soup from `get_design_context`. Rebuild with flex/grid and tokens.

## Known file conventions and gotchas (from previous Figma work)

- **Tables use slots:** `Table` (Header + Rows slots) > `Table Header Row` / `Table Row` (Cells slot; **Inset** = Page (24 px padding / 16 gap) or Card (16 px / 12 gap); **State** variants) > `Table Cells`. Some card tables override the gap to 12. Mirror this as composable components, not one mega-table.
- **Status Badge purple** uses custom `violet-400` `#bb87fc` / `violet-200` `#dcd8fe` (different from Tailwind's default violets, see tokens).
- **Inputs** are intentionally unstyled for line-height (auto), to keep their size.
- **Only Google icon colours are raw** (brand colours). Everything else is tokenised.
- **Docs-only components:** _Flow Step_ and _Flow Header_ (page 14 Flows) document flows. **Don't build them in code.**
- **Deprecated** column: don't implement anything from it.
- Plugin API gotchas (only for `use_figma` writes):
  - `getInstancesAsync` only sees loaded pages.
  - Moving a hidden instance into a slot drops it, so unhide it first.
  - Instances inside hidden layers don't load children.
  - Resize overrides on instance sub-layers don't stick in auto layout.
  - Scripts roll back fully on throw, so verify-then-throw is safe.

## Design ↔ code sync discipline

- Code follows Figma for **look**. ADRs and IA follow the product for **behaviour**. If a design is missing a state (loading, empty, error, disabled, focus), build it from the patterns in `ui-patterns.md` and tell the owner so Figma can be updated. Don't invent a new visual language.
- When code reveals a design problem (contrast fails, target too small, off-scale spacing), report it with the node id. Don't silently deviate.
- Record mapping decisions (new token, renamed variant) in the PR, plus Code Connect once it is set up.

## Prompt checklist for generating new designs

Use `docs/product/IA_AND_SCREENS.md` → "Figma / MCP prompt checklist": V1 scope, workspace chrome (no switcher), nav order, screen IDs, one logo from business settings, and exclusions (registration, team, billing, client portal).
