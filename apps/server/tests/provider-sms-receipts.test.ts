import { expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { OUTBOUND_SMS_PROVIDERS } from '@convey/shared';
import { ProviderRegistry } from '../src/modules/providers/core/provider-registry';

const id = '12345';
const fixtures: Record<string, (failed: boolean) => unknown> = {
  'afro-sms': (f) => ({ message_id: id, status: f ? 'UNDELIV' : 'DELIVRD' }),
  'burst-sms': (f) => ({ message_id: 12345, status: f ? 'hard-bounce' : 'delivered' }),
  clickatell: (f) => ({ data: { apiMessageId: id, messageStatus: f ? '005' : '004' } }),
  'cm-telecom': (f) => ({ messages: { msg: { reference: id, status: { code: f ? 3 : 2 } } } }),
  'eazy-sms': (f) => ({
    type: 'receipt',
    receipt: { type: 'ids', messageIds: [id], status: f ? 'failed' : 'delivery' },
  }),
  gupshup: (f) => ({ externalId: id, eventType: f ? 'FAILED' : 'DELIVERED' }),
  imedia: (f) => ({ referentId: id, MessageStatus: f ? 'failed' : 'delivered' }),
  'isend-sms': (f) => ({ campaignId: id, data: [{ type: 'SMS', status: f ? 'Failed' : 'Delivered' }] }),
  'isendpro-sms': (f) => ({ tracker: id, statut: f ? '2' : '0' }),
  kannel: (f) => ({ reference: id, status: f ? '2' : '1' }),
  'ring-central': (f) => ({
    type: 'SMS',
    direction: 'Outbound',
    id,
    messageStatus: f ? 'DeliveryFailed' : 'Delivered',
  }),
  'ruach-sms': (f) => ({ messageId: id, status: f ? 'EXPIRED' : 'DELIVRD' }),
  simpletexting: (f) => ({ type: f ? 'NON_DELIVERED_REPORT' : 'DELIVERY_REPORT', values: { messageId: id } }),
  'sms-central': (f) => ({ REFERENCE: id, RESULT: f ? '503' : '1' }),
  smsmode: (f) => ({ messageId: id, status: { value: f ? 'UNDELIVERABLE' : 'DELIVERED' } }),
  termii: (f) => ({ message_id: id, status: f ? 'Message Failed' : 'Delivered' }),
  unifonic: (f) => ({
    productName: 'sms',
    eventName: 'dlr',
    body: {
      messageId: id,
      finalStatus: f ? 'UNDELIV' : 'DELIVRD',
      submitUnitCount: '1',
      deliveredUnitCount: f ? '0' : '1',
    },
  }),
};
for (const providerId of OUTBOUND_SMS_PROVIDERS) {
  const mod = ProviderRegistry.getModule(providerId);
  if (!mod?.webhook?.parsePayload || !mod.webhook.verifySignature) throw Error(providerId);
  const { parsePayload, verifySignature } = mod.webhook;
  const relay = (status: string) => ({ providerId, type: 'sms.delivery', providerMessageId: id, status });
  test(`${providerId} accepts only fresh signed bytes using a provider-specific key`, async () => {
    const key = `CONVEY_WEBHOOK_SECRET_${providerId.toUpperCase().replaceAll('-', '_')}`;
    const old = process.env[key];
    const body = JSON.stringify(relay('delivered'));
    const signed = (offset: number) => {
      const ts = String(Math.floor(Date.now() / 1000) + offset);
      return new Request('https://test.invalid', {
        headers: {
          'x-convey-webhook-timestamp': ts,
          'x-convey-webhook-signature': createHmac('sha256', 'test-secret').update(`${ts}.${body}`).digest('hex'),
        },
      });
    };
    try {
      delete process.env[key];
      expect(await verifySignature(signed(0), body)).toBe(false);
      process.env[key] = 'test-secret';
      expect(await verifySignature(signed(0), body)).toBe(true);
      expect(await verifySignature(new Request('https://test.invalid'), body)).toBe(false);
      expect(await verifySignature(signed(0), `${body} `)).toBe(false);
      expect(await verifySignature(signed(-310), body)).toBe(false);
      process.env[key] = 'other';
      expect(await verifySignature(signed(0), body)).toBe(false);
    } finally {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    }
  });
  test(`${providerId} maps terminal receipts and isolates the provider and attempt`, () => {
    expect(mod.capabilities.supportsDeliveryReceipts).toBe(true);
    const fixture = fixtures[providerId];
    if (!fixture) expect(['maqsam', 'mobishastra', 'sendchamp']).toContain(providerId);
    for (const status of ['delivered', 'failed'] as const) {
      const mock = mod.mock?.buildWebhookPayload?.({
        eventType: status,
        providerMessageId: id,
        recipient: '+12025550123',
      });
      for (const payload of [mock?.payload, relay(status), ...(fixture ? [fixture(status === 'failed')] : [])]) {
        const events = parsePayload([null, payload, payload, {}, false]);
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({ providerId, providerMessageId: id, normalizedStatus: status });
      }
    }
    expect(
      parsePayload([relay('failed'), relay('delivered'), relay('failed')]).map((e) => String(e.normalizedStatus)),
    ).toEqual(['delivered']);
    expect(
      parsePayload([
        { ...relay('delivered'), providerId: 'other' },
        relay('queued'),
        relay('sent'),
        { ...relay('failed'), providerMessageId: Number.MAX_SAFE_INTEGER + 1 },
        { ...relay('failed'), providerMessageId: ['x'] },
        { id, status: 'accepted' },
      ]),
    ).toEqual([]);
  });
}
test('network acceptance, partial, ambiguous and inbound results are ignored', () => {
  for (const [provider, payload] of Object.entries({
    clickatell: { data: { apiMessageId: id, messageStatus: '003' } },
    smsmode: { messageId: id, status: { value: 'DELIVERED_TO_NETWORK' } },
    'sms-central': { REFERENCE: id, RESULT: 0 },
    'isend-sms': { campaignId: id, data: Array(2).fill({ type: 'SMS', status: 'Delivered' }) },
    'ring-central': { type: 'SMS', direction: 'Inbound', id, messageStatus: 'Delivered' },
    unifonic: {
      eventName: 'dlr',
      productName: 'sms',
      body: { messageId: id, finalStatus: 'DELIVRD', submitUnitCount: 2, deliveredUnitCount: 1 },
    },
    kannel: { reference: id, status: 8 },
  }))
    expect(ProviderRegistry.getModule(provider)?.adapter.parseWebhook?.(payload)).toEqual([]);
});
