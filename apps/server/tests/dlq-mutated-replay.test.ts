import { describe, expect, it } from 'bun:test';
import { and, eq, gte, lte } from 'drizzle-orm';
import { db, queryClient } from '../src/db';
import { messages } from '../src/db/schema';
import { app } from '../src/index';
import { DlqService } from '../src/modules/messaging/dlq.service';
import { computePartitionWindow, MessagingService } from '../src/modules/messaging/messaging.service';
import { CascadeCondition, Channel, MessagePriority, MessageState } from '../src/modules/messaging/messaging.types';
import { type EncryptedPayload, payloadEncryptionManager } from '../src/utils/payload-encryption';
import { decryptMessageEnvelope } from '../src/utils/pii-redaction';
import { createFreshTestDb } from './helpers/fresh-db-runner';

describe('DLQ Mutated Replay & Sandbox Station API', () => {
  it('should support dry-run simulation of mutated DLQ replay', async () => {
    const freshDb = await createFreshTestDb();

    // 1. Create message
    const sendRes = await app.fetch(
      new Request('http://localhost/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: `dlq-mutate-${Date.now()}`,
          userId: 'user_dlq_001',
          team: 'payments-team',
          category: 'PAYMENTS',
          country: 'US',
          priority: MessagePriority.NORMAL,
          recipients: { email: 'bad-email@invalid-domain-xyz.com' },
          channels: [{ channel: Channel.EMAIL, content: { subject: 'Payment Failed', text: 'Retry card' } }],
        }),
      }),
    );

    const sendBody = (await sendRes.json()) as { messageId: string };
    const messageId = sendBody.messageId;

    expect(sendRes.status).toBe(202);
    await queryClient`UPDATE messages SET state = 'failed', completed_at = now() WHERE public_id = ${messageId} AND created_at >= now() - interval '1 hour'`;

    // 2. Perform dry-run mutated replay
    const dryRunRes = await app.fetch(
      new Request('http://localhost/v1/dlq/replay-mutated', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageIds: [messageId],
          mutations: {
            recipients: { email: 'corrected.email@valid.com' },
          },
          isSandbox: true,
          dryRun: true,
        }),
      }),
    );

    expect(dryRunRes.status).toBe(200);
    const dryRunBody = (await dryRunRes.json()) as {
      replayedCount: number;
      dryRunResults: Array<{ status: string; simulatedProvider: string }>;
    };
    expect(dryRunBody.replayedCount).toBe(1);
    expect(dryRunBody.dryRunResults).toBeDefined();
    expect(dryRunBody.dryRunResults[0].status).toBe('SIMULATED_ACCEPTANCE');
    expect(dryRunBody.dryRunResults[0].simulatedProvider).toBe('sandbox');

    // 3. Perform live mutated replay
    const replayRes = await app.fetch(
      new Request('http://localhost/v1/dlq/replay-mutated', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageIds: [messageId],
          mutations: {
            recipients: { email: 'corrected.email@valid.com' },
          },
          isSandbox: false,
          dryRun: false,
        }),
      }),
    );

    expect(replayRes.status).toBe(200);
    const replayBody = (await replayRes.json()) as { replayedCount: number; messageIds: string[] };
    expect(replayBody.replayedCount).toBe(1);
    expect(replayBody.messageIds).toContain(messageId);

    const [updatedMsg] = await db.select().from(messages).where(eq(messages.publicId, messageId));
    const envelope = (updatedMsg?.metadata as { _encryptedEnvelope?: EncryptedPayload } | undefined)
      ?._encryptedEnvelope;
    expect(envelope).toBeDefined();
    const decrypted = await payloadEncryptionManager.decryptPayload<{ recipients: { email: string } }>(
      envelope as EncryptedPayload,
    );
    expect(decrypted.recipients.email).toBe('corrected.email@valid.com');

    await freshDb.cleanup();
  });

  it('strips mutated cascade content from plaintext metadata, protects _ keys, and encrypts mutated cascade in envelope', async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const accepted = await MessagingService.acceptMessage({
      idempotencyKey: `dlq-cascade-mutate-${suffix}`,
      userId: `usr_dlq_cascade_${suffix}`,
      team: `dlq_cascade_team_${suffix}`,
      category: 'transactional',
      country: 'US',
      priority: MessagePriority.NORMAL,
      recipients: { email: 'orig.secret@example.com' },
      channels: [{ channel: Channel.EMAIL, content: { subject: 'Original Subject', text: 'Original Secret' } }],
      cascade: {
        enabled: true,
        steps: [
          {
            channel: Channel.EMAIL,
            content: { subject: 'Initial Step Subject', text: 'Initial Step Secret' },
            condition: CascadeCondition.ALWAYS,
          },
        ],
      },
    });
    const publicId = (accepted.body as { messageId: string }).messageId;
    const { startDate, endDate } = computePartitionWindow(publicId);

    await db
      .update(messages)
      .set({ state: MessageState.FAILED, completedAt: new Date() })
      .where(
        and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
      );

    const replayResult = await DlqService.replayMutatedMessages({
      messageIds: [publicId],
      mutations: {
        metadata: {
          customTag: 'replayed-tag',
          _budgetExecutionId: 'spoofed-budget-id',
          _injectedInternal: 'should-be-ignored',
          cascade: {
            enabled: true,
            steps: [
              {
                channel: Channel.SMS,
                delayMs: 500,
                condition: CascadeCondition.ALWAYS,
                content: { text: 'Mutated Cascade Secret OTP 778899' },
              },
            ],
          },
        },
      },
      dryRun: false,
    });

    expect(replayResult.replayedCount).toBe(1);

    const [updated] = await db
      .select()
      .from(messages)
      .where(
        and(eq(messages.publicId, publicId), gte(messages.createdAt, startDate), lte(messages.createdAt, endDate)),
      );
    const meta = updated.metadata as Record<string, unknown>;
    expect(meta.customTag).toBe('replayed-tag');
    expect(meta._injectedInternal).toBeUndefined();
    expect(meta._budgetExecutionId).toBeDefined();
    expect(meta._budgetExecutionId).not.toBe('spoofed-budget-id');

    const plaintextCascade = meta.cascade as { enabled?: boolean; steps?: Array<Record<string, unknown>> };
    expect(plaintextCascade?.enabled).toBe(true);
    expect(plaintextCascade?.steps?.[0]?.channel).toBe(Channel.SMS);
    expect(plaintextCascade?.steps?.[0]?.content).toBeUndefined();
    expect(JSON.stringify(plaintextCascade)).not.toContain('Mutated Cascade Secret OTP 778899');

    const decrypted = await decryptMessageEnvelope(updated);
    expect(decrypted.cascade?.steps[0]?.channel).toBe(Channel.SMS);
    expect((decrypted.cascade?.steps[0]?.content as Record<string, unknown>)?.text).toBe(
      'Mutated Cascade Secret OTP 778899',
    );
  });
});
