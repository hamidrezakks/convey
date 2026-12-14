import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { appReadiness } from '../src/utils/readiness';
import { GracefulShutdownOrchestrator } from '../src/utils/shutdown';

const SERVER_ROOT = path.resolve(import.meta.dir, '..');
const REPO_ROOT = path.resolve(import.meta.dir, '../../..');
const CORE_WORKERS_MODULE = path.resolve(import.meta.dir, '../src/queues/core-workers');
const READINESS_MODULE = path.resolve(import.meta.dir, '../src/utils/readiness');
const SHUTDOWN_MODULE = path.resolve(import.meta.dir, '../src/utils/shutdown');
const PAYLOAD_ENCRYPTION_MODULE = path.resolve(import.meta.dir, '../src/utils/payload-encryption');

async function runIsolatedBunScript<T>(script: string): Promise<T> {
  const proc = Bun.spawn(['bun', '-e', script], {
    cwd: SERVER_ROOT,
    env: { ...process.env, NODE_ENV: 'test' },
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

describe('GracefulShutdownOrchestrator HTTP drain & readiness grace', () => {
  test('marks unready, waits readinessGraceMs, stops HTTP server with drain, and skips closing DB/Redis when closeConnections=false', async () => {
    const events: string[] = [];
    let stopSawReady = true;
    const fakeServer = {
      async stop(closeActiveConnections?: boolean) {
        stopSawReady = appReadiness.isReady();
        events.push(`server.stop(${String(closeActiveConnections)})`);
      },
    };

    const orchestrator = new GracefulShutdownOrchestrator({
      drainTimeoutMs: 500,
      readinessGraceMs: 25,
      closeConnections: false,
    });
    orchestrator.setServer(fakeServer);
    appReadiness.setReady(true);

    const startedAt = Date.now();
    await orchestrator.shutdown();
    const elapsedMs = Date.now() - startedAt;

    expect(appReadiness.isReady()).toBe(false);
    expect(stopSawReady).toBe(false);
    expect(elapsedMs).toBeGreaterThanOrEqual(20);
    expect(events).toEqual(['server.stop(false)']);
  });

  test('bounds hanging server.stop(false) by drainTimeoutMs, falls back to server.stop(true), and coalesces concurrent shutdown calls', async () => {
    const stopArgs: Array<boolean | undefined> = [];
    const hangingServer = {
      stop(closeActiveConnections?: boolean) {
        stopArgs.push(closeActiveConnections);
        if (!closeActiveConnections) {
          return new Promise<void>(() => {});
        }
        return Promise.resolve();
      },
    };

    const orchestrator = new GracefulShutdownOrchestrator({
      drainTimeoutMs: 50,
      readinessGraceMs: 0,
      closeConnections: false,
    });
    orchestrator.setServer(hangingServer);

    const startedAt = Date.now();
    await Promise.all([orchestrator.shutdown(), orchestrator.shutdown()]);
    const elapsedMs = Date.now() - startedAt;

    expect(stopArgs).toEqual([false, true]);
    expect(elapsedMs).toBeLessThan(1000);
  });

  test('isolated full shutdown drains HTTP server, closes core workers, closes PubSub, and closes DB/Redis', async () => {
    const script = `
      import { areCoreWorkersRunning, startCoreWorkers } from ${JSON.stringify(CORE_WORKERS_MODULE)};
      import { PayloadEncryptionManager } from ${JSON.stringify(PAYLOAD_ENCRYPTION_MODULE)};
      import { appReadiness, ComponentStatus } from ${JSON.stringify(READINESS_MODULE)};
      import { GracefulShutdownOrchestrator } from ${JSON.stringify(SHUTDOWN_MODULE)};

      const server = Bun.serve({
        port: 0,
        hostname: '127.0.0.1',
        fetch: () => new Response('ok'),
      });

      const enc = new PayloadEncryptionManager('test-secret-key-at-least-32-bytes-long');
      await enc.closePubSub();

      startCoreWorkers();
      const workersStarted = areCoreWorkersRunning();

      appReadiness.setReady(true);
      appReadiness.setDbStatus(ComponentStatus.CONNECTED);
      appReadiness.setRedisStatus(ComponentStatus.CONNECTED);

      const orchestrator = new GracefulShutdownOrchestrator({
        drainTimeoutMs: 2000,
        readinessGraceMs: 10,
        closeConnections: true,
      });
      orchestrator.setServer(server);
      await orchestrator.shutdown();

      const status = appReadiness.getStatus();
      console.log(JSON.stringify({
        workersStarted,
        workersAfter: areCoreWorkersRunning(),
        readyAfter: status.ready,
        dbAfter: status.db,
        redisAfter: status.redis,
      }));
      process.exit(0);
    `;

    const summary = await runIsolatedBunScript<{
      workersStarted: boolean;
      workersAfter: boolean;
      readyAfter: boolean;
      dbAfter: string;
      redisAfter: string;
    }>(script);

    expect(summary).toEqual({
      workersStarted: true,
      workersAfter: false,
      readyAfter: false,
      dbAfter: 'disconnected',
      redisAfter: 'disconnected',
    });
  });

  test('Dockerfile excludes biome.json from server stage and defines healthchecks for web and plugins', () => {
    const dockerfile = readFileSync(path.join(REPO_ROOT, 'Dockerfile'), 'utf8');

    expect(dockerfile).not.toContain('COPY package.json bun.lock bunfig.toml tsconfig.json biome.json ./');
    expect(dockerfile).toContain("fetch('http://localhost:5173/')");
    expect(dockerfile).toContain("fetch('http://localhost:3001/health')");
  });
});
