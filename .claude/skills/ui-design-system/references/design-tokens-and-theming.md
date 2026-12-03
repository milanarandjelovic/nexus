# Design tokens and theming

## Verified state

- `tooling/tailwind-config/style.css` (`@nexus/tailwind-config`, export `./style.css`): a **Tailwind v4 CSS-first** theme. It has `@import "tailwindcss"`, `@custom-variant dark (&:is(.dark *))`, oklch CSS variables (`--background`, `--primary`, `--sidebar-*`, `--chart-*`, `--radius: 0.3rem`, shadows), and a `@theme inline` block mapping them to Tailwind colours. The header says "Minimal Neutral theme" (tweakcn). The fonts are DM Sans / Geist Mono. Deps: `tailwindcss ^4.1.13`, `tw-animate-css`.
- **`apps/web` doesn't consume it:** there's no `postcss.config.mjs`, no `@tailwindcss/postcss` and no `tailwindcss` dependency in web. Styling is starter CSS Modules.
- `prettier-plugin-tailwindcss` is in the shared Prettier config, so class order is sorted automatically.
- Geist Sans/Mono are bundled in `apps/web/src/app/fonts/` and exposed as `--font-geist-sans` / `--font-geist-mono` (`apps/web/src/app/layout.tsx`).
- `THEME_COOKIE_NAME = '__nexus_theme'` exists in `@nexus/constants`.

## Decided: ADR-014 visual identity

| Token group | Value (ADR-014 / Figma snapshot)                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Neutrals    | Tailwind **zinc** scale. Page `zinc-950`, cards `zinc-900`, borders `zinc-800`                                                 |
| Muted text  | **`zinc-500` overridden to `#84848e`** (Tailwind's is `#71717a`) for AA at 12–13 px. Never on `zinc-800`, use `zinc-400` there |
| Accent      | `accent-400` `#60a5fa` (links, focus), `accent-500` `#2563eb` (primary actions), `accent-600` `#1d4ed8` (hover/pressed)        |
| Status      | Tailwind emerald / amber / red / sky, plus custom **`violet-400` `#bb87fc` / `violet-200` `#dcd8fe`** for purple Status Badges |
| Destructive | Filled destructive buttons `red-600` `#dc2626`                                                                                 |
| Type        | **Geist**, 13 px base. Sizes and line-heights come from Figma text styles                                                      |
| Radii       | 2 / 4 / 8 / 10 / 14 px                                                                                                         |
| Focus       | 2 px `accent-400` ring on every interactive element                                                                            |

Pull exact names and any values not listed here from Figma with `get_variable_defs` (**Nexus** mode). Don't guess spacing, type sizes or shadows.

## Gap to close (one focused change, usually P1.1 shell)

The current `style.css` doesn't match ADR-014. It has no `accent` scale, uses DM Sans, `--radius: 0.3rem` and generic neutral oklch values. Rework it, don't layer on top of it:

```css
/* tooling/tailwind-config/style.css — shape, values from Figma variables */
@import 'tailwindcss';
@custom-variant dark (&:is(.dark *));

@theme {
  /* overrides + additions to Tailwind's palette — same names as Figma variables */
  --color-zinc-500: #84848e;
  --color-accent-400: #60a5fa;
  --color-accent-500: #2563eb;
  --color-accent-600: #1d4ed8;
  --color-violet-200: #dcd8fe; /* Nexus-specific, differs from Tailwind default */
  --color-violet-400: #bb87fc;

  --font-sans: var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-geist-mono), ui-monospace, monospace;

  /* radii: map 2/4/8/10/14 to the radius names used by the Figma variables (confirm names first) */
}

:root {
  /* semantic layer used by components (dark-first per IA) */
  --background: var(--color-zinc-950);
  --card: var(--color-zinc-900);
  --border: var(--color-zinc-800);
  --foreground: var(--color-zinc-50);
  --muted-foreground: var(--color-zinc-500);
  --primary: var(--color-accent-500);
  --ring: var(--color-accent-400);
  --destructive: var(--color-red-600);
}

@theme inline {
  --color-background: var(--background);
  --color-card: var(--card);
  --color-border: var(--border);
  --color-foreground: var(--foreground);
  --color-muted-foreground: var(--muted-foreground);
  --color-primary: var(--primary);
  --color-ring: var(--ring);
  --color-destructive: var(--destructive);
}
```

- **Referencing palette vars from `:root`:** Tailwind v4 may omit theme CSS variables that no utility uses. Use `@theme static { … }` for the palette, or give the semantic vars literal values, then confirm in the built CSS that `--color-zinc-950` and the others are present (check the installed Tailwind docs for `static`).
- **Overriding Tailwind defaults** (`zinc-500`, `violet-*`) is deliberate, so Figma names equal class names. Document it in a comment, because anyone expecting stock Tailwind values will be surprised.
- **Light mode:** Figma designs one dark theme (check the variable modes). Don't ship a light theme or a theme toggle without designs and an owner decision. Keep the `.dark` variant mechanism so it stays possible.
- Remove unused shadcn token groups (`--chart-*`, `--sidebar-*`) only after checking that no component uses them. Re-add them when a component needs them.
- Verify contrast for every text/background pair you introduce (see `accessibility-and-responsive.md`).

## Wiring Tailwind into `apps/web` (Proposed deps: ask first)

```js
// apps/web/postcss.config.mjs
export default { plugins: { '@tailwindcss/postcss': {} } }
```

```css
/* apps/web/src/app/globals.css (replace the template CSS) */
@import '@nexus/tailwind-config/style.css';
@source '../../../../packages/ui/src'; /* relative to this file: scan @nexus/ui for classes */
```

Add `@nexus/tailwind-config` (`workspace:*`), `tailwindcss` and `@tailwindcss/postcss` to web devDependencies. Without the `@source` line, classes used only in `@nexus/ui` get purged. Delete `page.module.css` and the template `globals.css` rules when the starter page is replaced, and don't mix CSS Modules with Tailwind in new code.

## Rules

- Components use **semantic** tokens (`bg-background`, `text-muted-foreground`, `border-border`, `bg-primary`, `ring-ring`). Use raw scale tokens (`zinc-*`, `accent-*`) only where the design calls a specific step, for example status colours via the Status Badge map.
- **No hex, rgb or arbitrary values** (`bg-[#123]`, `p-[13px]`) in components. If one is needed, it's a missing token. Add it to the theme, matching Figma.
- Merge classes with `cn()` (clsx + tailwind-merge) so a passed `className` overrides cleanly.
- Dark mode uses the class strategy (`.dark` ancestor). No `prefers-color-scheme` media queries in components.
- Motion: small durations, and respect `prefers-reduced-motion` (`motion-reduce:` variants). `tw-animate-css` is available.

## Sources

`../../senior-fullstack-engineer/references/sources.md`: Tailwind CSS v4 docs (theme variables, `@theme`, `@source`, dark mode), WCAG 2.2 contrast.
