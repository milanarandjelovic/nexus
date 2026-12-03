# Nexus — agent context

Instructions for AI coding agents working in this repository.

## Product and planning

- Read **`docs/README.md`** for orientation.
- Feature intent and acceptance criteria live in **`docs/vision.md`**, **`docs/roadmap.md`**, and **`docs/planning/MASTER_IMPLEMENTATION_PLAN.md`** — not in this file.
- Pick up work from **`docs/planning/TASK_BREAKDOWN.md`** (small task IDs, e.g. M0.1-B2).
- UI / Figma scope: **`docs/product/IA_AND_SCREENS.md`**.
- Implementation workflow: **`docs/development/WORKFLOW.md`**.

## Agent skills

- Engineering standards, workflow, and per-topic references: **`.claude/skills/senior-fullstack-engineer/SKILL.md`**.
- CI, Docker, deployment, backups, monitoring: **`.claude/skills/devops-release-engineer/SKILL.md`**.
- Figma ↔ code, design tokens, `@nexus/ui`, UI patterns, accessibility: **`.claude/skills/ui-design-system/SKILL.md`**.

## Repo conventions

- **Scope:** `@nexus/*` workspace packages; Bun + Turborepo.
- **Primary app:** `apps/web` (`@nexus/web`) — Next.js with **`src/app/`**.
- **Shared code:** `packages/db`, `packages/constants`, `packages/types`, `packages/schemas`, `packages/ui`; configs in `tooling/`.
- **Database:** Drizzle ORM in `@nexus/db` (`packages/db`) — not in `apps/web`.
- **Imports in apps:** `@/*` → `apps/web/src/*` where configured.
- **Stack (data layer):** PostgreSQL, Drizzle Kit, postgres.js, Auth.js in `apps/web`, Zod in `@nexus/schemas` — **not** Prisma or Supabase ORM.

## V1 guardrails (details in `docs/`)

Nexus V1 is a **private solo-freelancer** app: one owner, one workspace, **no** public signup, client login, team invites, or SaaS billing.

- **Tenancy:** Business tables use **`workspace_id`**; scope in `@nexus/db` queries via server-resolved context (`resolveWorkspaceContextForUser`) — never trust client-supplied workspace IDs alone.
- **Auth:** Owner provisioned with **`db:bootstrap`** + **`OWNER_EMAIL`**; private login only — see `docs/architecture/AUTHENTICATION_AND_SECURITY.md`.
- **Roles:** Only **`owner`** is active in V1 — no RBAC enforcement; matrix is future-only — see `docs/architecture/ROLES_AND_PERMISSIONS.md`.
- **ADRs:** `docs/DECISIONS.md`.

## Commands

```sh
bun install
bun x turbo run dev          # all persistent dev tasks
bun x turbo run lint check-types build --filter=@nexus/web
# when @nexus/db exists and you changed it:
# bun x turbo run lint check-types build --filter=@nexus/db
bun run format
```

---

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
