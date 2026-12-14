import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { Channel as SharedChannel } from '@convey/shared';
import { and, eq, gte, lte } from 'drizzle-orm';
import { db } from '../src/db';
import { messageAttempts, messageEvents, messages, providers } from '../src/db/schema';
import { adminService } from '../src/modules/admin/admin.service';
import { computePartitionWindow } from '../src/modules/messaging/messaging.service';
import {
  AttemptOrigin,
  Channel,
  type ChannelRequest,
  MessagePriority,
  MessageState,
} from '../src/modules/messaging/messaging.types';
import { BudgetService } from '../src/modules/policies/budget.service';
import { LeakyBucketGovernor } from '../src/modules/policies/leaky-bucket';
import { providerCircuitBreaker } from '../src/modules/providers/core/circuit-breaker';
import { ProviderRegistry } from '../src/modules/providers/core/provider-registry';
import { getProviderSendQueue } from '../src/queues/provider-queues';
import { invalidateProviderConfigCache, processProviderSendJob } from '../src/queues/workers/provider-send.worker';
import { generateMessageId } from '../src/utils/id';
import { encryptProviderCredentials, payloadEncryptionManager, recipientKeyId } from '../src/utils/payload-encryption';

async function insertMessageFixture(team = 'exc_team') {
  const publicId = generateMessageId();
  const now = new Date();
  const recipients = { email: 'user@example.com' };
  const channels: ChannelRequest[] = [{ channel: Channel.EMAIL, content: { subject: 'Hi', text: 'Body' } }];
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
    providerCircuitBreaker.recordSuccess('resend');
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
    const [msg] = await db
      .select()
      .from(messages)
      .where(
        and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
      );
    expect(msg.state).toBe(MessageState.FAILED);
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
    expect(attempts[0]?.errorCode).toBe('MISSING_PRICING_CONFIG');
    expect(startDate <= endDate).toBe(true);
  });

  test('malformed providerConfig.pricing transitions message to failed via handlePermanentFailure without retry', async () => {
    const publicId = await insertMessageFixture('exc_invalid_pricing_team');
    await ProviderRegistry.initializeProvider('resend', { apiKey: 're_test_12345' });
    const existingRows = await db.select().from(providers).where(eq(providers.id, 'resend')).limit(1);
    const prevRow = existingRows[0];

    await db
      .insert(providers)
      .values({
        id: 'resend',
        displayName: 'Resend',
        channel: 'email',
        baseCurrency: 'USD',
        enabled: true,
        isPrimary: true,
        priority: 1,
        weight: 100,
        credentials: encryptProviderCredentials({ apiKey: 're_test_12345' }),
        config: { pricing: { cost: -5, currency: 'BAD' } },
      })
      .onConflictDoUpdate({
        target: providers.id,
        set: {
          config: { pricing: { cost: -5, currency: 'BAD' } },
          credentials: encryptProviderCredentials({ apiKey: 're_test_12345' }),
          enabled: true,
        },
      });

    invalidateProviderConfigCache('resend');
    const queue = getProviderSendQueue('resend');
    const addSpy = spyOn(queue, 'add').mockResolvedValue({} as never);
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
      expect(addSpy).not.toHaveBeenCalled();

      const { startDate, endDate } = computePartitionWindow(publicId);
      const [msg] = await db
        .select()
        .from(messages)
        .where(
          and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
        );
      expect(msg.state).toBe(MessageState.FAILED);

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
      expect(attempts[0]?.errorCode).toBe('INVALID_PRICING_CONFIG');
    } finally {
      addSpy.mockRestore();
      sendSpy.mockRestore();
      if (prevRow) {
        await db
          .update(providers)
          .set({ config: prevRow.config, credentials: prevRow.credentials, enabled: prevRow.enabled })
          .where(eq(providers.id, 'resend'));
      } else {
        await db.delete(providers).where(eq(providers.id, 'resend'));
      }
      invalidateProviderConfigCache('resend');
    }
  });

  test('pre-send exception retries via handleTransientFailure without calling adapter.send', async () => {
    const publicId = await insertMessageFixture('exc_presend_team');
    const queue = getProviderSendQueue('resend');
    const addSpy = spyOn(queue, 'add').mockResolvedValue({} as never);
    const slotSpy = spyOn(LeakyBucketGovernor, 'acquireSlot').mockRejectedValue(
      new Error('pre-send rate governor error'),
    );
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
    const reserveSpy = spyOn(BudgetService, 'reserve').mockResolvedValue({
      allowed: true,
      id: 'res_postsend_1',
    } as never);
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

      const { startDate, endDate } = computePartitionWindow(publicId);
      const [msg] = await db
        .select()
        .from(messages)
        .where(
          and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
        );
      expect(msg.state).toBe(MessageState.FAILED);

      const events = await db
        .select()
        .from(messageEvents)
        .where(
          and(
            eq(messageEvents.messageId, publicId),
            gte(messageEvents.createdAt, startDate),
            lte(messageEvents.createdAt, endDate),
          ),
        );
      expect(events.some((e) => e.type === 'attempt.failed')).toBe(true);
    } finally {
      settleSpy.mockRestore();
      reserveSpy.mockRestore();
      addSpy.mockRestore();
      sendSpy.mockRestore();
    }
  });
});

describe('admin provider pricing & canary probe hardening', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  test('registerProvider rejects missing pricing in production', async () => {
    process.env.NODE_ENV = 'production';
    await expect(
      adminService.registerProvider({
        providerId: 'resend',
        channel: SharedChannel.EMAIL,
        credentials: { RESEND_API_KEY: 're_test_prod_no_price' },
        config: {},
      }),
    ).rejects.toThrow('Production requires explicit provider pricing (unitCost or config.pricing)');
  });

  test('triggerCanaryProbe delegates to ProviderRegistry.probeProviderHealth', async () => {
    const res = await adminService.triggerCanaryProbe('discord');
    expect(res.providerId).toBe('discord');
    expect(res.result.healthy).toBe(false);
    expect(res.result.unsupported).toBe(true);
  });
});
