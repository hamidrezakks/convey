import type { Worker } from 'bullmq';
import { logger } from '../utils/logger';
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

function getCoreWorkers(): Worker[] {
  return [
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
}

let running = false;

/** Returns whether core BullMQ workers have been started in this process. */
export function areCoreWorkersRunning(): boolean {
  return running;
}

/** Starts all core BullMQ workers that were created with `autorun: false`. */
export function startCoreWorkers(): void {
  if (running) return;
  running = true;
  for (const worker of getCoreWorkers()) {
    if (!worker.isRunning()) {
      void worker.run().catch((err) => {
        logger.error('CoreWorkers', `Worker '${worker.name}' run failed: ${(err as Error).message}`);
      });
    }
  }
}

/** Closes all core BullMQ workers, bounded by `timeoutMs`. */
export async function closeCoreWorkers(timeoutMs = 10_000): Promise<void> {
  if (!running) return;
  running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled(getCoreWorkers().map((w) => w.close())),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
