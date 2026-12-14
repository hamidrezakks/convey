import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { createWorkerProbeApp } from '../src';
import { env } from '../src/config/env';
import { db, queryClient } from '../src/db';
import { ensureMonthlyPartitions } from '../src/db/partitions';
import { areCoreWorkersRunning } from '../src/queues/core-workers';
import { callbackWorker } from '../src/queues/workers/callback.worker';
import { customerWebhookWorker } from '../src/queues/workers/customer-webhook-dispatch.worker';
import { fallbackRetryWorker } from '../src/queues/workers/fallback-retry.worker';
import {
  messageDispatchBulkWorker,
  messageDispatchHighWorker,
  messageDispatchNormalWorker,
  messageDispatchWorker,
} from '../src/queues/workers/message-dispatch.worker';
import { pruneProcessedOutboxRecords } from '../src/queues/workers/outbox-relay.worker';
import { providerSendWorker } from '../src/queues/workers/provider-send.worker';
import { webhookIngestWorker } from '../src/queues/workers/webhook-ingest.worker';

const SERVER_ROOT = path.resolve(import.meta.dir, '..');
const BOOTSTRAP_MODULE = path.resolve(import.meta.dir, '../src/bootstrap');
const CORE_WORKERS_MODULE = path.resolve(import.meta.dir, '../src/queues/core-workers');
const PROVIDER_QUEUES_MODULE = path.resolve(import.meta.dir, '../src/queues/provider-queues');
const READINESS_MODULE = path.resolve(import.meta.dir, '../src/utils/readiness');

async function runIsolatedBunScript<T>(script: string, extraEnv: Record<string, string> = {}): Promise<T> {
  const proc = Bun.spawn(['bun', '-e', script], {
    cwd: SERVER_ROOT,
    env: { ...process.env, NODE_ENV: 'test', ...extraEnv },
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: '' });
  const lines = stdout.trim().split('\n');
  return JSON.parse(lines[lines.length - 1]) as T;
}

describe('Multi-replica role separation & worker autorun', () => {
  test('core BullMQ workers do not autorun on import', () => {
    const workers = [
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

    for (const worker of workers) {
      expect(worker.opts.autorun).toBe(false);
    }
    expect(areCoreWorkersRunning()).toBe(false);
  });

  test('startCoreWorkers() and closeCoreWorkers() manage core worker lifecycle cleanly', async () => {
    const script = `
      import { areCoreWorkersRunning, closeCoreWorkers, startCoreWorkers } from ${JSON.stringify(CORE_WORKERS_MODULE)};
      const initial = areCoreWorkersRunning();
      startCoreWorkers();
      const started = areCoreWorkersRunning();
      await closeCoreWorkers(3000);
      const closed = areCoreWorkersRunning();
      console.log(JSON.stringify({ initial, started, closed }));
      process.exit(0);
    `;

    const summary = await runIsolatedBunScript<{ initial: boolean; started: boolean; closed: boolean }>(script);
    expect(summary).toEqual({ initial: false, started: true, closed: false });
  });

  test('worker probe app exposes health/metrics, enforces metrics auth, and rejects /v1/* routes with 404', async () => {
    const probeApp = createWorkerProbeApp();

    const live = await probeApp.fetch(new Request('http://localhost/health/liveness'));
    expect(live.status).toBe(200);

    const health = await probeApp.fetch(new Request('http://localhost/health'));
    expect([200, 503]).toContain(health.status);

    const readiness = await probeApp.fetch(new Request('http://localhost/health/readiness'));
    expect([200, 503]).toContain(readiness.status);

    const apiRoute = await probeApp.fetch(new Request('http://localhost/v1/messages', { method: 'POST' }));
    expect(apiRoute.status).toBe(404);

    const swaggerRoute = await probeApp.fetch(new Request('http://localhost/swagger'));
    expect(swaggerRoute.status).toBe(404);

    const originalToken = env.METRICS_AUTH_TOKEN;
    try {
      env.METRICS_AUTH_TOKEN = 'probe-metrics-secret';
      const unauthMetrics = await probeApp.fetch(new Request('http://localhost/metrics'));
      expect(unauthMetrics.status).toBe(401);

      const authMetrics = await probeApp.fetch(
        new Request('http://localhost/metrics', {
          headers: { Authorization: 'Bearer probe-metrics-secret' },
        }),
      );
      expect(authMetrics.status).toBe(200);
    } finally {
      env.METRICS_AUTH_TOKEN = originalToken;
    }
  });

  test('ensureMonthlyPartitions skips without deadlocking when advisory lock 24003 is held', async () => {
    let lockAcquired = false;
    let releaseLock!: () => void;
    const holdLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    let notifyAcquired!: () => void;
    const acquiredSignal = new Promise<void>((resolve) => {
      notifyAcquired = resolve;
    });

    const holder = queryClient.begin(async (tx) => {
      const [row] = await tx`SELECT pg_try_advisory_xact_lock(24003) AS acquired`;
      lockAcquired = Boolean(row?.acquired);
      notifyAcquired();
      await holdLock;
    });

    await acquiredSignal;
    expect(lockAcquired).toBe(true);

    try {
      const result = await Promise.race([
        ensureMonthlyPartitions(1, 0).then(() => 'completed'),
        new Promise<string>((resolve) => setTimeout(() => resolve('timed_out'), 2000)),
      ]);
      expect(result).toBe('completed');
    } finally {
      releaseLock();
      await holder;
    }
  });

  test('pruneProcessedOutboxRecords returns 0 when advisory lock 24004 is held', async () => {
    let lockAcquired = false;
    let releaseLock!: () => void;
    const holdLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    let notifyAcquired!: () => void;
    const acquiredSignal = new Promise<void>((resolve) => {
      notifyAcquired = resolve;
    });

    const holder = db.transaction(async (tx) => {
      const rows = await tx.execute<{ acquired: boolean }>(sql`SELECT pg_try_advisory_xact_lock(24004) AS acquired`);
      lockAcquired = Boolean(rows[0]?.acquired);
      notifyAcquired();
      await holdLock;
    });

    await acquiredSignal;
    expect(lockAcquired).toBe(true);

    try {
      const pruned = await pruneProcessedOutboxRecords(24, 100);
      expect(pruned).toBe(0);
    } finally {
      releaseLock();
      await holder;
    }
  });

  test("bootstrapService('api') skips partitions & workers while verifying DB and Redis readiness", async () => {
    const script = `
      import { bootstrapService } from ${JSON.stringify(BOOTSTRAP_MODULE)};
      import { areCoreWorkersRunning } from ${JSON.stringify(CORE_WORKERS_MODULE)};
      import { ensureProviderSendWorker, ensureProviderWebhookWorker } from ${JSON.stringify(PROVIDER_QUEUES_MODULE)};
      import { appReadiness } from ${JSON.stringify(READINESS_MODULE)};
      await bootstrapService('api');
      const status = appReadiness.getStatus();
      const sendWorker = ensureProviderSendWorker('resend', { force: true });
      const webhookWorker = ensureProviderWebhookWorker('resend', { force: true });
      console.log(JSON.stringify({
        ready: status.ready,
        db: status.db,
        redis: status.redis,
        partitions: status.partitions,
        workersRunning: areCoreWorkersRunning(),
        sendWorkerCreated: Boolean(sendWorker),
        webhookWorkerCreated: Boolean(webhookWorker),
      }));
      process.exit(0);
    `;

    const summary = await runIsolatedBunScript<{
      ready: boolean;
      db: string;
      redis: string;
      partitions: string;
      workersRunning: boolean;
      sendWorkerCreated: boolean;
      webhookWorkerCreated: boolean;
    }>(script, { CONVEY_ROLE: 'api' });

    expect(summary.ready).toBe(true);
    expect(summary.db).toBe('connected');
    expect(summary.redis).toBe('connected');
    expect(summary.partitions).toBe('pending');
    expect(summary.workersRunning).toBe(false);
    expect(summary.sendWorkerCreated).toBe(false);
    expect(summary.webhookWorkerCreated).toBe(false);
  });
});
