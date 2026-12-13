# Migrate Convey HTTP Layer from Elysia to Hono

- **Date**: 2026-12-13
- **Status**: Draft for review
- **Scope**: Full monorepo cutover (`apps/server`, `apps/plugins`, tests, qualification scripts, ADRs, docs, web/website copy, SDK integration tests & cookbook)

---

## 1. Goals & Scope

This specification defines the complete migration of Convey's HTTP layer from Elysia (`elysia@2.0.0-beta.29`, `@elysia/cors`, `@elysia/openapi`) and TypeBox (`@sinclair/typebox`, `typebox`) to **Hono v4** + **Zod v4** + native **`Bun.serve`**.

### In Scope
- `apps/server`: Root HTTP app, CORS, trace extraction middleware, HTTP metrics middleware, auth middleware, all 9 HTTP controllers, OpenAPI 3.1 assembler, `/swagger` Scalar UI, `/swagger/json`, error/404 handling, SSE streaming cleanup, and native `Bun.serve` entrypoint.
- `apps/plugins`: Root plugins HTTP app, CORS, `pluginAuth` middleware, both HTTP controllers (`preferences` and `inbox`), Zod v4 validation, error/404 handling, and native `Bun.serve` entrypoint.
- Tests & qualification tooling: All 13 test/qualification files currently invoking `app.handle(...)` or `pluginsApp.handle(...)`, `scripts/qualification/access-inventory.ts`, `scripts/qualification/acceptance-load.ts`, and `docs/operations/api-access-matrix.md`.
- Dependencies: Root `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, and `bun.lock`.
- Documentation & ADRs: `ADRs/ADR-001-bun-elysia-stack.md` (marked superseded), `ADRs/ADR-006-bun-hono-stack.md`, `.agents/skills/convey-architecture/SKILL.md`, repo docs, examples, wiki, `apps/web`, `apps/website`, `packages/sdk/tests/integration.test.ts`, and `packages/sdk/docs/COOKBOOK.md`.

### Pre-release Compatibility Policy
Per Convey's pre-release schema and compatibility policy, no obsolete Elysia compatibility shims (such as a `.handle()` wrapper alias on Hono instances) will be introduced. All in-process callers and tests are updated directly to standard Web Fetch `app.fetch(...)` / `pluginsApp.fetch(...)`.

### Out of Scope
- Business logic inside services, BullMQ workers/queues, provider adapters, DragonflyDB/Redis helpers, and PostgreSQL/Drizzle schemas.
- Go customer recipient gateway (`apps/gateway`).
- Provider mock server (`apps/mock-server`).
- Customer-side webhook consumer framework documentation in `packages/sdk/src/webhooks-handler.ts`, `packages/sdk/README.md`, and `packages/sdk/examples/03-webhook-verification-servers.ts`, where Elysia remains listed alongside Hono, Next.js, Express, and Cloudflare Workers as an external consumer framework supported by `@convey/sdk`.

---

## 2. Dependencies & Runtime Architecture

### Package Changes
- **Add** `hono` (latest v4 stable) to:
  - `package.json`
  - `apps/server/package.json`
  - `apps/plugins/package.json`
- **Remove** `elysia`, `@elysia/cors`, `@elysia/openapi`, `@sinclair/typebox`, and `typebox` from:
  - `package.json`
  - `apps/server/package.json`
  - `apps/plugins/package.json`
- Run `bun install` after editing manifests so `bun.lock` contains zero Elysia or TypeBox packages.

### Router Construction, Route Order, & Trailing-Slash Semantics
- Instantiate root apps and all controller sub-apps with `strict: false`:
  - Server: `new Hono<AppEnv>({ strict: false })`
  - Plugins: `new Hono<PluginsEnv>({ strict: false })`
- With `strict: false`, Hono matches both `/v1/messages` and `/v1/messages/` identically while keeping canonical registered route paths free of trailing slashes (e.g., `/v1/messages`, `/v1/batches`, `/v1/suppressions`, `/v1/templates`, `/v1/webhook-subscriptions`, `/v1/dlq`).
- **Route Registration Order**: Unlike Elysia's static-first radix tree, Hono evaluates overlapping routes in registration order. Controllers MUST register static routes before parameterized siblings:
  - `apps/server/src/modules/templates/templates.controller.ts`: register `/partials` (`GET`, `POST`) and `/render` (`POST`) before `/:slug`.
  - `apps/plugins/src/modules/preferences/preferences.controller.ts`: register `/topics`, `/check`, and `/unsubscribe` before `/:recipientId`.
  - `apps/server/src/modules/admin/admin.controller.ts`: register static `/providers/*` routes (`/providers/catalog`, `/providers/configured`, `/providers/register`, `/providers/test-connection`, `/providers/test-proxy`, `/providers/seed-all`, `/providers/env-export`) before parameterized `/providers/:providerId/*`.

### CORS Middleware
- Replace `@elysia/cors` with `cors()` from `hono/cors` in both `apps/server/src/index.ts` and `apps/plugins/src/index.ts`, preserving the existing configuration:
  - `origin: '*'`
  - `allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH']`
  - `allowHeaders: ['Content-Type', 'Authorization', 'x-api-key', 'traceparent', 'x-convey-sandbox', 'x-convey-environment']`

### Sub-App Controller Mounting
Standardize all 9 server controllers and 2 plugin controllers as standalone Hono sub-apps mounted via `app.route(...)`:

**Server (`apps/server/src/index.ts`)**:
- Root observability & auth endpoints:
  - `GET /health`
  - `GET /health/readiness`
  - `GET /health/liveness`
  - `GET /metrics`
  - `GET /v1/auth/session`
  - `GET /swagger`
  - `GET /swagger/json`
- Mounted controller sub-apps:
  - `/v1/messages` -> `messagingController`
  - `/v1/admin` -> `adminController`
  - `/v1` -> `webhooksController` (serves `/v1/webhooks/:provider*`, `/v1/t/:token`, and `/v1/receipts`)
  - `/v1/dlq` -> `dlqController`
  - `/v1/sandbox` -> `sandboxController`
  - `/v1/suppressions` -> `suppressionsController`
  - `/v1/templates` -> `templatesController`
  - `/v1/webhook-subscriptions` -> `webhookSubscriptionsController`
  - `/v1/batches` -> `batchesController`

**Plugins (`apps/plugins/src/index.ts`)**:
- Root endpoint: `GET /health`
- Mounted controller sub-apps:
  - `/api/v1/plugins/preferences` -> `preferencesController`
  - `/api/v1/plugins/inbox` -> `inboxController`

### Native `Bun.serve` Startup & In-Process Testing
- Replace `app.listen({ port: env.PORT, hostname: '0.0.0.0', reusePort: true })` in `apps/server/src/index.ts` and `pluginsApp.listen({ port, hostname: '0.0.0.0', reusePort: true })` in `apps/plugins/src/index.ts` with:
  ```ts
  Bun.serve({
    fetch: app.fetch,
    port: env.PORT,
    hostname: '0.0.0.0',
    reusePort: true,
    idleTimeout: 0,
  });
  ```
- Setting `idleTimeout: 0` applies to both `apps/server` (`GET /v1/admin/stream`) and `apps/plugins` (`GET /api/v1/plugins/inbox/:recipientId/feed`) so Bun's default 10-second idle timeout does not close long-lived SSE connections.
- Update all in-process callers from `.handle(request)` to `.fetch(request)`:
  - `apps/server/tests/admin-api.test.ts`
  - `apps/server/tests/bootstrap-readiness.test.ts`
  - `apps/server/tests/delivery-trace.test.ts`
  - `apps/server/tests/dlq-mutated-replay.test.ts`
  - `apps/server/tests/dlq.test.ts`
  - `apps/server/tests/hardening/security.test.ts` (`app.fetch` and `pluginsApp.fetch`)
  - `apps/server/tests/http-metrics.test.ts`
  - `apps/server/tests/reporting-analytics.test.ts`
  - `apps/server/tests/reporting-buckets-doctor.test.ts`
  - `apps/server/tests/template-engine.test.ts`
  - `apps/server/tests/whatsapp-webhooks-flow.test.ts`
  - `packages/sdk/tests/integration.test.ts`
  - `scripts/qualification/acceptance-load.ts`

---

## 3. Auth Middleware, Context Typing, & Zod v4 Validation

### Typed Hono Contexts
- Create `apps/server/src/http/env.ts` defining `AppEnv`:
  ```ts
  export type AppEnv = {
    Variables: {
      auth: AuthResult & AuthIdentity;
      traceCtx: TraceContextData;
      traceHeader: string;
    };
  };
  ```
- Register a global trace middleware early on root `app` that extracts or creates `TraceContext` once per request (`TraceContext.extractOrCreate({ traceparent: c.req.header('traceparent') })`) and stores `traceCtx` and `traceHeader` (`TraceContext.formatHeader(traceCtx)`) via `c.set(...)`.
- Define `PluginsEnv` in `apps/plugins/src/auth.ts`:
  ```ts
  export type PluginsEnv = {
    Variables: {
      pluginIdentity?: PluginIdentity;
    };
  };
  ```

### Unified Server Auth Middleware (`requireAuth`)
Replace Elysia's `authMiddleware(app)` and per-route `beforeHandle(() => guardApiRequest(...))` hooks with a unified Hono middleware factory `requireAuth(policy)` in `apps/server/src/modules/auth/auth.middleware.ts`:

- `requireAuth('standard')` — used by `messagingController`, `dlqController`, `sandboxController`, and `POST /v1/receipts`:
  1. Calls `verifyApiAuth(c.req.header())` once (using Hono's `c.req.header()`, which natively returns a lowercase `Record<string, string>`).
  2. Returns `auth.errorResponse` immediately on authentication failure (`401`).
  3. Enforces `authorizeRequest(auth, c.req.method, false)` (`403` on insufficient role).
  4. Allows sandbox-only keys (`auth.sandboxOnly`).
  5. Stores `c.set('auth', auth)` and calls `await next()`.
- `requireAuth('shared-config')` — used by `batchesController`, `suppressionsController`, `templatesController`, and `webhookSubscriptionsController`:
  1. Performs all `'standard'` checks.
  2. Rejects `auth.sandboxOnly` with `authError(403, 'Sandbox keys cannot access shared configuration resources')`.
  3. Stores `c.set('auth', auth)` and calls `await next()`.
- `requireAuth('platform')` — used by `adminController`:
  1. Calls `verifyApiAuth(c.req.header())` once.
  2. Returns `auth.errorResponse` on `401`.
  3. Enforces `authorizeRequest(auth, c.req.method, true)` (blocks `sandboxOnly`, requires `scope === 'platform'`, requires `UserRole.ORG_ADMIN` for non-read methods).
  4. Stores `c.set('auth', auth)` and calls `await next()`.

Handlers read `const auth = c.get('auth')` instead of calling `verifyApiAuth(headers)` a second time. This eliminates the duplicate PostgreSQL key-lookup query previously executed on every request to `/v1/messages`, `/v1/dlq`, `/v1/receipts`, and `/v1/admin`.

Public/non-API-key routes (`/health`, `/health/readiness`, `/health/liveness`, `/metrics`, `/swagger`, `/swagger/json`, `/v1/webhooks/*`, `/v1/t/:token`) do not attach `requireAuth`. `GET /v1/auth/session` continues to call `verifyApiAuth` directly and returns `auth.errorResponse` or the session identity payload.

Existing helper exports (`verifyApiAuth`, `validateApiKey`, `extractApiKeyFromHeaders`, `requireRoles`, `guardApiRequest`, `clearApiKeyCache`) remain exported in `apps/server/src/modules/auth/auth.middleware.ts` so direct unit tests remain unaffected.

### Plugins Auth Middleware (`pluginAuth`)
Refactor `pluginAuth` in `apps/plugins/src/auth.ts` as a Hono middleware:
- Skips auth when `c.req.path.endsWith('/preferences/unsubscribe')`.
- Calls `resolvePluginIdentity(c.req.header())` (using Hono's `c.req.header()`, which returns a lowercase `Record<string, string>`, since `normalizeHeaders` does not exist in `apps/plugins`) and returns the `Response` directly if authentication fails (`401` or `503`).
- Rejects sandbox credentials (`403`, `{ error: 'Plugins do not yet support sandbox data' }`).
- Rejects non-`GET`/`HEAD` requests when role is neither `ORG_ADMIN` nor `DEVELOPER` (`403`, `{ error: 'Read-only credential' }`).
- Validates `tenantId` and `team` against `pluginIdentity` across both `c.req.query()` and the parsed JSON body (using Hono's `await c.req.json()` inside a `try/catch` for requests with JSON content, leveraging Hono's built-in `bodyCache` so downstream validation does not fail on a consumed `Request` stream). Rejects mismatches with `403` (`{ error: 'Tenant or team mismatch' }`).
- Stores `c.set('pluginIdentity', pluginIdentity)`.

### Zod v4 Validation Helpers & Schema Migration
- Create `apps/server/src/http/validation.ts` (`parseJsonBody`, `parseQuery`, `readOptionalJson`) and `apps/plugins/src/validation.ts` (`parseJsonBody`, `parseQuery`):
  - `parseJsonBody(c, schema)` reads JSON via `await c.req.json()` inside a `try/catch`; malformed or non-JSON bodies fail cleanly with `400` instead of throwing an unhandled `SyntaxError`.
  - `readOptionalJson(c)` (`await c.req.json().catch(() => ({}))`) supports `admin.controller.ts` `POST` endpoints that accept optional or empty request bodies (e.g., `/providers/:providerId/circuit`, `/dlq/replay`, `/reports/reconcile`, `/reports/doctor`), distinct from strict `parseJsonBody(c, schema)`.
  - Runs `schema.safeParse(...)`; on failure, server controllers return `400` with `{ error: { code, message, details } }` (preserving existing controller-specific error codes `INVALID_REQUEST` in `dlq.controller.ts` and `ErrorCode.INVALID_PAYLOAD` on `POST /v1/receipts`, while `messaging.controller.ts` and the converted TypeBox server controllers `batches`, `suppressions`, `templates`, and `webhook-subscriptions` use `VALIDATION_ERROR`), and plugin controllers return `400` with `{ success: false, error, details }`.
  - `parseQuery(c, schema)` parses `c.req.query()` via `schema.safeParse(...)` with the same `400` error envelope on failure.
  - Query-string booleans (specifically `unreadOnly` in `apps/plugins/src/modules/inbox/inbox.controller.ts`) MUST use Zod v4's `z.stringbool()` (never `z.coerce.boolean()`, which coerces `"false"` to `true`).
- Convert all remaining Elysia TypeBox (`t.*`) schemas to Zod v4 (`z.*`) schemas:
  - Server: `batches.controller.ts`, `suppressions.controller.ts`, `templates.controller.ts`, `webhook-subscriptions.controller.ts`.
  - Plugins: `inbox.controller.ts`, `preferences.controller.ts`.
  - Preserve all field constraints, optionality, defaults (`environment: 'production'`, `defaultLocale: 'en-US'`, `publishImmediately: false`, `isMandatory: false`), numeric coercions/minimums (`totalCount >= 1`), and URI/string formats.
- Preserve existing `POST /v1/messages/bulk` bare-array compatibility (`Array.isArray(rawBody) ? { messages: rawBody } : rawBody`).

### Webhook Raw Body Ingestion
In `apps/server/src/modules/webhooks/webhooks.controller.ts`:
- Hono does not pre-parse request bodies. All `POST /v1/webhooks/:provider`, `/status`, `/incoming`, and `/inbound` handlers read `const rawBody = await c.req.text()` and pass `(provider, rawBody, rawHeaders, c.req.raw, flowType)` to `WebhooksService.ingestWebhook(...)`.
- This replaces Elysia's `{ parse: 'text' }` route option natively while keeping raw request bytes intact for HMAC signature verification.

---

## 4. OpenAPI 3.1 Assembler, `/swagger` UI, HTTP Metrics, & Route Inventory

### OpenAPI 3.1 Assembler & Scalar UI
- Create `apps/server/src/openapi/registry.ts`:
  - `withOpenApi(doc, handler)` stores the operation decoration from `src/openapi/*.docs.ts` in a `WeakMap<Function, OpenApiDoc>` keyed by the route handler function reference (preserving Hono's handler identity across `app.route(...)` sub-app mounting) and returns `handler` unmodified.
  - `buildOpenApiDocument(app)` inspects concrete routes via `inspectRoutes(app)` from `hono/dev`:
    - Filters out middleware (`!route.isMiddleware`) and documentation routes (`/swagger`, `/swagger/json`).
    - Converts Hono `:param` path segments to OpenAPI `{param}` segments (e.g., `/v1/messages/:messageId` -> `/v1/messages/{messageId}`).
    - Looks up the stored `OpenApiDoc` on `route.handler` (falling back to a minimal `{ summary, tags, responses: { '200': { description: 'OK' } } }` operation for routes without explicit `.docs.ts` entries, such as `/v1/templates/*` and `/v1/auth/session`).
    - Converts Elysia-style `headers` helper dictionaries (like `CommonHeaders`) to standard OpenAPI `parameters` entries (`in: 'header'`) so the resulting JSON is valid OpenAPI 3.1.
    - Combines `openapi: '3.1.0'`, `info: OpenAPIInfo`, `servers: OpenAPIServers`, `tags: OpenAPITags`, `paths`, and `components: { schemas: OpenAPIComponentsSchemas, securitySchemes: OpenAPISecuritySchemes }`.
  - Cache the assembled OpenAPI 3.1 JSON string on first request to `/swagger/json`.
- Update `apps/server/src/openapi/openapi.docs.ts` to remove `import type { ElysiaOpenAPIConfig } from '@elysia/openapi/types'` and replace it with a local `OpenAPISecurityScheme` interface.
- Serve `GET /swagger/json` returning the cached OpenAPI 3.1 JSON document with `Content-Type: application/json`.
- Serve `GET /swagger` returning a minimal Scalar API Reference HTML document configured with `data-url="/swagger/json"` (matching the Scalar UI previously provided by `@elysia/openapi`, with zero extra npm dependencies).
- Update `apps/server/tests/e2e/openapi-spec.test.ts` to reference canonical `doc.paths['/v1/messages']` instead of Elysia's trailing-slash `'/v1/messages/'`.

### Prometheus HTTP Metrics (`apps/server/src/utils/http-metrics.ts`)
- Replace Elysia's `app.wrap(...)` and custom RegExp pattern table with a Hono middleware (`httpMetrics.middleware` created via `createMiddleware` from `hono/factory`):
  - Records `started = performance.now()`, awaits `next()`, and in a `finally` block records:
    - `method`: normalized HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, or `OTHER`).
    - `path`: resolved from `c.req.matchedRoutes` by filtering concrete route handlers via `r.handler.length < 2` (matching Hono's `inspectRoutes` `isMiddleware` convention where middleware accept `(c, next)` with `length >= 2` and route handlers accept `(c)` or `()` with `length < 2`), taking the last match and falling back to `'__unmatched__'` when no concrete handler matched (e.g., 404 responses). Because Hono populates `c.req.matchedRoutes` before middleware executes, early `401`/`403` returns from `requireAuth` still record the matched route template accurately.
    - `status`: `String(c.res.status)` (which captures `500` when `app.onError` handles a thrown error).
  - Preserves exact Prometheus metric names (`convey_http_requests_total`, `convey_http_request_duration_seconds`), label names (`method`, `path`, `status`), and buckets (`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]`), preventing query-string cardinality leaks.
- Update `apps/server/tests/http-metrics.test.ts` to instantiate a Hono app with `app.onError(...)` and verify matched parameterized route labels (`/messages/:id`), `403`, `200`, `500` on thrown errors, `__unmatched__` `404`s, and zero query-string leakage.

### Route Inventory & Security Test Discovery
- Update `scripts/qualification/access-inventory.ts` and `apps/server/tests/hardening/security.test.ts` to enumerate routes via `inspectRoutes(app)` from `hono/dev` filtered by `!route.isMiddleware` (deduplicated by `${route.method} ${route.path}` if needed).
- Update `schemaBodies` keys in `apps/server/tests/hardening/security.test.ts` to canonical non-trailing-slash paths (`/v1/suppressions`, `/v1/templates`, `/v1/webhook-subscriptions`, `/v1/batches`).
- Regenerate `docs/operations/api-access-matrix.md` via `bun run qualification:access`, updating its generator header to reference Hono route inspection and canonical non-trailing-slash paths.

---

## 5. Error Handling, Streaming, & Documentation/ADR Updates

### Error Handling & Not Found
- Register `app.onError((err, c) => ...)` on both `apps/server` and `apps/plugins`:
  - Server logs unexpected errors with `logger.error('HTTP', ...)` and returns `500` JSON (`{ error: { code: 'SERVER_ERROR', message: err.message || 'Internal server error' } }`), ensuring thrown exceptions produce a proper `500` `c.res` observed by `httpMetrics.middleware`.
  - Plugins logs and returns `500` JSON (`{ success: false, error: err.message || 'Internal server error' }`).
- Register `app.notFound((c) => ...)` returning JSON `404`:
  - Server: `{ error: { code: 'NOT_FOUND', message: 'Route not found' } }`
  - Plugins: `{ success: false, error: 'Route not found' }`

### SSE Streaming (`GET /v1/admin/stream` & `GET /api/v1/plugins/inbox/:recipientId/feed`)
- Retain the native `ReadableStream` SSE responses in both `apps/server/src/modules/admin/admin.controller.ts` (`GET /v1/admin/stream`) and `apps/plugins/src/modules/inbox/inbox.controller.ts` (`GET /:recipientId/feed`), adding a `cancel()` hook on each `ReadableStream` to call `clearInterval(interval)` cleanly whenever the client closes the connection.

### ADRs, Docs, Skills, Web UI, Website, & SDK
- **ADRs**:
  - Update `ADRs/ADR-001-bun-elysia-stack.md` status to `Superseded by ADR-006`.
  - Create `ADRs/ADR-006-bun-hono-stack.md` recording the decision to standardize on **Bun 1.4 + Hono v4 + Zod v4 + native `Bun.serve`**, documenting the benefits (stable Web Standard APIs, elimination of duplicate per-request auth DB queries, single Zod v4 validation layer, zero beta framework coupling).
- **Architecture & Operational Docs**:
  - Update Convey stack references from Elysia to Hono across:
    - `.agents/skills/convey-architecture/SKILL.md`
    - `README.md`
    - `docker-compose.yml` (service comment)
    - `docs/architecture.md`
    - `docs/benchmarks.md`
    - `docs/novu-assessment.md`
    - `docs/observability.md`
    - `docs/scaling.md`
    - `docs/web-ui-mission-control.md`
    - `examples/README.md`
    - `examples/02-advanced-routing/02-scheduled-messaging.md`
    - `wiki/Home.md`
    - `scripts/qualification/acceptance-load.ts`
- **Web Console & Docs Website**:
  - Update `apps/web/src/pages/ArchitecturePage.tsx` (`Bun + Hono Edge API`).
  - Update `apps/website/content/docs/index.mdx`, `apps/website/content/docs/benchmarks.mdx`, `apps/website/src/app/layout.tsx`, `apps/website/src/components/landing/HeroSection.tsx`, `apps/website/src/components/landing/BenchmarkSection.tsx`, and `apps/website/src/components/layout/Footer.tsx`.
- **SDK**:
  - Update `packages/sdk/tests/integration.test.ts` to route through Hono (`app.fetch`) and update its test descriptions.
  - Update `packages/sdk/docs/COOKBOOK.md` Section 2 from Elysia + TypeBox to Hono + Zod.

---

## 6. Verification Criteria

All of the following must pass after implementation before the migration is considered complete:

1. **Dependency & Import Hygiene**:
   - `bun install` completes cleanly.
   - Zero occurrences of `elysia`, `@elysia/cors`, `@elysia/openapi`, `@sinclair/typebox`, or `typebox` in any `package.json`.
   - Zero `elysia` imports across `apps/`, `packages/`, or `scripts/`.
2. **Linting & Typechecking**:
   - `bun run biome:check` passes with zero errors.
   - `bun run typecheck` (all 6 workspace `tsconfig.json` projects) passes.
   - `bun run qualification:typecheck` passes.
3. **Access Inventory Gate**:
   - `bun run qualification:access` regenerates `docs/operations/api-access-matrix.md`.
   - `bun run qualification:access:check` passes with zero drift.
4. **Test Suites**:
   - `bun test` (`@convey/server`, including `http-metrics.test.ts`, `whatsapp-webhooks-flow.test.ts`, `e2e/openapi-spec.test.ts`, `e2e/api-endpoints-e2e.test.ts`, `admin-api.test.ts`, and `hardening/security.test.ts`) passes.
   - `bun run test:plugins` (`@convey/plugins`) passes.
   - `bun run test:sdk` (`@convey/sdk`) passes.
   - `bun run test:web` (`@convey/web`) passes.
