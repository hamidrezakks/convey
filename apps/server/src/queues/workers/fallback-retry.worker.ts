import { Worker } from 'bullmq';
import { and, eq, gte, lte } from 'drizzle-orm';
import { db } from '../../db';
import { messageAttempts, messages } from '../../db/schema';
import { computePartitionWindow } from '../../modules/messaging/messaging.service';
import { AttemptOrigin, AttemptState, type Channel, JobName, QueueName } from '../../modules/messaging/messaging.types';
import { getDefaultProviderForChannel, ProviderRegistry } from '../../modules/providers/core/provider-registry';
import { CryptographicShreddedError } from '../../utils/payload-encryption';
import { decryptMessageEnvelope } from '../../utils/pii-redaction';
import { formatBullMQPrefix } from '../../utils/redis-keys';
import { redisConnectionOptions } from '../connection';
import { ensureProviderSendWorker, getProviderSendQueue } from '../provider-queues';

export interface FallbackRetryJobData {
  publicId: string;
  budgetExecutionId?: string;
  triggerChannel: string;
  triggerEvent: string;
  targetChannels: Array<{ channel: string; providerId?: string; content?: Record<string, unknown> }>;
}

export function checkFallbackTriggerEligible(
  attempts: ReadonlyArray<typeof messageAttempts.$inferSelect>,
  triggerChannel: string,
  triggerEvent: string,
): boolean {
  const triggerAttempts = attempts.filter((a) => a.channel === triggerChannel);
  const isDelivered = triggerAttempts.some(
    (a) => a.state === AttemptState.DELIVERED || a.state === AttemptState.OPENED || a.state === AttemptState.READ,
  );
  if ((triggerEvent === 'not_delivered' || triggerEvent === 'not_read') && isDelivered) {
    return false; // Webhook arrived! Skip fallback.
  }
  return true;
}

export function resolveFallbackContent(
  channels: ReadonlyArray<{ channel: string; content?: Record<string, unknown> }>,
  channel: Channel,
  targetContent?: Record<string, unknown>,
  fallback?: unknown,
  triggerChannel?: string,
  triggerEvent?: string,
  targetIndex?: number,
): Record<string, unknown> | undefined {
  if (targetContent) return targetContent;
  if (fallback && typeof fallback === 'object') {
    const fb = fallback as {
      rules?: Array<{
        when?: { channel?: string; event?: string };
        send?: Array<{ channel: string; content?: Record<string, unknown> }>;
      }>;
      targetChannels?: Array<{ channel: string; content?: Record<string, unknown> }>;
    };
    if (Array.isArray(fb.rules) && triggerChannel && triggerEvent) {
      for (const rule of fb.rules) {
        if (rule.when?.channel === triggerChannel && rule.when?.event === triggerEvent && Array.isArray(rule.send)) {
          const matched =
            typeof targetIndex === 'number' && rule.send[targetIndex]?.channel === channel
              ? rule.send[targetIndex]
              : rule.send.find((s) => s.channel === channel);
          if (matched?.content) return matched.content;
        }
      }
    }
    if (Array.isArray(fb.targetChannels)) {
      const matched =
        typeof targetIndex === 'number' && fb.targetChannels[targetIndex]?.channel === channel
          ? fb.targetChannels[targetIndex]
          : fb.targetChannels.find((t) => t.channel === channel);
      if (matched?.content) return matched.content;
    }
  }
  const channelItem = channels.find((c) => c.channel === channel);
  return channelItem?.content;
}

export async function processFallbackRetryJob(data: FallbackRetryJobData): Promise<void> {
  const { publicId, triggerChannel, triggerEvent, targetChannels } = data;
  const { startDate, endDate } = computePartitionWindow(publicId);

  // 1. Reload Durable State with Partition Pruning for Race Safety
  const attempts = await db
    .select()
    .from(messageAttempts)
    .where(
      and(
        eq(messageAttempts.messageId, publicId),
        gte(messageAttempts.createdAt, startDate),
        lte(messageAttempts.createdAt, endDate),
      ),
    );
  if (!checkFallbackTriggerEligible(attempts, triggerChannel, triggerEvent)) {
    return;
  }

  const msgList = await db
    .select()
    .from(messages)
    .where(and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)));
  if (!msgList.length) return;
  const msg = msgList[0];
  if ((data.budgetExecutionId ?? '') !== (msg.metadata?._budgetExecutionId ?? '')) return;

  let envelope: Awaited<ReturnType<typeof decryptMessageEnvelope>>;
  try {
    envelope = await decryptMessageEnvelope(msg);
  } catch (err) {
    if (err instanceof CryptographicShreddedError) return;
    throw err;
  }

  // 2. Dispatch Fallback Channels to Dedicated Per-Provider Sending Queues
  for (const [targetIndex, target] of targetChannels.entries()) {
    const channel = target.channel as Channel;
    const fallbackContent = resolveFallbackContent(
      envelope.channels as Array<{ channel: string; content?: Record<string, unknown> }>,
      channel,
      target.content,
      envelope.fallback,
      triggerChannel,
      triggerEvent,
      targetIndex,
    );

    if (fallbackContent) {
      const adapters = ProviderRegistry.getByChannel(channel);
      const providerId = target.providerId || adapters[0]?.id || getDefaultProviderForChannel(channel);

      const sendQueue = getProviderSendQueue(providerId);
      ensureProviderSendWorker(providerId);

      await sendQueue.add(
        JobName.SEND_PROVIDER,
        {
          publicId,
          channel,
          content: fallbackContent,
          recipient: envelope.recipients,
          budgetExecutionId: data.budgetExecutionId,
          budgetStep: `fallback-${triggerChannel}-${triggerEvent}-${targetIndex}`,
          origin: AttemptOrigin.FALLBACK,
          attemptNo: 1,
        },
        {},
      );
    }
  }
}

import { CascadeManager } from '../../modules/messaging/cascade-manager';
import { processProviderSendJob } from './provider-send.worker';

export const fallbackRetryWorker = new Worker(
  QueueName.FALLBACK_RETRY,
  async (job) => {
    if (job.name === JobName.PROCESS_CASCADE_STEP || (job.data as { stepIndex?: number })?.stepIndex !== undefined) {
      const { publicId, stepIndex, budgetExecutionId } = job.data as {
        publicId: string;
        stepIndex: number;
        budgetExecutionId?: string;
      };
      const { startDate, endDate } = computePartitionWindow(publicId);
      const [current] = await db
        .select()
        .from(messages)
        .where(
          and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
        );
      if (!current || (budgetExecutionId ?? '') !== (current.metadata?._budgetExecutionId ?? '')) return;
      let envelope: Awaited<ReturnType<typeof decryptMessageEnvelope>>;
      try {
        envelope = await decryptMessageEnvelope(current);
      } catch (err) {
        if (err instanceof CryptographicShreddedError) return;
        throw err;
      }
      await CascadeManager.executeCascadeStep(publicId, stepIndex, async (stepData) => {
        const channel = stepData.channel as Channel;
        const adapters = ProviderRegistry.getByChannel(channel);
        const providerId = stepData.providerId || adapters[0]?.id || getDefaultProviderForChannel(channel);

        const sendQueue = getProviderSendQueue(providerId);
        ensureProviderSendWorker(providerId);

        const sendJobData = {
          publicId,
          channel,
          content: stepData.content || {},
          recipient: (job.data as { recipient?: Record<string, unknown> })?.recipient || envelope.recipients,
          budgetExecutionId,
          budgetStep: `cascade-${stepIndex}`,
          origin: AttemptOrigin.FALLBACK,
          attemptNo: 1,
        };

        await sendQueue.add(JobName.SEND_PROVIDER, sendJobData, {});
        if (process.env.NODE_ENV === 'test') {
          await processProviderSendJob({
            ...sendJobData,
            providerId,
          });
        }
      });
      return;
    }

    await processFallbackRetryJob(job.data as FallbackRetryJobData);
  },
  {
    connection: redisConnectionOptions,
    prefix: formatBullMQPrefix(),
    autorun: false,
  },
);
