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
