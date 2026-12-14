import { env } from '../config/env';
import { queryClient } from '../db';
import { stopPartitionMaintenanceLoop } from '../db/partitions';
import { closeAuthPubSub } from '../modules/auth/auth.middleware';
import { stopProviderSelfHealingLoop } from '../modules/providers/core/provider-registry';
import { selfHealingEngine } from '../modules/providers/core/self-healing';
import { ReportingService, stopMetricsFlusher } from '../modules/reports/reporting.service';
import { microBatchIngestionPipeline } from '../modules/webhooks/micro-batch-ingestion';
import { redisClient } from '../queues/connection';
import { closeCoreWorkers } from '../queues/core-workers';
import { closeAllProviderQueues } from '../queues/provider-queues';
import { stopOutboxPruneLoop, stopOutboxRelayLoop } from '../queues/workers/outbox-relay.worker';
import { stopScheduledPromoterLoop } from '../queues/workers/scheduled-promoter.worker';
import { geoReplicationManager } from './geo-replication';
import { logger } from './logger';
import { payloadEncryptionManager } from './payload-encryption';
import { appReadiness, ComponentStatus, WorkerState } from './readiness';

export interface StoppableServer {
  stop(closeActiveConnections?: boolean): Promise<void> | void;
}

export interface ShutdownOptions {
  drainTimeoutMs?: number;
  readinessGraceMs?: number;
  closeConnections?: boolean;
}

async function withTimeout(promise: Promise<unknown>, timeoutMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.catch(() => {}).then(() => true),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class GracefulShutdownOrchestrator {
  private shutdownPromise: Promise<void> | null = null;
  private signalsRegistered = false;
  private drainTimeoutMs: number;
  private readinessGraceMs: number;
  private closeConnections: boolean;
  private server: StoppableServer | null = null;

  constructor(options?: ShutdownOptions) {
    this.drainTimeoutMs = options?.drainTimeoutMs ?? env.SHUTDOWN_DRAIN_TIMEOUT_MS;
    this.readinessGraceMs = options?.readinessGraceMs ?? env.SHUTDOWN_READINESS_GRACE_MS;
    this.closeConnections = options?.closeConnections ?? true;
  }

  /** Registers the HTTP server instance to drain during graceful shutdown. */
  setServer(server: StoppableServer | null): void {
    this.server = server;
  }

  registerSignalListeners(): void {
    if (this.signalsRegistered) return;
    this.signalsRegistered = true;

    const handleSignal = (signal: string) => {
      logger.info('Shutdown', `Received OS signal: ${signal}. Initiating graceful shutdown sequence...`);
      this.shutdown()
        .then(() => {
          logger.info('Shutdown', 'Graceful shutdown completed successfully. Exiting process.');
          process.exit(0);
        })
        .catch((err) => {
          logger.error('Shutdown', `Error during graceful shutdown: ${(err as Error).message}`, err as Error);
          process.exit(1);
        });
    };

    process.once('SIGTERM', () => handleSignal('SIGTERM'));
    process.once('SIGINT', () => handleSignal('SIGINT'));
  }

  async shutdown(): Promise<void> {
    if (this.shutdownPromise) return this.shutdownPromise;
    this.shutdownPromise = this.performShutdown();
    return this.shutdownPromise;
  }

  private async performShutdown(): Promise<void> {
    // Stage 1: Mark app un-ready and allow load balancer readiness probes to drain
    appReadiness.setReady(false);
    logger.info('Shutdown', '[Stage 1/6] Updated readiness status to false (Stopped accepting new traffic)');
    if (this.readinessGraceMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, this.readinessGraceMs));
    }

    // Stage 2: Stop accepting new HTTP connections and drain in-flight requests
    if (this.server) {
      logger.info('Shutdown', `[Stage 2/6] Draining active HTTP connections (timeout=${this.drainTimeoutMs}ms)...`);
      const drained = await withTimeout(
        Promise.resolve().then(() => this.server?.stop(false)),
        this.drainTimeoutMs,
      );
      if (!drained) {
        logger.warn(
          'Shutdown',
          `HTTP drain timed out after ${this.drainTimeoutMs}ms; force-closing active HTTP connections`,
        );
        await withTimeout(
          Promise.resolve().then(() => this.server?.stop(true)),
          Math.min(this.drainTimeoutMs, 1_000),
        );
      }
    }

    // Stage 3: Stop background scheduled task loops & maintenance workers
    stopOutboxRelayLoop();
    stopOutboxPruneLoop();
    stopScheduledPromoterLoop();
    stopPartitionMaintenanceLoop();
    stopProviderSelfHealingLoop();
    selfHealingEngine.stopSelfHealingLoop();
    geoReplicationManager.stopHeartbeatLoop();
    microBatchIngestionPipeline.stopAutoFlush();
    stopMetricsFlusher();
    appReadiness.setActiveWorker('outboxRelay', WorkerState.STOPPED);
    appReadiness.setActiveWorker('scheduledPromoter', WorkerState.STOPPED);
    appReadiness.setActiveWorker('providerSelfHealing', WorkerState.STOPPED);
    logger.info('Shutdown', '[Stage 3/6] Stopped all background polling, maintenance, and flusher loops');

    // Stage 4: Close and drain BullMQ workers cleanly (bounded by drainTimeoutMs)
    logger.info('Shutdown', '[Stage 4/6] Draining in-flight BullMQ jobs across all workers...');
    await Promise.allSettled([
      closeCoreWorkers(this.drainTimeoutMs),
      withTimeout(closeAllProviderQueues(), this.drainTimeoutMs),
    ]);

    // Stage 5: Flush buffered metrics & in-memory micro-batches
    await Promise.allSettled([
      ReportingService.flush().catch(() => {}),
      microBatchIngestionPipeline.flush().catch(() => {}),
    ]);
    logger.info('Shutdown', '[Stage 5/6] Flushed pending metric buffers and micro-batches');

    // Stage 6: Gracefully close PubSub, Redis client & PostgreSQL connection pools
    if (this.closeConnections) {
      await Promise.allSettled([
        payloadEncryptionManager.closePubSub().catch(() => {}),
        closeAuthPubSub().catch(() => {}),
      ]);

      try {
        await redisClient.quit();
        appReadiness.setRedisStatus(ComponentStatus.DISCONNECTED);
      } catch {}

      try {
        await queryClient.end();
        appReadiness.setDbStatus(ComponentStatus.DISCONNECTED);
      } catch {}
      logger.info(
        'Shutdown',
        '[Stage 6/6] Closed PubSub, Redis client, and PostgreSQL database connection pools cleanly',
      );
    }
  }
}

export const shutdownOrchestrator = new GracefulShutdownOrchestrator();
