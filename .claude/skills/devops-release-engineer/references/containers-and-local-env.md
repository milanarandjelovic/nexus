# Containers and local environment

## Local services (Decided images, Recommended compose file)

`docs/development/LOCAL_SETUP.md` documents `docker run` for **postgres:16** and **minio/minio**. A compose file makes that one command and adds a separate test database. Confirm with the owner before adding it.

```yaml
# compose.yaml (repo root) — local development only
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres # local-only credentials
      POSTGRES_DB: nexus
    ports: ['5432:5432']
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./tooling/docker/postgres-init:/docker-entrypoint-initdb.d:ro # e.g. CREATE DATABASE nexus_test;
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres']
      interval: 5s
      retries: 10
  minio: # only once M0.3 storage (ADR-019) is accepted
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minio
      MINIO_ROOT_PASSWORD: minio12345
    ports: ['9000:9000', '9001:9001']
    volumes: [miniodata:/data]
volumes:
  pgdata: {}
  miniodata: {}
```

- Local credentials are fine in compose **only** because they're local. Production values never appear in the repo.
- Pin image majors (`postgres:16`). Upgrading the Postgres major is a deliberate change (dump/restore or `pg_upgrade`), never a casual tag bump.
- The app itself runs on the host with `bun x turbo run dev`. Containerising the dev server isn't needed.

## Production image (Proposed: only if hosting is container-based)

If the app is deployed as a container (not Vercel), use Next's **standalone output** (bundled `03-api-reference/05-config/01-next-config-js/output.md`, `02-guides/self-hosting.md`).

```js
// apps/web/next.config.js — ESM ("type": "module"), so no __dirname
import { fileURLToPath } from 'node:url'

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)), // include workspace packages
}
export default nextConfig
```

With the tracing root at the monorepo root, the server entry ends up at `.next/standalone/apps/web/server.js`. `public/` and `.next/static/` are **not** copied automatically.

```dockerfile
# Dockerfile (repo root) — illustrative; verify paths after the first build
FROM oven/bun:1.3.8 AS build
WORKDIR /repo
COPY . .
RUN bun install --frozen-lockfile
# build-time env: only non-secret NEXT_PUBLIC_* values (they are inlined into the client bundle)
RUN bun x turbo run build --filter=@nexus/web

FROM node:24-slim AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN useradd --system --uid 1001 nexus
COPY --from=build --chown=nexus /repo/apps/web/.next/standalone ./
COPY --from=build --chown=nexus /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=nexus /repo/apps/web/public ./apps/web/public
USER nexus
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
```

Rules:

- **A `.dockerignore`** that excludes `node_modules`, `.next`, `.turbo`, `.git` and `**/.env*`. Secrets must never enter the build context.
- **One image, many environments:** runtime config comes from env at start. Avoid `NEXT_PUBLIC_*` for anything environment-specific, because those values are baked in at build. Read server env at request time (the self-hosting guide shows `connection()`).
- **Non-root user, slim base, pinned tags.** Scan the image if the registry offers it.
- **Migrations aren't run by the app container** (see `deployment-and-release.md`). Use a separate one-off command or job image that includes the migrator.
- **Multiple instances:** Next's cache is per-instance on local disk. For more than one instance, read "Multi-Instance Cache Coordination" in the self-hosting guide. V1 normally runs one instance.
- **Worker** (if ADR-018 picks pg-boss): the same image with a different `CMD` (the worker entry), so code and schema versions match.

## Verify

`docker build .`, then `docker run` with a local `.env` file passed via `--env-file` (never baked in). Hit `/api/health` and log in against the local DB. Report what you ran.
