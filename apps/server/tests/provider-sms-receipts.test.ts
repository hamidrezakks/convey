import { expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { OUTBOUND_SMS_PROVIDERS } from '@convey/shared';
import { ProviderRegistry } from '../src/modules/providers/core/provider-registry';
import { NormalizedStatus } from '../src/modules/providers/core/provider-types';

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
  mobishastra: (f) => ({ message_id: id, dlr_status: f ? 'UNDELIV' : 'DELIVRD', dlr_time: '2026-12-17T10:31:00Z' }),
  sendchamp: (f) => ({ service: 'sms', sms_uid: 'uid', reference: id, status: f ? 'failed' : 'delivered' }),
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
    if (!fixture) expect(providerId).toBe('maqsam');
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

test('Sendchamp matches the documented send reference and ignores other services and intermediate states', () => {
  const adapter = ProviderRegistry.getModule('sendchamp')?.adapter;
  const reference = 'MN-SMS-ad51fcd1-8257-4fc5-b6df-11cf2ddcdfac';
  const response = {
    code: 200,
    status: 'success',
    data: { id: 'uid', reference, status: 'processing', business_id: 'shared' },
  };
  const send = adapter?.transformResponse?.(response, 200);
  expect(send?.providerMessageId).toBe(reference);
  const report = { service: 'sms', sms_uid: 'uid', reference, status: 'delivered' };
  expect(adapter?.parseWebhook?.(report)?.[0].providerMessageId).toBe(send?.providerMessageId);
  expect(adapter?.parseWebhook?.({ ...report, reference: undefined })?.[0].providerMessageId).toBe('uid');
  for (const status of ['expired', 'rejected', 'low funds', 'FAILED'])
    expect(adapter?.parseWebhook?.({ ...report, status })?.[0].normalizedStatus).toBe(NormalizedStatus.FAILED);
  for (const status of ['success', 'pending', 'processing', 'sent', 'unknown'])
    expect(adapter?.parseWebhook?.({ ...report, status })).toEqual([]);
  expect(adapter?.parseWebhook?.({ ...report, service: 'voice' })).toEqual([]);
  expect(adapter?.parseWebhook?.({ ...report, sms_uid: undefined })).toEqual([]);
  expect(
    adapter?.transformResponse?.({ ...response, data: { business_id: 'shared' } }, 200)?.providerMessageId,
  ).toBeUndefined();
  expect(
    adapter?.transformResponse?.({ ...response, data: { ...response.data, status: 'rejected' } }, 200)?.success,
  ).toBe(false);
});

test('MobiShastra retains the single JSON acknowledgement ID and rejects ambiguous responses', () => {
  const adapter = ProviderRegistry.getModule('mobishastra')?.adapter;
  const record = { msg_id: '001234', number: '12025550123', response: 'send success' };
  const result = (body: unknown) => adapter?.transformResponse?.(body, 200, JSON.stringify(body));
  expect(result([record])?.providerMessageId).toBe(record.msg_id);
  expect(result([record, record])?.success).toBe(false);
  expect(result([{ ...record, response: 'failed' }])?.success).toBe(false);
  expect(adapter?.transformResponse?.(undefined, 200, '[{')?.success).toBe(false);
});

for (const provider of ['maqsam', 'mobishastra']) {
  test(`${provider} accepts only configured account paths and non-overlapping outcomes`, () => {
    const key = `CONVEY_SMS_RECEIPT_MAP_${provider.toUpperCase()}`;
    const previous = process.env[key];
    const parse = ProviderRegistry.getModule(provider)?.webhook?.parsePayload;
    const config = { id: 'report.key', status: 'report.code', delivered: ['10'], failed: ['40'] };
    const payload = { report: { key: '00123', code: 10 }, status: 'delivered' };
    try {
      for (const bad of [
        '',
        'bad json',
        JSON.stringify({ ...config, failed: ['10'] }),
        JSON.stringify({ ...config, id: 'report..key' }),
      ]) {
        process.env[key] = bad;
        expect(parse?.(payload)).toEqual([]);
      }
      process.env[key] = JSON.stringify(config);
      expect(parse?.(payload)?.[0]).toMatchObject({ providerMessageId: '00123', normalizedStatus: 'delivered' });
      expect(parse?.({ report: { key: '123', code: 40 } })?.[0].normalizedStatus).toBe(NormalizedStatus.FAILED);
      expect(parse?.({ report: { key: '123', code: 0 }, status: 'delivered' })).toEqual([]);
      expect(parse?.({ report: Object.create(payload.report) })).toEqual([]);
    } finally {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
  });
}

test('MobiShastra uses the send ID and exact DLR codes unless the account overrides the format', () => {
  const adapter = ProviderRegistry.getModule('mobishastra')?.adapter;
  const key = 'CONVEY_SMS_RECEIPT_MAP_MOBISHASTRA';
  const previous = process.env[key];
  try {
    delete process.env[key];
    const ack = [{ msg_id: '001234', number: '12025550123', response: 'send success' }];
    const send = adapter?.transformResponse?.(ack, 200, JSON.stringify(ack));
    const receipt = { message_id: '001234', dlr_status: 'DELIVRD' };
    expect(adapter?.parseWebhook?.(receipt)?.[0]).toMatchObject({
      providerMessageId: send?.providerMessageId,
      normalizedStatus: 'delivered',
    });
    for (const dlr_status of ['UNDELIV', 'undelivered', 'EXPIRED', 'failed'])
      expect(adapter?.parseWebhook?.({ ...receipt, dlr_status })?.[0].normalizedStatus).toBe(NormalizedStatus.FAILED);
    for (const dlr_status of ['DLR_NOT_RECV', 'sent', 'pending', 'UNKNOWN', 'not delivered'])
      expect(adapter?.parseWebhook?.({ ...receipt, dlr_status })).toEqual([]);
    expect(
      adapter?.parseWebhook?.([
        ...ack,
        { msg_id: '001234', dlr_status: 'DELIVRD' },
        { message_id: '001234', status: 'delivered' },
      ]),
    ).toEqual([]);
    process.env[key] = 'invalid';
    expect(adapter?.parseWebhook?.(receipt)).toEqual([]);
    process.env[key] = JSON.stringify({ id: 'message_id', status: 'dlr_status', delivered: ['OK'], failed: ['ERROR'] });
    expect(adapter?.parseWebhook?.(receipt)).toEqual([]);
    expect(adapter?.parseWebhook?.({ ...receipt, dlr_status: 'OK' })?.[0].normalizedStatus).toBe(
      NormalizedStatus.DELIVERED,
    );
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
});
