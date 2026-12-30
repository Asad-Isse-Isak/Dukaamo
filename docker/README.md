# Docker (local infrastructure)

Phase 1 provides Postgres + Redis via root `docker-compose.yml`.

```bash
pnpm docker:up
pnpm docker:logs
pnpm docker:down
```

API and frontends run on the host in development (see root README). Containerizing the API for local use can be added later without changing app boundaries.
