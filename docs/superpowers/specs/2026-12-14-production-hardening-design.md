# Production Hardening & Multi-Replica Launch Readiness

- **Date**: 2026-12-14
- **Status**: Draft for review
- **Scope**: Pre-launch hardening across `apps/server`, `apps/plugins`, `apps/web`, PostgreSQL canonical schema, DragonflyDB/BullMQ configuration, Dockerfiles/Compose, root & workspace dependency manifests (`package.json`, `bun.lock`, `apps/gateway/go.mod`), and operational tests

---

## 1. Goals, Scope & Architecture Context

This specification defines the pre-launch hardening required to run Convey safely in a **multi-replica containerized production topology** (Kubernetes, Docker Swarm, ECS, or load-balanced Compose) under **Approach A: In-Place Surgical Hardening with Clean Runtime Boundaries**.

### Architectural & Policy Constraints
- **Target Topology**: Multi-replica HTTP API and background worker containers behind a load balancer / reverse proxy, sharing PostgreSQL 18 and DragonflyDB (Redis-compatible store).
- **Pre-Release Schema Policy**: Per `.agents/AGENTS.md` and `docs/operations/schema-baseline.md`, Convey has not cut v1 yet. Canonical `CREATE` definitions in `apps/server/src/db/migrations/*.sql` are edited directly; no `ALTER TABLE` upgrade patches or speculative forward-migration runners are added in this scope.
- **Standalone & Code Standards**: All workspace packages remain 100% standalone and must pass `bun run biome:check`, `bun run typecheck`, `bun run db:check`, and `bun run qualification:access:check`.

### Out of Scope
- Freezing the v1 schema baseline and implementing the post-release forward-migration runner (deferred to the explicit v1 release cut).
- Live vendor account certification sends (operator release gate using vendor credentials/spend).
- Implementing the customer directory service behind `apps/gateway`.
- Marketing site changes under `apps/website`.

---

## 2. Data Store Safety, Indexes, Queue Retention & Worker Reliability

### 2.1 DragonflyDB `noeviction` & Compose Hygiene
- **`docker-compose.yml` & `docker-compose.resources.yml`**:
  - Pin the DragonflyDB image to an explicit stable `v1.x` release tag (overridable via `DRAGONFLY_IMAGE`) instead of `:latest`.
  - Remove `--cache_mode=true` so DragonflyDB enforces `noeviction` semantics required by BullMQ and `IdempotencyService`.
  - Add configurable memory bounds (`--maxmemory=${DRAGONFLY_MAXMEMORY:-1gb}`) alongside `--keys_output_limit=10000`.
- **`docker-compose.service.yml`**:
  - Keep production service definitions free of `mock-gateway` dependencies and free of default `mock_*` provider credentials.

### 2.2 Bounded BullMQ Job Retention
Unbounded completed/failed job hashes exhaust DragonflyDB memory over time. Configure shared bounded retention defaults:

```ts
export const DEFAULT_QUEUE_JOB_OPTIONS = {
  removeOnComplete: { age: 3600, count: 10_000 },
  removeOnFail: { age: 604_800, count: 50_000 },
} as const;
```

- **`apps/server/src/queues/queue-definitions.ts`**: Add `defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS` to `defaultQueueOptions` (covering `dispatchQueue`, `dispatchHighQueue`, `dispatchNormalQueue`, `dispatchBulkQueue`, `providerSendQueue`, `fallbackRetryQueue`, `webhookIngestQueue`, `callbackQueue`, and `customerWebhookDispatchQueue`).
- **`apps/server/src/queues/provider-queues.ts`**: Apply `defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS` in both `getProviderSendQueue()` and `getProviderWebhookQueue()`.
- **`apps/server/src/queues/workers/outbox-relay.worker.ts`** (`dispatchWebhookRecords`): Replace `removeOnFail: false` with `removeOnFail: { age: 604_800, count: 50_000 }` and keep `removeOnComplete: { age: 3600, count: 10_000 }`.
- **`apps/server/src/modules/messaging/cascade-manager.ts`** (`scheduleNextStep`): Replace `removeOnFail: false` with `removeOnFail: { age: 604_800, count: 50_000 }`.

### 2.3 Canonical PostgreSQL Indexes
Edit the canonical `CREATE` migrations directly so hot polling paths use index scans:
- **`apps/server/src/db/migrations/0009_messages.sql`**:
  - Update `idx_messages_state_scheduled` from `WHERE state = 'accepted'` to `WHERE state = 'scheduled'` so `promoteScheduledMessages()` (`WHERE state = 'scheduled' AND created_at >= ... AND scheduled_at <= ...`) matches the partial index.
- **`apps/server/src/db/migrations/0012_outbox.sql`**:
  - Replace `idx_outbox_pending_relay` with `CREATE INDEX IF NOT EXISTS idx_outbox_pending_relay ON outbox (shard_id, available_at) WHERE state = 'pending';`.
  - Replace `idx_outbox_processing_lease` with `CREATE INDEX IF NOT EXISTS idx_outbox_processing_lease ON outbox (shard_id, locked_at) WHERE state = 'processing';`.
  - Both align with the 16-shard `FOR UPDATE SKIP LOCKED` query in `processOutboxBatchForShard()`.

### 2.4 Real Circuit-Breaker Recovery & Boot Loop Cleanup
Currently, `SelfHealingEngine` (`apps/server/src/modules/providers/core/self-healing.ts`) sleeps `30ms` and unconditionally marks providers healthy, while `ProviderRegistry.probeProviderHealth()` falls back to `isWorkable()` (an in-memory config check) and returns `healthy: true`. Both loops close `OPEN` circuits every 10–30 seconds even during real provider outages, breaking failover and preventing `ConveyProviderCircuitOpen` alerts (`for: 5m` in `docs/operations/prometheus-rules.yml`) from firing.

- **`apps/server/src/bootstrap.ts`**:
  - Remove `selfHealingEngine.startSelfHealingLoop()`.
  - Remove unconditional `geoReplicationManager.startHeartbeatLoop()` and the hardcoded dummy `consensusAuditGuard.auditAndHealState(...)` startup call.
  - Keep `SelfHealingEngine`, `GeoReplicationManager`, and `ConsensusAuditGuard` classes/singletons exported so existing unit tests remain valid.
- **`apps/server/src/modules/providers/core/provider-registry.ts`**:
  - Update `probeProviderHealth()` return type to `{ healthy: boolean; latencyMs: number; message?: string; unsupported?: boolean }`.
  - When `adapter.probeHealth` is **not** implemented, return `{ healthy: false, latencyMs, unsupported: true, message: 'Provider adapter does not implement active health probing' }` instead of calling `isWorkable()` and returning `healthy: true`.
  - In `checkDegradedProvidersSelfHealing()`, call `providerCircuitBreaker.recordSuccess(providerId)` and restore `ProviderState.ACTIVE` **only** when `probeRes.healthy && !probeRes.unsupported`. Otherwise leave the circuit in its current state so `ProviderCircuitBreaker` (`resetTimeoutMs` -> `HALF_OPEN` -> `GradualRampController`) governs recovery on real traffic.
- **`apps/server/src/modules/admin/admin.service.ts`**:
  - Update `triggerCanaryProbe(providerId)` to delegate to `ProviderRegistry.probeProviderHealth(providerId)` instead of `selfHealingEngine.executeSyntheticProbe(providerId)`.

### 2.5 Worker Exception Classification & Upfront Pricing Validation
In `apps/server/src/queues/workers/provider-send.worker.ts`, `processProviderSendJob()` currently catches all thrown errors into `handleSendException()`, which inserts a `message_attempts` row and returns without updating `messages.state`, triggering fallbacks, or retrying — leaving messages stuck in `dispatched` permanently.

- **Pre-send vs. Post-send Exception Handling (`provider-send.worker.ts`)**:
  - Track `let providerCallStarted = false` (set immediately before `adapter.send(...)`) and `let reservationId: string | undefined`.
  - **Deterministic configuration/validation failures** (e.g., missing `pricing` in production, `Invalid provider credential envelope`): call `handlePermanentFailure()` so `messages.state` transitions to `failed` (when no active sibling attempt remains), `ATTEMPT_FAILED` event is recorded, and `msg.fallback` rules execute.
  - **Unexpected pre-send errors** (`!providerCallStarted`): if `reservationId` was acquired, settle via `BudgetService.settle(reservationId, 'released')`; then route through `handleTransientFailure()` when `data.attemptNo < 3`, or `handlePermanentFailure()` when attempts are exhausted.
  - **Unexpected post-send errors** (`providerCallStarted === true`): retain `reservationId` (ambiguous provider outcome — must not auto-release or auto-retry to avoid duplicate delivery), record a `MessageState.FAILED` attempt with `ErrorCategory.UNKNOWN` and an `ATTEMPT_FAILED` event, and transition `messages.state` to `failed` using the same `NOT EXISTS` active-sibling guard as `handlePermanentFailure()`.
- **Upfront Pricing Validation (`admin.service.ts` & `bootstrap.ts`)**:
  - In `adminService.registerProvider()`: when `env.NODE_ENV === 'production'`, reject registration with a validation error if neither `data.unitCost` nor a valid `config.pricing` is supplied.
  - In `bootstrapService()`: when `env.NODE_ENV === 'production'`, validate `config.pricing` for every enabled DB provider on startup and log an explicit `ERROR` identifying any misconfigured provider ID.

---

## 3. Security, Input Limits & Operational Exposure

### 3.1 Environment Configuration (`apps/server/src/config/env.ts` & `apps/plugins`)
Add validated environment configuration fields:
- `CORS_ALLOWED_ORIGINS`: Optional comma-separated list of allowed origins. In `development` and `test`, defaults to `'*'` when unset. In `production`, when unset or empty, cross-origin browser requests are denied (no `Access-Control-Allow-Origin` header emitted).
- `ENABLE_SWAGGER`: Boolean flag; defaults to `true` in `development`/`test` and `false` in `production`.
- `METRICS_AUTH_TOKEN`: Optional bearer token. When non-empty, `GET /metrics` requires `Authorization: Bearer <token>` verified with `safeTimingCompare()`.
- `MAX_BODY_BYTES`: Integer (default `1_048_576` = 1 MiB) for standard and webhook endpoints.
- `MAX_BULK_BODY_BYTES`: Integer (default `5_242_880` = 5 MiB) for `POST /v1/messages/bulk`.
- `INGRESS_RATE_LIMIT_PER_MIN`: Integer (default `600`) for unauthenticated `/v1/webhooks/*` and `/v1/t/*` routes; `UNSUBSCRIBE_RATE_LIMIT_PER_MIN` (default `60`) for `/api/v1/plugins/preferences/unsubscribe`.
- `CONVEY_ALLOW_PRIVATE_PROXY`: Boolean (default `false`); must be `true` to permit `testProxyConnectivity()` to probe private/loopback proxy hosts.

### 3.2 HTTP Middleware, Operational Endpoint Lockdown & Console Proxy Tightening
- **Origin-Checked CORS (`apps/server/src/index.ts`, `apps/plugins/src/index.ts`)**:
  - Replace `cors({ origin: '*' })` with a shared origin callback checking `CORS_ALLOWED_ORIGINS`. Preserve existing `allowMethods` and `allowHeaders`.
- **Body Size Limits (`hono/body-limit`)**:
  - Apply `bodyLimit({ maxSize: env.MAX_BULK_BODY_BYTES, onError })` on `/v1/messages/bulk` and `bodyLimit({ maxSize: env.MAX_BODY_BYTES, onError })` on all other routes in `apps/server` (notably covering unauthenticated `/v1/webhooks/*` before `c.req.text()` buffers the body) and `apps/plugins`.
  - Return HTTP `413` with standard error shape `{ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds maximum allowed size' } }`.
- **Swagger & Metrics Access Control (`apps/server/src/index.ts`)**:
  - Return `404` for `GET /swagger` and `GET /swagger/json` when `env.ENABLE_SWAGGER` is `false`.
  - In `GET /metrics`, if `env.METRICS_AUTH_TOKEN` is set, require `Authorization: Bearer <token>` using `safeTimingCompare()`, returning `401` otherwise.
- **Error Sanitization**:
  - In `apps/server/src/index.ts` (`app.onError`), `apps/server/src/modules/messaging/messaging.controller.ts` (`500` catch branch), and `apps/plugins/src/index.ts` (`onError`): when `NODE_ENV === 'production'`, return `'Internal server error'` instead of raw `err.message`; attach `traceparent` header on server responses and keep full error details in Pino logs.
- **Console Reverse Proxy Tightening (`apps/web/server.ts`)**:
  - Remove `/metrics`, `/swagger`, and `/health/readiness` from the console's proxy prefix list. Proxy only `/v1/`, `/api/v1/plugins/`, and `/health/liveness`.
- **Unauthenticated Ingress Rate Limiting**:
  - Add a DragonflyDB fixed-window (`INCR` + `EXPIRE 60`) IP rate limiter middleware keyed by normalized client IP (`x-forwarded-for` first hop when behind a trusted proxy, or socket/remote IP) and route group on `/v1/webhooks/*`, `/v1/t/*`, and `/api/v1/plugins/preferences/unsubscribe`.
  - Fail open with a `logger.warn` if Redis is temporarily unavailable so legitimate webhooks are never dropped by a cache blip; return `429` with `Retry-After` when exceeded.

### 3.3 Production Guardrails on Dev/Diagnostic Surfaces
- **`POST /v1/admin/providers/seed-all` (`apps/server/src/modules/admin/admin.controller.ts`)**:
  - Keep the route registered (preserving `qualification:access:check` route inventory), and return HTTP `403` (`{ error: { code: 'FORBIDDEN', message: 'Provider seeding is disabled in production' } }`) when `env.NODE_ENV === 'production'`.
- **`testProxyConnectivity()` SSRF Guard (`apps/server/src/modules/providers/core/transport/transport-client.ts`)**:
  - Validate `targetTestUrl` parses as `https:` without embedded credentials.
  - Unless `CONVEY_ALLOW_PRIVATE_PROXY === 'true'`, resolve `proxyConfig.host` and `targetTestUrl.hostname` via `dns.lookup(..., { all: true })` and reject any non-public IP using `isPublicWebhookAddress()` from `apps/server/src/utils/webhook-destination.ts`.
- **`ChaosEngine` Production Guard (`apps/server/src/utils/chaos-engine.ts`)**:
  - Force `this.enabled = false` in `NODE_ENV === 'production'` even if `ENABLE_CHAOS_ENGINE=true` is set, and throw an error if `enable()` or `configure({ enabled: true })` is invoked in production.

### 3.4 RFC 8058 Unsubscribe & WhatsApp Opt-Out (`apps/plugins`)
- **`apps/plugins/src/modules/preferences/preferences.controller.ts`**:
  - **`GET /unsubscribe`**: Must never mutate database state (prevents email link scanners such as Safe Links, Mimecast, and Proofpoint from triggering unintended opt-outs). Validate the `token` query parameter (returning `400` if missing) and respond with an HTML-escaped confirmation page (`Content-Type: text/html; charset=utf-8`, `Cache-Control: no-store`) containing a `<form method="POST">` submit button posting `token` (and optional `topicKey`).
  - **`POST /unsubscribe`**: Remains the mutating RFC 8058 one-click unsubscribe endpoint. Accept both:
    - `application/json` body `{ token, topicKey? }`, and
    - `application/x-www-form-urlencoded` body (e.g., `List-Unsubscribe=One-Click` with `token` in query string per `rfc8058.ts`, or `token`/`topicKey` in form fields).
- **`apps/plugins/src/modules/preferences/preferences.service.ts`** (`handleUnsubscribe`):
  - Include `whatsapp: false` (and uppercase/lowercase keys consistent with `upsertPreferences`) when performing global opt-out.

---

## 4. Privacy & Encrypted Payload Data Flow

Currently, `buildMessageAndOutboxRecords()` encrypts `{ recipients, channels, cascade }` inside `metadata._encryptedEnvelope` (keyed by `recipientKeyId(team, identity)`), but also writes raw plaintext `recipients` and `channels` directly to `messages` columns. Consequently, `shredRecipientKey()` does not prevent plaintext PII exposure in PostgreSQL or backups.

### 4.1 Shared Redaction & Envelope Utility (`apps/server/src/utils/pii-redaction.ts`)
Create a focused module exporting pure redaction and envelope-decryption helpers:
- `redactRecipients(recipients)`: Masks `email` (`j***@domain`), `phone` (`+141****89`), `whatsapp` (`+141****89`), `telegramChatId` (`12****`), `fcmTokens`/`apnsTokens` (`tok1****`), and `slack.channelId` (`C1****`). Reuse this in `audit-log.service.ts` (`maskPiiForSupportRole`) so masking logic lives in one place.
- `stripChannelContent(channels)`: Returns `channels.map(c => ({ channel: c.channel, ...(c.providerId ? { providerId: c.providerId } : {}) }))` — preserves channel type and provider hint for SQL reporting (`reporting-doctor.service.ts` uses `messages.channels->0->>'channel'`), `listMessages()`, and `getMessageStatus()`, with zero plaintext message bodies.
- `stripFallbackContent(fallback)` & `stripCascadeContent(cascade)`: Removes message `content` objects from plaintext `fallback` and `metadata.cascade`, preserving structural trigger/channel metadata only.
- `decryptMessageEnvelope(msg)`: Decrypts `msg.metadata._encryptedEnvelope` via `payloadEncryptionManager.decryptPayload(...)` into `{ recipients, channels, cascade?, fallback? }`. Explicitly propagates `CryptographicShreddedError` when a recipient key is revoked.

### 4.2 Write & Replay Paths
- **`apps/server/src/modules/messaging/messaging.service.ts`** (`buildMessageAndOutboxRecords`):
  - Encrypt `{ recipients: request.recipients, channels: effectiveChannels, cascade: request.cascade, fallback: request.fallback }` into `metadata._encryptedEnvelope`.
  - Write `redactRecipients(request.recipients)` to `messages.recipients`, `stripChannelContent(effectiveChannels)` to `messages.channels`, `stripFallbackContent(request.fallback)` to `messages.fallback`, and `stripCascadeContent(request.cascade)` (if present) to `metadata.cascade`.
- **`apps/server/src/modules/messaging/dlq.service.ts`** (`replayFailedMessages`):
  - Decrypt `_encryptedEnvelope` via `decryptMessageEnvelope(msg)` before merging `params.mutations` (`recipients`, `channels`, `metadata`).
  - If `CryptographicShreddedError` is thrown, skip/reject replay for that message with a clear error/status (`CRYPTOGRAPHIC_SHREDDED`) rather than replaying masked data.
  - Re-encrypt the merged envelope and persist masked/stripped columns in `messages`.

### 4.3 Read, Worker & Admin Paths
- **`apps/server/src/queues/workers/message-dispatch.worker.ts`**:
  - In `processDispatchJob()`, call `decryptMessageEnvelope(msg)` once prior to `SuppressionsService.isSuppressed()` so suppression matching evaluates real recipient identifiers.
  - Catch `CryptographicShreddedError`: transition `messages.state` to `failed`, record a `recipient.shredded` `message_events` row, and return without retrying.
  - Pass the decrypted `{ recipients, channels, cascade }` directly into `resolveRouteAndEnqueue()` to avoid redundant decryption.
- **`apps/server/src/queues/workers/fallback-retry.worker.ts` & `apps/server/src/modules/messaging/cascade-manager.ts`**:
  - Decrypt `_encryptedEnvelope` to read real `recipients`, `channels`, `fallback`, and `cascade` steps rather than reading masked DB columns.
- **`apps/server/src/queues/workers/provider-send.worker.ts`**:
  - When `data.recipient` or `data.content` is absent on the job and fallback to DB state is required, call `decryptMessageEnvelope(msg)` rather than reading masked columns.
- **`apps/server/src/modules/admin/admin.service.ts`**:
  - `listMessages()`: Reads masked `messages.recipients` and `messages.channels` directly (fast, zero per-row decryption overhead).
  - `getMessageDetails()`: Decrypts `_encryptedEnvelope` on demand for the single requested message. On `CryptographicShreddedError`, returns `[SHREDDED]` for recipient/content. Strips internal `_`-prefixed keys (`_encryptedEnvelope`, `_budgetExecutionId`) from `content.variables`.

---

## 5. Multi-Replica Roles, Graceful Shutdown, Auth Caching & Container Hygiene

### 5.1 Process Role Separation (`CONVEY_ROLE=all|api|worker`)
- **`apps/server/src/config/env.ts`**: Add `CONVEY_ROLE: z.enum(['all', 'api', 'worker']).default('all')`.
- **Prevent Eager Worker Startup in `api` Mode**:
  - Currently, importing `shutdown.ts` eagerly constructs and starts all core BullMQ `Worker` instances (`messageDispatch*`, `providerSendWorker`, `webhookIngestWorker`, `fallbackRetryWorker`, `callbackWorker`, `customerWebhookWorker`).
  - Add `{ autorun: false }` to those worker definitions and export a `startCoreWorkers()` helper invoked from `bootstrapService()` only when `env.CONVEY_ROLE !== 'api'` (and in test helpers where workers are exercised directly). Calling `worker.close()` on non-started workers during shutdown or test teardown remains safe.
- **Role Matrix (`bootstrap.ts` & `index.ts`)**:
  - **`api`**: Starts the full Hono HTTP API (`/v1/*`, `/health*`, `/metrics`, `/swagger*`), DB/Redis readiness checks, and read-only provider config discovery (`ProviderRegistry.initializeProvider`). Starts **zero** BullMQ workers, outbox relay shards, scheduled promoter, partition maintenance, or metrics flusher.
  - **`worker`**: Starts core & provider BullMQ workers, 16-shard outbox relay, outbox pruner, scheduled promoter, metrics flusher, and partition maintenance. Serves only a minimal probe Hono app (`/health`, `/health/liveness`, `/health/readiness`, `/metrics`) with no `/v1/*` routes.
  - **`all` (default)**: Combined API + worker behavior for local development and single-node deployments.

### 5.2 Advisory Locks for Periodic Maintenance
Guard multi-replica background maintenance with transaction-scoped PostgreSQL advisory locks (`pg_try_advisory_xact_lock`) so concurrent worker replicas never collide:
- **`apps/server/src/db/partitions.ts`** (`ensureMonthlyPartitions`): Acquire `pg_try_advisory_xact_lock(24003)` inside a transaction; if not acquired, return early without blocking.
- **`apps/server/src/queues/workers/outbox-relay.worker.ts`** (`pruneProcessedOutboxRecords`): Acquire `pg_try_advisory_xact_lock(24004)` inside the delete transaction; if not acquired, return `0`.

### 5.3 Lossless Graceful Shutdown (`apps/server` & `apps/plugins`)
- **`apps/server/src/config/env.ts`**: Add `SHUTDOWN_READINESS_GRACE_MS` (default `2000` when `NODE_ENV === 'production'`, `0` otherwise) and `SHUTDOWN_DRAIN_TIMEOUT_MS` (default `10_000`).
- **`apps/server/src/index.ts` & `apps/server/src/utils/shutdown.ts`**:
  - Capture the `Server` returned by `Bun.serve(...)` and pass it to `shutdownOrchestrator.setServer(server)`.
  - Ordered shutdown sequence on `SIGTERM` / `SIGINT`:
    1. **Unready & LB Propagation Grace**: Call `appReadiness.setReady(false)` and sleep `SHUTDOWN_READINESS_GRACE_MS` so load balancers stop routing new requests.
    2. **HTTP Server Drain**: Call `server.stop(false)` (stop accepting new connections while draining in-flight HTTP requests), bounded by `drainTimeoutMs`.
    3. **Stop Background Loops**: Stop outbox relay shards, outbox pruner, scheduled promoter, partition maintenance, `microBatchIngestionPipeline.stopAutoFlush()`, and `stopMetricsFlusher()`.
    4. **Drain BullMQ Workers**: Close only running core workers and provider queues/workers, bounded by `drainTimeoutMs`.
    5. **Flush & Close Connections**: Flush `ReportingService` and `microBatchIngestionPipeline`, close PubSub subscriber clients (`PayloadEncryptionManager` and `auth.middleware`), `redisClient.quit()`, and `queryClient.end()`.
- **`apps/plugins/src/index.ts`**:
  - Capture the `Bun.serve(...)` instance and register `SIGTERM`/`SIGINT` handlers to call `server.stop(false)` (bounded by `10_000ms`) and `queryClient.end()`.

### 5.4 Opt-In API Key Caching, PubSub Invalidation & Revocation Endpoint
- **`apps/server/src/config/env.ts`**: Add `API_KEY_CACHE_TTL_MS: z.coerce.number().int().min(0).default(0)` (default `0` = uncached, preserving strict direct SQL revocation).
- **`apps/server/src/modules/auth/auth.middleware.ts`**:
  - When `API_KEY_CACHE_TTL_MS > 0`, cache positive `validateApiKey()` results keyed by `hashString(apiKeyRaw)` in a `BoundedLruCache` (`maxCapacity: 5000`, `defaultTtlMs: env.API_KEY_CACHE_TTL_MS`). Never cache invalid/expired/suspended responses.
  - Subscribe to Redis PubSub channel `formatPubSubChannel('auth:invalidate')` accepting `{ keyHash?: string; apiKeyId?: string; tenantId?: string }` to evict matching entries across all API replicas immediately; export `publishAuthInvalidation()` and `clearApiKeyCache()`.
- **`apps/server/src/modules/admin/admin.controller.ts` & `admin.service.ts`**:
  - Add `POST /v1/admin/api-keys/:id/revoke` (protected by `requireAuth('platform')` -> `ORG_ADMIN` write policy): sets `api_keys.active = false` in Postgres, writes an audit log entry, clears local cache, and publishes `auth:invalidate`. Returns `404` if key ID does not exist.
  - Regenerate `docs/operations/api-access-matrix.md` via `bun run qualification:access` so the new route is included in strict-auth inventory checks.

### 5.5 Container Hygiene (`Dockerfile`)
- Add `HEALTHCHECK` instructions to both `web` (`http://localhost:5173/`) and `plugins` (`http://localhost:3001/health`) stages.
- Omit `biome.json` from the production `server` stage.

---

## 6. Dependency & Package Upgrades to Latest

### 6.1 Upgrade Strategy & Guardrails
- **Two-Stage Isolation**: Upgrade dependencies in two separate, independently verified commits — **Stage A** (semver minor/patch bumps, Drizzle RC bump, and Go gateway module updates) followed by **Stage B** (major version upgrades) — so minor/patch churn never masks major-version regressions.
- **Workspace Manifest Consistency**: Update matching package ranges consistently across root `package.json` and all workspace manifests (`apps/server/package.json`, `apps/plugins/package.json`, `apps/web/package.json`, `apps/mock-server/package.json`, `packages/sdk/package.json`, `packages/shared/package.json`, and `apps/website/package.json` only — never modifying uncommitted `apps/website/content/` or `apps/website/src/` files) so `bun.lock` does not retain duplicate versions.
- **Pre-Release Package Guardrails**:
  - Never run `bun update --latest` blindly on `drizzle-orm` or `drizzle-kit`: their npm `latest` dist-tags (`0.45.4` / `0.31.11`) are older than the `1.0.0-rc.*` line (`1.0.0-rc.5-5935859`) and would downgrade off `drizzle-orm/bun-sql/postgres` v1. Pin/update both explicitly to the latest `rc` tag (`1.0.0-rc.6`).
  - Keep `@types/bun` and `bun-types` pinned to match `.bun-version` (`1.4.5`) unless the Bun runtime itself is upgraded.
  - Keep `@azure/communication-sms` (`1.2.0-beta.4`) and `@base-ui-components/react` (`1.0.0-rc.0`) on their current latest tags.

### 6.2 Stage A — Semver Minor/Patch, Drizzle RC & Go Module Upgrades
- **Root / `@convey/server` / `@convey/plugins` / `@convey/sdk`**:
  - `zod`: `^4.4.3` -> `^4.6.7`
  - `bullmq`: `^6.1.2` -> `^6.7.14`
  - `pino`: `^10.3.1` -> `^10.4.0`
  - `@aws-sdk/client-sesv2`: `^3.749.0` -> `^3.1189.0`
  - `@aws-sdk/client-sns`: `3.1140.0` -> `^3.1189.0`
  - `nodemailer`: `10.0.10` -> `^10.6.7`
  - `@biomejs/biome`: `^2.5.8` -> `^2.6.11`
  - `@types/node`: `^26.2.0` -> `^26.6.12`
  - `drizzle-orm` & `drizzle-kit`: `1.0.0-rc.5-5935859` -> `1.0.0-rc.6`
- **Web Console (`@convey/web`)**:
  - `@tanstack/react-query` (`^5.108.7`), `@tanstack/react-router` (`^1.171.0`), `ky` (`^2.3.0`), `lucide-react` (`^1.91.0`), `react` & `react-dom` (`^19.3.1`), `recharts` (`^3.11.3`), `tailwind-merge` (`^3.7.3`), `@tailwindcss/vite` & `tailwindcss` (`^4.3.5`), `@testing-library/react` (`^16.3.3`), `@types/react` (`^19.3.3`), `@types/react-dom` (`^19.3.0`), `@vitejs/plugin-react` (`^6.3.1`), `autoprefixer` (`^10.7.1`), `postcss` (`^8.5.35`), `vite` (`^8.4.3`).
- **Website Manifest (`apps/website/package.json` only)**:
  - `next` (`^16.5.1`), `fumadocs-core` & `fumadocs-ui` (`^16.20.5`), `react` & `react-dom` (`19.3.1`), `lucide-react` (`^1.91.0`), `tailwindcss` & `@tailwindcss/postcss` (`^4.3.5`), `postcss` (`^8.5.35`), `tailwind-merge` (`^3.7.3`), `@types/node` (`^26.6.12`), `@types/react` (`^19.3.3`), `@types/react-dom` (`^19.3.0`).
- **Go Gateway (`apps/gateway/go.mod`) & SDKs (`packages/sdk-go`, `packages/sdk-py`)**:
  - Run `go get -u ./... && go mod tidy` in `apps/gateway` and verify with `bun run test:gateway`.
  - `packages/sdk-go` and `packages/sdk-py` have zero runtime dependencies; verify both with `bun run test:sdks`.

### 6.3 Stage B — Major Version Upgrades with Compatibility Verification
- `hono`: `^4.13.26` -> `^5.0.3` across root, `@convey/server`, and `@convey/plugins`. Audit `hono/cors`, `hono/dev` (`inspectRoutes`), `hono/factory` (`createMiddleware`), `hono/body-limit`, `{ strict: false }`, `c.req.matchedRoutes`, `app.routes`, and `Context`/`Hono<E>` TypeScript generics.
- `twilio`: `^5.4.3` -> `^6.4.0` across root and `@convey/server`. Verify SMS, WhatsApp, and Twilio webhook signature verification adapters and tests.
- `@slack/web-api`: `^7.8.0` -> `^8.8.0` across root and `@convey/server`. Verify Slack adapter and tests.
- `happy-dom`: `^20.11.2` -> `^21.0.4` in `@convey/web`. Verify `apps/web/tests/setup.ts` and `bun run test:web`.
- `fumadocs-mdx` (`apps/website/package.json`): Attempt `^15.3.1` -> `^16.1.2` and verify `bun --filter @convey/website generate` + `bun run typecheck`. If `fumadocs-mdx@16` requires source changes inside the pre-existing uncommitted `apps/website/content/` or `apps/website/src/` files, pin `fumadocs-mdx` at `^15.6.6` (latest v15) and record the constraint.

---

## 7. Testing & Verification Plan

### Unit & Integration Test Coverage
- **Queues & Workers**:
  - Verify `provider-send.worker.ts` classifies deterministic config errors (`handlePermanentFailure`), pre-send throws (releases reservation, retries/fails cleanly), and post-send throws (retains hold, marks `UNKNOWN`, does not duplicate-send).
  - Verify `ProviderCircuitBreaker` stays `OPEN` during outages and `checkDegradedProvidersSelfHealing()` only resets circuits with a real passing `probeHealth`.
- **Security & HTTP**:
  - Verify `413` body size limits on webhooks and standard/bulk endpoints.
  - Verify `CORS_ALLOWED_ORIGINS` allowlist behavior in production vs. dev/test.
  - Verify `METRICS_AUTH_TOKEN`, `ENABLE_SWAGGER=false`, `500` error sanitization in production, and `apps/web/server.ts` proxy exclusions (`/metrics`, `/swagger`, `/health/readiness`).
  - Verify `POST /v1/admin/providers/seed-all` returns `403` in production, `ChaosEngine` cannot be enabled in production, and `testProxyConnectivity()` rejects private/loopback IPs.
  - Verify `GET /api/v1/plugins/preferences/unsubscribe` renders an HTML form without mutating DB state, while `POST /unsubscribe` handles both JSON and RFC 8058 `application/x-www-form-urlencoded` and sets `whatsapp: false`.
- **Privacy & PII**:
  - Verify `messages.recipients` and `messages.channels` contain masked/content-free data after send and DLQ replay.
  - Verify suppression checks, cascades, fallbacks, and admin message details decrypt `_encryptedEnvelope`, and `shredRecipientKey()` blocks subsequent dispatch/replay/detail decryption cleanly.
- **Multi-Replica, Shutdown & Auth Cache**:
  - Verify `CONVEY_ROLE=api` starts zero workers/loops and `CONVEY_ROLE=worker` serves only probe/metrics routes.
  - Verify `shutdownOrchestrator` marks readiness `false`, drains HTTP connections via `server.stop(false)`, and closes resources cleanly.
  - Verify `API_KEY_CACHE_TTL_MS > 0` caches hits, evicts immediately on `POST /v1/admin/api-keys/:id/revoke` and PubSub invalidation, and `API_KEY_CACHE_TTL_MS=0` stays uncached.

### Verification Gates
Run all workspace checks after implementation:
- `bun run db:check`
- `bun run qualification:access:check`
- `bun run biome:check`
- `bun run typecheck`
- `bun test`
- `bun run test:plugins`
- `bun run test:web`
- `bun run test:gateway`
- `bun run test:sdks`
- `bun run build`
- `bun run qualification:recovery`
- `bun run qualification:containers`
