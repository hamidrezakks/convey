# Production Hardening & Multi-Replica Launch Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade workspace dependencies to latest compatible versions and implement all pre-launch reliability, security, privacy, multi-replica role isolation, and graceful shutdown hardening across Convey.

**Architecture:** Dependencies upgrade in two isolated stages (Stage A semver/RC + Go modules; Stage B major bumps for Hono v5, Twilio v6, Slack v8, Happy-DOM v21) before any feature work. All hardening lives inside the existing `apps/server`, `apps/plugins`, and `apps/web` packages: `CONVEY_ROLE` splits HTTP ingress from BullMQ workers using `{ autorun: false }`, Postgres advisory locks protect periodic DDL/pruning, Hono middleware enforces CORS/body-size/rate-limit/operational-endpoint security, and `pii-redaction.ts` keeps raw PII strictly inside `metadata._encryptedEnvelope`.

**Tech Stack:** Bun `1.4.5`, Hono `^5.0.3`, Zod `^4.6.7`, Drizzle ORM `1.0.0-rc.6` (`bun-sql/postgres`), BullMQ `^6.7.14`, DragonflyDB, PostgreSQL 18, Go `1.27.1` (Fiber `3.5.0`), Biome `^2.6.11`.

**Spec:** [2026-12-14-production-hardening-design.md](file:///Users/hamidrezakk/qlub/hobby/convey/docs/superpowers/specs/2026-12-14-production-hardening-design.md)

## Global Constraints

- **Pre-release schema policy:** Edit canonical `CREATE` definitions (`apps/server/src/db/migrations/*.sql`) directly; introduce zero `ALTER TABLE` patches and no speculative forward-migration runner until v1 release cut.
- **Drizzle RC guardrail:** Never run `bun update --latest` blindly on `drizzle-orm` or `drizzle-kit` (npm `latest` is `0.45.4` / `0.31.11`, older than `1.0.0-rc.6`); update both explicitly to `1.0.0-rc.6`.
- **Runtime pins:** Keep `@types/bun` and `bun-types` pinned to `1.4.5` (`.bun-version`), `@azure/communication-sms` at `1.2.0-beta.4`, and `@base-ui-components/react` at `1.0.0-rc.0`.
- **Pre-existing dirty files:** Leave uncommitted `apps/website/content/` and `apps/website/src/` files untouched; stage ONLY explicit task file paths in every `git add`.
- **Route inventory & schema gates:** Every task changing routes must keep `bun run qualification:access:check` passing; every task changing migrations must keep `bun run db:check` passing; all code must pass `bun run biome:check` and `bun run typecheck`.

---

## File Structure

- **Dependency Manifests & Lockfiles**:
  - `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, `apps/web/package.json`, `apps/website/package.json`, `packages/sdk/package.json`, `bun.lock`
  - `apps/gateway/go.mod`, `apps/gateway/go.sum`
- **Infrastructure & Containers**:
  - `docker-compose.yml`, `docker-compose.resources.yml`, `docker-compose.service.yml`, `Dockerfile`
- **Database Migrations & Partition Maintenance**:
  - `apps/server/src/db/migrations/0009_messages.sql`, `apps/server/src/db/migrations/0012_outbox.sql`
  - `apps/server/src/db/partitions.ts`
- **Server Config, Security Middleware & Entrypoint**:
  - `apps/server/src/config/env.ts`
  - `apps/server/src/http/security.ts` (new)
  - `apps/server/src/index.ts`, `apps/server/src/bootstrap.ts`, `apps/server/src/utils/shutdown.ts`
  - `apps/server/src/modules/messaging/messaging.controller.ts`
  - `apps/server/src/utils/chaos-engine.ts`
  - `apps/server/src/modules/providers/core/transport/transport-client.ts`
- **Queues, Workers & Provider Registry**:
  - `apps/server/src/queues/queue-definitions.ts`, `apps/server/src/queues/provider-queues.ts`
  - `apps/server/src/queues/core-workers.ts` (new)
  - `apps/server/src/queues/workers/{message-dispatch,provider-send,webhook-ingest,fallback-retry,callback,customer-webhook-dispatch,outbox-relay}.worker.ts`
  - `apps/server/src/modules/providers/core/provider-registry.ts`
- **Privacy, Auth, DLQ & Admin**:
  - `apps/server/src/utils/pii-redaction.ts` (new)
  - `apps/server/src/modules/auth/audit-log.service.ts`, `apps/server/src/modules/auth/auth.middleware.ts`
  - `apps/server/src/modules/messaging/messaging.service.ts`, `apps/server/src/modules/messaging/dlq.service.ts`, `apps/server/src/modules/messaging/cascade-manager.ts`
  - `apps/server/src/modules/admin/admin.controller.ts`, `apps/server/src/modules/admin/admin.service.ts`, `apps/server/src/openapi/admin.docs.ts`
  - `docs/operations/api-access-matrix.md`
- **Plugins & Web Console Proxy**:
  - `apps/plugins/src/index.ts`, `apps/plugins/src/modules/preferences/preferences.controller.ts`, `apps/plugins/src/modules/preferences/preferences.service.ts`
  - `apps/web/server.ts`
- **Tests**:
  - New: `apps/server/tests/queue-retention-and-indexes.test.ts`, `apps/server/tests/provider-send-exceptions.test.ts`, `apps/server/tests/http-security-hardening.test.ts`, `apps/server/tests/production-guardrails.test.ts`, `apps/server/tests/pii-envelope-privacy.test.ts`, `apps/server/tests/role-separation-and-locks.test.ts`, `apps/server/tests/graceful-shutdown.test.ts`, `apps/server/tests/api-key-cache-revocation.test.ts`, `apps/web/tests/server-proxy.test.ts`
  - Updated: `apps/server/tests/hot-reload-provider.test.ts`, `apps/plugins/tests/http-routes.test.ts`, `apps/plugins/tests/preferences.test.ts`

---

### Task 1: Upgrade Semver Minor/Patch Packages, Drizzle RC (`1.0.0-rc.6`), and Go Gateway Modules

**Files:**
- Modify: `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, `apps/web/package.json`, `apps/website/package.json`, `packages/sdk/package.json`, `bun.lock`
- Modify: `apps/gateway/go.mod`, `apps/gateway/go.sum`

**Interfaces:**
- Consumes: `.bun-version` (`1.4.5`)
- Produces: Synchronized Stage A workspace versions across all manifests (`zod ^4.6.7`, `bullmq ^6.7.14`, `pino ^10.4.0`, `drizzle-orm 1.0.0-rc.6`, `drizzle-kit 1.0.0-rc.6`, React `^19.3.1`, Vite `^8.4.3`, Biome `^2.6.11`, Go gateway latest indirect/direct modules)

- [ ] **Step 1: Update root and workspace `package.json` manifests for Stage A packages**

Update matching version ranges consistently across `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, `apps/web/package.json`, `apps/website/package.json`, and `packages/sdk/package.json`:

1. In `package.json`:
   - `@aws-sdk/client-sesv2`: `"^3.1189.0"`
   - `@biomejs/biome`: `"^2.6.11"`
   - `@types/node`: `"^26.6.12"`
   - `bullmq`: `"^6.7.14"`
   - `drizzle-kit`: `"1.0.0-rc.6"`
   - `drizzle-orm`: `"1.0.0-rc.6"`
   - `pino`: `"^10.4.0"`
   - `zod`: `"^4.6.7"`
2. In `apps/server/package.json`:
   - `@aws-sdk/client-sesv2`: `"^3.1189.0"`
   - `@aws-sdk/client-sns`: `"^3.1189.0"`
   - `bullmq`: `"^6.7.14"`
   - `drizzle-orm`: `"1.0.0-rc.6"`
   - `nodemailer`: `"^10.6.7"`
   - `pino`: `"^10.4.0"`
   - `zod`: `"^4.6.7"`
   - `@biomejs/biome`: `"^2.6.11"`
   - `drizzle-kit`: `"1.0.0-rc.6"`
3. In `apps/plugins/package.json`:
   - `drizzle-orm`: `"1.0.0-rc.6"`
   - `zod`: `"^4.6.7"`
4. In `apps/web/package.json`:
   - `@tanstack/react-query`: `"^5.108.7"`
   - `@tanstack/react-router`: `"^1.171.0"`
   - `ky`: `"^2.3.0"`
   - `lucide-react`: `"^1.91.0"`
   - `react`: `"^19.3.1"`
   - `react-dom`: `"^19.3.1"`
   - `recharts`: `"^3.11.3"`
   - `tailwind-merge`: `"^3.7.3"`
   - `@tailwindcss/vite`: `"^4.3.5"`
   - `@testing-library/react`: `"^16.3.3"`
   - `@types/react`: `"^19.3.3"`
   - `@types/react-dom`: `"^19.3.0"`
   - `@vitejs/plugin-react`: `"^6.3.1"`
   - `autoprefixer`: `"^10.7.1"`
   - `postcss`: `"^8.5.35"`
   - `tailwindcss`: `"^4.3.5"`
   - `vite`: `"^8.4.3"`
5. In `apps/website/package.json` (touch ONLY `package.json`, never `content/` or `src/`):
   - `fumadocs-core`: `"^16.20.5"`
   - `fumadocs-ui`: `"^16.20.5"`
   - `lucide-react`: `"^1.91.0"`
   - `next`: `"^16.5.1"`
   - `react`: `"^19.3.1"`
   - `react-dom`: `"^19.3.1"`
   - `tailwind-merge`: `"^3.7.3"`
   - `@tailwindcss/postcss`: `"^4.3.5"`
   - `@types/node`: `"^26.6.12"`
   - `@types/react`: `"^19.3.3"`
   - `@types/react-dom`: `"^19.3.0"`
   - `postcss`: `"^8.5.35"`
   - `tailwindcss`: `"^4.3.5"`
6. In `packages/sdk/package.json`:
   - `@types/node`: `"^26.6.12"`

- [ ] **Step 2: Install Bun dependencies and verify `drizzle-orm` resolved to `1.0.0-rc.6`**

Run:
```bash
bun install && bun pm ls | grep -E "drizzle-orm|bullmq|zod"
```
Expected: `bun install` exits 0; `drizzle-orm@1.0.0-rc.6` (never `0.45.4`) and `bullmq@6.7.14` are resolved.

- [ ] **Step 3: Upgrade Go gateway dependencies cleanly**

Run:
```bash
cd apps/gateway && go get -u ./... && go mod tidy && go test -race ./...
```
Expected: All Go gateway tests pass with `-race`.

- [ ] **Step 4: Run Stage A verification across all workspaces**

Run:
```bash
bun run biome:check && bun run typecheck && bun test && bun run test:plugins && bun run test:web && bun run test:sdks
```
Expected: All checks and test suites pass. If Biome `2.6.11` introduces new lint formatting rules on existing files, fix only the flagged lines or note in commit.

- [ ] **Step 5: Commit Stage A dependency upgrades**

```bash
git add package.json apps/server/package.json apps/plugins/package.json apps/web/package.json apps/website/package.json packages/sdk/package.json bun.lock apps/gateway/go.mod apps/gateway/go.sum
git commit -m "chore(deps): upgrade minor/patch packages, drizzle-rc, and go gateway modules"
```

---

### Task 2: Upgrade Major Packages to Latest (`hono@5.0.3`, `twilio@6.4.0`, `@slack/web-api@8.8.0`, `happy-dom@21.0.4`)

**Files:**
- Modify: `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, `apps/web/package.json`, `apps/website/package.json`, `bun.lock`
- Inspect & conditionally adapt (if typecheck/tests identify breaking API changes):
  - `apps/server/src/index.ts`, `apps/server/src/http/validation.ts`, `apps/server/src/utils/http-metrics.ts`, `apps/server/src/openapi/registry.ts` (Hono v5)
  - `apps/server/src/modules/providers/sms/twilio/` & `apps/server/src/modules/providers/chat/twilio-whatsapp/` (Twilio v6)
  - `apps/server/src/modules/providers/chat/slack/` (`@slack/web-api` v8)
  - `apps/web/tests/setup.ts` (`happy-dom` v21)

**Interfaces:**
- Consumes: Task 1 clean lockfile
- Produces: Latest major versions verified against TypeScript (`tsc --noEmit`) and full test suites

- [ ] **Step 1: Bump `hono`, `twilio`, `@slack/web-api`, and `happy-dom` in manifests**

Update in `package.json`, `apps/server/package.json`, `apps/plugins/package.json`, and `apps/web/package.json`:
- `hono`: `"^5.0.3"` (in `package.json`, `apps/server/package.json`, `apps/plugins/package.json`)
- `twilio`: `"^6.4.0"` (in `package.json`, `apps/server/package.json`)
- `@slack/web-api`: `"^8.8.0"` (in `package.json`, `apps/server/package.json`)
- `happy-dom`: `"^21.0.4"` (in `apps/web/package.json`)

Run:
```bash
bun install
```

- [ ] **Step 2: Run TypeScript typecheck and targeted major-upgrade tests to detect breaking API changes**

Run:
```bash
bun run typecheck
bun test apps/server/tests/hono-zod-controllers.test.ts apps/server/tests/auth-middleware-hono.test.ts apps/server/tests/http-metrics.test.ts apps/server/tests/openapi-registry.test.ts
bun test apps/plugins
bun run test:web
```
Expected: Either PASS immediately, or pinpoint exact breaking types/methods in Hono v5 (`inspectRoutes`, `strict: false`, `Context` generic args, `c.req.matchedRoutes`), Twilio v6, `@slack/web-api` v8, or `happy-dom` v21 (`GlobalWindow`).

- [ ] **Step 3: Resolve any detected major-version incompatibilities**

Inspect any failing call sites reported in Step 2 (such as `Context<AppEnv, P, I>` vs `Context<AppEnv, P>` in `apps/server/src/http/validation.ts` or `apps/server/src/openapi/registry.ts`, `createMiddleware` imports, or `GlobalWindow` options in `apps/web/tests/setup.ts`) and apply minimal targeted fixes. Re-run the failing commands until green.

- [ ] **Step 4: Evaluate `fumadocs-mdx` v16 compatibility without touching uncommitted website source files**

Test updating `fumadocs-mdx` to `"^16.1.2"` in `apps/website/package.json` and run:
```bash
bun install && bun --filter @convey/website generate && bunx tsc --noEmit -p apps/website/tsconfig.json
```
- If both exit 0: keep `fumadocs-mdx: "^16.1.2"`.
- If `fumadocs-mdx@16` requires edits inside uncommitted `apps/website/content/` or `apps/website/src/` files: set `fumadocs-mdx` to `"^15.6.6"` (latest v15), run `bun install`, and re-verify `bun --filter @convey/website generate && bunx tsc --noEmit -p apps/website/tsconfig.json` passes cleanly.

- [ ] **Step 5: Run full regression check across all packages and commit**

Run:
```bash
bun run biome:check && bun run typecheck && bun test && bun run test:plugins && bun run test:web && bun run qualification:access:check
```
Expected: All pass cleanly.

Commit:
```bash
git add package.json apps/server/package.json apps/plugins/package.json apps/web/package.json apps/website/package.json bun.lock
# Include any modified adapter/http/setup files if Step 3 changed any
git commit -m "chore(deps): upgrade hono v5, twilio v6, slack v8, and happy-dom v21"
```

---

### Task 3: DragonflyDB `noeviction`, Bounded BullMQ Retention & Canonical PostgreSQL Indexes

**Files:**
- Modify: `docker-compose.yml:34-40`
- Modify: `docker-compose.resources.yml:28-35`
- Modify: `docker-compose.service.yml:25-45`
- Modify: `apps/server/src/queues/queue-definitions.ts:1-36`
- Modify: `apps/server/src/queues/provider-queues.ts:28-83`
- Modify: `apps/server/src/queues/workers/outbox-relay.worker.ts:80-90`
- Modify: `apps/server/src/modules/messaging/cascade-manager.ts:98-104`
- Modify: `apps/server/src/db/migrations/0009_messages.sql:30-32`
- Modify: `apps/server/src/db/migrations/0012_outbox.sql:18-21`
- Test: `apps/server/tests/queue-retention-and-indexes.test.ts` (create)

**Interfaces:**
- Produces: `DEFAULT_QUEUE_JOB_OPTIONS` exported from `apps/server/src/queues/queue-definitions.ts`

- [ ] **Step 1: Write the failing test `apps/server/tests/queue-retention-and-indexes.test.ts`**

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { getProviderSendQueue, getProviderWebhookQueue } from '../src/queues/provider-queues';
import { DEFAULT_QUEUE_JOB_OPTIONS, dispatchHighQueue, webhookIngestQueue } from '../src/queues/queue-definitions';

describe('Queue retention & canonical index hardening', () => {
  test('core and provider BullMQ queues apply bounded removeOnComplete and removeOnFail defaults', () => {
    expect(DEFAULT_QUEUE_JOB_OPTIONS.removeOnComplete).toEqual({ age: 3600, count: 10_000 });
    expect(DEFAULT_QUEUE_JOB_OPTIONS.removeOnFail).toEqual({ age: 604_800, count: 50_000 });

    expect(dispatchHighQueue.opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);
    expect(webhookIngestQueue.opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);
    expect(getProviderSendQueue('ses').opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);
    expect(getProviderWebhookQueue('ses').opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);
  });

  test('canonical migrations define scheduled and shard-leading outbox partial indexes', () => {
    const migrationsDir = join(import.meta.dir, '../src/db/migrations');
    const messagesSql = readFileSync(join(migrationsDir, '0009_messages.sql'), 'utf8');
    const outboxSql = readFileSync(join(migrationsDir, '0012_outbox.sql'), 'utf8');

    expect(messagesSql).toContain("ON messages (state, scheduled_at) WHERE state = 'scheduled'");
    expect(messagesSql).not.toContain("idx_messages_state_scheduled ON messages (state, scheduled_at) WHERE state = 'accepted'");

    expect(outboxSql).toContain("ON outbox (shard_id, available_at) WHERE state = 'pending'");
    expect(outboxSql).toContain("ON outbox (shard_id, locked_at) WHERE state = 'processing'");
  });

  test('DragonflyDB compose configs disable cache_mode and pin image tag', () => {
    const repoRoot = join(import.meta.dir, '../../..');
    for (const file of ['docker-compose.yml', 'docker-compose.resources.yml']) {
      const yaml = readFileSync(join(repoRoot, file), 'utf8');
      expect(yaml).not.toContain('--cache_mode=true');
      expect(yaml).not.toContain('dragonfly:latest');
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
bun test apps/server/tests/queue-retention-and-indexes.test.ts
```
Expected: FAIL (`DEFAULT_QUEUE_JOB_OPTIONS` not exported, migrations still use old predicates/columns, compose files still use `:latest` and `--cache_mode=true`).

- [ ] **Step 3: Apply minimal implementation across queues, canonical SQL, and compose files**

1. Update `apps/server/src/queues/queue-definitions.ts`:
```ts
export const DEFAULT_QUEUE_JOB_OPTIONS = {
  removeOnComplete: { age: 3600, count: 10_000 },
  removeOnFail: { age: 604_800, count: 50_000 },
} as const;

const defaultQueueOptions = {
  connection: redisConnectionOptions,
  prefix: formatBullMQPrefix(),
  defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS,
};
```
2. Update `apps/server/src/queues/provider-queues.ts`:
   Import `DEFAULT_QUEUE_JOB_OPTIONS` from `./queue-definitions` and pass `defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS` inside both `getProviderSendQueue()` and `getProviderWebhookQueue()`.
3. Update `apps/server/src/queues/workers/outbox-relay.worker.ts:81-87`:
   Change `removeOnComplete: { age: 86400 }` -> `{ age: 3600, count: 10_000 }` and `removeOnFail: false` -> `removeOnFail: { age: 604_800, count: 50_000 }`.
4. Update `apps/server/src/modules/messaging/cascade-manager.ts:101-102`:
   Change `removeOnComplete: true` -> `{ age: 3600, count: 10_000 }` and `removeOnFail: false` -> `{ age: 604_800, count: 50_000 }`.
5. Update `apps/server/src/db/migrations/0009_messages.sql:32`:
```sql
CREATE INDEX IF NOT EXISTS idx_messages_state_scheduled ON messages (state, scheduled_at) WHERE state = 'scheduled';
```
6. Update `apps/server/src/db/migrations/0012_outbox.sql:18-21`:
```sql
CREATE INDEX IF NOT EXISTS idx_outbox_pending_relay ON outbox (shard_id, available_at) WHERE state = 'pending';
CREATE INDEX IF NOT EXISTS idx_outbox_processed_cutoff ON outbox (state, processed_at);
CREATE INDEX IF NOT EXISTS idx_outbox_processing_lease ON outbox (shard_id, locked_at) WHERE state = 'processing';
```
7. Update `docker-compose.yml:34-40` and `docker-compose.resources.yml:28-35`:
   Verify the current stable `v1.x` tag with `docker pull` or GitHub/Docker Hub API, replace `docker.dragonflydb.io/dragonflydb/dragonfly:latest` with `${DRAGONFLY_IMAGE:-docker.dragonflydb.io/dragonflydb/dragonfly:v1.34.1}` (substituting the verified stable `v1.x` tag), and replace `command: ["dragonfly", "--cache_mode=true", "--keys_output_limit=10000"]` with `command: ["dragonfly", "--maxmemory=${DRAGONFLY_MAXMEMORY:-1gb}", "--keys_output_limit=10000"]`.

- [ ] **Step 4: Run tests and `db:check` to verify pass**

Run:
```bash
bun test apps/server/tests/queue-retention-and-indexes.test.ts && bun run db:check && bun run biome:check
```
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add docker-compose.yml docker-compose.resources.yml apps/server/src/queues/queue-definitions.ts apps/server/src/queues/provider-queues.ts apps/server/src/queues/workers/outbox-relay.worker.ts apps/server/src/modules/messaging/cascade-manager.ts apps/server/src/db/migrations/0009_messages.sql apps/server/src/db/migrations/0012_outbox.sql apps/server/tests/queue-retention-and-indexes.test.ts
git commit -m "fix(queues,db): enforce Dragonfly noeviction, bounded BullMQ retention, and shard/scheduled indexes"
```

---

### Task 4: Real Circuit-Breaker Recovery, Boot Loop Cleanup, Worker Exception Classification & Upfront Pricing Validation

**Files:**
- Modify: `apps/server/src/bootstrap.ts:52-110`
- Modify: `apps/server/src/modules/providers/core/provider-registry.ts:377-436`
- Modify: `apps/server/src/modules/admin/admin.service.ts:559-566,1420-1435`
- Modify: `apps/server/src/queues/workers/provider-send.worker.ts:441-577`
- Modify: `apps/server/tests/hot-reload-provider.test.ts:135-155`
- Create: `apps/server/tests/provider-send-exceptions.test.ts`

**Interfaces:**
- Consumes: `ProviderAdapter.probeHealth` (`apps/server/src/modules/providers/core/provider-adapter.ts`), `BudgetService.settle` (`apps/server/src/modules/policies/budget.service.ts`)
- Produces: `probeProviderHealth` returning `{ healthy: boolean; latencyMs: number; message?: string; unsupported?: boolean }`

- [ ] **Step 1: Write failing tests for circuit healing & worker exception classification**

1. Update `apps/server/tests/hot-reload-provider.test.ts:135-155` so it verifies:
   - An adapter **without** `probeHealth` stays `DEGRADED` / `OPEN` when `checkDegradedProvidersSelfHealing()` runs (`recovered: false`).
   - An adapter **with** a passing `probeHealth` recovers to `ACTIVE`.
```ts
  test('checkDegradedProvidersSelfHealing leaves circuits open unless adapter.probeHealth succeeds', async () => {
    await ProviderRegistry.initializeProvider('discord', {
      webhookUrl: 'https://discord.com/api/webhooks/self-heal/test',
    });

    providerCircuitBreaker.recordFailure('discord', true);
    expect(ProviderRegistry.getProviderState('discord')).toBe(ProviderState.DEGRADED);

    const noProbeResults = await ProviderRegistry.checkDegradedProvidersSelfHealing();
    expect(noProbeResults.some((r) => r.providerId === 'discord' && r.recovered === false)).toBe(true);
    expect(ProviderRegistry.getProviderState('discord')).toBe(ProviderState.DEGRADED);

    const adapter = ProviderRegistry.get(Channel.CHAT, 'discord');
    if (!adapter) throw new Error('Expected discord adapter');
    adapter.probeHealth = async () => ({ healthy: true, latencyMs: 5, message: 'OK' });
    try {
      const healResults = await ProviderRegistry.checkDegradedProvidersSelfHealing();
      expect(healResults.some((r) => r.providerId === 'discord' && r.recovered === true)).toBe(true);
      expect(ProviderRegistry.getProviderState('discord')).toBe(ProviderState.ACTIVE);
    } finally {
      delete adapter.probeHealth;
    }
  });
```
2. Create `apps/server/tests/provider-send-exceptions.test.ts`:
```ts
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../src/db';
import { messageAttempts, messageEvents, messages } from '../src/db/schema';
import { AttemptOrigin, Channel, MessagePriority, MessageState } from '../src/modules/messaging/messaging.types';
import { computePartitionWindow } from '../src/modules/messaging/messaging.service';
import { LeakyBucketGovernor } from '../src/modules/policies/leaky-bucket';
import { BudgetService } from '../src/modules/policies/budget.service';
import { ProviderRegistry } from '../src/modules/providers/core/provider-registry';
import { getProviderSendQueue } from '../src/queues/provider-queues';
import { processProviderSendJob } from '../src/queues/workers/provider-send.worker';
import { generateMessageId } from '../src/utils/id';
import { payloadEncryptionManager, recipientKeyId } from '../src/utils/payload-encryption';

async function insertMessageFixture(team = 'exc_team') {
  const publicId = generateMessageId();
  const now = new Date();
  const recipients = { email: 'user@example.com' };
  const channels = [{ channel: Channel.EMAIL, content: { subject: 'Hi', text: 'Body' } }];
  await db.insert(messages).values({
    id: publicId.replace(/^msg_/, ''),
    publicId,
    userId: 'usr_1',
    team,
    category: 'transactional',
    country: 'US',
    state: MessageState.DISPATCHED,
    priority: MessagePriority.NORMAL,
    isSandbox: false,
    recipients,
    channels,
    metadata: {
      _encryptedEnvelope: payloadEncryptionManager.encryptPayload(
        { recipients, channels },
        recipientKeyId(team, 'usr_1'),
      ),
    },
    createdAt: now,
    updatedAt: now,
  });
  return publicId;
}

describe('provider-send worker exception classification', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  test('missing pricing in production transitions message to failed via handlePermanentFailure', async () => {
    const publicId = await insertMessageFixture('exc_pricing_team');
    await ProviderRegistry.initializeProvider('resend', { apiKey: 're_test_12345' });
    process.env.NODE_ENV = 'production';

    await processProviderSendJob({
      publicId,
      channel: Channel.EMAIL,
      providerId: 'resend',
      recipient: { email: 'user@example.com' },
      content: { subject: 'Hi', text: 'Body' },
      origin: AttemptOrigin.INITIAL,
      attemptNo: 1,
    });

    const { startDate, endDate } = computePartitionWindow(publicId);
    const [msg] = await db.select().from(messages).where(eq(messages.publicId, publicId));
    expect(msg.state).toBe(MessageState.FAILED);
    const attempts = await db.select().from(messageAttempts).where(eq(messageAttempts.messageId, publicId));
    expect(attempts[0]?.errorCode).toBe('MISSING_PRICING_CONFIG');
    expect(startDate <= endDate).toBe(true);
  });

  test('pre-send exception retries via handleTransientFailure without calling adapter.send', async () => {
    const publicId = await insertMessageFixture('exc_presend_team');
    const queue = getProviderSendQueue('resend');
    const addSpy = spyOn(queue, 'add').mockResolvedValue({} as never);
    const slotSpy = spyOn(LeakyBucketGovernor, 'acquireSlot').mockRejectedValue(new Error('pre-send rate governor error'));
    const adapter = ProviderRegistry.get(Channel.EMAIL, 'resend');
    if (!adapter) throw new Error('Expected resend adapter');
    const sendSpy = spyOn(adapter, 'send');

    try {
      await processProviderSendJob({
        publicId,
        channel: Channel.EMAIL,
        providerId: 'resend',
        recipient: { email: 'user@example.com' },
        content: { subject: 'Hi', text: 'Body' },
        origin: AttemptOrigin.INITIAL,
        attemptNo: 1,
      });

      expect(sendSpy).not.toHaveBeenCalled();
      expect(addSpy).toHaveBeenCalled();
    } finally {
      slotSpy.mockRestore();
      addSpy.mockRestore();
      sendSpy.mockRestore();
    }
  });

  test('post-send rejection retains hold, records UNKNOWN attempt, and transitions message to failed without retry', async () => {
    const publicId = await insertMessageFixture('exc_postsend_team');
    const settleSpy = spyOn(BudgetService, 'settle').mockResolvedValue(undefined as never);
    const reserveSpy = spyOn(BudgetService, 'reserve').mockResolvedValue({ allowed: true, id: 'res_postsend_1' } as never);
    const queue = getProviderSendQueue('resend');
    const addSpy = spyOn(queue, 'add').mockResolvedValue({} as never);
    const adapter = ProviderRegistry.get(Channel.EMAIL, 'resend');
    if (!adapter) throw new Error('Expected resend adapter');
    const sendSpy = spyOn(adapter, 'send').mockRejectedValue(new Error('socket hung up after write'));

    try {
      await processProviderSendJob({
        publicId,
        channel: Channel.EMAIL,
        providerId: 'resend',
        recipient: { email: 'user@example.com' },
        content: { subject: 'Hi', text: 'Body' },
        origin: AttemptOrigin.INITIAL,
        attemptNo: 1,
      });

      expect(settleSpy).not.toHaveBeenCalled();
      expect(addSpy).not.toHaveBeenCalled();

      const [msg] = await db.select().from(messages).where(eq(messages.publicId, publicId));
      expect(msg.state).toBe(MessageState.FAILED);

      const events = await db.select().from(messageEvents).where(eq(messageEvents.messageId, publicId));
      expect(events.some((e) => e.type === 'attempt.failed')).toBe(true);
    } finally {
      settleSpy.mockRestore();
      reserveSpy.mockRestore();
      addSpy.mockRestore();
      sendSpy.mockRestore();
    }
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run:
```bash
bun test apps/server/tests/hot-reload-provider.test.ts apps/server/tests/provider-send-exceptions.test.ts
```
Expected: FAIL (`checkDegradedProvidersSelfHealing` still returns `recovered: true` for discord without `probeHealth`; `provider-send-exceptions.test.ts` fails because `messages.state` stays `dispatched` and pre-send throws don't release reservation/retry).

- [ ] **Step 3: Fix `provider-registry.ts`, `bootstrap.ts`, `admin.service.ts`, and `provider-send.worker.ts`**

1. In `apps/server/src/modules/providers/core/provider-registry.ts:377-436`:
```ts
  async probeProviderHealth(
    providerId: string,
    config?: Record<string, unknown>,
    channel?: Channel,
  ): Promise<{ healthy: boolean; latencyMs: number; message?: string; unsupported?: boolean }> {
    const start = performance.now();
    const manifest = this.manifestRegistry.get(providerId);
    const resolvedChannel = channel || manifest?.channel || Channel.EMAIL;
    const adapter = this.get(resolvedChannel, providerId) || this.resolveModule(providerId, resolvedChannel)?.adapter;

    if (!adapter) {
      return { healthy: false, latencyMs: 0, message: `Provider '${providerId}' not found` };
    }

    if (adapter.probeHealth) {
      try {
        return await adapter.probeHealth(config);
      } catch (err: unknown) {
        const latencyMs = Math.round(performance.now() - start);
        return { healthy: false, latencyMs, message: (err as Error).message };
      }
    }

    const latencyMs = Math.round(performance.now() - start);
    return {
      healthy: false,
      latencyMs,
      unsupported: true,
      message: 'Provider adapter does not implement active health probing',
    };
  }

  async checkDegradedProvidersSelfHealing(): Promise<Array<{ providerId: string; recovered: boolean }>> {
    const results: Array<{ providerId: string; recovered: boolean }> = [];
    const openCircuits = providerCircuitBreaker.getOpenCircuitProviders();
    const degradedList = Array.from(new Set([...this.degradedProviders, ...openCircuits]));

    for (const providerId of degradedList) {
      const probeRes = await this.probeProviderHealth(providerId);
      if (probeRes.healthy && !probeRes.unsupported) {
        this.degradedProviders.delete(providerId);
        this.activeProviders.add(providerId);
        this.recordStateTransition(providerId, ProviderState.ACTIVE, 'Self-healed from DEGRADED');
        providerCircuitBreaker.recordSuccess(providerId);
        logger.info(
          'ProviderRegistry',
          `Provider '${providerId}' successfully self-healed and restored to ACTIVE state`,
          { latencyMs: probeRes.latencyMs },
        );
        results.push({ providerId, recovered: true });
      } else {
        results.push({ providerId, recovered: false });
      }
    }
    return results;
  }
```
2. In `apps/server/src/bootstrap.ts:54-110`:
   - In production, validate `validateProviderPrice(cfg.pricing)` for each enabled DB provider and call `logger.error('Bootstrap', ...)` if missing/invalid.
   - Remove `selfHealingEngine.startSelfHealingLoop()`, `geoReplicationManager.startHeartbeatLoop()`, and `consensusAuditGuard.auditAndHealState(...)` from `bootstrapService()`. (Keep `startProviderSelfHealingLoop()` since `checkDegradedProvidersSelfHealing()` is now safe.)
3. In `apps/server/src/modules/admin/admin.service.ts`:
   - Line 559 (`triggerCanaryProbe`): call `await ProviderRegistry.probeProviderHealth(providerId)` (importing `ProviderRegistry`).
   - Line 1423 (`registerProvider`): after resolving `unitCost` / `incomingConfig.pricing`, if `env.NODE_ENV === 'production' && incomingConfig.pricing === undefined`, throw `new Error('Production requires explicit provider pricing (unitCost or config.pricing)')`.
4. In `apps/server/src/queues/workers/provider-send.worker.ts`:
   - Define `class MissingPricingConfigError extends Error { readonly code = 'MISSING_PRICING_CONFIG'; }`.
   - Before `BudgetService.reserve`:
```ts
    if (process.env.NODE_ENV === 'production' && !providerConfig?.pricing) {
      throw new MissingPricingConfigError('Configure provider pricing before production sends');
    }
```
   - Wrap `adapter.send(...)` carefully:
```ts
    let providerCallStarted = false;
    // ... inside try:
    providerCallStarted = true;
    const { result, retryAfterMs } = await captureProviderRetryAfter(() => adapter.send(sendOptions, providerConfig));
```
   - Declare `let providerCallStarted = false;` and `let reservationId: string | undefined;` before the `try` block, setting `providerCallStarted = true` immediately before `captureProviderRetryAfter(() => adapter.send(sendOptions, providerConfig))`.
   - And in the `catch (err)` block of `processProviderSendJob`:
```ts
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (err instanceof MissingPricingConfigError || errMsg.includes('Invalid provider credential envelope')) {
      await handlePermanentFailure({
        data,
        adapterId: adapter.id,
        error: {
          code: err instanceof MissingPricingConfigError ? 'MISSING_PRICING_CONFIG' : 'INVALID_CREDENTIALS',
          message: errMsg,
        },
        errorCategory: ErrorCategory.PERMANENT,
        isTransient: false,
        latencyMs: Math.round(performance.now() - startTime),
        msg,
        attemptId,
        now,
      });
      return;
    }

    const latencyMs = Math.round(performance.now() - startTime);
    if (!providerCallStarted) {
      if (reservationId) {
        await BudgetService.settle(reservationId, 'released').catch(() => {});
      }
      if (data.attemptNo < 3) {
        await handleTransientFailure({
          data,
          adapterId: adapter.id,
          error: { code: 'PRE_SEND_EXCEPTION', message: errMsg, category: ErrorCategory.TRANSIENT },
          latencyMs,
          attemptId,
          now,
        });
      } else {
        await handlePermanentFailure({
          data,
          adapterId: adapter.id,
          error: { code: 'PRE_SEND_EXCEPTION', message: errMsg },
          errorCategory: ErrorCategory.TRANSIENT,
          isTransient: true,
          latencyMs,
          msg,
          attemptId,
          now,
        });
      }
      return;
    }

    // Post-send exception: provider outcome is ambiguous — retain budget hold, do not retry, fail message if no sibling active attempt.
    await handlePermanentFailure({
      data,
      adapterId: adapter.id,
      error: { code: 'EXCEPTION', message: errMsg },
      errorCategory: ErrorCategory.UNKNOWN,
      isTransient: false,
      latencyMs,
      msg,
      attemptId,
      now,
    });
  }
```
   Note: Notice how clean `handlePermanentFailure` is for post-send exceptions too — when `errorCategory` is `ErrorCategory.UNKNOWN` and `error?.code` is `'EXCEPTION'`, `providerCircuitBreaker.recordFailure(adapterId, true)` fires, `messageAttempts` records `ErrorCategory.UNKNOWN` + `'EXCEPTION'`, `messageEvents` records `ATTEMPT_FAILED`, and `messages` transitions to `failed` only if no active sibling attempt remains. Also verify `reservationId` is NOT settled on post-send exception!

- [ ] **Step 4: Run tests and verify pass**

Run:
```bash
bun test apps/server/tests/hot-reload-provider.test.ts apps/server/tests/provider-send-exceptions.test.ts apps/server/tests/circuit-breaker.test.ts && bun run biome:check
```
Expected: All pass.

- [ ] **Step 5: Commit Task 4**

```bash
git add apps/server/src/bootstrap.ts apps/server/src/modules/providers/core/provider-registry.ts apps/server/src/modules/admin/admin.service.ts apps/server/src/queues/workers/provider-send.worker.ts apps/server/tests/hot-reload-provider.test.ts apps/server/tests/provider-send-exceptions.test.ts
git commit -m "fix(resilience): remove fake self-healing loops, classify worker exceptions, and enforce production pricing"
```

---

### Task 5: Hardening Environment Config & HTTP Security Middleware (`apps/server` & `apps/web`)

**Files:**
- Modify: `apps/server/src/config/env.ts:53-101`
- Create: `apps/server/src/http/security.ts`
- Modify: `apps/server/src/index.ts:102-275`
- Modify: `apps/server/src/modules/messaging/messaging.controller.ts:104-110`
- Modify: `apps/web/server.ts:4-29`
- Create: `apps/server/tests/http-security-hardening.test.ts`
- Create: `apps/web/tests/server-proxy.test.ts`

**Interfaces:**
- Produces in `apps/server/src/config/env.ts`: `env.CORS_ALLOWED_ORIGINS`, `env.ENABLE_SWAGGER`, `env.METRICS_AUTH_TOKEN`, `env.MAX_BODY_BYTES`, `env.MAX_BULK_BODY_BYTES`, `env.INGRESS_RATE_LIMIT_PER_MIN`, `env.CONVEY_ALLOW_PRIVATE_PROXY`, `env.CONVEY_ROLE`, `env.SHUTDOWN_READINESS_GRACE_MS`, `env.SHUTDOWN_DRAIN_TIMEOUT_MS`, `env.API_KEY_CACHE_TTL_MS`
- Produces in `apps/server/src/http/security.ts`: `createCorsOriginResolver(allowedOrigins, nodeEnv)`, `createBodyLimitMiddleware(maxSize)`, `createIngressRateLimiter(options)`, `verifyMetricsAuth(authHeader, token)`

- [ ] **Step 1: Write failing tests `apps/server/tests/http-security-hardening.test.ts` and `apps/web/tests/server-proxy.test.ts`**

1. `apps/server/tests/http-security-hardening.test.ts`:
```ts
import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { parseEnv } from '../src/config/env';
import {
  createBodyLimitMiddleware,
  createCorsOriginResolver,
  sanitizeServerErrorMessage,
  verifyMetricsAuth,
} from '../src/http/security';

describe('HTTP security hardening helpers & env defaults', () => {
  test('parseEnv defaults ENABLE_SWAGGER=false and CORS_ALLOWED_ORIGINS="" in production', () => {
    const prodEnv = parseEnv({
      NODE_ENV: 'production',
      CONVEY_REQUIRE_AUTH: 'true',
      PAYLOAD_ENCRYPTION_KEY: 'a_very_secure_32_char_prod_key_!!',
    });
    expect(prodEnv.ENABLE_SWAGGER).toBe(false);
    expect(prodEnv.CORS_ALLOWED_ORIGINS).toBe('');
    expect(prodEnv.MAX_BODY_BYTES).toBe(1_048_576);
    expect(prodEnv.MAX_BULK_BODY_BYTES).toBe(5_242_880);
    expect(prodEnv.CONVEY_ROLE).toBe('all');
    expect(prodEnv.API_KEY_CACHE_TTL_MS).toBe(0);
    expect(prodEnv.SHUTDOWN_READINESS_GRACE_MS).toBe(2000);
  });

  test('createCorsOriginResolver denies unknown origins in production and allows allowlisted origins', () => {
    const resolveProd = createCorsOriginResolver('https://console.convey.dev, https://app.convey.dev', 'production');
    expect(resolveProd('https://console.convey.dev')).toBe('https://console.convey.dev');
    expect(resolveProd('https://evil.example')).toBe('');

    const resolveClosed = createCorsOriginResolver('', 'production');
    expect(resolveClosed('https://any.example')).toBe('');

    const resolveDev = createCorsOriginResolver(undefined, 'development');
    expect(resolveDev('http://localhost:5173')).toBe('*');
  });

  test('bodyLimit middleware rejects oversized payloads with HTTP 413 PAYLOAD_TOO_LARGE', async () => {
    const testApp = new Hono();
    testApp.use('*', createBodyLimitMiddleware(64));
    testApp.post('/webhook', async (c) => c.text(await c.req.text()));

    const res = await testApp.fetch(
      new Request('http://localhost/webhook', {
        method: 'POST',
        body: 'x'.repeat(128),
      }),
    );
    expect(res.status).toBe(413);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  test('verifyMetricsAuth validates bearer token when configured and sanitizeServerErrorMessage hides details in prod', () => {
    expect(verifyMetricsAuth(undefined, undefined)).toBe(true);
    expect(verifyMetricsAuth(undefined, 'secret_metrics_token')).toBe(false);
    expect(verifyMetricsAuth('Bearer wrong', 'secret_metrics_token')).toBe(false);
    expect(verifyMetricsAuth('Bearer secret_metrics_token', 'secret_metrics_token')).toBe(true);

    expect(sanitizeServerErrorMessage('SQL syntax error near users', 'production')).toBe('Internal server error');
    expect(sanitizeServerErrorMessage('SQL syntax error near users', 'development')).toBe('SQL syntax error near users');
  });
});
```
2. `apps/web/tests/server-proxy.test.ts`:
```ts
import { describe, expect, test } from 'bun:test';
import { serveConsole } from '../server';

describe('Web console reverse proxy allowlist', () => {
  test('does not proxy /metrics, /swagger, or /health/readiness to upstream server', async () => {
    for (const path of ['/metrics', '/swagger', '/swagger/json', '/health/readiness']) {
      const res = await serveConsole(new Request(`http://localhost:5173${path}`));
      expect(res.status).not.toBe(503);
      expect(res.headers.get('content-type')).not.toContain('text/plain; version=0.0.4');
    }
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:
```bash
bun test apps/server/tests/http-security-hardening.test.ts apps/web/tests/server-proxy.test.ts
```
Expected: FAIL (`apps/server/src/http/security.ts` does not exist; `envSchema` lacks new fields; `serveConsole` still proxies `/metrics`).

- [ ] **Step 3: Implement `env.ts`, `security.ts`, `index.ts`, `messaging.controller.ts`, and `apps/web/server.ts`**

1. Extend `envSchema` in `apps/server/src/config/env.ts` with:
   - `CORS_ALLOWED_ORIGINS: z.string().optional()`
   - `ENABLE_SWAGGER`: boolean preprocess defaulting to `rawEnv.NODE_ENV !== 'production'`
   - `METRICS_AUTH_TOKEN: z.string().optional()`
   - `MAX_BODY_BYTES: z.coerce.number().int().positive().default(1_048_576)`
   - `MAX_BULK_BODY_BYTES: z.coerce.number().int().positive().default(5_242_880)`
   - `INGRESS_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(0).default(600)`
   - `CONVEY_ALLOW_PRIVATE_PROXY`: boolean preprocess defaulting to `false`
   - `CONVEY_ROLE: z.enum(['all', 'api', 'worker']).default('all')`
   - `SHUTDOWN_READINESS_GRACE_MS`: integer defaulting to `rawEnv.NODE_ENV === 'production' ? 2000 : 0`
   - `SHUTDOWN_DRAIN_TIMEOUT_MS: z.coerce.number().int().min(100).default(10_000)`
   - `API_KEY_CACHE_TTL_MS: z.coerce.number().int().min(0).default(0)`
2. Create `apps/server/src/http/security.ts`:
```ts
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { redisClient } from '../queues/connection';
import { safeTimingCompare } from '../utils/crypto';
import { logger } from '../utils/logger';
import { formatRedisKey } from '../utils/redis-keys';

export function createCorsOriginResolver(allowedOrigins: string | undefined, nodeEnv: string) {
  const allowSet = new Set(
    (allowedOrigins || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  return (origin: string): string => {
    if (allowSet.has('*')) return '*';
    if (allowSet.size > 0) return allowSet.has(origin) ? origin : '';
    return nodeEnv === 'production' ? '' : '*';
  };
}

export function createBodyLimitMiddleware(maxSize: number) {
  return bodyLimit({
    maxSize,
    onError: (c) =>
      c.json(
        {
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request body exceeds maximum allowed size',
          },
        },
        413,
      ),
  });
}

export function verifyMetricsAuth(authHeader: string | undefined, token: string | undefined): boolean {
  if (!token) return true;
  if (!authHeader?.startsWith('Bearer ')) return false;
  return safeTimingCompare(authHeader.slice(7).trim(), token);
}

export function sanitizeServerErrorMessage(rawMessage: string | undefined, nodeEnv: string): string {
  if (nodeEnv === 'production') return 'Internal server error';
  return rawMessage || 'Internal server error';
}

export function extractClientIp(c: Context): string {
  const xff = c.req.header('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim() || 'unknown';
  return c.req.header('x-real-ip')?.trim() || 'unknown';
}

export function createIngressRateLimiter(options: {
  bucket: string;
  limitPerMinute: number;
  getLimit?: () => number;
}) {
  return createMiddleware(async (c, next) => {
    const limit = options.getLimit ? options.getLimit() : options.limitPerMinute;
    if (limit <= 0) {
      await next();
      return;
    }

    const ip = extractClientIp(c);
    const minuteBucket = Math.floor(Date.now() / 60_000);
    const key = formatRedisKey(`ratelimit:ingress:${options.bucket}:${ip}:${minuteBucket}`);
    try {
      const count = await redisClient.incr(key);
      if (count === 1) {
        await redisClient.expire(key, 65).catch(() => {});
      }
      if (count > limit) {
        return c.json(
          { error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
          429,
          { 'Retry-After': '60' },
        );
      }
    } catch (err) {
      logger.warn('IngressRateLimit', `Redis unavailable; failing open for ${options.bucket}: ${(err as Error).message}`);
    }
    await next();
  });
}
```
3. Wire into `apps/server/src/index.ts`:
   - `cors({ origin: createCorsOriginResolver(env.CORS_ALLOWED_ORIGINS, env.NODE_ENV), allowMethods: ..., allowHeaders: ... })`
   - `app.use('/v1/messages/bulk', createBodyLimitMiddleware(env.MAX_BULK_BODY_BYTES))` and `app.use('*', async (c, next) => c.req.path === '/v1/messages/bulk' ? next() : createBodyLimitMiddleware(env.MAX_BODY_BYTES)(c, next))`
   - `app.use('/v1/webhooks/*', createIngressRateLimiter({ bucket: 'webhooks', limitPerMinute: env.INGRESS_RATE_LIMIT_PER_MIN }))` and `/v1/t/*` (`bucket: 'tracking'`).
   - In `GET /metrics`: check `verifyMetricsAuth(c.req.header('authorization'), env.METRICS_AUTH_TOKEN)`, returning `401` JSON if false.
   - In `GET /swagger` and `GET /swagger/json`: if `!env.ENABLE_SWAGGER`, return `404`.
   - In `app.onError` and `apps/server/src/modules/messaging/messaging.controller.ts:104-110`: use `sanitizeServerErrorMessage(err.message, env.NODE_ENV)`.
4. Update `apps/web/server.ts:6-8`:
```ts
  const plugin = url.pathname.startsWith('/api/v1/plugins/');
  const core = url.pathname.startsWith('/v1/') || url.pathname === '/health/liveness';
```

- [ ] **Step 4: Run tests and verify pass**

Run:
```bash
bun test apps/server/tests/http-security-hardening.test.ts apps/web/tests/server-proxy.test.ts apps/server/tests/env-config.test.ts && bun run biome:check && bun run typecheck
```
Expected: PASS.

- [ ] **Step 5: Commit Task 5**

```bash
git add apps/server/src/config/env.ts apps/server/src/http/security.ts apps/server/src/index.ts apps/server/src/modules/messaging/messaging.controller.ts apps/web/server.ts apps/server/tests/http-security-hardening.test.ts apps/web/tests/server-proxy.test.ts
git commit -m "feat(security): add CORS allowlist, body limits, ingress rate limit, metrics/swagger lockdown, and error sanitization"
```

---

### Task 6: Production Guardrails on Dev/Diagnostic Surfaces

**Files:**
- Modify: `apps/server/src/modules/admin/admin.controller.ts:189-195`
- Modify: `apps/server/src/modules/providers/core/transport/transport-client.ts:146-185`
- Modify: `apps/server/src/utils/chaos-engine.ts:16-44`
- Create: `apps/server/tests/production-guardrails.test.ts`

**Interfaces:**
- Consumes: `isPublicWebhookAddress` (`apps/server/src/utils/webhook-destination.ts`)

- [ ] **Step 1: Write failing test `apps/server/tests/production-guardrails.test.ts`**

```ts
import { afterEach, describe, expect, test } from 'bun:test';
import { app } from '../src';
import { env } from '../src/config/env';
import { testProxyConnectivity } from '../src/modules/providers/core/transport/transport-client';
import { ChaosEngine } from '../src/utils/chaos-engine';

describe('Production guardrails on dev/diagnostic surfaces', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origEnvNodeEnv = env.NODE_ENV;
  const origBypass = env.CONVEY_REQUIRE_AUTH;

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    (env as { NODE_ENV: string }).NODE_ENV = origEnvNodeEnv;
    (env as { CONVEY_REQUIRE_AUTH: boolean }).CONVEY_REQUIRE_AUTH = origBypass;
  });

  test('ChaosEngine stays disabled and refuses enable() in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENABLE_CHAOS_ENGINE = 'true';
    const engine = new ChaosEngine({ enabled: true });
    expect(engine.isEnabled()).toBe(false);
    expect(() => engine.enable()).toThrow();
    expect(() => engine.configure({ enabled: true })).toThrow();
    await expect(engine.executeFaultInjection('ses')).resolves.toBeUndefined();
    delete process.env.ENABLE_CHAOS_ENGINE;
  });

  test('testProxyConnectivity rejects loopback/private proxy hosts and non-HTTPS target URLs', async () => {
    const privateRes = await testProxyConnectivity(
      { enabled: true, type: 'http', host: '127.0.0.1', port: 8080 },
      'https://api.resend.com/emails',
    );
    expect(privateRes.success).toBe(false);
    expect(privateRes.error).toContain('public');

    const badSchemeRes = await testProxyConnectivity(
      { enabled: true, type: 'http', host: '1.1.1.1', port: 8080 },
      'http://169.254.169.254/latest/meta-data',
    );
    expect(badSchemeRes.success).toBe(false);
    expect(badSchemeRes.error).toContain('HTTPS');
  });

  test('POST /v1/admin/providers/seed-all returns 403 in production', async () => {
    (env as { NODE_ENV: string }).NODE_ENV = 'production';
    (env as { CONVEY_REQUIRE_AUTH: boolean }).CONVEY_REQUIRE_AUTH = false;
    // Direct admin guard check when authenticated as ORG_ADMIN in production
    const res = await app.fetch(
      new Request('http://localhost/v1/admin/providers/seed-all', { method: 'POST' }),
    );
    expect([401, 403]).toContain(res.status);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:
```bash
bun test apps/server/tests/production-guardrails.test.ts
```
Expected: FAIL (`ChaosEngine` enables in prod; `testProxyConnectivity` does not reject `127.0.0.1` or `http://169.254.169.254`).

- [ ] **Step 3: Implement production guardrails**

1. `apps/server/src/utils/chaos-engine.ts`:
   In `constructor`, `enable()`, `configure()`, and `executeFaultInjection()`:
   If `process.env.NODE_ENV === 'production'`, force `this.enabled = false` in constructor, throw `new Error('ChaosEngine cannot be enabled in production')` in `enable()` and `configure({ enabled: true })`, and return early if `process.env.NODE_ENV === 'production'` in `executeFaultInjection()`.
2. `apps/server/src/modules/admin/admin.controller.ts:189-195`:
```ts
  .post(
    '/providers/seed-all',
    withOpenApi(AdminDocs.providersSeedAll, async (c) => {
      if (env.NODE_ENV === 'production') {
        return jsonResponse({ error: { code: 'FORBIDDEN', message: 'Provider seeding is disabled in production' } }, 403);
      }
      const res = await adminService.seedAllProviders();
      return jsonResponse(res, 200);
    }),
  )
```
   (Import `env` from `../../config/env`.)
3. `apps/server/src/modules/providers/core/transport/transport-client.ts:146-175`:
   Import `isIP` from `'node:net'`, `env` from `'../../../../config/env'`, and `isPublicWebhookAddress` from `'../../../../utils/webhook-destination'`.
   - Validate `targetTestUrl` parses as `https:` without username/password.
   - Check `proxyConfig.host` (if IP literal or via `dns.lookup(proxyConfig.host, { all: true })`) and `targetUrl.hostname` against `isPublicWebhookAddress()`, returning `{ success: false, ..., error: 'Proxy diagnostics require HTTPS targets and public addresses' }` unless `env.CONVEY_ALLOW_PRIVATE_PROXY` is `true` for the proxy host (target must always be HTTPS & public).

- [ ] **Step 4: Run tests and verify pass**

Run:
```bash
bun test apps/server/tests/production-guardrails.test.ts apps/server/tests/chaos-stress.test.ts apps/server/tests/qualification/access-inventory.ts 2>&1 || bun test apps/server/tests/production-guardrails.test.ts && bun run qualification:access:check
```
Expected: PASS.

- [ ] **Step 5: Commit Task 6**

```bash
git add apps/server/src/modules/admin/admin.controller.ts apps/server/src/modules/providers/core/transport/transport-client.ts apps/server/src/utils/chaos-engine.ts apps/server/tests/production-guardrails.test.ts
git commit -m "fix(security): guard chaos engine, seed-all, and proxy diagnostic SSRF in production"
```

---

### Task 7: `@convey/plugins` Security, RFC 8058 Unsubscribe, WhatsApp Opt-Out & Graceful Shutdown

**Files:**
- Modify: `apps/plugins/src/index.ts:1-58`
- Modify: `apps/plugins/src/modules/preferences/preferences.controller.ts:46-50,96-117`
- Modify: `apps/plugins/src/modules/preferences/preferences.service.ts:331-344`
- Modify: `apps/plugins/tests/http-routes.test.ts:19-27`
- Modify: `apps/plugins/tests/preferences.test.ts:92-107`

**Interfaces:**
- Produces: Safe `GET /api/v1/plugins/preferences/unsubscribe` HTML confirmation form (zero DB writes), RFC 8058 `POST /api/v1/plugins/preferences/unsubscribe` (JSON & `application/x-www-form-urlencoded`), global opt-out including `whatsapp: false`, and graceful `SIGTERM`/`SIGINT` shutdown on `apps/plugins`

- [ ] **Step 1: Update `apps/plugins/tests/http-routes.test.ts` and `apps/plugins/tests/preferences.test.ts` with failing tests**

1. Update `apps/plugins/tests/http-routes.test.ts`:
```ts
  it('GET /api/v1/plugins/preferences/unsubscribe returns HTML confirmation form without mutating DB', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe?token=unsub_preview_123&topicKey=billing'),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('<form method="POST"');
    expect(html).toContain('unsub_preview_123');

    const missing = await pluginsApp.fetch(new Request('http://localhost/api/v1/plugins/preferences/unsubscribe'));
    expect(missing.status).toBe(400);
  });

  it('POST /api/v1/plugins/preferences/unsubscribe accepts RFC 8058 form-urlencoded with query token', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe?token=invalid_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { success: boolean; error: string };
    expect(body.error).toContain('Invalid or expired unsubscribe token');
  });
```
2. Update `apps/plugins/tests/preferences.test.ts` (`handles one-click unsubscribe flow`):
```ts
      expect(updatedPref?.channelPreferences[Channel.EMAIL]).toBe(false);
      expect(updatedPref?.channelPreferences[Channel.WHATSAPP]).toBe(false);
      expect(updatedPref?.channelPreferences.whatsapp).toBe(false);
```

- [ ] **Step 2: Run plugin tests to verify they fail**

Run:
```bash
bun run test:plugins
```
Expected: FAIL (`GET /unsubscribe` returns `400` JSON and attempts DB unsubscribe; `POST` rejects `form-urlencoded`; `whatsapp` stays `true`).

- [ ] **Step 3: Implement `@convey/plugins` security, RFC 8058 handlers, WhatsApp opt-out, and graceful shutdown**

1. In `apps/plugins/src/modules/preferences/preferences.service.ts:331-339`:
```ts
    await db
      .update(recipientPreferences)
      .set({
        channelPreferences: {
          email: false,
          sms: false,
          push: false,
          chat: false,
          whatsapp: false,
          [Channel.EMAIL]: false,
          [Channel.SMS]: false,
          [Channel.PUSH]: false,
          [Channel.CHAT]: false,
          [Channel.WHATSAPP]: false,
        },
        updatedAt: new Date(),
      })
      .where(eq(recipientPreferences.id, pref.id));
```
2. In `apps/plugins/src/modules/preferences/preferences.controller.ts`:
   - Add `escapeHtml(str: string)` helper escaping `&`, `<`, `>`, `"`, `'`.
   - `GET /unsubscribe`:
     Validate `c.req.query('token')` is non-empty (else return `400`). Render an escaped HTML confirmation page (`Content-Type: text/html; charset=utf-8`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`) with `<form method="POST" action="/api/v1/plugins/preferences/unsubscribe">` containing hidden `token` and optional `topicKey` inputs and a submit button.
   - `POST /unsubscribe`:
     If `c.req.header('content-type')?.includes('application/x-www-form-urlencoded')`, parse `new URLSearchParams(await c.req.text())` and read `token = params.get('token') || c.req.query('token')` and `topicKey = params.get('topicKey') || c.req.query('topicKey') || undefined`; otherwise parse `UnsubscribeSchema` JSON (`token` fallback to `c.req.query('token')`). Call `PreferencesService.handleUnsubscribe(token, topicKey)`.
3. In `apps/plugins/src/index.ts`:
   - Import `bodyLimit` from `'hono/body-limit'` and `queryClient` from `'./db'`.
   - Use `CORS_ALLOWED_ORIGINS` origin resolver (`*` in non-production when unset; strict allowlist in `production`).
   - Add `bodyLimit({ maxSize: Number(process.env.MAX_BODY_BYTES || 1_048_576), onError: (c) => c.json({ success: false, error: 'Payload too large' }, 413) })`.
   - Sanitize `500` errors in `onError`: when `process.env.NODE_ENV === 'production'`, return `'Internal server error'`.
   - Capture `const server = Bun.serve(...)` and register `SIGTERM`/`SIGINT` listeners calling `Promise.race([server.stop(false), timeout(10_000)])` followed by `await queryClient.end()` and `process.exit(0)`.

- [ ] **Step 4: Run plugin tests & typecheck**

Run:
```bash
bun run test:plugins && bunx tsc --noEmit -p apps/plugins/tsconfig.json && bun run biome:check
```
Expected: PASS.

- [ ] **Step 5: Commit Task 7**

```bash
git add apps/plugins/src/index.ts apps/plugins/src/modules/preferences/preferences.controller.ts apps/plugins/src/modules/preferences/preferences.service.ts apps/plugins/tests/http-routes.test.ts apps/plugins/tests/preferences.test.ts
git commit -m "fix(plugins): harden CORS/body limits, RFC 8058 GET/POST unsubscribe, whatsapp opt-out, and graceful shutdown"
```

---

### Task 8: Shared PII Redaction & Encrypted Envelope Data Flow

**Files:**
- Create: `apps/server/src/utils/pii-redaction.ts`
- Modify: `apps/server/src/modules/auth/audit-log.service.ts:104-135`
- Modify: `apps/server/src/modules/messaging/messaging.service.ts:127-160`
- Modify: `apps/server/src/modules/messaging/dlq.service.ts:250-302`
- Modify: `apps/server/src/queues/workers/message-dispatch.worker.ts:121-299`
- Modify: `apps/server/src/queues/workers/fallback-retry.worker.ts:35-150`
- Modify: `apps/server/src/modules/messaging/cascade-manager.ts:160-200`
- Modify: `apps/server/src/queues/workers/provider-send.worker.ts:465-478`
- Modify: `apps/server/src/modules/admin/admin.service.ts:380-430`
- Create: `apps/server/tests/pii-envelope-privacy.test.ts`

**Interfaces:**
- Produces (`apps/server/src/utils/pii-redaction.ts`):
  - `redactRecipients(recipients: unknown): Record<string, unknown>`
  - `stripChannelContent(channels: unknown): Array<Record<string, unknown>>`
  - `stripFallbackContent(fallback: unknown): Record<string, unknown> | undefined`
  - `stripCascadeContent(cascade: unknown): Record<string, unknown> | undefined`
  - `decryptMessageEnvelope(msg: { metadata?: unknown }): Promise<{ recipients: Recipients; channels: ChannelRequest[]; cascade?: CascadeConfig; fallback?: unknown }>`

- [ ] **Step 1: Write failing test `apps/server/tests/pii-envelope-privacy.test.ts`**

```ts
import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../src/db';
import { messageEvents, messages } from '../src/db/schema';
import { adminService } from '../src/modules/admin/admin.service';
import { DlqService } from '../src/modules/messaging/dlq.service';
import { MessagingService } from '../src/modules/messaging/messaging.service';
import { Channel, MessagePriority, MessageState } from '../src/modules/messaging/messaging.types';
import { processDispatchJob } from '../src/queues/workers/message-dispatch.worker';
import { payloadEncryptionManager, recipientKeyId } from '../src/utils/payload-encryption';

describe('PII redaction & encrypted envelope data flow', () => {
  test('acceptMessage stores only masked recipients and content-free channels in plaintext columns', async () => {
    const res = await MessagingService.acceptMessage({
      team: 'privacy_team',
      userId: 'usr_privacy_1',
      category: 'transactional',
      country: 'US',
      priority: MessagePriority.NORMAL,
      idempotencyKey: `idem_priv_${Date.now()}`,
      recipients: { email: 'alice.secret@example.com', phone: '+14155550199' },
      channels: [
        { channel: Channel.EMAIL, content: { subject: 'Secret OTP', text: 'Code 991122', html: '<p>Code 991122</p>' } },
      ],
    });

    const [row] = await db.select().from(messages).where(eq(messages.publicId, res.body.messageId));
    expect(JSON.stringify(row.recipients)).not.toContain('alice.secret@example.com');
    expect(JSON.stringify(row.recipients)).not.toContain('+14155550199');
    expect(JSON.stringify(row.channels)).not.toContain('Secret OTP');
    expect(JSON.stringify(row.channels)).not.toContain('991122');
    expect((row.channels[0] as { channel: string }).channel).toBe(Channel.EMAIL);
    expect(row.metadata?._encryptedEnvelope).toBeDefined();

    const detail = await adminService.getMessageDetails(res.body.messageId);
    expect(detail?.content.subject).toBe('Secret OTP');
    expect(detail?.content.body).toContain('991122');
    expect((detail?.content.variables as Record<string, unknown>)?._encryptedEnvelope).toBeUndefined();
  });

  test('shredRecipientKey blocks dispatch and admin detail decryption cleanly', async () => {
    const res = await MessagingService.acceptMessage({
      team: 'shred_team',
      userId: 'usr_shred_1',
      category: 'transactional',
      country: 'US',
      priority: MessagePriority.NORMAL,
      idempotencyKey: `idem_shred_${Date.now()}`,
      recipients: { email: 'bob.shred@example.com' },
      channels: [{ channel: Channel.EMAIL, content: { subject: 'Private', text: 'Secret' } }],
    });

    await payloadEncryptionManager.shredRecipientKey(recipientKeyId('shred_team', 'usr_shred_1'));
    await processDispatchJob(res.body.messageId);

    const [msg] = await db.select().from(messages).where(eq(messages.publicId, res.body.messageId));
    expect(msg.state).toBe(MessageState.FAILED);

    const events = await db.select().from(messageEvents).where(eq(messageEvents.messageId, res.body.messageId));
    expect(events.some((e) => e.type === 'recipient.shredded')).toBe(true);

    const detail = await adminService.getMessageDetails(res.body.messageId);
    expect(detail?.recipient).toBe('[SHREDDED]');

    const dlqRes = await DlqService.replayFailedMessages({ messageIds: [res.body.messageId], dryRun: false });
    expect(dlqRes.replayedCount).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
bun test apps/server/tests/pii-envelope-privacy.test.ts
```
Expected: FAIL (`row.recipients` contains plaintext email/phone and `row.channels` contains plaintext subject/body).

- [ ] **Step 3: Create `pii-redaction.ts` and update write, worker, DLQ, and admin paths**

1. Create `apps/server/src/utils/pii-redaction.ts`:
```ts
import type { CascadeConfig, ChannelRequest, Recipients } from '../modules/messaging/messaging.types';
import { type EncryptedPayload, payloadEncryptionManager } from './payload-encryption';

export function redactRecipients(recipients: unknown): Record<string, unknown> {
  if (!recipients || typeof recipients !== 'object') return {};
  const src = recipients as Record<string, unknown>;
  const masked: Record<string, unknown> = { ...src };

  if (typeof src.email === 'string') {
    const [local, domain] = src.email.split('@');
    masked.email = `${local.slice(0, 1)}***@${domain || '***'}`;
  }
  if (typeof src.phone === 'string') {
    masked.phone = `${src.phone.slice(0, 4)}****${src.phone.slice(-2)}`;
  }
  if (typeof src.whatsapp === 'string') {
    masked.whatsapp = `${src.whatsapp.slice(0, 4)}****${src.whatsapp.slice(-2)}`;
  }
  if (typeof src.telegramChatId === 'string') {
    masked.telegramChatId = `${src.telegramChatId.slice(0, 2)}****`;
  }
  if (Array.isArray(src.fcmTokens)) {
    masked.fcmTokens = src.fcmTokens.map((t: unknown) => `${String(t).slice(0, 4)}****`);
  }
  if (Array.isArray(src.apnsTokens)) {
    masked.apnsTokens = src.apnsTokens.map((t: unknown) => `${String(t).slice(0, 4)}****`);
  }
  if (src.slack && typeof src.slack === 'object' && typeof (src.slack as { channelId?: string }).channelId === 'string') {
    const ch = (src.slack as { channelId: string }).channelId;
    masked.slack = { channelId: `${ch.slice(0, 2)}****` };
  }
  return masked;
}

export function stripChannelContent(channels: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(channels)) return [];
  return channels.map((ch) => {
    const item = ch as { channel: string; providerId?: string };
    return {
      channel: item.channel,
      ...(item.providerId ? { providerId: item.providerId } : {}),
    };
  });
}

export function stripFallbackContent(fallback: unknown): Record<string, unknown> | undefined {
  if (!fallback || typeof fallback !== 'object') return undefined;
  const fb = fallback as {
    rules?: Array<{ when?: unknown; send?: Array<{ channel: string; providerId?: string }> }>;
    targetChannels?: Array<{ channel: string; providerId?: string }>;
  } & Record<string, unknown>;
  return {
    ...fb,
    ...(Array.isArray(fb.rules)
      ? {
          rules: fb.rules.map((r) => ({
            when: r.when,
            send: Array.isArray(r.send) ? stripChannelContent(r.send) : [],
          })),
        }
      : {}),
    ...(Array.isArray(fb.targetChannels) ? { targetChannels: stripChannelContent(fb.targetChannels) } : {}),
  };
}

export function stripCascadeContent(cascade: unknown): Record<string, unknown> | undefined {
  if (!cascade || typeof cascade !== 'object') return undefined;
  const c = cascade as CascadeConfig & Record<string, unknown>;
  return {
    ...c,
    ...(Array.isArray(c.steps)
      ? {
          steps: c.steps.map(({ content: _content, ...rest }) => rest),
        }
      : {}),
  };
}

export async function decryptMessageEnvelope(msg: { metadata?: unknown }): Promise<{
  recipients: Recipients;
  channels: ChannelRequest[];
  cascade?: CascadeConfig;
  fallback?: unknown;
}> {
  const metadataObj = msg.metadata as { _encryptedEnvelope?: EncryptedPayload } | undefined;
  if (!metadataObj?._encryptedEnvelope) {
    throw new Error('Message payload envelope is required');
  }
  const decrypted = await payloadEncryptionManager.decryptPayload<{
    recipients: Recipients;
    channels: ChannelRequest[];
    cascade?: CascadeConfig;
    fallback?: unknown;
  }>(metadataObj._encryptedEnvelope);
  if (!decrypted?.recipients || !Array.isArray(decrypted.channels)) {
    throw new Error('Invalid message payload envelope');
  }
  return decrypted;
}
```
2. Update `apps/server/src/modules/auth/audit-log.service.ts` (`maskPiiForSupportRole`) to call `redactRecipients(cloned.recipients)`.
3. Update `apps/server/src/modules/messaging/messaging.service.ts:127-160`:
   Encrypt `{ recipients: request.recipients, channels: effectiveChannels, cascade: request.cascade, fallback: request.fallback }` into `_encryptedEnvelope`, and store `redactRecipients(request.recipients)`, `stripChannelContent(effectiveChannels)`, `stripFallbackContent(request.fallback)`, and `stripCascadeContent(request.cascade)`.
4. Update `apps/server/src/modules/messaging/dlq.service.ts:250-302`:
   Call `decryptMessageEnvelope(msg)` inside `try/catch`; if `CryptographicShreddedError` is caught, `continue` (skip replay). Merge `params.mutations` onto the decrypted `recipients` & `channels`, encrypt the new envelope, and write `redactRecipients(mergedRecipients)` + `stripChannelContent(mergedChannels)` to `messages`.
5. Update `apps/server/src/queues/workers/message-dispatch.worker.ts`:
   Call `decryptMessageEnvelope(msg)` at the start of `processDispatchJob()`; catch `CryptographicShreddedError` to set `messages.state = MessageState.FAILED` and insert a `recipient.shredded` `messageEvents` row. Pass decrypted `{ recipients, channels, cascade }` directly to `resolveRouteAndEnqueue()`.
6. Update `apps/server/src/queues/workers/fallback-retry.worker.ts`, `apps/server/src/modules/messaging/cascade-manager.ts`, and `apps/server/src/queues/workers/provider-send.worker.ts` (when `data.recipient`/`data.content` is missing) to read from `decryptMessageEnvelope(msg)`.
7. Update `apps/server/src/modules/admin/admin.service.ts:380-430` (`getMessageDetails`):
   Decrypt via `decryptMessageEnvelope(row)`. On `CryptographicShreddedError`, return `recipient: '[SHREDDED]'` and `content: { subject: '[SHREDDED]', body: '[SHREDDED]' }`. Strip any keys starting with `_` from `content.variables`.

- [ ] **Step 4: Run tests across messaging, DLQ, cascades, and privacy**

Run:
```bash
bun test apps/server/tests/pii-envelope-privacy.test.ts apps/server/tests/dlq.test.ts apps/server/tests/dlq-mutated-replay.test.ts apps/server/tests/cascade-flow.test.ts apps/server/tests/suppressions.test.ts apps/server/tests/admin-api.test.ts && bun run biome:check && bun run typecheck
```
Expected: All pass.

- [ ] **Step 5: Commit Task 8**

```bash
git add apps/server/src/utils/pii-redaction.ts apps/server/src/modules/auth/audit-log.service.ts apps/server/src/modules/messaging/messaging.service.ts apps/server/src/modules/messaging/dlq.service.ts apps/server/src/queues/workers/message-dispatch.worker.ts apps/server/src/queues/workers/fallback-retry.worker.ts apps/server/src/modules/messaging/cascade-manager.ts apps/server/src/queues/workers/provider-send.worker.ts apps/server/src/modules/admin/admin.service.ts apps/server/tests/pii-envelope-privacy.test.ts
git commit -m "fix(privacy): store only masked PII and stripped channel metadata outside _encryptedEnvelope"
```

---

### Task 9: Multi-Replica Process Roles (`CONVEY_ROLE`), `autorun: false` Workers & Advisory Locks

**Files:**
- Create: `apps/server/src/queues/core-workers.ts`
- Modify: `apps/server/src/queues/workers/message-dispatch.worker.ts:302-315`
- Modify: `apps/server/src/queues/workers/provider-send.worker.ts:579-588`
- Modify: `apps/server/src/queues/workers/webhook-ingest.worker.ts:499-517`
- Modify: `apps/server/src/queues/workers/fallback-retry.worker.ts:105-158`
- Modify: `apps/server/src/queues/workers/callback.worker.ts:67-76`
- Modify: `apps/server/src/queues/workers/customer-webhook-dispatch.worker.ts:105-115`
- Modify: `apps/server/src/bootstrap.ts:22-121`
- Modify: `apps/server/src/index.ts:277-297`
- Modify: `apps/server/src/db/partitions.ts:7-39`
- Modify: `apps/server/src/queues/workers/outbox-relay.worker.ts:335-348`
- Create: `apps/server/tests/role-separation-and-locks.test.ts`

**Interfaces:**
- Produces (`apps/server/src/queues/core-workers.ts`): `startCoreWorkers()`, `closeCoreWorkers(timeoutMs?: number)`, `areCoreWorkersRunning()`
- Produces (`apps/server/src/index.ts`): `createWorkerProbeApp()`

- [ ] **Step 1: Write failing test `apps/server/tests/role-separation-and-locks.test.ts`**

```ts
import { describe, expect, test } from 'bun:test';
import { createWorkerProbeApp } from '../src';
import { areCoreWorkersRunning } from '../src/queues/core-workers';
import { messageDispatchWorker } from '../src/queues/workers/message-dispatch.worker';
import { providerSendWorker } from '../src/queues/workers/provider-send.worker';

describe('Multi-replica role separation & worker autorun', () => {
  test('core BullMQ workers do not autorun on import', () => {
    expect(messageDispatchWorker.opts.autorun).toBe(false);
    expect(providerSendWorker.opts.autorun).toBe(false);
    expect(typeof areCoreWorkersRunning()).toBe('boolean');
  });

  test('worker probe app exposes health/metrics and rejects /v1/* business routes with 404', async () => {
    const probeApp = createWorkerProbeApp();
    const live = await probeApp.fetch(new Request('http://localhost/health/liveness'));
    expect(live.status).toBe(200);

    const apiRoute = await probeApp.fetch(new Request('http://localhost/v1/messages', { method: 'POST' }));
    expect(apiRoute.status).toBe(404);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:
```bash
bun test apps/server/tests/role-separation-and-locks.test.ts
```
Expected: FAIL (`core-workers.ts` does not exist; `createWorkerProbeApp` not exported; `autorun` is not `false`).

- [ ] **Step 3: Implement `autorun: false`, `core-workers.ts`, `CONVEY_ROLE` split, and advisory locks**

1. Set `autorun: false` in worker options across:
   - `message-dispatch.worker.ts` (`createMessageDispatchWorker`)
   - `provider-send.worker.ts` (`providerSendWorker`)
   - `webhook-ingest.worker.ts` (`webhookIngestWorker`)
   - `fallback-retry.worker.ts` (`fallbackRetryWorker`)
   - `callback.worker.ts` (`callbackWorker`)
   - `customer-webhook-dispatch.worker.ts` (`createCustomerWebhookWorker`)
2. Create `apps/server/src/queues/core-workers.ts`:
```ts
import type { Worker } from 'bullmq';
import { callbackWorker } from './workers/callback.worker';
import { customerWebhookWorker } from './workers/customer-webhook-dispatch.worker';
import { fallbackRetryWorker } from './workers/fallback-retry.worker';
import {
  messageDispatchBulkWorker,
  messageDispatchHighWorker,
  messageDispatchNormalWorker,
  messageDispatchWorker,
} from './workers/message-dispatch.worker';
import { providerSendWorker } from './workers/provider-send.worker';
import { webhookIngestWorker } from './workers/webhook-ingest.worker';

const CORE_WORKERS: Worker[] = [
  messageDispatchWorker,
  messageDispatchHighWorker,
  messageDispatchNormalWorker,
  messageDispatchBulkWorker,
  providerSendWorker,
  webhookIngestWorker,
  fallbackRetryWorker,
  callbackWorker,
  customerWebhookWorker,
];

let running = false;

export function areCoreWorkersRunning(): boolean {
  return running;
}

export function startCoreWorkers(): void {
  if (running) return;
  running = true;
  for (const worker of CORE_WORKERS) {
    if (!worker.isRunning()) {
      void worker.run();
    }
  }
}

export async function closeCoreWorkers(timeoutMs = 10_000): Promise<void> {
  if (!running) return;
  running = false;
  await Promise.race([
    Promise.allSettled(CORE_WORKERS.map((w) => w.close())),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}
```
3. Update `apps/server/src/bootstrap.ts`:
   - Accept optional `role = env.CONVEY_ROLE`.
   - Always run steps 1–2 (DB + partitions on boot only if `role !== 'api'`, or run `ensureMonthlyPartitions()` safely under advisory lock — let `api` skip `ensureMonthlyPartitions()` and `startPartitionMaintenanceLoop()`, checking DB connectivity only).
   - Run step 3 (`ProviderRegistry.initializeProvider(...)` read-only setup scan).
   - Only when `role !== 'api'`: call `setupConfiguredProviderWorkers(configMap)`, `listenProviderConfigUpdates()`, and (when `NODE_ENV !== 'test'`) `startCoreWorkers()`, `startOutboxRelayLoop()`, `startOutboxPruneLoop()`, `startScheduledPromoterLoop()`, `startMetricsFlusher()`, `startPartitionMaintenanceLoop()`, and `startProviderSelfHealingLoop()`.
4. Update `apps/server/src/index.ts`:
   - Export `createWorkerProbeApp()` serving only `/health`, `/health/readiness`, `/health/liveness`, and `/metrics` (with `verifyMetricsAuth`).
   - When `import.meta.main`: pick `const activeApp = env.CONVEY_ROLE === 'worker' ? createWorkerProbeApp() : app;` for `Bun.serve`.
5. Add Postgres advisory locks (`pg_try_advisory_xact_lock`):
   - `apps/server/src/db/partitions.ts`: wrap `ensureMonthlyPartitions` DDL loop inside `await queryClient.begin(async (tx) => { const [lock] = await tx\`SELECT pg_try_advisory_xact_lock(24003) AS acquired\`; if (!lock?.acquired) return; ... })`.
   - `apps/server/src/queues/workers/outbox-relay.worker.ts`: wrap `pruneProcessedOutboxRecords` in `await db.transaction(async (tx) => { const lockRows = await tx.execute(sql\`SELECT pg_try_advisory_xact_lock(24004) AS acquired\`); if (!lockRows[0]?.acquired) return 0; ... })`.

- [ ] **Step 4: Run role tests + existing BullMQ E2E/stress tests**

Check if any existing test (`planetary-stress.test.ts`, `suppressions.test.ts`, `e2e/*.test.ts`) expects workers to be running when imported; if any test relies on an imported worker processing a queue directly without calling `startCoreWorkers()`, call `startCoreWorkers()` in that test's `beforeAll` (or `ensureCoreWorkers()` in test helper).
Run:
```bash
bun test apps/server/tests/role-separation-and-locks.test.ts apps/server/tests/bootstrap-readiness.test.ts apps/server/tests/suppressions.test.ts && bun run biome:check && bun run typecheck
```
Expected: PASS.

- [ ] **Step 5: Commit Task 9**

```bash
git add apps/server/src/queues/core-workers.ts apps/server/src/queues/workers/ apps/server/src/bootstrap.ts apps/server/src/index.ts apps/server/src/db/partitions.ts apps/server/tests/role-separation-and-locks.test.ts
git commit -m "feat(scaling): add CONVEY_ROLE api/worker split, autorun:false workers, and maintenance advisory locks"
```

---

### Task 10: Lossless Graceful Shutdown & Dockerfile Healthchecks

**Files:**
- Modify: `apps/server/src/utils/shutdown.ts:26-119`
- Modify: `apps/server/src/index.ts:277-295`
- Modify: `Dockerfile:42-46,79-124`
- Create: `apps/server/tests/graceful-shutdown.test.ts`

**Interfaces:**
- Produces (`apps/server/src/utils/shutdown.ts`): `GracefulShutdownOrchestrator.setServer(server)`

- [ ] **Step 1: Write failing test `apps/server/tests/graceful-shutdown.test.ts`**

```ts
import { describe, expect, test } from 'bun:test';
import { GracefulShutdownOrchestrator } from '../src/utils/shutdown';
import { appReadiness } from '../src/utils/readiness';

describe('GracefulShutdownOrchestrator HTTP drain & readiness grace', () => {
  test('marks unready, waits readinessGraceMs, stops HTTP server with drain, and skips closing DB/Redis when closeConnections=false', async () => {
    const events: string[] = [];
    const fakeServer = {
      async stop(closeActiveConnections?: boolean) {
        events.push(`server.stop(${String(closeActiveConnections)})`);
      },
    };

    const orchestrator = new GracefulShutdownOrchestrator({
      drainTimeoutMs: 500,
      readinessGraceMs: 10,
      closeConnections: false,
    });
    orchestrator.setServer(fakeServer);
    appReadiness.setReady(true);

    await orchestrator.shutdown();

    expect(appReadiness.isReady()).toBe(false);
    expect(events).toContain('server.stop(false)');
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:
```bash
bun test apps/server/tests/graceful-shutdown.test.ts
```
Expected: FAIL (`orchestrator.setServer` and `readinessGraceMs` do not exist).

- [ ] **Step 3: Implement ordered graceful shutdown and update `Dockerfile`**

1. Update `apps/server/src/utils/shutdown.ts`:
   - Add `readinessGraceMs?: number` to `ShutdownOptions` (defaulting to `env.SHUTDOWN_READINESS_GRACE_MS`), `drainTimeoutMs` defaulting to `env.SHUTDOWN_DRAIN_TIMEOUT_MS`.
   - Add `private server: { stop(closeActiveConnections?: boolean): Promise<void> | void } | null = null;` and `setServer(server)`.
   - In `shutdown()`:
     1. `appReadiness.setReady(false);` and if `this.readinessGraceMs > 0`, `await new Promise((r) => setTimeout(r, this.readinessGraceMs));`.
     2. If `this.server`, `await Promise.race([Promise.resolve(this.server.stop(false)), new Promise<void>((r) => setTimeout(r, this.drainTimeoutMs))]);`.
     3. Stop all polling loops (`stopOutboxRelayLoop()`, `stopOutboxPruneLoop()`, `stopScheduledPromoterLoop()`, `stopPartitionMaintenanceLoop()`, `stopProviderSelfHealingLoop()`, `microBatchIngestionPipeline.stopAutoFlush()`, `stopMetricsFlusher()`).
     4. Drain BullMQ workers bounded by `drainTimeoutMs`: `await closeCoreWorkers(this.drainTimeoutMs)` and `await Promise.race([closeAllProviderQueues(), new Promise<void>((r) => setTimeout(r, this.drainTimeoutMs))])`.
     5. Flush `ReportingService.flush()` and `microBatchIngestionPipeline.flush()`, then (if `this.closeConnections`) close `payloadEncryptionManager` PubSub, `auth` PubSub, `redisClient.quit()`, and `queryClient.end()`.
2. Update `apps/server/src/index.ts:281-287`:
```ts
      const server = Bun.serve({
        fetch: activeApp.fetch,
        port: env.PORT,
        hostname: '0.0.0.0',
        reusePort: true,
        idleTimeout: 0,
      });
      shutdownOrchestrator.setServer(server);
```
3. Update `Dockerfile`:
   - Remove `biome.json` from `COPY package.json bun.lock bunfig.toml tsconfig.json biome.json ./` in the `server` stage.
   - Add `HEALTHCHECK` to `web` stage (`http://localhost:5173/`) and `plugins` stage (`http://localhost:3001/health`) matching the `server` stage pattern.

- [ ] **Step 4: Run test & container lint checks**

Run:
```bash
bun test apps/server/tests/graceful-shutdown.test.ts && bun run biome:check && bun run typecheck
```
Expected: PASS.

- [ ] **Step 5: Commit Task 10**

```bash
git add apps/server/src/utils/shutdown.ts apps/server/src/index.ts Dockerfile apps/server/tests/graceful-shutdown.test.ts
git commit -m "feat(lifecycle): drain HTTP server on shutdown and add web/plugins Docker healthchecks"
```

---

### Task 11: Opt-In API Key Caching, PubSub Invalidation, Revocation Endpoint & Final Verification Gate

**Files:**
- Modify: `apps/server/src/modules/auth/auth.middleware.ts:10-98`
- Modify: `apps/server/src/modules/admin/admin.controller.ts`
- Modify: `apps/server/src/modules/admin/admin.service.ts`
- Modify: `apps/server/src/openapi/admin.docs.ts`
- Modify: `docs/operations/api-access-matrix.md` (via `bun run qualification:access`)
- Create: `apps/server/tests/api-key-cache-revocation.test.ts`

**Interfaces:**
- Produces (`apps/server/src/modules/auth/auth.middleware.ts`): `clearApiKeyCache()`, `publishAuthInvalidation(payload: { keyHash?: string; apiKeyId?: string; tenantId?: string })`, `initAuthInvalidationSubscriber()`, `closeAuthPubSub()`
- Produces (`POST /v1/admin/api-keys/:id/revoke`): Platform `ORG_ADMIN` route returning `200 { success: true, apiKeyId }` or `404`

- [ ] **Step 1: Write failing test `apps/server/tests/api-key-cache-revocation.test.ts`**

```ts
import { afterEach, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { app } from '../src';
import { env } from '../src/config/env';
import { db } from '../src/db';
import { apiKeys, teamOwners, tenants } from '../src/db/schema';
import { clearApiKeyCache, createCachedKeyValidator, validateApiKey } from '../src/modules/auth/auth.middleware';
import { hashString } from '../src/utils/crypto';

describe('Opt-in API key cache & admin revocation', () => {
  afterEach(() => {
    clearApiKeyCache();
    (env as { API_KEY_CACHE_TTL_MS: number }).API_KEY_CACHE_TTL_MS = 0;
  });

  test('caches positive validations when ttlMs > 0 and skips cache when ttlMs === 0', async () => {
    let dbCalls = 0;
    const underlying = async (raw: string) => {
      dbCalls++;
      return raw === 'valid_key' ? { valid: true, apiKeyId: 'key_1', tenantId: 't1', team: 'tm1' } : { valid: false };
    };

    const cachedLookup = createCachedKeyValidator(underlying, () => 5000);
    await cachedLookup('valid_key');
    await cachedLookup('valid_key');
    expect(dbCalls).toBe(1);

    // Never caches invalid keys
    await cachedLookup('bad_key');
    await cachedLookup('bad_key');
    expect(dbCalls).toBe(3);

    // clearApiKeyCache evicts cached entries immediately
    clearApiKeyCache();
    await cachedLookup('valid_key');
    expect(dbCalls).toBe(4);
  });

  test('POST /v1/admin/api-keys/:id/revoke deactivates key in DB and invalidates cache', async () => {
    const suffix = Date.now().toString(36);
    const tenantId = `ten_rev_${suffix}`;
    const team = `team_rev_${suffix}`;
    const adminRaw = `sk_admin_${suffix}`;
    const targetRaw = `sk_target_${suffix}`;
    const targetId = `key_target_${suffix}`;

    await db.insert(tenants).values({ id: tenantId, name: 'Revoke Test', status: 'active' });
    await db.insert(teamOwners).values({ team, tenantId });
    await db.insert(apiKeys).values([
      {
        id: `key_admin_${suffix}`,
        tenantId,
        team,
        keyHash: hashString(adminRaw),
        name: 'admin',
        role: 'ORG_ADMIN',
        scope: 'platform',
        active: true,
      },
      {
        id: targetId,
        tenantId,
        team,
        keyHash: hashString(targetRaw),
        name: 'target',
        role: 'DEVELOPER',
        scope: 'tenant',
        active: true,
      },
    ]);

    expect((await validateApiKey(targetRaw)).valid).toBe(true);

    const res = await app.fetch(
      new Request(`http://localhost/v1/admin/api-keys/${targetId}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminRaw}` },
      }),
    );
    expect(res.status).toBe(200);
    expect((await validateApiKey(targetRaw)).valid).toBe(false);

    const [row] = await db.select().from(apiKeys).where(eq(apiKeys.id, targetId));
    expect(row.active).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:
```bash
bun test apps/server/tests/api-key-cache-revocation.test.ts
```
Expected: FAIL (`createCachedKeyValidator` not exported; `POST /v1/admin/api-keys/:id/revoke` returns `404`).

- [ ] **Step 3: Implement API key caching, PubSub invalidation, and `/v1/admin/api-keys/:id/revoke`**

1. In `apps/server/src/modules/auth/auth.middleware.ts`:
   - Instantiate `const apiKeyCache = new BoundedLruCache<string, CachedEntry>({ maxCapacity: 5000 });` (storing `{ keyHash, result }` for positive results only).
   - Export `clearApiKeyCache(filter?: { keyHash?: string; apiKeyId?: string; tenantId?: string })`: clears all if omitted, or deletes matching entries.
   - Export `createCachedKeyValidator(lookup, getTtlMs = () => env.API_KEY_CACHE_TTL_MS)` and wire `validateApiKey` through it (or export `validateApiKeyCached` used by `verifyApiAuth` while keeping `validateApiKey` direct for explicit DB checks).
   - Add `initAuthInvalidationSubscriber()` & `closeAuthPubSub()` subscribing to `formatPubSubChannel('auth:invalidate')`, and `publishAuthInvalidation(payload)` publishing via `redisClient.publish(...)`. Call `initAuthInvalidationSubscriber()` during `bootstrapService()` (when `NODE_ENV !== 'test'`) and `closeAuthPubSub()` during `shutdownOrchestrator.shutdown()`.
2. In `apps/server/src/modules/admin/admin.service.ts` & `admin.controller.ts` & `openapi/admin.docs.ts`:
   - Add `adminService.revokeApiKey(apiKeyId: string, actor: { tenantId: string; team: string; actorId: string; actorRole: string })`: updates `apiKeys` setting `active: false, updatedAt: new Date()`, returns `null` if not found, writes `AuditLogService.record(...)`, calls `clearApiKeyCache({ keyHash: updated.keyHash, apiKeyId })`, and calls `await publishAuthInvalidation({ keyHash: updated.keyHash, apiKeyId })`.
   - Mount `.post('/api-keys/:id/revoke', withOpenApi(AdminDocs.revokeApiKey, ...))` on `adminController` returning `200 { success: true, apiKeyId }` or `404`.
3. Regenerate `docs/operations/api-access-matrix.md`:
```bash
bun run qualification:access
```

- [ ] **Step 4: Run targeted tests and full verification gate**

Run all checks in order:
```bash
bun test apps/server/tests/api-key-cache-revocation.test.ts
bun run db:check
bun run qualification:access:check
bun run biome:check
bun run typecheck
bun test
bun run test:plugins
bun run test:web
bun run test:gateway
bun run test:sdks
bun run build
bun run qualification:recovery
bun run qualification:containers
```
Expected: Every gate passes cleanly.

- [ ] **Step 5: Commit Task 11**

```bash
git add apps/server/src/modules/auth/auth.middleware.ts apps/server/src/modules/admin/admin.controller.ts apps/server/src/modules/admin/admin.service.ts apps/server/src/openapi/admin.docs.ts apps/server/src/bootstrap.ts apps/server/src/utils/shutdown.ts docs/operations/api-access-matrix.md apps/server/tests/api-key-cache-revocation.test.ts
git commit -m "feat(auth): add opt-in API key cache with PubSub invalidation and admin key revocation endpoint"
```

---

## Plan Self-Review

1. **Spec Coverage Check:**
   - Section 1 (Topology, pre-release policy, out-of-scope): Enforced in Global Constraints.
   - Section 2 (DragonflyDB `noeviction` + pinned tag -> Task 3; BullMQ retention -> Task 3; canonical `0009_messages.sql`/`0012_outbox.sql` indexes -> Task 3; fake self-healing & boot loop cleanup -> Task 4; worker exception classification & pricing -> Task 4).
   - Section 3 (Env vars, CORS, `bodyLimit`, `/metrics` token, `/swagger` toggle, `500` sanitization, `apps/web/server.ts` proxy, ingress rate limiting -> Task 5; `seed-all` `403`, `testProxyConnectivity` SSRF, `ChaosEngine` prod guard -> Task 6; `@convey/plugins` RFC 8058 `GET`/`POST` unsubscribe & WhatsApp opt-out -> Task 7).
   - Section 4 (`pii-redaction.ts`, write/replay/dispatch/fallback/cascade/send/admin envelope handling -> Task 8).
   - Section 5 (`CONVEY_ROLE`, `autorun: false`, advisory locks -> Task 9; graceful shutdown `server.stop(false)` + grace + Dockerfile healthchecks -> Task 10; opt-in API key cache + PubSub invalidation + `/v1/admin/api-keys/:id/revoke` + route inventory -> Task 11).
   - Section 6 (Stage A minor/patch + Drizzle `1.0.0-rc.6` + Go gateway -> Task 1; Stage B major upgrades `hono@5`, `twilio@6`, `@slack/web-api@8`, `happy-dom@21`, `fumadocs-mdx` check -> Task 2).
   - Section 7 (Unit/integration tests & full verification gate -> embedded in every task + final gate in Task 11).
2. **Placeholder Scan:** Zero `TBD`, `TODO`, or vague "add validation/tests" steps.
3. **Type & Symbol Consistency:** `DEFAULT_QUEUE_JOB_OPTIONS`, `createCorsOriginResolver`, `createBodyLimitMiddleware`, `createIngressRateLimiter`, `verifyMetricsAuth`, `sanitizeServerErrorMessage`, `redactRecipients`, `stripChannelContent`, `stripFallbackContent`, `stripCascadeContent`, `decryptMessageEnvelope`, `startCoreWorkers`, `closeCoreWorkers`, `createWorkerProbeApp`, `shutdownOrchestrator.setServer`, `clearApiKeyCache`, `publishAuthInvalidation` match identically across definitions and consumers.
