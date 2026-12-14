import type { CascadeConfig, ChannelRequest, Recipients } from '../modules/messaging/messaging.types';
import { type EncryptedPayload, payloadEncryptionManager } from './payload-encryption';

/**
 * Redacts recipient contact identifiers for safe storage in plaintext DB columns and support views.
 */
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
  if (
    src.slack &&
    typeof src.slack === 'object' &&
    typeof (src.slack as { channelId?: string }).channelId === 'string'
  ) {
    const ch = (src.slack as { channelId: string }).channelId;
    masked.slack = { channelId: `${ch.slice(0, 2)}****` };
  }
  return masked;
}

/**
 * Strips message content from channel requests, retaining only channel routing metadata.
 */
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

/**
 * Strips content payloads from fallback rules and targetChannels while preserving rule triggers.
 */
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

/**
 * Strips message content from cascade steps while retaining step routing/timing metadata.
 */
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

/**
 * Decrypts and validates the AES-256-GCM `_encryptedEnvelope` stored on a message record.
 */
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
