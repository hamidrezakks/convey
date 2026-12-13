# Migrate Convey HTTP Layer from Elysia to Hono Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Elysia (`elysia`, `@elysia/cors`, `@elysia/openapi`) and TypeBox (`@sinclair/typebox`, `typebox`) with Hono v4 (`^4.13.26`), Zod v4, and native `Bun.serve` across `@convey/server`, `@convey/plugins`, tests, qualification scripts, ADRs, and docs.

**Architecture:** All 9 server controllers and 2 plugin controllers become standalone `new Hono<Env>({ strict: false })` sub-apps mounted via `app.route(...)`. Auth and tracing move to typed Hono middleware (`requireAuth`, `pluginAuth`, global trace middleware) so each authenticated request executes `verifyApiAuth` once. OpenAPI 3.1 JSON is assembled directly from `inspectRoutes(app)` plus a `WeakMap` wrapping existing `src/openapi/*.docs.ts`, and Prometheus HTTP metrics read `c.req.matchedRoutes` directly.

**Tech Stack:** Bun 1.4.3, Hono `^4.13.26` (`hono`, `hono/cors`, `hono/dev`, `hono/factory`), Zod `^4.4.3`, Drizzle ORM, Prometheus (`prom-client`), Biome.

**Spec:** [2026-12-13-hono-migration-design.md](file:///Users/hamidrezakk/qlub/hobby/convey/docs/superpowers/specs/2026-12-13-hono-migration-design.md)

## Global Constraints

- Pin Hono v4 (`"hono": "^4.13.26"`) — do not install Hono v5.
- Remove `elysia`, `@elysia/cors`, `@elysia/openapi`, `@sinclair/typebox`, and `typebox` from `package.json`, `apps/server/package.json`, and `apps/plugins/package.json` once migration tasks finish (install `hono` first in Task 1 so intermediate tasks remain buildable and testable; remove Elysia/TypeBox in Task 7).
- Pre-release compatibility policy: no `.handle()` compatibility shim; update all in-process callers to `app.fetch(...)` / `pluginsApp.fetch(...)`.
- Instantiate every root app and sub-app with `{ strict: false }`.
- Register static routes before parameterized siblings in Hono (`templates.controller.ts`: `/partials`, `/render` before `/:slug`; `preferences.controller.ts`: `/topics`, `/check`, `/unsubscribe` before `/:recipientId`; `admin.controller.ts`: static `/providers/*` before `/providers/:providerId/*`).
- Use Zod v4 `z.stringbool()` (never `z.coerce.boolean()`) for query-string booleans (`unreadOnly`).
- Set `idleTimeout: 0` on `Bun.serve` in both `apps/server` and `apps/plugins`, and add `cancel()` interval cleanup on both SSE `ReadableStream`s (`/v1/admin/stream` and `/api/v1/plugins/inbox/:recipientId/feed`).
- Keep pre-existing unrelated modified/untracked files untouched; stage ONLY explicit task file paths in every `git add`.

---

## File Structure

- **Dependencies**:
  - `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, `bun.lock`
- **Server HTTP Core**:
  - `apps/server/src/http/env.ts` — `AppEnv` Hono context variable types
  - `apps/server/src/http/validation.ts` — Zod v4 request/query parsers and `readOptionalJson`
  - `apps/server/src/utils/http-metrics.ts` — Hono Prometheus request counter & duration middleware
  - `apps/server/src/openapi/registry.ts` — `withOpenApi`, `buildOpenApiDocument`, `renderScalarHtml`
  - `apps/server/src/openapi/openapi.docs.ts`, `apps/server/src/openapi/index.ts` — remove `@elysia/openapi/types` and re-export registry
- **Server Auth, Controllers, & Entrypoint**:
  - `apps/server/src/modules/auth/auth.middleware.ts` — `requireAuth` & `createAuthMiddleware`
  - `apps/server/src/modules/messaging/messaging.controller.ts`
  - `apps/server/src/modules/messaging/dlq.controller.ts`
  - `apps/server/src/modules/messaging/sandbox.controller.ts`
  - `apps/server/src/modules/messaging/batches.controller.ts`
  - `apps/server/src/modules/suppressions/suppressions.controller.ts`
  - `apps/server/src/modules/templates/templates.controller.ts`
  - `apps/server/src/modules/webhooks/webhooks.controller.ts`
  - `apps/server/src/modules/webhooks/webhook-subscriptions.controller.ts`
  - `apps/server/src/modules/admin/admin.controller.ts`
  - `apps/server/src/index.ts` — root Hono app, CORS, metrics, trace, error/404, routes, `/swagger`, `Bun.serve`
- **Plugins Service**:
  - `apps/plugins/src/validation.ts` — Zod v4 request/query parsers for plugins
  - `apps/plugins/src/auth.ts` — `PluginsEnv` & `pluginAuth` Hono middleware
  - `apps/plugins/src/modules/preferences/preferences.controller.ts`
  - `apps/plugins/src/modules/inbox/inbox.controller.ts`
  - `apps/plugins/src/index.ts` — root plugins Hono app, CORS, error/404, `Bun.serve`
- **Tests & Qualification**:
  - New: `apps/server/tests/openapi-registry.test.ts`, `apps/server/tests/auth-middleware-hono.test.ts`, `apps/server/tests/hono-zod-controllers.test.ts`, `apps/plugins/tests/http-routes.test.ts`
  - Updated: `apps/server/tests/http-metrics.test.ts`, `apps/server/tests/whatsapp-webhooks-flow.test.ts`, `apps/server/tests/e2e/openapi-spec.test.ts`, `apps/server/tests/bootstrap-readiness.test.ts`, `apps/server/tests/admin-api.test.ts`, `apps/server/tests/delivery-trace.test.ts`, `apps/server/tests/dlq-mutated-replay.test.ts`, `apps/server/tests/dlq.test.ts`, `apps/server/tests/reporting-analytics.test.ts`, `apps/server/tests/reporting-buckets-doctor.test.ts`, `apps/server/tests/template-engine.test.ts`, `apps/server/tests/hardening/security.test.ts`, `packages/sdk/tests/integration.test.ts`, `scripts/qualification/access-inventory.ts`, `scripts/qualification/acceptance-load.ts`, `docs/operations/api-access-matrix.md`
- **ADRs, Docs, Web, Website, & Cookbook**:
  - `ADRs/ADR-001-bun-elysia-stack.md`, `ADRs/ADR-006-bun-hono-stack.md`, `.agents/skills/convey-architecture/SKILL.md`, `README.md`, `docker-compose.yml`, `docs/{architecture,benchmarks,novu-assessment,observability,scaling,web-ui-mission-control}.md`, `examples/{README.md,02-advanced-routing/02-scheduled-messaging.md}`, `wiki/Home.md`, `apps/web/src/pages/ArchitecturePage.tsx`, `apps/website/{content/docs/index.mdx,content/docs/benchmarks.mdx,src/app/layout.tsx,src/components/landing/HeroSection.tsx,src/components/landing/BenchmarkSection.tsx,src/components/layout/Footer.tsx}`, `packages/sdk/docs/COOKBOOK.md`

---

### Task 1: Install Hono v4 & Build Server HTTP Core (`env`, `validation`, `http-metrics`, `openapi/registry`)

**Files:**
- Modify: `package.json`, `apps/server/package.json`, `apps/plugins/package.json`
- Create: `apps/server/src/http/env.ts`
- Create: `apps/server/src/http/validation.ts`
- Modify: `apps/server/src/utils/http-metrics.ts`
- Modify: `apps/server/tests/http-metrics.test.ts`
- Create: `apps/server/src/openapi/registry.ts`
- Modify: `apps/server/src/openapi/openapi.docs.ts:1-4,97-110`
- Modify: `apps/server/src/openapi/index.ts:1-23`
- Create: `apps/server/tests/openapi-registry.test.ts`

**Interfaces:**
- Produces `AppEnv` (`apps/server/src/http/env.ts`)
- Produces `formatZodValidationDetails`, `parseJsonBody`, `parseQuery`, `readOptionalJson` (`apps/server/src/http/validation.ts`)
- Produces `createHttpMetrics(registry)` returning `{ requests, duration, middleware }` (`apps/server/src/utils/http-metrics.ts`)
- Produces `withOpenApi`, `buildOpenApiDocument`, `renderScalarHtml`, `OpenApiOperationDoc` (`apps/server/src/openapi/registry.ts`)

- [ ] **Step 1: Add `"hono": "^4.13.26"` to workspace manifests and install**

In `package.json` (`devDependencies`), `apps/server/package.json` (`dependencies`), and `apps/plugins/package.json` (`dependencies`), add `"hono": "^4.13.26"` (keep `elysia` and `typebox` temporarily until Task 7 removes them). Then install:

```bash
bun install
```

Expected: `bun install` exits 0 and resolves `hono@4.13.26`.

- [ ] **Step 2: Write the failing HTTP metrics and OpenAPI registry tests**

Overwrite `apps/server/tests/http-metrics.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { Hono } from 'hono';
import { Registry } from 'prom-client';
import { createHttpMetrics } from '../src/utils/http-metrics';

test('HTTP metrics use route templates and final response statuses', async () => {
  const registry = new Registry();
  const metrics = createHttpMetrics(registry);
  const app = new Hono({ strict: false })
    .use('*', metrics.middleware)
    .onError((err, c) => c.json({ error: { code: 'SERVER_ERROR', message: err.message } }, 500))
    .get('/messages/:id', (c) => c.json({ error: 'denied' }, 403))
    .get('/ok', (c) => c.json({ ok: true }))
    .get('/failure', () => {
      throw new Error('failure');
    });

  for (let id = 0; id < 100; id++) await app.fetch(new Request(`http://localhost/messages/${id}?secret=private`));
  await app.fetch(new Request('http://localhost/ok'));
  await app.fetch(new Request('http://localhost/failure'));
  for (let id = 0; id < 10; id++) await app.fetch(new Request(`http://localhost/unknown/${id}`));

  const samples = (await metrics.requests.get()).values;
  expect(samples).toHaveLength(4);
  expect(samples.find((sample) => sample.labels.path === '/messages/:id')?.value).toBe(100);
  expect(samples.find((sample) => sample.labels.path === '/messages/:id')?.labels.status).toBe('403');
  expect(samples.find((sample) => sample.labels.path === '/ok')?.labels.status).toBe('200');
  expect(samples.find((sample) => sample.labels.path === '/failure')?.labels.status).toBe('500');
  expect(samples.find((sample) => sample.labels.path === '__unmatched__')?.labels.status).toBe('404');
  expect(await registry.metrics()).not.toContain('private');
});
```

Create `apps/server/tests/openapi-registry.test.ts`:

```ts
import { describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { buildOpenApiDocument, renderScalarHtml, withOpenApi } from '../src/openapi/registry';

describe('OpenAPI Hono Registry & Assembler', () => {
  it('assembles OpenAPI 3.1 paths from mounted Hono sub-apps and skips middleware and /swagger routes', () => {
    const noopMiddleware = createMiddleware(async (_c, next) => {
      await next();
    });

    const sub = new Hono({ strict: false })
      .use('*', noopMiddleware)
      .get(
        '/:id',
        withOpenApi(
          {
            tags: ['Items'],
            summary: 'Fetch item',
            headers: {
              'x-custom-id': { description: 'Custom correlation ID', schema: { type: 'string' }, required: false },
            },
            responses: { '200': { description: 'OK' } },
          },
          (c) => c.json({ id: c.req.param('id') }),
        ),
      );

    const root = new Hono({ strict: false })
      .get('/swagger', (c) => c.html(renderScalarHtml('/swagger/json')))
      .get('/swagger/json', (c) => c.json({}))
      .route('/v1/items', sub);

    const doc = buildOpenApiDocument(root);
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.paths['/swagger']).toBeUndefined();
    expect(doc.paths['/swagger/json']).toBeUndefined();

    const itemOp = doc.paths['/v1/items/{id}']?.get as {
      summary?: string;
      parameters?: Array<{ name: string; in: string }>;
    };
    expect(itemOp).toBeDefined();
    expect(itemOp.summary).toBe('Fetch item');
    expect(itemOp.parameters?.some((p) => p.name === 'id' && p.in === 'path')).toBe(true);
    expect(itemOp.parameters?.some((p) => p.name === 'x-custom-id' && p.in === 'header')).toBe(true);
  });

  it('renders Scalar UI HTML pointing at /swagger/json', () => {
    const html = renderScalarHtml('/swagger/json');
    expect(html.toLowerCase()).toContain('<!doctype html>');
    expect(html).toContain('data-url="/swagger/json"');
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

```bash
bun test apps/server/tests/http-metrics.test.ts apps/server/tests/openapi-registry.test.ts
```

Expected: FAIL because `metrics.middleware` and `src/openapi/registry.ts` do not exist yet.

- [ ] **Step 4: Implement `apps/server/src/http/env.ts` and `apps/server/src/http/validation.ts`**

Create `apps/server/src/http/env.ts`:

```ts
import type { AuthIdentity } from '../modules/auth/access-policy';
import type { AuthResult } from '../modules/auth/auth.middleware';
import type { TraceContextData } from '../utils/trace-context';

export type AppEnv = {
  Variables: {
    auth: AuthResult & AuthIdentity;
    traceCtx: TraceContextData;
    traceHeader: string;
  };
};
```

Create `apps/server/src/http/validation.ts`:

```ts
import type { Context } from 'hono';
import type { z } from 'zod';
import { ErrorCode } from '../modules/messaging/messaging.types';
import type { AppEnv } from './env';

export function formatZodValidationDetails(issues: z.ZodIssue[]) {
  return issues.map((issue) => ({
    path: issue.path.join('.'),
    code: issue.code,
    message: issue.message,
  }));
}

function buildValidationError(
  code: string,
  message: string,
  details: unknown,
  traceHeader?: string,
): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (traceHeader) {
    headers.traceparent = traceHeader;
  }
  return new Response(
    JSON.stringify({
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    }),
    { status: 400, headers },
  );
}

export async function readOptionalJson<T = Record<string, unknown>>(c: Context<AppEnv>): Promise<T> {
  try {
    const parsed = await c.req.json();
    return (parsed ?? {}) as T;
  } catch {
    return {} as T;
  }
}

export async function parseJsonBody<S extends z.ZodType>(
  c: Context<AppEnv>,
  schema: S,
  options?: { code?: string; message?: string; transform?: (raw: unknown) => unknown },
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: Response }> {
  const traceHeader = c.get('traceHeader');
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return {
      ok: false,
      response: buildValidationError(
        options?.code ?? ErrorCode.VALIDATION_ERROR,
        options?.message ?? 'Invalid JSON request body',
        undefined,
        traceHeader,
      ),
    };
  }

  const input = options?.transform ? options.transform(raw) : raw;
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      response: buildValidationError(
        options?.code ?? ErrorCode.VALIDATION_ERROR,
        options?.message ?? 'Invalid request payload',
        formatZodValidationDetails(parsed.error.issues),
        traceHeader,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

export function parseQuery<S extends z.ZodType>(
  c: Context<AppEnv>,
  schema: S,
  options?: { code?: string; message?: string },
): { ok: true; data: z.infer<S> } | { ok: false; response: Response } {
  const traceHeader = c.get('traceHeader');
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success) {
    return {
      ok: false,
      response: buildValidationError(
        options?.code ?? ErrorCode.VALIDATION_ERROR,
        options?.message ?? 'Invalid query parameters',
        formatZodValidationDetails(parsed.error.issues),
        traceHeader,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}
```

- [ ] **Step 5: Implement `apps/server/src/utils/http-metrics.ts` and `apps/server/src/openapi/registry.ts`**

Overwrite `apps/server/src/utils/http-metrics.ts`:

```ts
import { createMiddleware } from 'hono/factory';
import { Counter, Histogram, type Registry } from 'prom-client';

const SUPPORTED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export function createHttpMetrics(registry: Registry) {
  const requests = new Counter({
    name: 'convey_http_requests_total',
    help: 'Completed HTTP requests',
    labelNames: ['method', 'path', 'status'],
    registers: [registry],
  });
  const duration = new Histogram({
    name: 'convey_http_request_duration_seconds',
    help: 'HTTP response latency; not provider delivery latency',
    labelNames: ['method', 'path'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });

  const middleware = createMiddleware(async (c, next) => {
    const method = SUPPORTED_METHODS.has(c.req.method) ? c.req.method : 'OTHER';
    const concreteRoute = c.req.matchedRoutes.findLast((route) => route.handler.length < 2);
    const path = concreteRoute?.path || '__unmatched__';
    const started = performance.now();
    let status = 500;
    try {
      await next();
      status = c.res.status;
    } finally {
      requests.inc({ method, path, status: String(status) });
      duration.observe({ method, path }, (performance.now() - started) / 1000);
    }
  });

  return { requests, duration, middleware };
}
```

Update `apps/server/src/openapi/openapi.docs.ts` lines 1-4 and 97-110 to remove `@elysia/openapi/types`:

```ts
export interface OpenAPISecurityScheme {
  type: 'apiKey' | 'http' | 'oauth2' | 'openIdConnect' | 'mutualTLS';
  in?: 'query' | 'header' | 'cookie';
  name?: string;
  scheme?: string;
  bearerFormat?: string;
  description?: string;
}
```
And change line 110 from `} satisfies OpenAPIComponents['securitySchemes'];` to `} satisfies Record<string, OpenAPISecurityScheme>;`.

Create `apps/server/src/openapi/registry.ts`:

```ts
import type { Context, Env, Hono } from 'hono';
import { inspectRoutes } from 'hono/dev';
import { OpenAPIComponentsSchemas, OpenAPIInfo, OpenAPISecuritySchemes, OpenAPIServers, OpenAPITags } from './openapi.docs';

export type OpenApiOperationDoc = Record<string, unknown>;

const routeDocs = new WeakMap<object, OpenApiOperationDoc>();

export function withOpenApi<E extends Env>(
  doc: OpenApiOperationDoc,
  handler: (c: Context<E>) => Response | Promise<Response>,
): (c: Context<E>) => Response | Promise<Response> {
  routeDocs.set(handler, doc);
  return handler;
}

function toOpenApiPath(honoPath: string): string {
  return honoPath.replace(/:([^/]+)/g, '{$1}');
}

function extractPathParameters(honoPath: string): Array<Record<string, unknown>> {
  const params: Array<Record<string, unknown>> = [];
  const matches = honoPath.matchAll(/:([^/]+)/g);
  for (const match of matches) {
    params.push({
      name: match[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    });
  }
  return params;
}

function convertHeadersToParameters(
  headersObj: unknown,
): Array<Record<string, unknown>> {
  if (!headersObj || typeof headersObj !== 'object') return [];
  return Object.entries(headersObj as Record<string, Record<string, unknown>>).map(([name, spec]) => ({
    name,
    in: 'header',
    required: Boolean(spec.required),
    description: spec.description,
    schema: spec.schema ?? { type: 'string' },
  }));
}

function inferTagFromPath(path: string): string {
  if (path.startsWith('/v1/messages')) return 'Messages';
  if (path.startsWith('/v1/batches')) return 'Batches';
  if (path.startsWith('/v1/dlq')) return 'Dead Letter Queue (DLQ)';
  if (path.startsWith('/v1/suppressions')) return 'Suppressions';
  if (path.startsWith('/v1/webhooks') || path.startsWith('/v1/webhook-subscriptions') || path.startsWith('/v1/t/') || path.startsWith('/v1/receipts')) {
    return 'Webhooks';
  }
  if (path.startsWith('/v1/sandbox')) return 'Sandbox';
  if (path.startsWith('/v1/admin')) return 'Admin & Mission Control';
  if (path.startsWith('/v1/templates')) return 'Templates';
  return 'Health & Observability';
}

export function buildOpenApiDocument<E extends Env>(app: Hono<E>) {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const route of inspectRoutes(app)) {
    if (route.isMiddleware) continue;
    if (route.path === '/swagger' || route.path === '/swagger/json') continue;

    const method = route.method.toLowerCase();
    if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(method)) continue;

    const openApiPath = toOpenApiPath(route.path);
    const stored = routeDocs.get(route.handler) ?? {};
    const { headers: rawHeaders, ...rest } = stored;

    const existingParams = Array.isArray(rest.parameters) ? (rest.parameters as Array<Record<string, unknown>>) : [];
    const headerParams = convertHeadersToParameters(rawHeaders);
    const pathParams = extractPathParameters(route.path).filter(
      (param) => !existingParams.some((existing) => existing.in === 'path' && existing.name === param.name),
    );
    const combinedParams = [...pathParams, ...headerParams, ...existingParams];

    const operation: Record<string, unknown> = {
      tags: [inferTagFromPath(route.path)],
      summary: `${route.method} ${route.path}`,
      responses: { '200': { description: 'OK' } },
      ...rest,
    };

    if (combinedParams.length > 0) {
      operation.parameters = combinedParams;
    }

    paths[openApiPath] ??= {};
    paths[openApiPath][method] = operation;
  }

  return {
    openapi: '3.1.0',
    info: OpenAPIInfo,
    servers: OpenAPIServers,
    tags: OpenAPITags,
    paths,
    components: {
      schemas: OpenAPIComponentsSchemas,
      securitySchemes: OpenAPISecuritySchemes,
    },
  };
}

export function renderScalarHtml(specUrl = '/swagger/json'): string {
  return `<!doctype html>
<html>
  <head>
    <title>Convey API Reference</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body>
    <script id="api-reference" data-url="${specUrl}"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>`;
}
```

Update `apps/server/src/openapi/index.ts` to also export registry helpers:

```ts
export * from './openapi.docs';
export * from './registry';
```

- [ ] **Step 6: Run tests to verify they pass**

```bash
bun test apps/server/tests/http-metrics.test.ts apps/server/tests/openapi-registry.test.ts
```

Expected: PASS on all assertions in both test files.

- [ ] **Step 7: Commit Task 1**

```bash
git add package.json apps/server/package.json apps/plugins/package.json bun.lock \
  apps/server/src/http/env.ts apps/server/src/http/validation.ts \
  apps/server/src/utils/http-metrics.ts apps/server/tests/http-metrics.test.ts \
  apps/server/src/openapi/registry.ts apps/server/src/openapi/openapi.docs.ts \
  apps/server/src/openapi/index.ts apps/server/tests/openapi-registry.test.ts
git commit -m "feat(server): add Hono core env, validation, metrics, and OpenAPI registry"
```

---

### Task 2: Migrate Server Auth Middleware (`requireAuth`)

**Files:**
- Modify: `apps/server/src/modules/auth/auth.middleware.ts`
- Create: `apps/server/tests/auth-middleware-hono.test.ts`

**Interfaces:**
- Consumes `AppEnv` (`apps/server/src/http/env.ts`)
- Produces `AuthPolicy`, `createAuthMiddleware`, `requireAuth` alongside existing `verifyApiAuth`, `validateApiKey`, `extractApiKeyFromHeaders`, `requireRoles`, `guardApiRequest`, `clearApiKeyCache` (`apps/server/src/modules/auth/auth.middleware.ts`)

- [ ] **Step 1: Write the failing auth middleware test**

Create `apps/server/tests/auth-middleware-hono.test.ts`:

```ts
import { describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import type { AppEnv } from '../src/http/env';
import { UserRole } from '../src/modules/auth/access-policy';
import { createAuthMiddleware, createAuthVerifier } from '../src/modules/auth/auth.middleware';

describe('Hono Auth Middleware (requireAuth)', () => {
  it('calls verifier once per request and sets auth on context', async () => {
    let calls = 0;
    const verifier = createAuthVerifier(async (key) => {
      calls++;
      if (key === 'valid_dev_key') {
        return {
          valid: true,
          apiKeyId: 'key_1',
          tenantId: 'ten_1',
          team: 'payments',
          keyName: 'dev',
          role: UserRole.DEVELOPER,
          scope: 'tenant',
          isSandbox: false,
          sandboxOnly: false,
        };
      }
      return { valid: false, error: 'Invalid' };
    });

    const requireTestAuth = createAuthMiddleware(verifier);
    const app = new Hono<AppEnv>({ strict: false })
      .use('/standard/*', requireTestAuth('standard'))
      .get('/standard/check', (c) => {
        const auth = c.get('auth');
        return c.json({ team: auth.team, role: auth.role });
      })
      .use('/shared/*', requireTestAuth('shared-config'))
      .get('/shared/check', (c) => c.json({ ok: true }))
      .use('/platform/*', requireTestAuth('platform'))
      .get('/platform/check', (c) => c.json({ ok: true }));

    const res = await app.fetch(
      new Request('http://localhost/standard/check', {
        headers: { 'x-api-key': 'valid_dev_key' },
      }),
    );
    expect(res.status).toBe(200);
    expect(calls).toBe(1);
    expect(await res.json()).toEqual({ team: 'payments', role: UserRole.DEVELOPER });

    const unauth = await app.fetch(
      new Request('http://localhost/standard/check', { headers: { 'x-api-key': 'bad_key' } }),
    );
    expect(unauth.status).toBe(401);

    const platformDenied = await app.fetch(
      new Request('http://localhost/platform/check', { headers: { 'x-api-key': 'valid_dev_key' } }),
    );
    expect(platformDenied.status).toBe(403);
  });

  it('blocks sandbox keys on shared-config routes but allows them on standard routes', async () => {
    const verifier = createAuthVerifier(async () => ({
      valid: true,
      apiKeyId: 'key_sbx',
      tenantId: 'ten_1',
      team: 'payments',
      keyName: 'sbx',
      role: UserRole.ORG_ADMIN,
      scope: 'platform',
      isSandbox: true,
      sandboxOnly: true,
    }));

    const requireTestAuth = createAuthMiddleware(verifier);
    const app = new Hono<AppEnv>({ strict: false })
      .use('/standard/*', requireTestAuth('standard'))
      .get('/standard/ok', (c) => c.json({ sandbox: c.get('auth').isSandbox }))
      .use('/shared/*', requireTestAuth('shared-config'))
      .get('/shared/nope', (c) => c.json({ ok: true }));

    const stdRes = await app.fetch(
      new Request('http://localhost/standard/ok', { headers: { 'x-api-key': 'sk_test_123' } }),
    );
    expect(stdRes.status).toBe(200);

    const sharedRes = await app.fetch(
      new Request('http://localhost/shared/nope', { headers: { 'x-api-key': 'sk_test_123' } }),
    );
    expect(sharedRes.status).toBe(403);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun test apps/server/tests/auth-middleware-hono.test.ts
```

Expected: FAIL because `createAuthMiddleware` does not exist yet.

- [ ] **Step 3: Update `apps/server/src/modules/auth/auth.middleware.ts`**

Remove `import type { Elysia } from 'elysia';` and `export function authMiddleware(app: Elysia)`, and add `AuthPolicy`, `createAuthMiddleware`, and `requireAuth` (keeping `verifyApiAuth`, `validateApiKey`, `extractApiKeyFromHeaders`, `requireRoles`, `guardApiRequest`, `clearApiKeyCache`):

```ts
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../../http/env';
```

Replace the bottom of `apps/server/src/modules/auth/auth.middleware.ts` (lines 110-119) with:

```ts
export type AuthPolicy = 'standard' | 'shared-config' | 'platform';

export function createAuthMiddleware(verifier: typeof verifyApiAuth) {
  return (policy: AuthPolicy = 'standard') =>
    createMiddleware<AppEnv>(async (c, next) => {
      const auth = await verifier(c.req.header());
      if (auth.errorResponse) return auth.errorResponse;

      if (policy === 'shared-config' && auth.sandboxOnly) {
        return authError(403, 'Sandbox keys cannot access shared configuration resources');
      }

      const denied = authorizeRequest(auth as AuthIdentity, c.req.method, policy === 'platform');
      if (denied) return denied;

      c.set('auth', auth as AuthResult & AuthIdentity);
      await next();
    });
}

export const requireAuth = createAuthMiddleware(verifyApiAuth);
```

- [ ] **Step 4: Run test to verify it passes**

```bash
bun test apps/server/tests/auth-middleware-hono.test.ts
```

Expected: PASS on all assertions.

- [ ] **Step 5: Commit Task 2**

```bash
git add apps/server/src/modules/auth/auth.middleware.ts apps/server/tests/auth-middleware-hono.test.ts
git commit -m "feat(server): migrate auth middleware to Hono requireAuth"
```

---

### Task 3: Migrate Messaging, DLQ, Sandbox, & Webhooks Controllers

**Files:**
- Modify: `apps/server/src/modules/messaging/messaging.controller.ts`
- Modify: `apps/server/src/modules/messaging/dlq.controller.ts`
- Modify: `apps/server/src/modules/messaging/sandbox.controller.ts`
- Modify: `apps/server/src/modules/webhooks/webhooks.controller.ts`
- Modify: `apps/server/tests/whatsapp-webhooks-flow.test.ts`

**Interfaces:**
- Consumes `AppEnv`, `parseJsonBody`, `parseQuery`, `formatZodValidationDetails`, `requireAuth`, `withOpenApi`
- Produces Hono sub-apps `messagingController`, `dlqController`, `sandboxController`, `webhooksController` plus exported `jsonResponse`, `jsonErrorResponse`, `formatZodValidationDetails`, `resolveWebhookHttpStatus`, `buildPixelGifResponse`

- [ ] **Step 1: Update `apps/server/tests/whatsapp-webhooks-flow.test.ts` to Hono + `app.fetch`**

Replace lines 1-14 of `apps/server/tests/whatsapp-webhooks-flow.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
```
And line 13:
```ts
  const app = new Hono({ strict: false }).route('/v1', webhooksController);
```
Replace every `app.handle(` in `apps/server/tests/whatsapp-webhooks-flow.test.ts` with `app.fetch(`.

- [ ] **Step 2: Run webhook flow test to verify it fails before controller migration**

```bash
bun test apps/server/tests/whatsapp-webhooks-flow.test.ts
```

Expected: FAIL because `webhooksController` is still an Elysia callback function rather than a Hono sub-app.

- [ ] **Step 3: Migrate `messaging.controller.ts`**

Overwrite `apps/server/src/modules/messaging/messaging.controller.ts`:

```ts
import { Hono } from 'hono';
import type { AppEnv } from '../../http/env';
import { formatZodValidationDetails, parseJsonBody } from '../../http/validation';
import { MessagingDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { type TenantScope, TenantScopeError } from '../auth/tenant-scope';
import { IdempotencyConflictError } from './idempotency.service';
import {
  BulkSendMessageRequestSchema,
  DomainValidationError,
  ErrorCode,
  SendMessageRequestSchema,
  SystemOverloadError,
  TemplatePreviewRequestSchema,
} from './messaging.types';
import { ScopedMessagingService } from './scoped-messaging.service';
import { TemplateEngine } from './template-engine';

export { formatZodValidationDetails };

export function jsonResponse(body: unknown, status = 200, traceHeader?: string): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (traceHeader) {
    headers.traceparent = traceHeader;
  }
  return new Response(JSON.stringify(body), {
    status,
    headers,
  });
}

export function jsonErrorResponse(
  code: string,
  message: string,
  status = 400,
  details?: unknown,
  traceHeader?: string,
): Response {
  return jsonResponse(
    {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    status,
    traceHeader,
  );
}

export const messagingController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('standard'))
  .post(
    '/bulk',
    withOpenApi(MessagingDocs.bulkSendMessage, async (c) => {
      const traceHeader = c.get('traceHeader');
      const auth = c.get('auth') as TenantScope;

      const parsed = await parseJsonBody(c, BulkSendMessageRequestSchema, {
        message: 'Invalid bulk message request',
        transform: (raw) => (Array.isArray(raw) ? { messages: raw } : raw),
      });
      if (!parsed.ok) return parsed.response;

      try {
        const results = await ScopedMessagingService.acceptBulkMessages(auth, parsed.data.messages);
        return jsonResponse({ total: results.length, items: results }, 202, traceHeader);
      } catch (error) {
        if (error instanceof TenantScopeError) return jsonErrorResponse('FORBIDDEN', error.message, 403, undefined, traceHeader);
        throw error;
      }
    }),
  )
  .post(
    '/',
    withOpenApi(MessagingDocs.sendMessage, async (c) => {
      const traceHeader = c.get('traceHeader');
      const auth = c.get('auth') as TenantScope;

      const parsed = await parseJsonBody(c, SendMessageRequestSchema, {
        message: 'Invalid message request',
      });
      if (!parsed.ok) return parsed.response;

      try {
        const result = await ScopedMessagingService.acceptMessage(auth, parsed.data);
        return jsonResponse(result.body, result.statusCode, traceHeader);
      } catch (err: unknown) {
        if (err instanceof TenantScopeError) return jsonErrorResponse('FORBIDDEN', err.message, 403, undefined, traceHeader);
        if (err instanceof IdempotencyConflictError) {
          return jsonErrorResponse(ErrorCode.IDEMPOTENCY_CONFLICT, err.message, 409, undefined, traceHeader);
        }
        if (err instanceof SystemOverloadError) {
          const res = jsonErrorResponse(ErrorCode.SERVICE_UNAVAILABLE, err.message, 503, undefined, traceHeader);
          res.headers.set('Retry-After', String(err.retryAfterSeconds));
          return res;
        }
        if (err instanceof DomainValidationError) {
          return jsonErrorResponse(ErrorCode.VALIDATION_ERROR, err.message, 400, undefined, traceHeader);
        }
        return jsonErrorResponse(
          ErrorCode.SERVER_ERROR,
          (err as Error).message || 'Internal dispatch failure',
          500,
          undefined,
          traceHeader,
        );
      }
    }),
  )
  .get(
    '/:messageId',
    withOpenApi(MessagingDocs.getMessageStatus, async (c) => {
      const traceHeader = c.get('traceHeader');
      const messageId = c.req.param('messageId');
      const includeTimeline = c.req.query('include') === 'timeline';

      const status = await ScopedMessagingService.getMessageStatus(
        c.get('auth') as TenantScope,
        messageId,
        includeTimeline,
      );

      if (!status) {
        return jsonErrorResponse(ErrorCode.NOT_FOUND, `Message ${messageId} not found`, 404, undefined, traceHeader);
      }

      return jsonResponse(status, 200, traceHeader);
    }),
  )
  .get(
    '/:messageId/timeline',
    withOpenApi(MessagingDocs.getMessageTimeline, async (c) => {
      const traceHeader = c.get('traceHeader');
      const messageId = c.req.param('messageId');

      const status = await ScopedMessagingService.getMessageStatus(c.get('auth') as TenantScope, messageId, true);
      if (!status) {
        return jsonErrorResponse(ErrorCode.NOT_FOUND, `Message ${messageId} not found`, 404, undefined, traceHeader);
      }

      return jsonResponse({ messageId, timeline: status.timeline || [] }, 200, traceHeader);
    }),
  )
  .get(
    '/:messageId/trace',
    withOpenApi(MessagingDocs.getMessageTrace, async (c) => {
      const traceHeader = c.get('traceHeader');
      const messageId = c.req.param('messageId');

      const traceReport = await ScopedMessagingService.getMessageDeliveryTrace(
        c.get('auth') as TenantScope,
        messageId,
      );
      if (!traceReport) {
        return jsonErrorResponse(
          ErrorCode.NOT_FOUND,
          `Message ${messageId} not found for trace evaluation`,
          404,
          undefined,
          traceHeader,
        );
      }

      return jsonResponse(traceReport, 200, traceHeader);
    }),
  )
  .post(
    '/templates/preview',
    withOpenApi(MessagingDocs.previewTemplate, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, TemplatePreviewRequestSchema, {
        message: 'Invalid template preview payload',
      });
      if (!parsed.ok) return parsed.response;

      const rendered = TemplateEngine.render(parsed.data.template, parsed.data.variables, parsed.data.recipient);
      return jsonResponse(rendered, 200, traceHeader);
    }),
  );
```

- [ ] **Step 4: Migrate `dlq.controller.ts` and `sandbox.controller.ts`**

Overwrite `apps/server/src/modules/messaging/dlq.controller.ts`:

```ts
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody, parseQuery } from '../../http/validation';
import { DlqDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import type { TenantScope } from '../auth/tenant-scope';
import { DlqService } from './dlq.service';
import { jsonResponse } from './messaging.controller';
import { DlqMutatedReplaySchema } from './messaging.types';

const DlqQuerySchema = z.object({
  team: z.string().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
  offset: z.coerce.number().min(0).default(0),
});

const DlqReplaySchema = z.object({
  messageIds: z.array(z.string()).min(1, 'messageIds array must contain at least 1 message ID'),
});

export const dlqController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('standard'))
  .get(
    '/',
    withOpenApi(DlqDocs.listFailedMessages, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = parseQuery(c, DlqQuerySchema, {
        code: 'INVALID_REQUEST',
        message: 'Invalid query parameters',
      });
      if (!parsed.ok) return parsed.response;

      const { limit, offset } = parsed.data;
      const scope = c.get('auth') as TenantScope;
      const result = await DlqService.listFailedMessages({
        team: scope.developmentBypass ? parsed.data.team : scope.team,
        limit,
        offset,
        isSandbox: scope.developmentBypass ? undefined : scope.isSandbox,
      });
      return jsonResponse(result, 200, traceHeader);
    }),
  )
  .post(
    '/replay',
    withOpenApi(DlqDocs.replayFailedMessages, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, DlqReplaySchema, {
        code: 'INVALID_REQUEST',
        message: 'messageIds array is required',
      });
      if (!parsed.ok) return parsed.response;

      const result = await DlqService.replayFailedMessages(parsed.data.messageIds, c.get('auth') as TenantScope);
      return jsonResponse(result, 200, traceHeader);
    }),
  )
  .post(
    '/replay-mutated',
    withOpenApi(DlqDocs.replayMutatedMessages, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, DlqMutatedReplaySchema, {
        code: 'INVALID_REQUEST',
        message: 'Invalid mutated replay payload',
      });
      if (!parsed.ok) return parsed.response;

      const result = await DlqService.replayMutatedMessages(parsed.data, c.get('auth') as TenantScope);
      return jsonResponse(result, 200, traceHeader);
    }),
  );
```

Overwrite `apps/server/src/modules/messaging/sandbox.controller.ts`:

```ts
import { and, eq, gte, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { db } from '../../db';
import { messages } from '../../db/schema';
import type { AppEnv } from '../../http/env';
import { SandboxDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';

export const sandboxController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('standard'))
  .get(
    '/messages',
    withOpenApi(SandboxDocs.listMessages, async (c) => {
      const auth = c.get('auth');
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400 * 1000);
      const sandboxMsgs = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.team, auth.team),
            eq(messages.isSandbox, true),
            gte(messages.createdAt, thirtyDaysAgo),
            lte(messages.createdAt, now),
          ),
        )
        .limit(100);

      return c.json({ messages: sandboxMsgs });
    }),
  )
  .delete(
    '/messages',
    withOpenApi(SandboxDocs.deleteMessages, async (c) => {
      const auth = c.get('auth');
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400 * 1000);
      const result = await db
        .delete(messages)
        .where(
          and(
            eq(messages.team, auth.team),
            eq(messages.isSandbox, true),
            gte(messages.createdAt, thirtyDaysAgo),
            lte(messages.createdAt, now),
          ),
        )
        .returning({ id: messages.id });

      return c.json({ success: true, count: result.length });
    }),
  );
```

- [ ] **Step 5: Migrate `webhooks.controller.ts`**

Overwrite `apps/server/src/modules/webhooks/webhooks.controller.ts`:

```ts
import { Hono } from 'hono';
import type { AppEnv } from '../../http/env';
import { parseJsonBody } from '../../http/validation';
import { WebhooksDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import type { TenantScope } from '../auth/tenant-scope';
import { jsonErrorResponse, jsonResponse } from '../messaging/messaging.controller';
import { ClientReceiptSchema, ErrorCode, WebhookStatus } from '../messaging/messaging.types';
import { ScopedMessagingService } from '../messaging/scoped-messaging.service';
import { WebhookFlowType, WebhooksService } from './webhooks.service';

const TRANSPARENT_GIF_BUFFER = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

export function resolveWebhookHttpStatus(status: WebhookStatus): number {
  return status === WebhookStatus.UNAUTHORIZED ? 401 : 200;
}

export function buildPixelGifResponse(): Response {
  return new Response(TRANSPARENT_GIF_BUFFER, {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}

function handleHubChallengeVerification(provider: string, query: Record<string, string | undefined>): Response {
  const result = WebhooksService.verifyHubChallenge(provider, query);
  if (result.verified && result.challenge) {
    return new Response(result.challenge, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain',
      },
    });
  }
  return new Response('Forbidden', { status: 403 });
}

export const webhooksController = new Hono<AppEnv>({ strict: false })
  // --- Meta / WhatsApp Webhook Handshake Verification (GET) ---
  .get(
    '/webhooks/:provider',
    withOpenApi(WebhooksDocs.hubHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider'), c.req.query());
    }),
  )
  .get(
    '/webhooks/:provider/status',
    withOpenApi(WebhooksDocs.hubStatusHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider'), c.req.query());
    }),
  )
  .get(
    '/webhooks/:provider/incoming',
    withOpenApi(WebhooksDocs.hubIncomingHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider'), c.req.query());
    }),
  )
  .get(
    '/webhooks/:provider/inbound',
    withOpenApi(WebhooksDocs.hubInboundHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider'), c.req.query());
    }),
  )

  // --- Dedicated WhatsApp Status Webhook (Delivery / Read / Failure Receipts) ---
  .post(
    '/webhooks/:provider/status',
    withOpenApi(WebhooksDocs.ingestStatus, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider'),
        rawBody,
        c.req.header(),
        c.req.raw,
        WebhookFlowType.STATUS,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // --- Dedicated WhatsApp Incoming Messages (2-Way Session Customer Replies) ---
  .post(
    '/webhooks/:provider/incoming',
    withOpenApi(WebhooksDocs.ingestIncoming, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider'),
        rawBody,
        c.req.header(),
        c.req.raw,
        WebhookFlowType.INCOMING,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // Inbound alias for WhatsApp incoming
  .post(
    '/webhooks/:provider/inbound',
    withOpenApi(WebhooksDocs.ingestInboundAlias, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider'),
        rawBody,
        c.req.header(),
        c.req.raw,
        WebhookFlowType.INCOMING,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // --- Unified Inbound Provider Webhook (SendGrid, Twilio, Resend, Cequens, Infobip, etc.) ---
  .post(
    '/webhooks/:provider',
    withOpenApi(WebhooksDocs.ingestProviderWebhook, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider'),
        rawBody,
        c.req.header(),
        c.req.raw,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // --- Email Open Tracking Pixel (1x1 Transparent GIF) ---
  .get(
    '/t/:token',
    withOpenApi(WebhooksDocs.openTrackingPixel, async (c) => {
      await WebhooksService.ingestTrackingPixel(c.req.param('token'));
      return buildPixelGifResponse();
    }),
  )

  // --- Client Delivery Receipts (In-App SDKs / Mobile Client Read Receipts) ---
  .post(
    '/receipts',
    requireAuth('standard'),
    withOpenApi(WebhooksDocs.clientReceipt, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, ClientReceiptSchema, {
        code: ErrorCode.INVALID_PAYLOAD,
        message: 'Invalid client receipt payload',
      });
      if (!parsed.ok) return parsed.response;

      const scope = c.get('auth') as TenantScope;
      if (!(await ScopedMessagingService.getMessageStatus(scope, parsed.data.messageId))) {
        return jsonErrorResponse('NOT_FOUND', 'Message not found', 404, undefined, traceHeader);
      }

      await WebhooksService.ingestClientReceipt(parsed.data);
      return jsonResponse({ status: WebhookStatus.ACCEPTED, received: true }, 202, traceHeader);
    }),
  );
```

- [ ] **Step 6: Run webhook flow test to verify it passes**

```bash
bun test apps/server/tests/whatsapp-webhooks-flow.test.ts
```

Expected: PASS on all WhatsApp handshake, webhook ingestion, and adapter suites.

- [ ] **Step 7: Commit Task 3**

```bash
git add apps/server/src/modules/messaging/messaging.controller.ts \
  apps/server/src/modules/messaging/dlq.controller.ts \
  apps/server/src/modules/messaging/sandbox.controller.ts \
  apps/server/src/modules/webhooks/webhooks.controller.ts \
  apps/server/tests/whatsapp-webhooks-flow.test.ts
git commit -m "feat(server): migrate messaging, dlq, sandbox, and webhooks controllers to Hono"
```

---

### Task 4: Migrate Former TypeBox Controllers to Hono + Zod v4 (`batches`, `suppressions`, `templates`, `webhook-subscriptions`)

**Files:**
- Modify: `apps/server/src/modules/messaging/batches.controller.ts`
- Modify: `apps/server/src/modules/suppressions/suppressions.controller.ts`
- Modify: `apps/server/src/modules/templates/templates.controller.ts`
- Modify: `apps/server/src/modules/webhooks/webhook-subscriptions.controller.ts`
- Create: `apps/server/tests/hono-zod-controllers.test.ts`

**Interfaces:**
- Consumes `AppEnv`, `parseJsonBody`, `parseQuery`, `requireAuth('shared-config')`, `withOpenApi`
- Produces Hono sub-apps `batchesController`, `suppressionsController`, `templatesController`, `webhookSubscriptionsController`

- [ ] **Step 1: Write the failing test for route order and Zod v4 validation**

Create `apps/server/tests/hono-zod-controllers.test.ts`:

```ts
import { describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import { batchesController } from '../src/modules/messaging/batches.controller';
import { suppressionsController } from '../src/modules/suppressions/suppressions.controller';
import { templatesController } from '../src/modules/templates/templates.controller';
import { webhookSubscriptionsController } from '../src/modules/webhooks/webhook-subscriptions.controller';

describe('Hono + Zod v4 Shared Config Controllers', () => {
  const app = new Hono({ strict: false })
    .route('/v1/batches', batchesController)
    .route('/v1/suppressions', suppressionsController)
    .route('/v1/templates', templatesController)
    .route('/v1/webhook-subscriptions', webhookSubscriptionsController);

  it('routes GET /v1/templates/partials to the static partials handler rather than /:slug', async () => {
    const res = await app.fetch(new Request('http://localhost/v1/templates/partials'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; partials?: unknown[] };
    expect(body.success).toBe(true);
    expect(Array.isArray(body.partials)).toBe(true);
  });

  it('validates payloads with Zod v4 and returns 400 VALIDATION_ERROR', async () => {
    const batchRes = await app.fetch(
      new Request('http://localhost/v1/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totalCount: 0 }),
      }),
    );
    expect(batchRes.status).toBe(400);
    const batchErr = (await batchRes.json()) as { error: { code: string } };
    expect(batchErr.error.code).toBe('VALIDATION_ERROR');

    const webhookRes = await app.fetch(
      new Request('http://localhost/v1/webhook-subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'not-a-uri', events: ['message.delivered'] }),
      }),
    );
    expect(webhookRes.status).toBe(400);
    const webhookErr = (await webhookRes.json()) as { error: { code: string } };
    expect(webhookErr.error.code).toBe('VALIDATION_ERROR');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun test apps/server/tests/hono-zod-controllers.test.ts
```

Expected: FAIL because the 4 controllers are still Elysia instances.

- [ ] **Step 3: Migrate `batches.controller.ts` and `suppressions.controller.ts`**

Overwrite `apps/server/src/modules/messaging/batches.controller.ts`:

```ts
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody } from '../../http/validation';
import { BatchesDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { BatchesService } from './batches.service';

const CreateBatchSchema = z.object({
  totalCount: z.number().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const batchesController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post(
    '/',
    withOpenApi(BatchesDocs.createBatch, async (c) => {
      const parsed = await parseJsonBody(c, CreateBatchSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const batch = await BatchesService.createBatch({
        tenantId: auth.tenantId,
        team: auth.team,
        totalCount: parsed.data.totalCount,
        metadata: parsed.data.metadata,
      });

      return c.json({ success: true, batch }, 201);
    }),
  )
  .get(
    '/',
    withOpenApi(BatchesDocs.listBatches, async (c) => {
      const auth = c.get('auth');
      const list = await BatchesService.listBatches(auth.tenantId, auth.team);
      return c.json({ success: true, batches: list });
    }),
  )
  .get(
    '/:batchId',
    withOpenApi(BatchesDocs.getBatch, async (c) => {
      const auth = c.get('auth');
      const batch = await BatchesService.getBatch(auth.tenantId, auth.team, c.req.param('batchId'));
      if (!batch) {
        return c.json({ success: false, error: 'Batch not found' }, 404);
      }
      return c.json({ success: true, batch });
    }),
  )
  .post(
    '/:batchId/pause',
    withOpenApi(BatchesDocs.pauseBatch, async (c) => {
      const auth = c.get('auth');
      const updated = await BatchesService.pauseBatch(auth.tenantId, auth.team, c.req.param('batchId'));
      if (!updated) {
        return c.json({ success: false, error: 'Batch not found or cannot be paused' }, 404);
      }
      return c.json({ success: true, batch: updated });
    }),
  )
  .post(
    '/:batchId/resume',
    withOpenApi(BatchesDocs.resumeBatch, async (c) => {
      const auth = c.get('auth');
      const updated = await BatchesService.resumeBatch(auth.tenantId, auth.team, c.req.param('batchId'));
      if (!updated) {
        return c.json({ success: false, error: 'Batch not found or cannot be resumed' }, 404);
      }
      return c.json({ success: true, batch: updated });
    }),
  )
  .post(
    '/:batchId/cancel',
    withOpenApi(BatchesDocs.cancelBatch, async (c) => {
      const auth = c.get('auth');
      const updated = await BatchesService.cancelBatch(auth.tenantId, auth.team, c.req.param('batchId'));
      if (!updated) {
        return c.json({ success: false, error: 'Batch not found or cannot be cancelled' }, 404);
      }
      return c.json({ success: true, batch: updated });
    }),
  );
```

Overwrite `apps/server/src/modules/suppressions/suppressions.controller.ts`:

```ts
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody, parseQuery } from '../../http/validation';
import { SuppressionsDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { SuppressionsService } from './suppressions.service';

const SuppressionItemSchema = z.object({
  identifier: z.string(),
  identifierType: z.string().optional(),
  reason: z.string(),
  category: z.string().optional(),
  country: z.string().optional(),
  channel: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
});

const BulkAddSuppressionsSchema = z.object({
  items: z.array(SuppressionItemSchema),
});

const ListSuppressionsQuerySchema = z.object({
  limit: z.string().optional(),
  offset: z.string().optional(),
  channel: z.string().optional(),
  category: z.string().optional(),
  reason: z.string().optional(),
  search: z.string().optional(),
});

export const suppressionsController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post(
    '/bulk',
    withOpenApi(SuppressionsDocs.bulkAddSuppressions, async (c) => {
      const parsed = await parseJsonBody(c, BulkAddSuppressionsSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const parsedItems = parsed.data.items.map((item) => ({
        ...item,
        startsAt: item.startsAt ? new Date(item.startsAt) : undefined,
        endsAt: item.endsAt ? new Date(item.endsAt) : undefined,
      }));

      const suppressions = await SuppressionsService.bulkAddSuppressions(auth.team, parsedItems);
      return c.json({ success: true, count: suppressions.length, suppressions });
    }),
  )
  .post(
    '/',
    withOpenApi(SuppressionsDocs.addSuppression, async (c) => {
      const parsed = await parseJsonBody(c, SuppressionItemSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const supp = await SuppressionsService.addSuppression({
        team: auth.team,
        identifier: parsed.data.identifier,
        identifierType: parsed.data.identifierType,
        reason: parsed.data.reason,
        category: parsed.data.category,
        country: parsed.data.country,
        channel: parsed.data.channel,
        startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : undefined,
        endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : undefined,
      });

      return c.json({ success: true, suppression: supp });
    }),
  )
  .get(
    '/',
    withOpenApi(SuppressionsDocs.listSuppressions, async (c) => {
      const parsed = parseQuery(c, ListSuppressionsQuerySchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const result = await SuppressionsService.listSuppressions({
        team: auth.team,
        limit: parsed.data.limit ? Number.parseInt(parsed.data.limit, 10) : undefined,
        offset: parsed.data.offset ? Number.parseInt(parsed.data.offset, 10) : undefined,
        channel: parsed.data.channel,
        category: parsed.data.category,
        reason: parsed.data.reason,
        search: parsed.data.search,
      });

      return c.json(result);
    }),
  )
  .delete(
    '/:id',
    withOpenApi(SuppressionsDocs.deleteSuppression, async (c) => {
      const auth = c.get('auth');
      const deleted = await SuppressionsService.deleteSuppression(auth.team, c.req.param('id'));
      if (!deleted) {
        return c.json({ error: 'Suppression record not found' }, 404);
      }
      return c.json({ success: true });
    }),
  );
```

- [ ] **Step 4: Migrate `templates.controller.ts` (static routes BEFORE `/:slug`) and `webhook-subscriptions.controller.ts`**

Overwrite `apps/server/src/modules/templates/templates.controller.ts`:

```ts
import type { CreateTemplateRequest, CreateTemplateVersionRequest, RenderTemplateRequest } from '@convey/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody, parseQuery } from '../../http/validation';
import { requireAuth } from '../auth/auth.middleware';
import { TemplatesService } from './templates.service';

const CreateTemplateSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().optional(),
  category: z.enum(['transactional', 'marketing', 'alert']).optional(),
  defaultLocale: z.string().default('en-US'),
  initialVersion: z
    .object({
      version: z.string(),
      channels: z.record(z.string(), z.unknown()),
      schema: z.record(z.string(), z.unknown()).optional(),
      translations: z.record(z.string(), z.unknown()).optional(),
      changeSummary: z.string().optional(),
    })
    .optional(),
});

const ListTemplatesQuerySchema = z.object({
  environment: z.string().default('production'),
});

const CreateVersionSchema = z.object({
  version: z.string(),
  channels: z.record(z.string(), z.unknown()),
  schema: z.record(z.string(), z.unknown()).optional(),
  translations: z.record(z.string(), z.unknown()).optional(),
  changeSummary: z.string().optional(),
  publishImmediately: z.boolean().default(false),
});

const PublishVersionSchema = z.object({
  version: z.string(),
});

const RenderTemplateSchema = z.object({
  templateSlug: z.string().optional(),
  version: z.string().optional(),
  templateSpec: z.record(z.string(), z.unknown()).optional(),
  channel: z.string(),
  variables: z.record(z.string(), z.unknown()).optional(),
  locale: z.string().optional(),
  recipient: z.record(z.string(), z.unknown()).optional(),
});

const PartialSchema = z.object({
  name: z.string(),
  content: z.string(),
});

export const templatesController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post('/', async (c) => {
    const parsed = await parseJsonBody(c, CreateTemplateSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const template = await TemplatesService.createTemplate({
        tenantId: auth.tenantId,
        team: auth.team,
        request: parsed.data as unknown as CreateTemplateRequest,
        author: auth.team,
      });

      return c.json({ success: true, template }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/', async (c) => {
    const parsed = parseQuery(c, ListTemplatesQuerySchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    const templates = await TemplatesService.listTemplates(auth.tenantId, auth.team, parsed.data.environment);
    return c.json({ success: true, templates });
  })
  // Static routes MUST precede /:slug
  .post('/render', async (c) => {
    const parsed = await parseJsonBody(c, RenderTemplateSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const rendered = await TemplatesService.renderTemplate({
        tenantId: auth.tenantId,
        team: auth.team,
        request: parsed.data as unknown as RenderTemplateRequest,
      });

      return c.json({ success: true, rendered });
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .post('/partials', async (c) => {
    const parsed = await parseJsonBody(c, PartialSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const partial = await TemplatesService.createOrUpdatePartial({
        tenantId: auth.tenantId,
        team: auth.team,
        name: parsed.data.name,
        content: parsed.data.content,
      });

      return c.json({ success: true, partial }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/partials', async (c) => {
    const auth = c.get('auth');
    const partials = await TemplatesService.listPartials(auth.tenantId, auth.team);
    return c.json({ success: true, partials });
  })
  .get('/:slug', async (c) => {
    const auth = c.get('auth');
    const slug = c.req.param('slug');
    const details = await TemplatesService.getTemplateBySlug(auth.tenantId, auth.team, slug);

    if (!details) {
      return c.json({ success: false, error: `Template "${slug}" not found` }, 404);
    }

    return c.json({ success: true, ...details });
  })
  .post('/:slug/versions', async (c) => {
    const parsed = await parseJsonBody(c, CreateVersionSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const version = await TemplatesService.createVersion({
        tenantId: auth.tenantId,
        team: auth.team,
        slug: c.req.param('slug'),
        request: parsed.data as unknown as CreateTemplateVersionRequest,
        author: auth.team,
      });

      return c.json({ success: true, version }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .post('/:slug/publish', async (c) => {
    const parsed = await parseJsonBody(c, PublishVersionSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const template = await TemplatesService.publishVersion(
        auth.tenantId,
        auth.team,
        c.req.param('slug'),
        parsed.data.version,
      );
      return c.json({ success: true, template });
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });
```

Overwrite `apps/server/src/modules/webhooks/webhook-subscriptions.controller.ts`:

```ts
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody } from '../../http/validation';
import { WebhookSubscriptionsDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { WebhookSubscriptionsService } from './webhook-subscriptions.service';

const CreateSubscriptionSchema = z.object({
  url: z.url(),
  events: z.array(z.string()),
  secret: z.string().optional(),
});

export const webhookSubscriptionsController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post(
    '/',
    withOpenApi(WebhookSubscriptionsDocs.createSubscription, async (c) => {
      const parsed = await parseJsonBody(c, CreateSubscriptionSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const subscription = await WebhookSubscriptionsService.createSubscription({
        tenantId: auth.tenantId,
        team: auth.team,
        url: parsed.data.url,
        events: parsed.data.events,
        secret: parsed.data.secret,
      });

      return c.json({ success: true, subscription });
    }),
  )
  .get(
    '/',
    withOpenApi(WebhookSubscriptionsDocs.listSubscriptions, async (c) => {
      const auth = c.get('auth');
      const subscriptions = await WebhookSubscriptionsService.listSubscriptions(auth.tenantId, auth.team);
      return c.json({ subscriptions });
    }),
  )
  .delete(
    '/:id',
    withOpenApi(WebhookSubscriptionsDocs.deleteSubscription, async (c) => {
      const auth = c.get('auth');
      const deleted = await WebhookSubscriptionsService.deleteSubscription(auth.tenantId, auth.team, c.req.param('id'));
      if (!deleted) {
        return c.json({ error: 'Subscription not found' }, 404);
      }
      return c.json({ success: true });
    }),
  )
  .post(
    '/:id/test',
    withOpenApi(WebhookSubscriptionsDocs.testSubscription, async (c) => {
      const auth = c.get('auth');
      await WebhookSubscriptionsService.triggerEventForTenant(auth.tenantId, auth.team, 'ping.test', {
        test: true,
        message: 'Convey Webhook Test Ping',
      });
      return c.json({ success: true, message: 'Test event queued for delivery' });
    }),
  );
```

- [ ] **Step 5: Run test to verify it passes**

```bash
bun test apps/server/tests/hono-zod-controllers.test.ts
```

Expected: PASS on route-order and Zod v4 validation tests.

- [ ] **Step 6: Commit Task 4**

```bash
git add apps/server/src/modules/messaging/batches.controller.ts \
  apps/server/src/modules/suppressions/suppressions.controller.ts \
  apps/server/src/modules/templates/templates.controller.ts \
  apps/server/src/modules/webhooks/webhook-subscriptions.controller.ts \
  apps/server/tests/hono-zod-controllers.test.ts
git commit -m "feat(server): migrate batches, suppressions, templates, and subscriptions to Hono + Zod"
```

---

### Task 5: Migrate Admin Controller & Server Entrypoint (`apps/server/src/index.ts`)

**Files:**
- Modify: `apps/server/src/modules/admin/admin.controller.ts`
- Modify: `apps/server/src/index.ts`
- Modify: `apps/server/tests/e2e/openapi-spec.test.ts`
- Modify: `apps/server/tests/bootstrap-readiness.test.ts`

**Interfaces:**
- Consumes all 9 Hono controller sub-apps, `requireAuth`, `createHttpMetrics`, `buildOpenApiDocument`, `renderScalarHtml`, `withOpenApi`, `readOptionalJson`
- Produces `export { app }` (`Hono<AppEnv>`) in `apps/server/src/index.ts`

- [ ] **Step 1: Update `apps/server/tests/e2e/openapi-spec.test.ts` and `apps/server/tests/bootstrap-readiness.test.ts`**

In `apps/server/tests/e2e/openapi-spec.test.ts`:
- Change `'/v1/messages/'` to `'/v1/messages'` on lines 64, 79, and 114.

In `apps/server/tests/bootstrap-readiness.test.ts`:
- Change `app.handle(` to `app.fetch(` on lines 75, 85, and 95.

- [ ] **Step 2: Run OpenAPI spec test to verify it fails on the current Elysia server**

```bash
bun test apps/server/tests/e2e/openapi-spec.test.ts
```

Expected: FAIL because `doc.paths['/v1/messages']` is still registered under Elysia as `'/v1/messages/'`.

- [ ] **Step 3: Migrate `apps/server/src/modules/admin/admin.controller.ts`**

Overwrite `apps/server/src/modules/admin/admin.controller.ts`:

```ts
import { Channel, type MessageStatus, type SuppressionReason } from '@convey/shared';
import { Hono } from 'hono';
import type { AppEnv } from '../../http/env';
import { readOptionalJson } from '../../http/validation';
import { AdminDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { jsonResponse } from '../messaging/messaging.controller';
import { BudgetError, BudgetService } from '../policies/budget.service';
import { CarrierCostMatrix } from '../policies/carrier-cost-matrix';
import { fxEngine } from '../policies/fx-engine';
import { clearPolicyCache } from '../policies/policy-engine';
import { QuotaManager } from '../policies/quota-manager';
import type { ProviderProxyConfig } from '../providers/core/transport';
import { ReportingService } from '../reports/reporting.service';
import { ReportingDoctorService } from '../reports/reporting-doctor.service';
import { adminService } from './admin.service';

function resolveSandboxFlag(
  query: Record<string, string | undefined>,
  headers: Record<string, string | undefined>,
): boolean | undefined {
  if (
    query.isSandbox === 'true' ||
    headers['x-convey-sandbox'] === 'true' ||
    headers['x-convey-environment'] === 'sandbox'
  ) {
    return true;
  }
  if (query.isSandbox === 'false' || headers['x-convey-environment'] === 'production') {
    return false;
  }
  return undefined;
}

export const adminController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('platform'))

  .get(
    '/overview',
    withOpenApi(AdminDocs.overview, async (c) => {
      const overview = await adminService.getOverview(resolveSandboxFlag(c.req.query(), c.req.header()));
      return jsonResponse(overview, 200);
    }),
  )

  .get(
    '/telemetry/live',
    withOpenApi(AdminDocs.telemetryLive, async (c) => {
      const snapshot = await adminService.getLiveTelemetrySnapshot(resolveSandboxFlag(c.req.query(), c.req.header()));
      return jsonResponse(snapshot, 200);
    }),
  )

  .get(
    '/messages',
    withOpenApi(AdminDocs.messagesExplorer, async (c) => {
      const q = c.req.query();
      const result = await adminService.listMessages({
        page: q.page ? Number(q.page) : 1,
        limit: q.limit ? Number(q.limit) : 20,
        teamId: q.teamId,
        channel: q.channel as Channel | undefined,
        status: q.status as MessageStatus | undefined,
        search: q.search,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
        startDate: q.startDate,
        endDate: q.endDate,
      });
      return jsonResponse(result, 200);
    }),
  )

  .get(
    '/messages/:id',
    withOpenApi(AdminDocs.messageDetails, async (c) => {
      try {
        const details = await adminService.getMessageDetails(c.req.param('id'));
        if (!details) {
          return jsonResponse({ error: 'Message not found' }, 404);
        }
        return jsonResponse(details, 200);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unknown error';
        return jsonResponse({ error: errMsg }, 500);
      }
    }),
  )

  .get(
    '/audit-logs',
    withOpenApi(AdminDocs.auditLogs, async (c) => {
      const q = c.req.query();
      const result = await adminService.listAuditLogs({
        page: q.page ? Number(q.page) : 1,
        limit: q.limit ? Number(q.limit) : 50,
        tenantId: q.tenantId,
        team: q.team,
        action: q.action,
      });
      return jsonResponse(result, 200);
    }),
  )

  .get(
    '/providers',
    withOpenApi(AdminDocs.providersList, async () => {
      const providers = await adminService.listProviders();
      return jsonResponse(providers, 200);
    }),
  )

  // Static /providers/* routes MUST precede /providers/:providerId/*
  .get(
    '/providers/catalog',
    withOpenApi(AdminDocs.providersCatalog, () => {
      return jsonResponse(adminService.getProviderCatalog(), 200);
    }),
  )

  .get(
    '/providers/configured',
    withOpenApi(AdminDocs.providersConfigured, async () => {
      const configured = await adminService.getConfiguredProviders();
      return jsonResponse(configured, 200);
    }),
  )

  .post(
    '/providers/register',
    withOpenApi(AdminDocs.providersRegister, async (c) => {
      const b = await readOptionalJson<{
        providerId?: string;
        channel?: Channel;
        credentials?: Record<string, string>;
        baseCurrency?: string;
        unitCost?: number;
        config?: Record<string, unknown>;
        isPrimary?: boolean;
        priority?: number;
        weight?: number;
        fallbackProviderId?: string;
      }>(c);
      const res = await adminService.registerProvider({
        providerId: b.providerId || '',
        channel: b.channel || ('EMAIL' as Channel),
        credentials: b.credentials || {},
        baseCurrency: b.baseCurrency,
        unitCost: b.unitCost,
        config: b.config,
        isPrimary: b.isPrimary,
        priority: b.priority,
        weight: b.weight,
        fallbackProviderId: b.fallbackProviderId,
      });
      return jsonResponse(res, 200);
    }),
  )

  .delete(
    '/providers/configured/:id',
    withOpenApi(AdminDocs.providersDeleteConfigured, async (c) => {
      const res = await adminService.deleteConfiguredProvider(c.req.param('id'));
      return jsonResponse(res, 200);
    }),
  )

  .post(
    '/providers/test-connection',
    withOpenApi(AdminDocs.providersTestConnection, async (c) => {
      const b = await readOptionalJson<{
        providerId?: string;
        credentials?: Record<string, string>;
        config?: Record<string, unknown>;
      }>(c);
      const res = await adminService.testProviderConnection(b.providerId || '', b.credentials || {}, b.config);
      return jsonResponse(res, 200);
    }),
  )

  .post('/providers/test-proxy', async (c) => {
    const b = await readOptionalJson<{ proxy?: ProviderProxyConfig }>(c);
    if (!b.proxy) {
      return jsonResponse({ success: false, error: 'No proxy configuration provided' }, 400);
    }
    const res = await adminService.testProxyConnection(b.proxy);
    return jsonResponse(res, 200);
  })

  .post(
    '/providers/seed-all',
    withOpenApi(AdminDocs.providersSeedAll, async () => {
      const res = await adminService.seedAllProviders();
      return jsonResponse(res, 200);
    }),
  )

  .get(
    '/providers/env-export',
    withOpenApi(AdminDocs.providersEnvExport, () => {
      return jsonResponse(adminService.exportEnvVariables(), 200);
    }),
  )

  .post(
    '/providers/:providerId/circuit',
    withOpenApi(AdminDocs.circuitOverride, async (c) => {
      const b = await readOptionalJson<{
        action?: 'CLOSE' | 'FORCE_OPEN' | 'FORCE_HALF_OPEN';
        rampPercentage?: number;
      }>(c);
      const action = b.action || 'FORCE_HALF_OPEN';
      const rampPercentage = b.rampPercentage || 20;
      const res = await adminService.setProviderCircuitState(c.req.param('providerId'), action, rampPercentage);
      return jsonResponse(res, 200);
    }),
  )

  .post(
    '/providers/:providerId/canary',
    withOpenApi(AdminDocs.canaryProbe, async (c) => {
      const res = await adminService.triggerCanaryProbe(c.req.param('providerId'));
      return jsonResponse(res, 200);
    }),
  )

  .post(
    '/dlq/replay',
    withOpenApi(AdminDocs.dlqReplay, async (c) => {
      const b = await readOptionalJson<{ dryRun?: boolean }>(c);
      const res = await adminService.replayDlq(b);
      return jsonResponse(res, 200);
    }),
  )

  .get(
    '/suppressions',
    withOpenApi(AdminDocs.suppressionsList, async (c) => {
      const list = await adminService.listSuppressions(c.req.query('search'));
      return jsonResponse(list, 200);
    }),
  )

  .post(
    '/suppressions',
    withOpenApi(AdminDocs.suppressionsAdd, async (c) => {
      const b = await readOptionalJson<{
        teamId?: string;
        recipient?: string;
        channel?: string;
        reason?: string;
      }>(c);
      const res = await adminService.addSuppression({
        teamId: b.teamId || 'default_team',
        recipient: b.recipient || '',
        channel: (b.channel || 'EMAIL') as Channel,
        reason: (b.reason || 'MANUAL_BLOCK') as SuppressionReason,
      });
      return jsonResponse(res, 200);
    }),
  )

  .delete(
    '/suppressions/:id',
    withOpenApi(AdminDocs.suppressionsDelete, async (c) => {
      const res = await adminService.removeSuppression(c.req.param('id'));
      return jsonResponse(res, 200);
    }),
  )

  .get(
    '/policies',
    withOpenApi(AdminDocs.policiesList, async () => {
      const policies = await adminService.listPolicies();
      return jsonResponse(policies, 200);
    }),
  )

  .get('/budgets/:team/holds', async (c) => {
    return jsonResponse(await BudgetService.listHolds(c.req.param('team')), 200);
  })

  .post('/budgets/:team/holds/:id/reconcile', async (c) => {
    const input = await readOptionalJson<{ outcome?: string; reason?: string }>(c);
    if (!input || !['committed', 'released'].includes(input.outcome || '') || typeof input.reason !== 'string') {
      return jsonResponse({ error: 'Outcome and evidence note are required' }, 400);
    }
    const auth = c.get('auth');
    try {
      await BudgetService.settle(c.req.param('id'), input.outcome as 'committed' | 'released', {
        team: c.req.param('team'),
        actorId: auth.apiKeyId || 'development',
        reason: input.reason,
      });
      return jsonResponse({ success: true }, 200);
    } catch (error) {
      if (error instanceof BudgetError) return jsonResponse({ error: error.message }, 409);
      throw error;
    }
  })

  .get('/budgets/:team', async (c) => {
    try {
      return jsonResponse(await BudgetService.get(c.req.param('team')), 200);
    } catch (error) {
      if (error instanceof BudgetError) return jsonResponse({ error: error.message }, 409);
      throw error;
    }
  })

  .put('/budgets/:team', async (c) => {
    const input = await readOptionalJson<{ monthlyBudget?: unknown; currency?: unknown; hardStop?: unknown }>(c);
    if (
      !input ||
      typeof input.monthlyBudget !== 'number' ||
      typeof input.currency !== 'string' ||
      typeof input.hardStop !== 'boolean'
    ) {
      return jsonResponse({ error: 'monthlyBudget, currency and hardStop are required' }, 400);
    }
    const team = c.req.param('team');
    try {
      await BudgetService.save(team, {
        monthlyBudget: input.monthlyBudget,
        currency: input.currency,
        hardStop: input.hardStop,
      });
      clearPolicyCache(team);
      return jsonResponse(await BudgetService.get(team), 200);
    } catch (error) {
      if (error instanceof BudgetError) return jsonResponse({ error: error.message }, 400);
      throw error;
    }
  })

  .post(
    '/composer/send-test',
    withOpenApi(AdminDocs.composerSendTest, async (c) => {
      const headers = c.req.header();
      const b = await readOptionalJson<{
        channel?: Channel;
        recipient?: string;
        payload?: Record<string, unknown>;
        teamId?: string;
        isSandbox?: boolean;
      }>(c);
      const isSandbox =
        typeof b.isSandbox === 'boolean'
          ? b.isSandbox
          : headers['x-convey-sandbox'] === 'true' || headers['x-convey-environment'] === 'sandbox';

      const res = await adminService.sendTestMessage({
        channel: b.channel || ('EMAIL' as Channel),
        recipient: b.recipient || '',
        payload: b.payload || {},
        teamId: b.teamId,
        isSandbox,
      });
      return jsonResponse(res, 200);
    }),
  )

  .get('/currencies', () => {
    const rates = fxEngine.getAllRates();
    return jsonResponse({ base: 'USD', timestamp: new Date().toISOString(), currencies: rates }, 200);
  })

  .get(
    '/reports/overview',
    withOpenApi(AdminDocs.reportsOverview, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getReportingOverview({
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        category: q.category,
        campaignId: q.campaignId,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/teams',
    withOpenApi(AdminDocs.reportsTeams, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getTeamReports({
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/categories',
    withOpenApi(AdminDocs.reportsCategories, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getCategoryReports({
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        category: q.category,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/campaigns',
    withOpenApi(AdminDocs.reportsCampaigns, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getCampaignReports({
        search: q.search,
        teamId: q.teamId,
        category: q.category,
        campaignId: q.campaignId,
        startDate: q.startDate,
        endDate: q.endDate,
        page: q.page ? Number(q.page) : 1,
        limit: q.limit ? Number(q.limit) : 20,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/campaigns/:campaignId',
    withOpenApi(AdminDocs.reportsCampaignDetails, async (c) => {
      const details = await ReportingService.getCampaignDetails(c.req.param('campaignId'), {
        isSandbox: resolveSandboxFlag(c.req.query(), c.req.header()),
      });
      if (!details) {
        return jsonResponse({ error: 'Campaign not found' }, 404);
      }
      return jsonResponse(details, 200);
    }),
  )

  .get(
    '/reports/export',
    withOpenApi(AdminDocs.reportsExport, async (c) => {
      const q = c.req.query();
      const type = (q.type || 'campaigns') as 'teams' | 'categories' | 'campaigns' | 'overview';
      const format = (q.format || 'csv') as 'csv' | 'json';

      const exported = await ReportingService.exportReport(type, format, {
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        category: q.category,
        campaignId: q.campaignId,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });

      const filename = `convey_report_${type}_${new Date().toISOString().slice(0, 10)}.${format}`;
      return new Response(exported.content, {
        status: 200,
        headers: {
          'Content-Type': exported.contentType,
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }),
  )

  .post(
    '/reports/reconcile',
    withOpenApi(AdminDocs.reportsReconcile, async (c) => {
      const b = await readOptionalJson<{
        startDate?: string;
        endDate?: string;
        teamId?: string;
        category?: string;
        campaignId?: string;
      }>(c);
      const result = await ReportingDoctorService.reconcile({
        startDate: b.startDate ? new Date(b.startDate) : undefined,
        endDate: b.endDate ? new Date(b.endDate) : undefined,
        teamId: b.teamId,
        category: b.category,
        campaignId: b.campaignId,
      });
      return jsonResponse(result, 200);
    }),
  )

  .post(
    '/reports/doctor',
    withOpenApi(AdminDocs.reportsReconcile, async (c) => {
      const b = await readOptionalJson<{
        startDate?: string;
        endDate?: string;
        teamId?: string;
        category?: string;
        campaignId?: string;
      }>(c);
      const result = await ReportingDoctorService.reconcile({
        startDate: b.startDate ? new Date(b.startDate) : undefined,
        endDate: b.endDate ? new Date(b.endDate) : undefined,
        teamId: b.teamId,
        category: b.category,
        campaignId: b.campaignId,
      });
      return jsonResponse(result, 200);
    }),
  )

  .get('/carrier-rates', (c) => {
    const rateCards = CarrierCostMatrix.getRateCards();
    const recipient = c.req.query('recipient');
    const channel = (c.req.query('channel') as Channel) || Channel.SMS;

    let evaluation = null;
    if (recipient) {
      evaluation = CarrierCostMatrix.evaluateLeastCostRouting(channel, recipient);
    }

    return jsonResponse({ rateCards, evaluation }, 200);
  })

  .get('/quota', async (c) => {
    const tenantId = c.req.query('tenantId') || '019ff136-0000-7000-8000-000000000001';
    const plan = (c.req.query('plan') || 'pro') as 'community' | 'pro' | 'enterprise';
    const status = await QuotaManager.getQuotaStatus(tenantId, plan);
    return jsonResponse(status, 200);
  })

  .get('/stream', async (c) => {
    const isSandbox = c.req.query('isSandbox') === 'true';
    const initialMessages = await adminService.listMessages({ limit: 15, isSandbox });
    let interval: ReturnType<typeof setInterval> | undefined;

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();

        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`),
        );

        for (const msg of initialMessages.messages) {
          controller.enqueue(encoder.encode(`event: message\ndata: ${JSON.stringify(msg)}\n\n`));
        }

        interval = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`event: ping\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`));
          } catch {
            if (interval) clearInterval(interval);
          }
        }, 5000);
      },
      cancel() {
        if (interval) clearInterval(interval);
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  });
```

- [ ] **Step 4: Migrate `apps/server/src/index.ts`**

Overwrite `apps/server/src/index.ts`:

```ts
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Counter, Histogram, Registry } from 'prom-client';
import { bootstrapService } from './bootstrap';
import { env } from './config/env';
import { queryClient } from './db';
import type { AppEnv } from './http/env';
import { adminController } from './modules/admin/admin.controller';
import { verifyApiAuth } from './modules/auth/auth.middleware';
import { batchesController } from './modules/messaging/batches.controller';
import { dlqController } from './modules/messaging/dlq.controller';
import { messagingController } from './modules/messaging/messaging.controller';
import { sandboxController } from './modules/messaging/sandbox.controller';
import { providerCircuitBreaker } from './modules/providers/core/circuit-breaker';
import { suppressionsController } from './modules/suppressions/suppressions.controller';
import { templatesController } from './modules/templates/templates.controller';
import { webhookSubscriptionsController } from './modules/webhooks/webhook-subscriptions.controller';
import { webhooksController } from './modules/webhooks/webhooks.controller';
import { buildOpenApiDocument, ObservabilityDocs, renderScalarHtml, withOpenApi } from './openapi';
import { redisClient } from './queues/connection';
import { createHttpMetrics } from './utils/http-metrics';
import { logger } from './utils/logger';
import { createOperationalMetrics } from './utils/operational-metrics';
import { appReadiness } from './utils/readiness';
import { shutdownOrchestrator } from './utils/shutdown';
import { TraceContext } from './utils/trace-context';

// Prometheus Metrics Registry
export const metricsRegistry = new Registry();

const httpMetrics = createHttpMetrics(metricsRegistry);
const refreshOperationalMetrics = createOperationalMetrics(metricsRegistry);
export const httpRequestsTotal = httpMetrics.requests;
export const httpRequestDuration = httpMetrics.duration;

export const messagesAcceptedTotal = new Counter({
  name: 'convey_messages_accepted_total',
  help: 'Total messages accepted for asynchronous dispatch',
  labelNames: ['team', 'category', 'priority'],
  registers: [metricsRegistry],
});

export const dlqReplaysTotal = new Counter({
  name: 'convey_dlq_replays_total',
  help: 'Total failed messages replayed via DLQ',
  labelNames: ['team'],
  registers: [metricsRegistry],
});

export const circuitTripsTotal = new Counter({
  name: 'convey_circuit_breaker_trips_total',
  help: 'Total provider circuit breaker trip events',
  labelNames: ['providerId', 'state'],
  registers: [metricsRegistry],
});

export const whatsappSessionOptimizationsTotal = new Counter({
  name: 'convey_whatsapp_session_optimizations_total',
  help: 'Total WhatsApp template messages converted to zero-cost plain text session messages',
  labelNames: ['providerId'],
  registers: [metricsRegistry],
});

export const whatsappSessionInboundTotal = new Counter({
  name: 'convey_whatsapp_session_inbound_total',
  help: 'Total inbound WhatsApp customer messages extending 24-hour service windows',
  labelNames: ['providerId'],
  registers: [metricsRegistry],
});

export const providerProxyRequestsTotal = new Counter({
  name: 'convey_provider_proxy_requests_total',
  help: 'Total outbound requests executed through transport proxies',
  labelNames: ['providerId', 'proxyType', 'status'],
  registers: [metricsRegistry],
});

export const providerProxyDuration = new Histogram({
  name: 'convey_provider_proxy_duration_seconds',
  help: 'Latency of outbound requests routed via transport proxies',
  labelNames: ['providerId', 'proxyType'],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

export const providerProxyErrorsTotal = new Counter({
  name: 'convey_provider_proxy_errors_total',
  help: 'Total errors encountered during proxy transport execution',
  labelNames: ['providerId', 'proxyType', 'errorCode'],
  registers: [metricsRegistry],
});

export const whatsappSessionCostSavedUsdTotal = new Counter({
  name: 'convey_whatsapp_session_cost_saved_usd_total',
  help: 'Total estimated USD saved by optimizing template messages to session text messages',
  labelNames: ['providerId'],
  registers: [metricsRegistry],
});

let cachedOpenApiJson: string | undefined;

const app = new Hono<AppEnv>({ strict: false })
  .use(
    '*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
      allowHeaders: [
        'Content-Type',
        'Authorization',
        'x-api-key',
        'traceparent',
        'x-convey-sandbox',
        'x-convey-environment',
      ],
    }),
  )
  .use('*', httpMetrics.middleware)
  .use('*', async (c, next) => {
    const traceCtx = TraceContext.extractOrCreate(c.req.header());
    c.set('traceCtx', traceCtx);
    c.set('traceHeader', TraceContext.formatHeader(traceCtx));
    await next();
  })
  .onError((err, c) => {
    logger.error('HTTP', `Unhandled request error on ${c.req.method} ${c.req.path}: ${err.message}`, err);
    return c.json(
      {
        error: {
          code: 'SERVER_ERROR',
          message: err.message || 'Internal server error',
        },
      },
      500,
    );
  })
  .notFound((c) => {
    return c.json(
      {
        error: {
          code: 'NOT_FOUND',
          message: 'Route not found',
        },
      },
      404,
    );
  })
  .get(
    '/health',
    withOpenApi(ObservabilityDocs.health, async () => {
      let dbStatus = 'disconnected';
      let redisStatus = 'disconnected';

      try {
        await queryClient.unsafe('SELECT 1');
        dbStatus = 'connected';
      } catch {
        dbStatus = 'error';
      }

      try {
        await redisClient.ping();
        redisStatus = 'connected';
      } catch {
        redisStatus = 'error';
      }

      const currentReadiness = appReadiness.getStatus();
      const isHealthy = dbStatus === 'connected' && redisStatus === 'connected';
      const statusCode = isHealthy && (env.NODE_ENV === 'test' || currentReadiness.ready) ? 200 : 503;

      return new Response(
        JSON.stringify({
          status: isHealthy ? 'ok' : 'degraded',
          ready: currentReadiness.ready,
          uptime: process.uptime(),
          db: dbStatus,
          redis: redisStatus,
          partitions: currentReadiness.partitions,
          circuitBreakers: providerCircuitBreaker.getCounts(),
          configuredProvidersCount: currentReadiness.configuredProvidersCount,
          configuredProvidersByChannel: currentReadiness.configuredProvidersByChannel,
          timestamp: new Date().toISOString(),
        }),
        { status: statusCode, headers: { 'Content-Type': 'application/json' } },
      );
    }),
  )
  .get(
    '/health/readiness',
    withOpenApi(ObservabilityDocs.readiness, () => {
      const status = appReadiness.getStatus();
      const statusCode = status.ready ? 200 : 503;

      return new Response(
        JSON.stringify({
          ready: status.ready,
          uptime: process.uptime(),
          checks: {
            db: status.db,
            redis: status.redis,
            partitions: status.partitions,
          },
          circuitBreakers: {
            counts: providerCircuitBreaker.getCounts(),
            statuses: providerCircuitBreaker.getAllStatus(),
          },
          providers: {
            configuredCount: status.configuredProvidersCount,
            byChannel: status.configuredProvidersByChannel,
          },
          workers: status.activeWorkers,
          bootstrappedAt: status.bootstrappedAt,
          timestamp: new Date().toISOString(),
        }),
        { status: statusCode, headers: { 'Content-Type': 'application/json' } },
      );
    }),
  )
  .get(
    '/health/liveness',
    withOpenApi(ObservabilityDocs.liveness, () => {
      return new Response(
        JSON.stringify({
          status: 'alive',
          uptime: process.uptime(),
          timestamp: new Date().toISOString(),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }),
  )
  .get(
    '/metrics',
    withOpenApi(ObservabilityDocs.metrics, async () => {
      await refreshOperationalMetrics();
      const metrics = await metricsRegistry.metrics();
      return new Response(metrics, {
        status: 200,
        headers: { 'Content-Type': metricsRegistry.contentType },
      });
    }),
  )
  .get('/v1/auth/session', async (c) => {
    const auth = await verifyApiAuth(c.req.header());
    return (
      auth.errorResponse ||
      Response.json({
        tenantId: auth.tenantId,
        team: auth.team,
        keyName: auth.keyName,
        role: auth.role,
        scope: auth.scope,
        isSandbox: auth.isSandbox,
      })
    );
  })
  .route('/v1/messages', messagingController)
  .route('/v1/admin', adminController)
  .route('/v1', webhooksController)
  .route('/v1/dlq', dlqController)
  .route('/v1/sandbox', sandboxController)
  .route('/v1/suppressions', suppressionsController)
  .route('/v1/templates', templatesController)
  .route('/v1/webhook-subscriptions', webhookSubscriptionsController)
  .route('/v1/batches', batchesController);

app.get('/swagger', (c) => c.html(renderScalarHtml('/swagger/json')));
app.get('/swagger/json', () => {
  cachedOpenApiJson ??= JSON.stringify(buildOpenApiDocument(app));
  return new Response(cachedOpenApiJson, {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});

if (env.NODE_ENV !== 'test' && import.meta.main) {
  shutdownOrchestrator.registerSignalListeners();
  bootstrapService()
    .then(() => {
      Bun.serve({
        fetch: app.fetch,
        port: env.PORT,
        hostname: '0.0.0.0',
        reusePort: true,
        idleTimeout: 0,
      });
      logger.info('Server', `🚀 Convey Service is running at http://localhost:${env.PORT}`);
      logger.info('Server', `📚 OpenAPI Documentation available at http://localhost:${env.PORT}/swagger`);
    })
    .catch((err) => {
      logger.error('Bootstrap', 'Fatal error during Convey Service bootstrap', { error: err.message });
      process.exit(1);
    });
}

export { app };
```

- [ ] **Step 5: Run OpenAPI spec & bootstrap readiness tests**

```bash
bun test apps/server/tests/e2e/openapi-spec.test.ts apps/server/tests/bootstrap-readiness.test.ts
```

Expected: PASS on all assertions.

- [ ] **Step 6: Commit Task 5**

```bash
git add apps/server/src/modules/admin/admin.controller.ts \
  apps/server/src/index.ts \
  apps/server/tests/e2e/openapi-spec.test.ts \
  apps/server/tests/bootstrap-readiness.test.ts
git commit -m "feat(server): migrate admin controller and server entrypoint to Hono"
```

---

### Task 6: Migrate `@convey/plugins` to Hono + Zod v4

**Files:**
- Create: `apps/plugins/src/validation.ts`
- Modify: `apps/plugins/src/auth.ts`
- Modify: `apps/plugins/src/modules/preferences/preferences.controller.ts`
- Modify: `apps/plugins/src/modules/inbox/inbox.controller.ts`
- Modify: `apps/plugins/src/index.ts`
- Create: `apps/plugins/tests/http-routes.test.ts`

**Interfaces:**
- Produces `PluginsEnv`, `pluginAuth`, `resolvePluginIdentity` (`apps/plugins/src/auth.ts`)
- Produces `parseJsonBody`, `parseQuery` (`apps/plugins/src/validation.ts`)
- Produces `pluginsApp` (`apps/plugins/src/index.ts`)

- [ ] **Step 1: Write failing plugin HTTP route test**

Create `apps/plugins/tests/http-routes.test.ts`:

```ts
import { beforeAll, describe, expect, it } from 'bun:test';
import { initializePluginTables } from '../src/db';
import { pluginsApp } from '../src/index';

describe('Plugins Hono HTTP Routes', () => {
  beforeAll(async () => {
    await initializePluginTables();
  });

  it('serves GET /health', async () => {
    const res = await pluginsApp.fetch(new Request('http://localhost/health'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; service: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('@convey/plugins');
  });

  it('routes GET /api/v1/plugins/preferences/unsubscribe before /:recipientId and bypasses auth', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe?token=invalid_token'),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { success: boolean; error: string };
    expect(body.success).toBe(false);
  });

  it('rejects missing credentials on protected plugin routes with 401', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/inbox/rec_1?tenantId=ten_1&unreadOnly=false'),
    );
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 2: Run plugin tests to verify the new route test fails**

```bash
bun test apps/plugins/tests/http-routes.test.ts
```

Expected: FAIL because `pluginsApp` is still an Elysia app without `.fetch` (or fails route check).

- [ ] **Step 3: Create `apps/plugins/src/validation.ts` and migrate `apps/plugins/src/auth.ts`**

Create `apps/plugins/src/validation.ts`:

```ts
import type { Context } from 'hono';
import type { z } from 'zod';
import type { PluginsEnv } from './auth';

export async function parseJsonBody<S extends z.ZodType>(
  c: Context<PluginsEnv>,
  schema: S,
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: Response }> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return {
      ok: false,
      response: c.json({ success: false, error: 'Invalid JSON request body' }, 400),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: c.json(
        {
          success: false,
          error: 'Validation error',
          details: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        },
        400,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

export function parseQuery<S extends z.ZodType>(
  c: Context<PluginsEnv>,
  schema: S,
): { ok: true; data: z.infer<S> } | { ok: false; response: Response } {
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success) {
    return {
      ok: false,
      response: c.json(
        {
          success: false,
          error: 'Invalid query parameters',
          details: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        },
        400,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}
```

Overwrite `apps/plugins/src/auth.ts`:

```ts
import { createMiddleware } from 'hono/factory';

export interface PluginIdentity {
  tenantId: string;
  team: string;
  role: string;
  isSandbox: boolean;
}

export type PluginsEnv = {
  Variables: {
    pluginIdentity?: PluginIdentity;
  };
};

export async function resolvePluginIdentity(
  headers: Record<string, string | undefined>,
): Promise<PluginIdentity | Response> {
  const authorization = headers.authorization || (headers['x-api-key'] ? `Bearer ${headers['x-api-key']}` : '');
  if (!authorization) return Response.json({ error: 'API credentials required' }, { status: 401 });
  try {
    const response = await fetch(`${process.env.CONVEY_API_INTERNAL_URL || 'http://localhost:3000'}/v1/auth/session`, {
      headers: {
        authorization,
        'x-convey-environment': headers['x-convey-environment'] || 'production',
        'x-convey-sandbox': headers['x-convey-sandbox'] || 'false',
      },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!response.ok)
      return Response.json({ error: 'Authentication failed' }, { status: response.status === 401 ? 401 : 503 });
    const identity = (await response.json()) as PluginIdentity;
    if (
      !identity.tenantId ||
      !identity.team ||
      !['ORG_ADMIN', 'DEVELOPER', 'AUDITOR', 'SUPPORT_AGENT'].includes(identity.role)
    )
      throw new Error('Invalid identity');
    return identity;
  } catch {
    return Response.json({ error: 'Authentication service unavailable' }, { status: 503 });
  }
}

export const pluginAuth = createMiddleware<PluginsEnv>(async (c, next) => {
  if (c.req.path.endsWith('/preferences/unsubscribe')) {
    await next();
    return;
  }

  const pluginIdentity = await resolvePluginIdentity(c.req.header());
  if (pluginIdentity instanceof Response) return pluginIdentity;
  if (pluginIdentity.isSandbox) {
    return Response.json({ error: 'Plugins do not yet support sandbox data' }, { status: 403 });
  }
  if (!['GET', 'HEAD'].includes(c.req.method) && !['ORG_ADMIN', 'DEVELOPER'].includes(pluginIdentity.role)) {
    return Response.json({ error: 'Read-only credential' }, { status: 403 });
  }

  let parsedBody: unknown;
  if (!['GET', 'HEAD', 'OPTIONS', 'DELETE'].includes(c.req.method)) {
    try {
      parsedBody = await c.req.json();
    } catch {
      parsedBody = undefined;
    }
  }

  for (const input of [parsedBody, c.req.query()]) {
    if (!input || typeof input !== 'object') continue;
    const values = input as Record<string, unknown>;
    if (
      (values.tenantId !== undefined && values.tenantId !== pluginIdentity.tenantId) ||
      (values.team !== undefined && values.team !== pluginIdentity.team)
    ) {
      return Response.json({ error: 'Tenant or team mismatch' }, { status: 403 });
    }
  }

  c.set('pluginIdentity', pluginIdentity);
  await next();
});
```

- [ ] **Step 4: Migrate `preferences.controller.ts` and `inbox.controller.ts`**

Overwrite `apps/plugins/src/modules/preferences/preferences.controller.ts` (static routes BEFORE `/:recipientId`):

```ts
import type { Channel } from '@convey/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { type PluginsEnv, pluginAuth } from '../../auth';
import { parseJsonBody, parseQuery } from '../../validation';
import { PreferencesService } from './preferences.service';

const TopicSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string().optional(),
  isMandatory: z.boolean().default(false),
  defaultChannels: z.array(z.string()).optional(),
});

const TopicsQuerySchema = z.object({
  tenantId: z.string(),
  team: z.string(),
});

const TenantQuerySchema = z.object({
  tenantId: z.string(),
});

const UpsertPreferencesSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  timezone: z.string().optional(),
  quietHoursStart: z.string().optional(),
  quietHoursEnd: z.string().optional(),
  channelPreferences: z.record(z.string(), z.boolean()).optional(),
  topicPreferences: z.record(z.string(), z.boolean()).optional(),
});

const CheckDispatchSchema = z.object({
  tenantId: z.string(),
  recipientId: z.string(),
  channel: z.string(),
  topicKey: z.string().optional(),
});

const UnsubscribeSchema = z.object({
  token: z.string(),
  topicKey: z.string().optional(),
});

export const preferencesController = new Hono<PluginsEnv>({ strict: false })
  .use('*', pluginAuth)
  // Static routes MUST precede /:recipientId
  .post('/topics', async (c) => {
    const parsed = await parseJsonBody(c, TopicSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const topic = await PreferencesService.createOrUpdateTopic({
        tenantId: parsed.data.tenantId,
        team: parsed.data.team,
        key: parsed.data.key,
        name: parsed.data.name,
        description: parsed.data.description,
        isMandatory: parsed.data.isMandatory,
        defaultChannels: parsed.data.defaultChannels as Channel[],
      });

      return c.json({ success: true, topic }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/topics', async (c) => {
    const parsed = parseQuery(c, TopicsQuerySchema);
    if (!parsed.ok) return parsed.response;

    const topics = await PreferencesService.listTopics(parsed.data.tenantId, parsed.data.team);
    return c.json({ success: true, topics });
  })
  .post('/check', async (c) => {
    const parsed = await parseJsonBody(c, CheckDispatchSchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await PreferencesService.checkDispatchAllowed({
      tenantId: parsed.data.tenantId,
      recipientId: parsed.data.recipientId,
      team: (identity as { team: string }).team,
      channel: parsed.data.channel as Channel,
      topicKey: parsed.data.topicKey,
    });

    return c.json({ success: true, ...result });
  })
  .post('/unsubscribe', async (c) => {
    const parsed = await parseJsonBody(c, UnsubscribeSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const result = await PreferencesService.handleUnsubscribe(parsed.data.token, parsed.data.topicKey);
      return c.json(result);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/unsubscribe', async (c) => {
    const parsed = parseQuery(c, UnsubscribeSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const result = await PreferencesService.handleUnsubscribe(parsed.data.token, parsed.data.topicKey);
      return c.json(result);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/:recipientId', async (c) => {
    const parsed = parseQuery(c, TenantQuerySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const pref = await PreferencesService.getPreferences(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      (identity as { team: string }).team,
    );
    if (!pref) {
      return c.json({ success: false, error: 'Recipient preferences not found' }, 404);
    }
    return c.json({ success: true, preferences: pref });
  })
  .put('/:recipientId', async (c) => {
    const parsed = await parseJsonBody(c, UpsertPreferencesSchema);
    if (!parsed.ok) return parsed.response;

    const updated = await PreferencesService.upsertPreferences({
      tenantId: parsed.data.tenantId,
      team: parsed.data.team,
      recipientId: c.req.param('recipientId'),
      email: parsed.data.email,
      phone: parsed.data.phone,
      timezone: parsed.data.timezone,
      quietHoursStart: parsed.data.quietHoursStart,
      quietHoursEnd: parsed.data.quietHoursEnd,
      channelPreferences: parsed.data.channelPreferences as Record<Channel, boolean>,
      topicPreferences: parsed.data.topicPreferences,
    });

    return c.json({ success: true, preferences: updated });
  });
```

Overwrite `apps/plugins/src/modules/inbox/inbox.controller.ts` (using `z.stringbool()` for `unreadOnly` and `cancel()` on SSE):

```ts
import { Hono } from 'hono';
import { z } from 'zod';
import { type PluginsEnv, pluginAuth } from '../../auth';
import { parseJsonBody, parseQuery } from '../../validation';
import { InboxService } from './inbox.service';

const CreateInboxSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  recipientId: z.string(),
  title: z.string(),
  body: z.string(),
  ctaUrl: z.string().optional(),
  iconUrl: z.string().optional(),
  category: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

const FeedQuerySchema = z.object({
  tenantId: z.string(),
  page: z.coerce.number().default(1),
  limit: z.coerce.number().default(20),
  unreadOnly: z.stringbool().default(false),
});

const NotificationIdsSchema = z.object({
  tenantId: z.string(),
  notificationIds: z.array(z.string()),
});

const TenantBodySchema = z.object({
  tenantId: z.string(),
});

const FeedSseQuerySchema = z.object({
  tenantId: z.string(),
});

export const inboxController = new Hono<PluginsEnv>({ strict: false })
  .use('*', pluginAuth)
  .post('/', async (c) => {
    const parsed = await parseJsonBody(c, CreateInboxSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const notification = await InboxService.createNotification(parsed.data);
      return c.json({ success: true, notification }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/:recipientId', async (c) => {
    const parsed = parseQuery(c, FeedQuerySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const feed = await InboxService.getFeed({
      tenantId: parsed.data.tenantId,
      team: (identity as { team: string }).team,
      recipientId: c.req.param('recipientId'),
      page: parsed.data.page,
      limit: parsed.data.limit,
      unreadOnly: parsed.data.unreadOnly,
    });

    return c.json({ success: true, ...feed });
  })
  .patch('/:recipientId/read', async (c) => {
    const parsed = await parseJsonBody(c, NotificationIdsSchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await InboxService.markAsRead(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      parsed.data.notificationIds,
      (identity as { team: string }).team,
    );

    return c.json({ success: true, ...result });
  })
  .patch('/:recipientId/read-all', async (c) => {
    const parsed = await parseJsonBody(c, TenantBodySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await InboxService.markAllAsRead(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      (identity as { team: string }).team,
    );
    return c.json(result);
  })
  .patch('/:recipientId/archive', async (c) => {
    const parsed = await parseJsonBody(c, NotificationIdsSchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await InboxService.archiveNotifications(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      parsed.data.notificationIds,
      (identity as { team: string }).team,
    );

    return c.json({ success: true, ...result });
  })
  .get('/:recipientId/feed', async (c) => {
    const parsed = parseQuery(c, FeedSseQuerySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const initialFeed = await InboxService.getFeed({
      tenantId: parsed.data.tenantId,
      team: (identity as { team: string }).team,
      recipientId: c.req.param('recipientId'),
      limit: 10,
    });

    let interval: ReturnType<typeof setInterval> | undefined;

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();

        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ unreadCount: initialFeed.unreadCount })}\n\n`),
        );

        for (const item of initialFeed.items) {
          controller.enqueue(encoder.encode(`event: notification\ndata: ${JSON.stringify(item)}\n\n`));
        }

        interval = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`event: ping\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`));
          } catch {
            if (interval) clearInterval(interval);
          }
        }, 10000);
      },
      cancel() {
        if (interval) clearInterval(interval);
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  });
```

- [ ] **Step 5: Migrate `apps/plugins/src/index.ts`**

Overwrite `apps/plugins/src/index.ts`:

```ts
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { PluginsEnv } from './auth';
import { initializePluginTables } from './db';
import { inboxController } from './modules/inbox/inbox.controller';
import { preferencesController } from './modules/preferences/preferences.controller';

const port = Number(process.env.PLUGINS_PORT || 3001);

export const pluginsApp = new Hono<PluginsEnv>({ strict: false })
  .use(
    '*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
      allowHeaders: [
        'Content-Type',
        'Authorization',
        'x-api-key',
        'traceparent',
        'x-convey-sandbox',
        'x-convey-environment',
      ],
    }),
  )
  .onError((err, c) => {
    console.error('Unhandled error in Plugins Service:', err);
    return c.json({ success: false, error: err.message || 'Internal server error' }, 500);
  })
  .notFound((c) => c.json({ success: false, error: 'Route not found' }, 404))
  .get('/health', (c) =>
    c.json({
      status: 'ok',
      service: '@convey/plugins',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
  )
  .route('/api/v1/plugins/preferences', preferencesController)
  .route('/api/v1/plugins/inbox', inboxController);

if (process.env.NODE_ENV !== 'test' && import.meta.main) {
  initializePluginTables()
    .then(() => {
      Bun.serve({
        fetch: pluginsApp.fetch,
        port,
        hostname: '0.0.0.0',
        reusePort: true,
        idleTimeout: 0,
      });
      console.log(`🧩 Convey Plugins Service running at http://localhost:${port}`);
    })
    .catch((err) => {
      console.error('Fatal error during Plugins Service startup:', err);
      process.exit(1);
    });
}
```

- [ ] **Step 6: Run all `@convey/plugins` tests**

```bash
bun run test:plugins
```

Expected: PASS across `inbox.test.ts`, `preferences.test.ts`, `plugins-qa-chaos.test.ts`, and `http-routes.test.ts`.

- [ ] **Step 7: Commit Task 6**

```bash
git add apps/plugins/src/validation.ts \
  apps/plugins/src/auth.ts \
  apps/plugins/src/modules/preferences/preferences.controller.ts \
  apps/plugins/src/modules/inbox/inbox.controller.ts \
  apps/plugins/src/index.ts \
  apps/plugins/tests/http-routes.test.ts
git commit -m "feat(plugins): migrate plugins service to Hono and Zod v4"
```

---

### Task 7: Update Remaining Tests, Route Inventory, & Remove Elysia/TypeBox Dependencies

**Files:**
- Modify: `apps/server/tests/admin-api.test.ts`
- Modify: `apps/server/tests/delivery-trace.test.ts`
- Modify: `apps/server/tests/dlq-mutated-replay.test.ts`
- Modify: `apps/server/tests/dlq.test.ts`
- Modify: `apps/server/tests/reporting-analytics.test.ts`
- Modify: `apps/server/tests/reporting-buckets-doctor.test.ts`
- Modify: `apps/server/tests/template-engine.test.ts`
- Modify: `apps/server/tests/hardening/security.test.ts`
- Modify: `packages/sdk/tests/integration.test.ts`
- Modify: `scripts/qualification/acceptance-load.ts`
- Modify: `scripts/qualification/access-inventory.ts`
- Modify: `docs/operations/api-access-matrix.md` (regenerated)
- Modify: `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, `bun.lock`

- [ ] **Step 1: Replace `.handle(` with `.fetch(` across test and qualification files**

In the following files, replace every `app.handle(` / `pluginsApp.handle(` with `app.fetch(` / `pluginsApp.fetch(`:
- `apps/server/tests/admin-api.test.ts`
- `apps/server/tests/delivery-trace.test.ts`
- `apps/server/tests/dlq-mutated-replay.test.ts`
- `apps/server/tests/dlq.test.ts`
- `apps/server/tests/reporting-analytics.test.ts`
- `apps/server/tests/reporting-buckets-doctor.test.ts`
- `apps/server/tests/template-engine.test.ts`

In `packages/sdk/tests/integration.test.ts`, replace lines 31-51 (`elysiaFetch` -> `honoFetch`, `app.handle(req)` -> `app.fetch(req)`, and `"Elysia"` -> `"Hono"` in comment & test description).

In `scripts/qualification/acceptance-load.ts`, replace `app.handle(` with `app.fetch(` and `'in-process app.handle; local PostgreSQL and Redis'` with `'in-process app.fetch; local PostgreSQL and Redis'`.

- [ ] **Step 2: Update `apps/server/tests/hardening/security.test.ts`**

Update `apps/server/tests/hardening/security.test.ts`:
- Import `inspectRoutes` from `'hono/dev'`.
- Line 30: `app.handle(` -> `app.fetch(`.
- Line 296: `const server = Bun.serve({ port: 0, fetch: (request) => app.fetch(request) });`.
- Line 300: `pluginsApp.fetch(`.
- Lines 123-138 (`schemaBodies` and `routes` enumeration):
  ```ts
    const schemaBodies: Record<string, unknown> = {
      '/v1/suppressions/bulk': { items: [] },
      '/v1/suppressions': { identifier: 'mock@example.test', reason: 'MANUAL_BLOCK' },
      '/v1/templates': { slug: 'mock', name: 'Mock' },
      '/v1/templates/:slug/versions': { version: '1.0.0', channels: {} },
      '/v1/templates/:slug/publish': { version: '1.0.0' },
      '/v1/templates/render': { channel: 'email' },
      '/v1/templates/partials': { name: 'mock', content: 'Mock' },
      '/v1/webhook-subscriptions': { url: 'https://example.test/mock', events: [] },
      '/v1/batches': { totalCount: 1 },
    };
    const routes = inspectRoutes(app).filter(
      (route) =>
        !route.isMiddleware &&
        route.path.startsWith('/v1/') &&
        !route.path.startsWith('/v1/webhooks/') &&
        !route.path.startsWith('/v1/t/'),
    );
  ```

- [ ] **Step 3: Update `scripts/qualification/access-inventory.ts` and regenerate `docs/operations/api-access-matrix.md`**

Overwrite `scripts/qualification/access-inventory.ts`:

```ts
import { inspectRoutes } from 'hono/dev';
import { app } from '../../apps/server/src/index';

if (process.env.NODE_ENV !== 'test') throw new Error('Route inventory must run in test mode without workers');
const rows = inspectRoutes(app)
  .filter((route) => !route.isMiddleware && route.path.startsWith('/v1/'))
  .map((route) => {
    const boundary = route.path.startsWith('/v1/admin/')
      ? 'Platform role; writes require admin'
      : route.path.startsWith('/v1/webhooks/')
        ? 'Provider-specific signature or verification token'
        : route.path.startsWith('/v1/t/')
          ? 'Tracking token'
          : 'API credential; tenant/team/environment scope';
    return `| ${route.method} | ${route.path} | ${boundary} |`;
  })
  .sort();
const content = `# Registered API access inventory\n\nGenerated from Hono route registration. Boundary labels are expected policy, not proof of every authorized combination. The strict-auth suite checks every registered API-key route for anonymous rejection; webhook signatures and tracking tokens require their separate tests. Role, cross-team and sandbox cases are exercised by access-policy and hardening/security tests.\n\n| Method | Route | Expected boundary |\n| --- | --- | --- |\n${rows.join('\n')}\n`;
const file = new URL('../../docs/operations/api-access-matrix.md', import.meta.url);
if (process.argv.includes('--check')) {
  if ((await Bun.file(file).text()) !== content)
    throw new Error('Route inventory drift: regenerate qualification:access');
} else await Bun.write(file, content);
console.log(`Inventoried ${rows.length} API routes`);
process.exit(0);
```

Regenerate and check:

```bash
bun run qualification:access && bun run qualification:access:check
```

Expected: Prints `Inventoried <N> API routes` and `--check` exits 0.

- [ ] **Step 4: Remove Elysia & TypeBox packages from manifests and run `bun install`**

Remove `elysia`, `@elysia/cors`, `@elysia/openapi`, `@sinclair/typebox`, and `typebox` from:
- `package.json` (`devDependencies`)
- `apps/server/package.json` (`dependencies`)
- `apps/plugins/package.json` (`dependencies`)

Then run:

```bash
bun install
```

Expected: `bun install` succeeds cleanly with zero `elysia` or `typebox` entries in `bun.lock`.

- [ ] **Step 5: Run full static checks and test suites**

```bash
bun run biome:check && bun run typecheck && bun run qualification:typecheck && bun test && bun run test:plugins && bun run test:sdk
```

Expected: All checks and test suites exit 0.

- [ ] **Step 6: Commit Task 7**

```bash
git add apps/server/tests/admin-api.test.ts \
  apps/server/tests/delivery-trace.test.ts \
  apps/server/tests/dlq-mutated-replay.test.ts \
  apps/server/tests/dlq.test.ts \
  apps/server/tests/reporting-analytics.test.ts \
  apps/server/tests/reporting-buckets-doctor.test.ts \
  apps/server/tests/template-engine.test.ts \
  apps/server/tests/hardening/security.test.ts \
  packages/sdk/tests/integration.test.ts \
  scripts/qualification/acceptance-load.ts \
  scripts/qualification/access-inventory.ts \
  docs/operations/api-access-matrix.md \
  package.json apps/server/package.json apps/plugins/package.json bun.lock
git commit -m "chore(deps): switch tests/scripts to Hono and remove Elysia/TypeBox"
```

---

### Task 8: Update ADRs, Documentation, Skills, Web Console, Website, & SDK Cookbook

**Files:**
- Modify: `ADRs/ADR-001-bun-elysia-stack.md`
- Create: `ADRs/ADR-006-bun-hono-stack.md`
- Modify: `.agents/skills/convey-architecture/SKILL.md`
- Modify: `README.md`, `docker-compose.yml`
- Modify: `docs/architecture.md`, `docs/benchmarks.md`, `docs/novu-assessment.md`, `docs/observability.md`, `docs/scaling.md`, `docs/web-ui-mission-control.md`
- Modify: `examples/README.md`, `examples/02-advanced-routing/02-scheduled-messaging.md`, `wiki/Home.md`
- Modify: `apps/web/src/pages/ArchitecturePage.tsx`
- Modify: `apps/website/content/docs/index.mdx`, `apps/website/content/docs/benchmarks.mdx`, `apps/website/src/app/layout.tsx`, `apps/website/src/components/landing/HeroSection.tsx`, `apps/website/src/components/landing/BenchmarkSection.tsx`, `apps/website/src/components/layout/Footer.tsx`
- Modify: `packages/sdk/docs/COOKBOOK.md`

- [ ] **Step 1: Update `ADRs/ADR-001-bun-elysia-stack.md` and create `ADRs/ADR-006-bun-hono-stack.md`**

In `ADRs/ADR-001-bun-elysia-stack.md`, change line 3 from `- **Status**: Accepted` to `- **Status**: Superseded by [ADR-006](./ADR-006-bun-hono-stack.md)`.

Create `ADRs/ADR-006-bun-hono-stack.md`:

```markdown
# ADR-006: Adoption of Hono v4 and Zod v4 on Bun 1.4 Runtime

- **Status**: Accepted (Supersedes [ADR-001](./ADR-001-bun-elysia-stack.md))
- **Date**: 2026-12-13
- **Authors**: Convey Principal Architecture Team
- **Deciders**: Systems Engineering, Backend Infrastructure

---

## 1. Context & Problem Statement
[ADR-001](./ADR-001-bun-elysia-stack.md) standardized Convey on Bun 1.4 with `elysia@2.0.0-beta.*` and TypeBox. While Elysia delivered strong raw throughput, relying on a pre-release `2.0.0-beta` framework introduced split validation (TypeBox in legacy controllers vs. Zod v4 in core ingestion), duplicate per-request auth lookups caused by `beforeHandle` + handler `verifyApiAuth` patterns, and beta plugin coupling (`@elysia/cors`, `@elysia/openapi`).

---

## 2. Decision Drivers
- **Web Standard Primitives**: Native Web Fetch `Request` / `Response` routing with `Bun.serve` (`reusePort: true`, `idleTimeout: 0`).
- **Single Validation Stack**: Standardize all HTTP route schemas on Zod v4 across `@convey/server` and `@convey/plugins`.
- **Hot-Path Auth Efficiency**: Typed Hono context (`c.set('auth', ...)`) eliminates duplicate per-request PostgreSQL key lookups.
- **Stable Ecosystem**: Replace beta framework dependencies with stable Hono v4 (`^4.13.26`).

---

## 3. Decision Outcome
We standardize Convey's HTTP layer on **Hono v4** (`hono`) with **Zod v4** and native **`Bun.serve`**:
- All 9 server controllers and 2 plugin controllers are standalone `new Hono<Env>({ strict: false })` sub-apps mounted via `app.route(...)`.
- Auth (`requireAuth`, `pluginAuth`), tracing, and Prometheus HTTP metrics (`c.req.matchedRoutes`) execute as typed Hono middleware.
- OpenAPI 3.1 JSON (`/swagger/json`) is assembled from `inspectRoutes(app)` plus `src/openapi/*.docs.ts`, served alongside Scalar UI at `/swagger`.
```

- [ ] **Step 2: Update `.agents/skills/convey-architecture/SKILL.md`, `README.md`, `docker-compose.yml`, docs, examples, and wiki**

Update Elysia references to Hono in:
- `.agents/skills/convey-architecture/SKILL.md` (lines 3 & 63: `Elysia` -> `Hono`)
- `README.md`
- `docker-compose.yml` (`# 4. Convey Server (Hono HTTP Gateway & Autonomous Worker Engine)`)
- `docs/architecture.md`, `docs/benchmarks.md`, `docs/novu-assessment.md`, `docs/observability.md`, `docs/scaling.md`, `docs/web-ui-mission-control.md`
- `examples/README.md`, `examples/02-advanced-routing/02-scheduled-messaging.md`
- `wiki/Home.md`

- [ ] **Step 3: Update `apps/web`, `apps/website`, and `packages/sdk/docs/COOKBOOK.md`**

Update Elysia references to Hono in:
- `apps/web/src/pages/ArchitecturePage.tsx` (`Bun + Hono Edge API:`)
- `apps/website/content/docs/index.mdx` (`Bun, Hono, PostgreSQL 18, and BullMQ`)
- `apps/website/content/docs/benchmarks.mdx` (`app.handle` -> `app.fetch`)
- `apps/website/src/app/layout.tsx` (`'elysia'` -> `'hono'`)
- `apps/website/src/components/landing/HeroSection.tsx` (`Bun, Hono & Go gateway`)
- `apps/website/src/components/landing/BenchmarkSection.tsx` (`app.handle` -> `app.fetch`)
- `apps/website/src/components/layout/Footer.tsx` (`Elysia.js` -> `Hono`)

Rewrite Section 2 of `packages/sdk/docs/COOKBOOK.md` (lines 9 and 125-185) to use Hono + Zod:

```markdown
2. [Hono & Bun Microservices](#2-hono--bun-microservices)
```

````markdown
## 2. Hono & Bun Microservices

### High-Throughput Service Controller

```typescript
import { Hono } from 'hono';
import { z } from 'zod';
import { Convey } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: process.env.CONVEY_API_URL || 'http://localhost:3000',
});

const SendSmsOtpSchema = z.object({
  phone: z.string(),
  otp: z.string(),
});

export const notificationService = new Hono()
  .basePath('/api/v1')
  .post('/send-sms-otp', async (c) => {
    const parsed = SendSmsOtpSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: 'Invalid payload', details: parsed.error.issues }, 400);
    }

    const result = await convey.messages.send({
      channel: 'SMS',
      recipient: parsed.data.phone,
      priority: 'CRITICAL',
      content: {
        body: `Your one-time authentication code is: ${parsed.data.otp}`,
      },
      category: 'SECURITY',
    });

    return c.json(
      {
        success: true,
        messageId: result.publicId,
        state: result.status,
      },
      202,
    );
  })
  .post('/webhooks/convey', async (c) => {
    const signature = c.req.header('x-convey-signature') || '';
    const rawPayload = await c.req.text();

    try {
      const event = await Convey.webhooks.constructEvent(
        rawPayload,
        signature,
        process.env.CONVEY_WEBHOOK_SECRET!,
      );
      return c.json({ ok: true, eventId: event.id });
    } catch (err) {
      return c.json({ error: (err as Error).message }, 403);
    }
  });
```
````

- [ ] **Step 4: Run final verification matrix & dependency audit**

```bash
git grep -in "elysia\|typebox" -- ':!bun.lock' ':!ADRs/ADR-001-bun-elysia-stack.md' ':!ADRs/ADR-006-bun-hono-stack.md' ':!docs/superpowers/**' ':!packages/sdk/README.md' ':!packages/sdk/src/webhooks-handler.ts' ':!packages/sdk/examples/03-webhook-verification-servers.ts'
```
Expected: zero matches.

```bash
bun run biome:check && bun run typecheck && bun run qualification:typecheck && bun run qualification:access:check && bun test && bun run test:plugins && bun run test:sdk && bun run test:web
```
Expected: all checks and suites exit 0.

- [ ] **Step 5: Commit Task 8**

```bash
git add ADRs/ADR-001-bun-elysia-stack.md ADRs/ADR-006-bun-hono-stack.md \
  .agents/skills/convey-architecture/SKILL.md README.md docker-compose.yml \
  docs/architecture.md docs/benchmarks.md docs/novu-assessment.md docs/observability.md \
  docs/scaling.md docs/web-ui-mission-control.md examples/README.md \
  examples/02-advanced-routing/02-scheduled-messaging.md wiki/Home.md \
  apps/web/src/pages/ArchitecturePage.tsx apps/website/content/docs/index.mdx \
  apps/website/content/docs/benchmarks.mdx apps/website/src/app/layout.tsx \
  apps/website/src/components/landing/HeroSection.tsx \
  apps/website/src/components/landing/BenchmarkSection.tsx \
  apps/website/src/components/layout/Footer.tsx packages/sdk/docs/COOKBOOK.md
git commit -m "docs: update ADRs, architecture docs, website, and cookbook for Hono"
```
