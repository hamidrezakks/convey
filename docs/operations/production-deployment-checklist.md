# Production Deployment Checklist

Pre-launch operational checklist for running Convey in multi-replica production deployments. Complete each section against your staging/production cluster before routing live traffic.

## 1. Pre-Release Database & Queue Baseline

Convey is pre-1.0 (`apps/server/src/db/migrations/` holds canonical `CREATE` files). Do not run upgrade patches across incompatible pre-release schemas.

1. Verify canonical schema integrity before building artifacts:
   ```bash
   bun run db:check
   ```
2. Provision a clean PostgreSQL 18 database and apply the canonical schema:
   ```bash
   bun run db:migrate
   ```
3. Provision DragonflyDB `v1.40.1` with fresh queue state and **without** `--cache_mode=true` (cache eviction drops BullMQ job/lock keys and idempotency records). Required Dragonfly flags:
   ```bash
   dragonfly \
     --maxmemory=1gb \
     --proactor_threads=4 \
     --keys_output_limit=10000 \
     --default_lua_flags=allow-undeclared-keys
   ```
   - Ensure `maxmemory / proactor_threads >= 256MiB`.
   - Use `maxmemory-policy noeviction` semantics (`--cache_mode` omitted/false).

## 2. Container Topology & Multi-Replica Roles

Deploy API and background worker tiers separately via `CONVEY_ROLE` (`apps/server/src/bootstrap.ts`):

| Role | `CONVEY_ROLE` | Responsibilities | Scaling / Locks |
| --- | --- | --- | --- |
| API replicas | `api` | HTTP ingress, `/v1/*`, `/health*`, `/metrics`, DB/Redis validation | Horizontally scalable; skips partition DDL, BullMQ workers (`autorun: false`), and background loops; `/health` reports `partitions: "skipped"` |
| Worker replicas | `worker` | BullMQ dispatch/send/webhook/fallback/callback/outbox workers, partition maintenance | Coordinate partition creation (`24003`) and outbox pruning (`24004`) via PostgreSQL transaction advisory locks; expose probe-only HTTP server (`/health*`, `/metrics`) |
| Single-node (dev/small) | `all` | Runs both HTTP ingress and workers in one process | Use advisory locks safely if scaled, though `api` + `worker` split is recommended in production |

## 3. Required & Hardening Environment Variables

Fail-closed defaults are enforced when `NODE_ENV=production` (`apps/server/src/config/env.ts`, `apps/plugins/src/index.ts`).

| Variable | Recommended Production Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables fail-closed auth, prod error sanitization, encryption key validation, and Swagger/chaos/seed-all blocks |
| `CONVEY_REQUIRE_AUTH` | `true` | Startup throws if set to `false` in production |
| `PAYLOAD_ENCRYPTION_KEY` | Unique secret (`>= 32` chars) | Rejects missing, short, or legacy default keys in production; manage key ring per `docs/operations/payload-key-management.md` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins (e.g. `https://app.example.com`) | Required on both `server` and `plugins`; empty list rejects cross-origin browser requests (`allow-origin` omitted) |
| `METRICS_AUTH_TOKEN` | Strong random bearer token | Protects `GET /metrics` with timing-safe `Authorization: Bearer <token>` check; returns `401`/`503` if missing or mismatched |
| `ENABLE_SWAGGER` | `false` (default in prod) | Keep disabled unless intentionally exposing API docs behind internal auth |
| `CONVEY_ALLOW_PRIVATE_PROXY` | `false` | Keeps `testProxyConnectivity()` SSRF guard blocking private/loopback proxy hosts; HTTPS + public targets remain strictly enforced |
| `MAX_BODY_BYTES` | `1048576` (1 MiB) | Default HTTP payload limit on `server` and `plugins` |
| `MAX_BULK_BODY_BYTES` | `5242880` (5 MiB) | Body limit for `POST /v1/messages/bulk` and `/v1/messages/bulk/` |
| `INGRESS_RATE_LIMIT_PER_MIN` | `600` (tune to traffic) | Per-IP ingress limiter backed by DragonflyDB (fails open on cache error) |
| `UNSUBSCRIBE_RATE_LIMIT_PER_MIN` | `60` (on `plugins`) | Per-IP limiter for `POST /unsubscribe`; empty env falls back to `60` |
| `SHUTDOWN_READINESS_GRACE_MS` | `2000` (default in prod) | Time after flipping `/health/readiness` to non-ready (`503`) before draining HTTP connections |
| `SHUTDOWN_DRAIN_TIMEOUT_MS` | `10000` | Max wait for `server.stop(false)` and worker drain before forceful `server.stop(true)` |
| `API_KEY_CACHE_TTL_MS` | `0` (uncached) or `15000`–`30000` | Opt-in in-memory API key cache clamped to `apiKeys.expiresAt`; invalidates immediately via Redis PubSub `auth:invalidate` and `POST /v1/admin/api-keys/:id/revoke` |

## 4. Load Balancer, Reverse Proxy & Probes

- **Strip spoofable client IP headers:** Configure your ingress LB/reverse proxy (Nginx, Envoy, ALB, Cloudflare) to strip incoming client-supplied `X-Forwarded-For` and `X-Real-IP` headers and append the real edge client IP before forwarding to `server` and `plugins`.
- **Health probes & `Dockerfile` healthchecks:**
  - `server` (`:3000`): Readiness -> `GET /health/readiness`, Liveness -> `GET /health/liveness`.
  - `web` (`:5173`): `GET /` (configured in `Dockerfile` `HEALTHCHECK`).
  - `plugins` (`:3001`): `GET /health` (configured in `Dockerfile` `HEALTHCHECK`).
- **Graceful termination window:** Set orchestrator `terminationGracePeriodSeconds` / Compose `stop_grace_period` >= `(SHUTDOWN_READINESS_GRACE_MS + SHUTDOWN_DRAIN_TIMEOUT_MS + worker drain)` (at least `25s` recommended) so containers do not receive `SIGKILL` mid-drain.
- **Metrics scraping:** Configure Prometheus with `Authorization: Bearer <METRICS_AUTH_TOKEN>` on `/metrics` for both API and worker replicas.

## 5. Providers, Privacy & Key Revocation

- **Provider pricing:** Every enabled provider record in production MUST define valid `pricing` metadata; missing or malformed pricing fails closed with permanent error (`MISSING_PRICING_CONFIG` / `INVALID_PRICING_CONFIG`) instead of silently charging `$0`.
- **Active health probing:** Flagship providers (`resend`, `sendgrid`, `postmark`, `twilio`, `slack` with `botToken`) perform read-only, non-billable `probeHealth` checks; webhook-only `slack` and adapters without read-only endpoints fail closed with `unsupported: true`.
- **PII & crypto-shredding:** Messages store masked recipients (`pii-redaction.ts`) and stripped channel metadata outside `metadata._encryptedEnvelope`. Revoking a recipient key renders historical plaintext unrecoverable (`[SHREDDED]`).
- **Immediate API key revocation:** Use `POST /v1/admin/api-keys/:id/revoke` (tenant/team-scoped `ORG_ADMIN`, idempotent, audit-logged) rather than manual DB updates alone when `API_KEY_CACHE_TTL_MS > 0`.

## 6. Pre-Launch Verification Gate

Run against the release candidate build/image before go-live:

```bash
bun run db:check
bun run qualification:access:check
bun run biome:check
bun run typecheck
bun run build
bun run test:plugins
bun run test:web
bun run test:gateway
bun run test:sdks
bun run test:server:ci
bun test apps/server/tests/hardening
bun run qualification:recovery
bun run qualification:containers
```
