# Development workflow

Extends `docs/development/WORKFLOW.md` (the authoritative version). Scale the ceremony to the task: a one-file fix needs steps 1, 3 and 4. A new domain slice needs all five.

## 0. Pick up work

- Tasks come from `docs/planning/TASK_BREAKDOWN.md` (IDs like `M0.1-B2`, `P1.4-S3b`). Respect their **Depends on / Blocks** lines. Don't start P1.x before M0.1 + M0.2 exist.
- Phase 1 domains follow the **S1–S5 slice**: S1 schema → S2 migration → S3 `queries/*` via `scoped(ctx)` → S4 Zod DTOs + actions/routes → S5 UI + lint/types/manual smoke.
- Screens and behaviour: `docs/product/IA_AND_SCREENS.md` (screen IDs like C1, I2, TM1-W).

## 1. Investigate

- [ ] Read the task row, every ADR it links, and the relevant architecture doc.
- [ ] Check `docs/PROJECT_STATUS.md` and the actual code. Prerequisites may be documented but not built.
- [ ] Find existing code to reuse: `grep -rn "<concept>" packages apps/web/src`.
- [ ] Trace the data flow: table → query → schema → server entry → component.
- [ ] List affected packages and their consumers (`grep -rn "@nexus/<pkg>" --include=package.json .`).
- [ ] Note regressions to watch (export-map changes, shared schema changes, migrations).
- [ ] If anything is ambiguous **and** the answer changes the design (e.g. a Proposed ADR), ask the user. Otherwise choose the documented default and state it.

## 2. Plan (non-trivial work)

Write a short plan covering:

```text
Goal / task id:
Layers touched:  [db schema] [migration] [queries] [schemas] [action/route] [UI] [tests] [docs]
Files to change / add:
Reuse:
Data model / migration notes:
API contract (input schema → output envelope, status codes):
Security notes (ctx source, validation, exposure):
Tests:
Risks / open questions:
```

Order of implementation is bottom-up: `@nexus/types`/`@nexus/constants` → `@nexus/schemas` → `@nexus/db` → `apps/web`.

## 3. Implement

- Follow `typescript-and-code-quality.md` conventions and the package boundaries in `monorepo-architecture.md`.
- Keep the diff focused. Note unrelated issues in the report instead of fixing them.
- New dependency, package, or pattern: get explicit approval first (see SKILL.md "Decisions").
- When adding a workspace dependency, update the consumer's `package.json` (`workspace:*`) and run `bun install`.
- Migrations: generate, **read the SQL**, migrate locally, and commit schema + migration together.
- Docs: if behaviour, scope, or a decision changed, update the relevant `docs/` file in the same change (`DECISIONS.md` for decisions, `PROJECT_STATUS.md` for what now exists, `TASK_BREAKDOWN.md` checkboxes if used).

## 4. Verify (actually run these)

```sh
bun x turbo run lint check-types build --filter=@nexus/web
bun x turbo run lint check-types build --filter=@nexus/<changed-pkg>   # each changed package
bun x turbo run test --filter=<pkg>                                    # once a test task exists
bun run format
```

Plus, as relevant:

- [ ] Migrations apply on a clean DB (`db:migrate`), and bootstrap still works.
- [ ] Imports resolve (no undeclared workspace deps; built packages rebuilt if their `dist` is consumed).
- [ ] Error paths exercised: invalid input → 400, other workspace → 404, stale version → 409.
- [ ] Security checklist in `authentication-and-security.md`.
- [ ] UI states: loading, empty, error, success, keyboard focus.
- [ ] Manual smoke in `bun x turbo run dev --filter=@nexus/web` for UI changes, if you can run it. Otherwise say it wasn't run.

**Never report a check as passing unless you ran it and saw it pass.** If something fails, report the output. If something could not run (no DB, no network), say exactly that.

## 5. Final engineering report (non-trivial changes)

```markdown
## What changed

<1–3 sentences, task id>

## Decisions

- <decision> — <why; alternatives rejected; ADR touched?>

## Files

- path — what/why

## Checks run

- `bun x turbo run lint check-types build --filter=@nexus/web` — ✅ / ❌ (paste failure)
- tests — ran X / not available yet

## Known limitations / follow-ups

- …
```

## Git and pull requests (Recommended)

- Commit or push only when asked. Check `git status` and branch names first (`git branch -a`). The repo's main branch is `main`. Never work directly on it, and use a short-lived branch per task: `feat/m0.1-a-scaffold-db`, `fix/p1.4-timer-race`.
- **Conventional Commits:** `<type>(<scope>): <imperative subject>`. Types: `feat|fix|chore|docs|style|refactor|test|perf|build|ci`. The scope is the package or domain (`db`, `web`, `schemas`, `invoices`). Mention the task id in the body.
- One logical change per commit. Schema and its migration go in the **same** commit. Never commit `.env*`, secrets or generated build output.
- A PR description covers: goal and task id, what changed, the decisions and why, screenshots for UI, migration notes (expand/contract step?), checks run with results, and follow-ups.
- AGENTS.md contains a Turbo-managed guidance block. Leave it in place and committed.

## Code review standard

Use this when reviewing your own diff before reporting, or someone else's (the built-in `/code-review` finds bugs; this is the Nexus-specific bar). Order by severity:

1. **Correctness and data safety:** tenancy (ctx-only workspace, composite FKs, 404s), money as decimal strings, transactions + `activity_logs`, invoice immutability, migration safety.
2. **Security:** the checklist in `authentication-and-security.md`.
3. **Contracts:** envelope, status codes and error codes (`api-conventions.md`). Backward compatible across one deploy.
4. **Tests:** the right layer, the critical paths covered, a regression test for fixes, and they actually ran.
5. **Design:** fits the module boundaries (`architecture-principles.md`), no premature abstraction, no new dependency without approval.
6. **UX states and a11y:** loading, empty, error, success, keyboard, labels.
7. **Readability:** names from the domain language, small functions, comments explain _why_.

Label findings `blocker` / `should-fix` / `nit`. Don't block on style that Prettier or ESLint already own.

## Writing an ADR

Write an ADR when a decision is durable and hard to reverse: a new dependency category, a pattern change, a scope change, a security-relevant choice, or a reversal of an existing ADR.

- Append to `docs/DECISIONS.md` with the next number, matching the existing format:

```markdown
## ADR-0NN — <Decision title>

- **Status:** Proposed (YYYY-MM-DD) — <who decides>
- **Context:** <forces, constraints, what breaks without a decision>
- **Decision:** <what we will do, concretely>
- **Not chosen:** <alternatives and why not> (optional)
- **Consequences:** <what changes; docs/tasks affected; follow-ups>
```

- An agent writes ADRs as **Proposed**. Only the owner moves one to Accepted. Never edit history: supersede with a new ADR and cross-link.
- Update `docs/PROJECT_STATUS.md` ("Awaiting owner decision") and any affected docs (`TASK_BREAKDOWN.md`, architecture pages).

## Refactoring and technical debt

- Refactor in **separate** commits or PRs from behaviour changes, with tests green before and after.
- Prefer small, reversible steps (rename → move → extract) over rewrites. Use expand/contract for anything touching data or public contracts.
- Track debt you introduce with `// DEBT(<task-id>): <why> — remove when <condition>` and list it in the report. No debt on tenancy, money, auth or migrations.

## Working as an AI agent

- **Ground every API in the installed version:** bundled Next docs (`node_modules/next/dist/docs`), bundled Turbo docs, the installed package types, or context7 for libraries. Training memory is not a source.
- **Never invent** file paths, scripts, env vars, table names or ADR numbers. Search for them, and if they don't exist, say so.
- **State uncertainty.** Separate "verified", "decided" and "assumed" in plans and reports.
- **Don't loop:** if the same fix fails twice, stop, re-read the error and the code, and change approach or ask.
- **Respect approval gates:** dependency installs, new packages, Proposed ADRs, destructive DB operations, commits and pushes.

## Sources

`sources.md`: Conventional Commits, Architecture Decision Records (adr.github.io), expand/contract (Fowler, ParallelChange).
