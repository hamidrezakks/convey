import { eq } from 'drizzle-orm';
import { type Env, env } from './config/env';
import { db, queryClient } from './db';
import { ensureMonthlyPartitions, startPartitionMaintenanceLoop } from './db/partitions';
import { providers } from './db/schema';
import { initAuthInvalidationSubscriber } from './modules/auth/auth.middleware';
import { validateProviderPrice } from './modules/policies/provider-pricing';
import { ProviderRegistry, startProviderSelfHealingLoop } from './modules/providers/core/provider-registry';
import { startMetricsFlusher } from './modules/reports/reporting.service';
import { redisClient } from './queues/connection';
import { startCoreWorkers } from './queues/core-workers';
import { listenProviderConfigUpdates, setupConfiguredProviderWorkers } from './queues/provider-queues';
import { startOutboxPruneLoop, startOutboxRelayLoop } from './queues/workers/outbox-relay.worker';
import { startScheduledPromoterLoop } from './queues/workers/scheduled-promoter.worker';
import { logger } from './utils/logger';
import { decryptProviderCredentials } from './utils/payload-encryption';
import { appReadiness, ComponentStatus, PartitionStatus, WorkerState } from './utils/readiness';
import { shutdownOrchestrator } from './utils/shutdown';

let isBootstrapped = false;
let shutdownRegistered = false;

export async function bootstrapService(role: Env['CONVEY_ROLE'] = env.CONVEY_ROLE): Promise<void> {
  if (isBootstrapped) return;
  logger.info('Bootstrap', `Initializing Convey Communication Service (role=${role})...`);

  // 1. Database Connection & Table Partitions
  try {
    await queryClient.unsafe('SELECT 1');
    appReadiness.setDbStatus(ComponentStatus.CONNECTED);
    logger.info('Bootstrap', 'Database connection established');

    if (role !== 'api') {
      await ensureMonthlyPartitions();
      appReadiness.setPartitionsStatus(PartitionStatus.READY);
      logger.info('Bootstrap', 'Postgres monthly partition boundaries verified');
    } else {
      appReadiness.setPartitionsStatus(PartitionStatus.SKIPPED);
    }
  } catch (err: unknown) {
    appReadiness.setDbStatus(ComponentStatus.ERROR);
    logger.error('Bootstrap', 'Database connection / partition check failed', { error: (err as Error).message });
    throw err;
  }

  // 2. Redis Connection
  try {
    await redisClient.ping();
    appReadiness.setRedisStatus(ComponentStatus.CONNECTED);
    logger.info('Bootstrap', 'Redis connection verified');
  } catch (err: unknown) {
    appReadiness.setRedisStatus(ComponentStatus.ERROR);
    logger.error('Bootstrap', 'Redis initialization failed', { error: (err as Error).message });
    throw err;
  }

  // 3. Provider Setup Scan & Worker Pre-registration from PostgreSQL
  let configMap: Record<string, Record<string, unknown>> | undefined;
  try {
    const dbProviders = await db.select().from(providers).where(eq(providers.enabled, true));
    configMap = {};
    for (const p of dbProviders) {
      const creds = decryptProviderCredentials(p.credentials);
      const cfg = (p.config as Record<string, unknown>) || {};
      if (process.env.NODE_ENV === 'production') {
        try {
          validateProviderPrice(cfg.pricing);
        } catch (err: unknown) {
          logger.error('Bootstrap', `Enabled provider '${p.id}' has missing or invalid pricing in production`, {
            providerId: p.id,
            error: (err as Error).message,
          });
        }
      }
      configMap[p.id] = { ...cfg, ...creds };
    }
  } catch (err: unknown) {
    logger.warn('Bootstrap', 'Could not fetch provider setup from DB table', { error: (err as Error).message });
  }

  const configuredProviders = ProviderRegistry.getConfiguredProviders(configMap);
  const byChannel: Record<string, string[]> = {};
  for (const item of configuredProviders) {
    await ProviderRegistry.initializeProvider(item.providerId, configMap?.[item.providerId]);
    if (!byChannel[item.channel]) {
      byChannel[item.channel] = [];
    }
    byChannel[item.channel].push(item.providerId);
  }

  appReadiness.setConfiguredProviders(configuredProviders.length, byChannel);
  logger.info('Bootstrap', `Provider setup scan complete: ${configuredProviders.length} configured providers active`, {
    configuredByChannel: byChannel,
  });

  if (role !== 'api') {
    setupConfiguredProviderWorkers(configMap);
    listenProviderConfigUpdates();

    // 4. Background Loops & Workers
    if (process.env.NODE_ENV !== 'test') {
      startCoreWorkers();
      startOutboxRelayLoop();
      startOutboxPruneLoop();
      appReadiness.setActiveWorker('outboxRelay', WorkerState.RUNNING);

      startScheduledPromoterLoop();
      appReadiness.setActiveWorker('scheduledPromoter', WorkerState.RUNNING);

      startMetricsFlusher();
      startPartitionMaintenanceLoop();

      startProviderSelfHealingLoop();
      appReadiness.setActiveWorker('providerSelfHealing', WorkerState.RUNNING);

      logger.info(
        'Bootstrap',
        'Started core workers, outbox relay, outbox pruner, scheduled promoter, metrics flusher, partition maintenance, and provider self-healing loops',
      );
    }
  }

  if (process.env.NODE_ENV !== 'test') {
    await initAuthInvalidationSubscriber();
  }

  // 5. Graceful Shutdown Signal Registration
  if (!shutdownRegistered && process.env.NODE_ENV !== 'test') {
    shutdownRegistered = true;
    shutdownOrchestrator.registerSignalListeners();
  }

  isBootstrapped = true;
  appReadiness.setReady(true);
  logger.info('Bootstrap', 'Convey Service bootstrap complete. Ready to receive traffic.');
}
