import { describe, expect, spyOn, test } from 'bun:test';
import { and, eq, gte, lte } from 'drizzle-orm';
import { db } from '../src/db';
import { messageEvents, messages } from '../src/db/schema';
import { adminService } from '../src/modules/admin/admin.service';
import { CascadeManager } from '../src/modules/messaging/cascade-manager';
import { DlqService } from '../src/modules/messaging/dlq.service';
import { computePartitionWindow, MessagingService } from '../src/modules/messaging/messaging.service';
import {
  AttemptOrigin,
  CascadeCondition,
  Channel,
  FallbackEvent,
  MessagePriority,
  MessageState,
} from '../src/modules/messaging/messaging.types';
import { ProviderRegistry } from '../src/modules/providers/core/provider-registry';
import { getProviderSendQueue } from '../src/queues/provider-queues';
import { processFallbackRetryJob } from '../src/queues/workers/fallback-retry.worker';
import { processDispatchJob } from '../src/queues/workers/message-dispatch.worker';
import { processProviderSendJob } from '../src/queues/workers/provider-send.worker';
import { payloadEncryptionManager, recipientKeyId } from '../src/utils/payload-encryption';

describe('PII redaction & encrypted envelope data flow', () => {
  test('acceptMessage stores only masked recipients and content-free channels in plaintext columns', async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const res = await MessagingService.acceptMessage({
      team: `privacy_team_${suffix}`,
      userId: `usr_privacy_${suffix}`,
      category: 'transactional',
      country: 'US',
      priority: MessagePriority.NORMAL,
      idempotencyKey: `idem_priv_${suffix}`,
      recipients: { email: 'alice.secret@example.com', phone: '+14155550199' },
      channels: [
        { channel: Channel.EMAIL, content: { subject: 'Secret OTP', text: 'Code 991122', html: '<p>Code 991122</p>' } },
      ],
    });

    const publicId = (res.body as { messageId: string }).messageId;
    const { startDate, endDate } = computePartitionWindow(publicId);
    const [row] = await db
      .select()
      .from(messages)
      .where(
        and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
      );
    expect(JSON.stringify(row.recipients)).not.toContain('alice.secret@example.com');
    expect(JSON.stringify(row.recipients)).not.toContain('+14155550199');
    expect(JSON.stringify(row.channels)).not.toContain('Secret OTP');
    expect(JSON.stringify(row.channels)).not.toContain('991122');
    expect((row.channels[0] as { channel: string }).channel).toBe(Channel.EMAIL);
    expect(row.metadata?._encryptedEnvelope).toBeDefined();

    const detail = await adminService.getMessageDetails(publicId);
    expect(detail?.content.subject).toBe('Secret OTP');
    expect(detail?.content.body).toContain('991122');
    expect((detail?.content.variables as Record<string, unknown>)?._encryptedEnvelope).toBeUndefined();
  });

  test('shredRecipientKey blocks dispatch and admin detail decryption cleanly', async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const team = `shred_team_${suffix}`;
    const userId = `usr_shred_${suffix}`;
    const res = await MessagingService.acceptMessage({
      team,
      userId,
      category: 'transactional',
      country: 'US',
      priority: MessagePriority.NORMAL,
      idempotencyKey: `idem_shred_${suffix}`,
      recipients: { email: 'bob.shred@example.com' },
      channels: [{ channel: Channel.EMAIL, content: { subject: 'Private', text: 'Secret' } }],
    });

    const publicId = (res.body as { messageId: string }).messageId;
    const { startDate, endDate } = computePartitionWindow(publicId);

    await payloadEncryptionManager.shredRecipientKey(recipientKeyId(team, userId));
    await processDispatchJob(publicId);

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
          gte(messageEvents.occurredAt, startDate),
          lte(messageEvents.occurredAt, endDate),
        ),
      );
    expect(events.some((e) => e.type === 'recipient.shredded')).toBe(true);

    const detail = await adminService.getMessageDetails(publicId);
    expect(detail?.recipient).toBe('[SHREDDED]');
    expect(detail?.content.subject).toBe('[SHREDDED]');
    expect(detail?.content.body).toBe('[SHREDDED]');

    const dlqRes = await DlqService.replayFailedMessages([publicId]);
    expect(dlqRes.replayedCount).toBe(0);

    const mutatedDlqRes = await DlqService.replayMutatedMessages({ messageIds: [publicId], dryRun: false });
    expect(mutatedDlqRes.replayedCount).toBe(0);
  });

  test('workers and cascade manager resolve decrypted recipients, channels, fallback, and cascade content from envelope', async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const res = await MessagingService.acceptMessage({
      team: `worker_env_team_${suffix}`,
      userId: `usr_worker_${suffix}`,
      category: 'transactional',
      country: 'US',
      priority: MessagePriority.NORMAL,
      idempotencyKey: `idem_worker_env_${suffix}`,
      recipients: { email: 'worker.secret@example.com', phone: '+14155550177' },
      channels: [{ channel: Channel.EMAIL, content: { subject: 'Worker Secret', text: 'Email Body Secret' } }],
      fallback: {
        rules: [
          {
            when: { channel: Channel.EMAIL, event: FallbackEvent.FAILED },
            send: [{ channel: Channel.SMS, content: { text: 'Fallback SMS Secret' } }],
          },
        ],
      },
      cascade: {
        enabled: true,
        steps: [
          {
            channel: Channel.EMAIL,
            content: { subject: 'Cascade Step 0 Secret', text: 'Cascade Secret Body' },
            condition: CascadeCondition.ALWAYS,
          },
        ],
      },
    });

    const publicId = (res.body as { messageId: string }).messageId;
    const { startDate, endDate } = computePartitionWindow(publicId);
    const [row] = await db
      .select()
      .from(messages)
      .where(
        and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
      );

    expect(JSON.stringify(row.fallback)).not.toContain('Secret');
    expect(JSON.stringify(row.metadata?.cascade)).not.toContain('Cascade Step 0 Secret');

    let executedCascadeContent: Record<string, unknown> | undefined;
    const executed = await CascadeManager.executeStep(publicId, 0, (step) => {
      executedCascadeContent = step.content;
    });
    expect(executed).toBe(true);
    expect(executedCascadeContent?.subject).toBe('Cascade Step 0 Secret');

    await ProviderRegistry.initializeProvider('resend', { apiKey: 're_test_env_12345' });
    const adapter = ProviderRegistry.get(Channel.EMAIL, 'resend');
    if (!adapter) throw new Error('Expected resend adapter');
    const sendSpy = spyOn(adapter, 'send').mockResolvedValue({ success: true, providerMessageId: 'prov_env_1' });
    const smsQueue = getProviderSendQueue('twilio');
    const addSpy = spyOn(smsQueue, 'add').mockResolvedValue({} as never);

    try {
      await processProviderSendJob({
        publicId,
        channel: Channel.EMAIL,
        providerId: 'resend',
        origin: AttemptOrigin.INITIAL,
        attemptNo: 1,
      });

      expect(sendSpy).toHaveBeenCalledTimes(1);
      const sendArg = sendSpy.mock.calls[0]?.[0] as {
        recipient: { email?: string };
        content: { subject?: string; text?: string };
      };
      expect(sendArg.recipient.email).toBe('worker.secret@example.com');
      expect(sendArg.content.subject).toBe('Worker Secret');

      await processFallbackRetryJob({
        publicId,
        triggerChannel: Channel.EMAIL,
        triggerEvent: 'failed',
        targetChannels: [{ channel: Channel.SMS, providerId: 'twilio' }],
      });

      expect(addSpy).toHaveBeenCalledTimes(1);
      const queuedFallback = addSpy.mock.calls[0]?.[1] as {
        recipient: { phone?: string };
        content: { text?: string };
      };
      expect(queuedFallback.recipient.phone).toBe('+14155550177');
      expect(queuedFallback.content.text).toBe('Fallback SMS Secret');
    } finally {
      sendSpy.mockRestore();
      addSpy.mockRestore();
    }
  });
});
