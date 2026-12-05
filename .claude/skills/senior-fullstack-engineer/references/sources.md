# Authoritative sources

Prefer sources in this order: **(1) docs bundled with the installed version** → **(2) official docs below** → **(3) the package's own README or types.** Don't rely on blog posts, old tutorials or training memory for API details. If an official page has moved, search the vendor's site. Don't guess a replacement URL.

## Bundled with installed packages (match the exact versions in this repo)

| Tool           | Location (resolve with `node -p "require.resolve('<pkg>/package.json')"` from the consuming workspace)                                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js 16.5.0 | `…/node_modules/next/dist/docs/` (`01-app/…`). Key guides: `data-security.md`, `authentication.md`, `content-security-policy.md`, `server-actions.md`, `caching-without-cache-components.md`, `self-hosting.md`, `production-checklist.md`, `ci-build-caching.md`, `instrumentation.md`, `open-telemetry.md` |
| Turborepo 2.11 | `…/node_modules/turbo/docs/` (required reading before turbo.json changes, per AGENTS.md)                                                                                                                                                                                                                     |

## Frameworks and languages

- React: https://react.dev/reference/react
- Next.js (online, for versions other than the installed one): https://nextjs.org/docs
- TypeScript Handbook: https://www.typescriptlang.org/docs/handbook/intro.html
- Zod: https://zod.dev
- Tailwind CSS: https://tailwindcss.com/docs
- shadcn/ui: https://ui.shadcn.com/docs and Radix Primitives: https://www.radix-ui.com/primitives/docs/overview/introduction
- Bun (runtime, workspaces, test runner): https://bun.sh/docs, test runner https://bun.sh/docs/cli/test, DOM testing https://bun.sh/docs/test/dom

## Data

- PostgreSQL 16: https://www.postgresql.org/docs/16/
  - Constraints `ddl-constraints.html`, Indexes `indexes.html` (partial: `indexes-partial.html`), Explicit locking `explicit-locking.html`, Transaction isolation `transaction-iso.html`, Error codes `errcodes-appendix.html`, EXPLAIN `using-explain.html`, `pgstatstatements.html`, Date/time functions incl. `AT TIME ZONE` `functions-datetime.html`, Privileges `ddl-priv.html`, Backup `backup.html`
- Drizzle ORM: https://orm.drizzle.team/docs/overview, Drizzle Kit: https://orm.drizzle.team/docs/kit-overview
- postgres.js: https://github.com/porsager/postgres
- pg-boss (if ADR-018 is accepted): https://github.com/timgit/pg-boss

## Auth and security

- Auth.js: https://authjs.dev, Drizzle adapter: https://authjs.dev/getting-started/adapters/drizzle
- OWASP Top 10: https://owasp.org/Top10/
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
- OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/ (Authentication, Password Storage, Session Management, CSRF Prevention, Content Security Policy, File Upload, REST Security, Logging, Secrets Management)
- HTTP semantics (status codes, `Retry-After`): RFC 9110 https://www.rfc-editor.org/rfc/rfc9110

## Accessibility and performance

- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- WAI-ARIA Authoring Practices: https://www.w3.org/WAI/ARIA/apg/
- Core Web Vitals: https://web.dev/articles/vitals
- axe-core: https://github.com/dequelabs/axe-core

## Testing

- Playwright: https://playwright.dev/docs/intro (authentication `auth`, `best-practices`, `accessibility-testing`)
- Testing Library (React): https://testing-library.com/docs/react-testing-library/intro/

## DevOps and operations

- Docker: https://docs.docker.com/ (build best practices, multi-stage builds)
- GitHub Actions: https://docs.github.com/en/actions (PostgreSQL service containers, caching), setup-bun: https://github.com/oven-sh/setup-bun
- Twelve-Factor config: https://12factor.net/config
- Google SRE book, monitoring and alerting: https://sre.google/sre-book/monitoring-distributed-systems/
- Sentry for Next.js (if chosen): https://docs.sentry.io/platforms/javascript/guides/nextjs/
- OpenTelemetry: https://opentelemetry.io/docs/

## Architecture and process

- Bounded context: https://martinfowler.com/bliki/BoundedContext.html
- Monolith first: https://martinfowler.com/bliki/MonolithFirst.html
- Expand/contract (parallel change): https://martinfowler.com/bliki/ParallelChange.html
- Architecture Decision Records: https://adr.github.io/
- Conventional Commits: https://www.conventionalcommits.org/en/v1.0.0/
