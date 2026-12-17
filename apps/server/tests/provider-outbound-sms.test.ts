import { describe, expect, spyOn, test } from 'bun:test';
import { COMPLETE_88_PROVIDER_CATALOG, OUTBOUND_SMS_PROVIDERS } from '@convey/shared';
import { ProviderRegistry } from '../src/modules/providers/core/provider-registry';
import { Channel, ErrorCategory } from '../src/modules/providers/core/provider-types';

const phone = '12025550123';
const text = 'Test + & ?';
const sms = { recipient: { phone: `+${phone}` }, content: { text } };
const basic = 'Basic dXNlcjpzZWNyZXQ=';
const bearer = { Authorization: 'Bearer secret' };
const accept = { Accept: 'application/json' };
const apiKey = 'secret';
const senderId = 'Notify';
const from = 'Notify';
const username = 'user';
const password = 'secret';
const digits = '12345';

interface Fixture {
  config: Record<string, string>;
  url: string;
  headers?: Record<string, string>;
  format?: 'form' | 'multipart' | 'text';
  payload: unknown;
  status?: number;
  success: unknown;
  failure: unknown;
  reference?: 'cm' | 'tracker' | 'REFERENCE' | 'none';
}

// Independent wire fixtures, including HTTP-success bodies that did not accept one message.
const fixtures: Record<string, Fixture> = {
  'eazy-sms': {
    config: { apiKey, channelId: 'channel@sms.eazy.im' },
    url: 'https://api.eazy.im/v3/channels/channel@sms.eazy.im/messages/12025550123@sms.eazy.im',
    headers: bearer,
    payload: { message: { type: 'text', text } },
    success: { id: digits },
    failure: { error: 'channel unavailable', id: digits },
  },
  imedia: {
    config: { token: 'secret', senderId },
    url: 'https://api.mobilebranding.vn/api/SMSBrandname/SendSMS',
    headers: { token: 'secret' },
    payload: {
      to: '+12025550123',
      from: 'Notify',
      message: text,
      scheduled: '',
      requestId: '',
      useUnicode: 1,
      type: 1,
    },
    success: { errorCode: '000', referentId: digits },
    failure: { errorCode: '001', errorMessage: 'rejected', referentId: digits },
  },
  'ruach-sms': {
    config: { apiKey, clientId: 'customer', senderId },
    url: 'https://app.notify.ng/api/v2/SendSMS',
    payload: {
      ApiKey: 'secret',
      ClientId: 'customer',
      MobileNumbers: phone,
      SenderId: 'Notify',
      Message: text,
      Is_Flash: false,
      Is_Unicode: false,
    },
    success: { ErrorCode: 0, Data: [{ MessageId: digits, MobileNumber: phone }] },
    failure: { ErrorCode: 3, Data: [{ MessageId: digits }] },
  },
  'afro-sms': {
    config: { apiKey, senderId },
    url: 'https://api.afromessage.com/api/send',
    headers: bearer,
    payload: { to: '+12025550123', message: text, sender: 'Notify' },
    success: { acknowledge: 'success', response: { message_id: digits } },
    failure: { acknowledge: 'error', response: { message_id: digits } },
  },
  'burst-sms': {
    config: { apiKey: 'user', apiSecret: 'secret' },
    url: 'https://api.transmitsms.com/send-sms.json',
    headers: { Authorization: basic },
    format: 'multipart',
    payload: { message: text, to: phone },
    success: { message_id: 12345, recipients: 1, error: { code: 'SUCCESS' } },
    failure: { message_id: 12345, recipients: 0, error: { code: 'INVALID_NUMBER' } },
  },
  clickatell: {
    config: { apiKey },
    url: 'https://api.clickatell.com/rest/message',
    headers: { ...bearer, ...accept, 'X-Version': '1' },
    status: 202,
    payload: { text, to: [phone] },
    success: { data: { message: [{ accepted: true, apiMessageId: digits }] } },
    failure: { data: { message: [{ accepted: true, apiMessageId: digits }, { accepted: false }] } },
  },
  'cm-telecom': {
    config: { productToken: 'secret', from },
    url: 'https://gw.messaging.cm.com/v1.0/message',
    status: 201,
    payload: {
      messages: {
        authentication: { productToken: 'secret' },
        msg: [
          {
            from: 'Notify',
            to: [{ number: '+12025550123' }],
            body: { type: 'auto', content: text },
            allowedChannels: ['SMS'],
          },
        ],
      },
    },
    success: { statusCode: 201, details: [{ status: 'Accepted', parts: 1 }] },
    failure: { statusCode: 201, details: [{ status: 'Accepted' }, { status: 'Rejected' }] },
    reference: 'cm',
  },
  gupshup: {
    config: { userId: 'user', password, mask: 'Notify' },
    url: 'https://enterprise.smsgupshup.com/GatewayAPI/rest',
    format: 'form',
    payload: {
      userid: 'user',
      password: 'secret',
      send_to: phone,
      msg: text,
      mask: 'Notify',
      method: 'sendMessage',
      msg_type: 'text',
      v: '1.1',
    },
    success: 'success | 12025550123 | 12345',
    failure: 'error | 12025550123 | 12345',
  },
  'isend-sms': {
    config: { apiKey, senderId: '33' },
    url: 'https://www.isendsms.com/api/v1/messages/send',
    headers: { ...bearer, ...accept },
    status: 201,
    payload: {
      sender_ids: ['33'],
      mobile_numbers: ['+12025550123'],
      type: 'SMS',
      message: text,
      recurring: false,
      delivery_report: true,
    },
    success: { id: 12345, status: 'Processed', type: 'SMS' },
    failure: { id: 12345, type: 'SMS', status: 'Failed' },
  },
  'isendpro-sms': {
    config: { apiKey, sender: 'Notify' },
    url: 'https://apirest.isendpro.com/cgi-bin/sms',
    payload: { keyid: 'secret', emetteur: 'Notify', num: phone, sms: text },
    success: { etat: { etat: [{ code: '0', tel: phone }] } },
    failure: { etat: { etat: [{ code: '21', tel: phone }] } },
    reference: 'tracker',
  },
  kannel: {
    config: { username, password, from, gatewayUrl: 'https://kannel.test/cgi-bin/sendsms' },
    url: 'https://kannel.test/cgi-bin/sendsms',
    format: 'text',
    status: 202,
    headers: {
      'X-Kannel-Username': 'user',
      'X-Kannel-Password': 'secret',
      'X-Kannel-From': 'Notify',
      'X-Kannel-To': '+12025550123',
    },
    payload: text,
    success: '0: Accepted for delivery',
    failure: '3: Authorization failed',
    reference: 'none',
  },
  maqsam: {
    config: { accessKeyId: 'user', accessSecret: 'secret', senderId },
    url: 'https://api.maqsam.com/v2/sms',
    headers: { Authorization: basic },
    payload: { to: '+12025550123', message: text, sender: 'Notify' },
    success: { message: { identifier: digits } },
    failure: { error: 'Invalid sender', message: { identifier: digits } },
  },
  mobishastra: {
    config: { username, password, senderId },
    url: 'https://mshastra.com/sendsms_api_json.aspx',
    payload: [{ user: 'user', pwd: 'secret', sender: 'Notify', number: phone, msg: text, language: 'English' }],
    success:
      '<response><message><msg_id>12345</msg_id><number>12025550123</number><str_response>Send Successful</str_response></message></response>',
    failure:
      '<response><message><msg_id>12345</msg_id><number>12025550123</number><str_response>Failed</str_response></message></response>',
  },
  'ring-central': {
    config: {
      clientId: 'user',
      clientSecret: 'secret',
      serverUrl: 'https://platform.ringcentral.com',
      jwtToken: 'assertion',
      from: '+12025550124',
    },
    url: 'https://platform.ringcentral.com/restapi/v1.0/account/~/extension/~/sms',
    headers: { Authorization: 'Bearer access' },
    payload: { from: { phoneNumber: '+12025550124' }, to: [{ phoneNumber: '+12025550123' }], text },
    success: { id: 12345, messageStatus: 'Queued' },
    failure: { id: 12345, messageStatus: 'SendingFailed' },
  },
  sendchamp: {
    config: { publicKey: 'secret', routeId: 'dnd', senderName: 'Notify' },
    url: 'https://api.sendchamp.com/api/v1/sms/send',
    headers: { ...bearer, ...accept },
    payload: { to: [phone], message: text, sender_name: 'Notify', route: 'dnd' },
    success: { status: 'success', data: { id: digits, reference: digits, status: 'processing' } },
    failure: { status: 'error', data: { id: digits, reference: digits, status: 'processing' } },
  },
  simpletexting: {
    config: { apiKey, from: '+12025550124' },
    url: 'https://api-app2.simpletexting.com/v2/api/messages',
    headers: bearer,
    payload: { contactPhone: '+12025550123', accountPhone: '+12025550124', mode: 'SINGLE_SMS_STRICTLY', text },
    success: { id: digits },
    failure: { id: digits, status: 'FAILED' },
  },
  'sms-central': {
    config: { username, password, from },
    url: 'https://my.smscentral.com.au/api/v3.0',
    format: 'form',
    payload: {
      USERNAME: 'user',
      PASSWORD: 'secret',
      ORIGINATOR: 'Notify',
      RECIPIENT: phone,
      ACTION: 'send',
      MESSAGE_TEXT: text,
    },
    success: '0',
    failure: '532',
    reference: 'REFERENCE',
  },
  smsmode: {
    config: { accessToken: 'secret', from },
    url: 'https://rest.smsmode.com/sms/v1/messages',
    headers: { 'X-Api-Key': 'secret', ...accept },
    status: 201,
    payload: { from: 'Notify', recipient: { to: phone }, body: { text } },
    success: { messageId: digits, status: { value: 'ENROUTE' } },
    failure: { messageId: digits, status: { value: 'REJECTED' } },
  },
  termii: {
    config: { apiKey, senderId },
    url: 'https://v3.api.termii.com/api/sms/send',
    payload: { sms: text, to: phone, from: 'Notify', channel: 'generic', type: 'plain', api_key: 'secret' },
    success: { code: 'ok', message_id: digits },
    failure: { code: 'bad_request', message_id: digits },
  },
  unifonic: {
    config: { appSid: 'secret', senderId },
    url: 'https://el.cloud.unifonic.com/rest/SMS/messages',
    format: 'form',
    headers: accept,
    payload: {
      AppSid: 'secret',
      SenderID: 'Notify',
      Recipient: phone,
      Body: text,
      responseType: 'JSON',
      async: 'false',
    },
    success: { success: true, errorCode: 'ER-00', data: { MessageID: 12345, Status: 'Sent' } },
    failure: { success: false, errorCode: 'ER-04', data: { MessageID: 12345, Status: 'Sent' } },
  },
};

for (const [id, f] of Object.entries(fixtures)) {
  const mod = ProviderRegistry.getModuleByChannel(Channel.SMS, id);
  if (!mod) throw new Error(id);
  const { adapter } = mod;
  describe(id, () => {
    test('validates each credential and rejects bulk, media and invalid destinations before HTTP', async () => {
      const fetch = spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected network'));
      try {
        expect(adapter.hasSetup?.(f.config)).toBe(true);
        for (const key of Object.keys(f.config)) {
          const config = { ...f.config, [key]: ' ' };
          expect(adapter.hasSetup?.(config)).toBe(false);
          expect((await adapter.send(sms, config)).error?.code).toBe('MISSING_CREDENTIALS');
        }
        for (const phone of ['abc', ['+12025550123', '+12025550124'], '12345678,99999999']) {
          expect((await adapter.send({ ...sms, recipient: { phone } }, f.config)).error?.code).toBe(
            'INVALID_RECIPIENT',
          );
        }
        expect((await adapter.send({ ...sms, content: { text, mediaUrl: ['test'] } }, f.config)).error?.code).toBe(
          'INVALID_PAYLOAD',
        );
        expect(fetch).not.toHaveBeenCalled();
      } finally {
        fetch.mockRestore();
      }
    });
    test('submits one authenticated message with the exact vendor payload', async () => {
      const fetch = spyOn(globalThis, 'fetch');
      try {
        if (id === 'ring-central') fetch.mockResolvedValueOnce(Response.json({ access_token: 'access' }));
        const status = f.status ?? 200;
        fetch.mockResolvedValueOnce(
          typeof f.success === 'string' ? new Response(f.success, { status }) : Response.json(f.success, { status }),
        );
        const result = await adapter.send(sms, { ...f.config, baseUrl: 'https://untrusted.invalid' });
        expect(result.success).toBe(true);
        const expected = structuredClone(f.payload) as Record<string, unknown>;
        if (f.reference && f.reference !== 'none') {
          expect(result.providerMessageId).toMatch(/^[a-f0-9]{20}$/);
          if (f.reference === 'cm')
            (expected.messages as { msg: Record<string, unknown>[] }).msg[0].reference = result.providerMessageId;
          else expected[f.reference] = result.providerMessageId;
        } else expect(result.providerMessageId).toBe(f.reference === 'none' ? undefined : digits);
        expect(fetch).toHaveBeenCalledTimes(id === 'ring-central' ? 2 : 1);
        if (id === 'ring-central') {
          const [url, init] = fetch.mock.calls[0];
          expect(url).toBe('https://platform.ringcentral.com/restapi/oauth/token');
          expect(init?.method).toBe('POST');
          expect(new Headers(init?.headers).get('Authorization')).toBe(basic);
          expect<unknown>(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: 'assertion',
          });
        }
        const [url, init] = fetch.mock.calls[fetch.mock.calls.length - 1];
        expect(url).toBe(f.url);
        expect(init?.method).toBe('POST');
        expect(init?.redirect).toBe('error');
        expect(init?.signal).toBeDefined();
        const headers = new Headers(init?.headers);
        for (const [key, value] of Object.entries(f.headers ?? {})) expect(headers.get(key)).toBe(value);
        if (f.format === 'multipart') {
          if (!(init?.body instanceof FormData)) throw new Error('Expected multipart body');
          expect<unknown>(Object.fromEntries(init.body.entries())).toEqual(expected);
        } else if (f.format === 'form') {
          expect(headers.get('content-type')).toBe('application/x-www-form-urlencoded');
          expect<unknown>(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual(expected);
        } else if (f.format === 'text') {
          expect(headers.get('content-type')).toContain('text/plain');
          expect<unknown>(init?.body).toBe(f.payload);
        } else {
          expect(headers.get('content-type')).toBe('application/json');
          expect(JSON.parse(String(init?.body))).toEqual(expected);
        }
      } finally {
        fetch.mockRestore();
      }
    });
    test('rejects malformed and negative acknowledgements, preserves HTTP errors and never retries uncertain submissions', async () => {
      for (const body of [null, {}, '<html>invalid</html>', f.failure]) {
        expect(adapter.transformResponse?.(body, f.status ?? 200)?.success).toBe(false);
      }
      const fetch = spyOn(globalThis, 'fetch');
      try {
        for (const [status, category] of [
          [401, ErrorCategory.PERMANENT],
          [408, ErrorCategory.UNKNOWN],
          [504, ErrorCategory.UNKNOWN],
          [429, ErrorCategory.RATE_LIMITED],
          [503, ErrorCategory.TRANSIENT],
          [0, ErrorCategory.UNKNOWN],
        ] as const) {
          if (id === 'ring-central') fetch.mockResolvedValueOnce(Response.json({ access_token: 'access' }));
          if (status) fetch.mockResolvedValueOnce(new Response('secret', { status }));
          else fetch.mockRejectedValueOnce(new DOMException('secret', 'TimeoutError'));
          const result = await adapter.send(sms, f.config);
          expect(result.success).toBe(false);
          expect(result.error?.category).toBe(category);
          expect(JSON.stringify(result)).not.toContain('secret');
        }
        expect(fetch).toHaveBeenCalledTimes(id === 'ring-central' ? 12 : 6);
      } finally {
        fetch.mockRestore();
      }
    });
  });
}
test('only dedicated gateway origins may receive credentials', () => {
  const adapter = ProviderRegistry.getModule('ring-central')?.adapter;
  expect(adapter?.hasSetup?.({ ...fixtures['ring-central'].config, serverUrl: 'https://other.example' })).toBe(false);
  expect(
    ProviderRegistry.getModule('kannel')?.adapter.hasSetup?.({
      ...fixtures.kannel.config,
      gatewayUrl: 'http://insecure.test/sendsms',
    }),
  ).toBe(false);
});
test('catalog examples match the vendor credential sets', () => {
  expect(Object.keys(fixtures).sort()).toEqual([...OUTBOUND_SMS_PROVIDERS].sort());
  for (const id of Object.keys(fixtures)) {
    const credentials = COMPLETE_88_PROVIDER_CATALOG.find((p) => p.id === id)?.defaultCredentials;
    expect(ProviderRegistry.hasSetup(id, credentials, Channel.SMS), id).toBe(true);
    expect(ProviderRegistry.isWorkable(id, credentials, Channel.SMS), id).toBe(true);
  }
});
test('RingCentral never submits after a failed or malformed token exchange', async () => {
  const fetch = spyOn(globalThis, 'fetch');
  try {
    for (const response of [
      Response.json({ error: 'unauthorized' }, { status: 401 }),
      Response.json({}),
      new Response('<html>'),
    ]) {
      fetch.mockResolvedValueOnce(response);
      const result = await ProviderRegistry.getModule('ring-central')?.adapter.send(
        sms,
        fixtures['ring-central'].config,
      );
      expect(result?.success).toBe(false);
    }
    expect(fetch).toHaveBeenCalledTimes(3);
    for (const [url] of fetch.mock.calls) expect(url).toBe('https://platform.ringcentral.com/restapi/oauth/token');
  } finally {
    fetch.mockRestore();
  }
});
test('MobiShastra uses big-endian Unicode hex for non-ASCII SMS', async () => {
  const fetch = spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('error'));
  try {
    await ProviderRegistry.getModule('mobishastra')?.adapter.send(
      { ...sms, content: { text: 'Aب' } },
      fixtures.mobishastra.config,
    );
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject([{ language: 'Unicode', msg: '00410628' }]);
  } finally {
    fetch.mockRestore();
  }
});
test('Eazy requires the SMS channel and supports an approved sender override', async () => {
  const adapter = ProviderRegistry.getModule('eazy-sms')?.adapter;
  for (const channelId of ['../send@sms.eazy.im', 'acct@whatsapp.eazy.im', 'channel?test@sms.eazy.im', '']) {
    expect(adapter?.hasSetup?.({ apiKey, channelId, senderId })).toBe(false);
  }
  const fetch = spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({ id: 'eazy-id' }));
  try {
    const result = await adapter?.send(sms, {
      EAZYSMS_API_KEY: apiKey,
      EAZYSMS_CHANNEL_ID: 'acct@sms.eazy.im',
      EAZYSMS_SENDER_ID: 'Notice',
    });
    expect(result?.providerMessageId).toBe('eazy-id');
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      message: { text, type: 'text' },
      senderId: 'Notice',
    });
  } finally {
    fetch.mockRestore();
  }
});
test('iMedia rejects legacy passwords and incomplete acknowledgements', () => {
  const adapter = ProviderRegistry.getModule('imedia')?.adapter;
  expect(adapter?.hasSetup?.({ IMEDIA_USER_NAME: 'user', IMEDIA_PASSWORD: 'secret', IMEDIA_SENDER_ID: senderId })).toBe(
    false,
  );
  expect(adapter?.transformResponse?.({ errorCode: '000' }, 200).success).toBe(false);
  expect(adapter?.transformResponse?.({ errorCode: 0, referentId: digits }, 200).success).toBe(false);
});
test('Ruach requires a client ID and a single message acknowledgement, including Unicode', async () => {
  const adapter = ProviderRegistry.getModule('ruach-sms')?.adapter;
  expect(adapter?.hasSetup?.({ apiKey, senderId })).toBe(false);
  for (const Data of [[], [{}], [{ MessageId: 'first' }, { MessageId: 'second' }]]) {
    expect(adapter?.transformResponse?.({ ErrorCode: 0, Data }, 200).success).toBe(false);
  }
  const fetch = spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    Response.json({ ErrorCode: '0', Data: [{ MessageId: 'test-id' }] }),
  );
  try {
    const result = await adapter?.send(
      { ...sms, content: { text: 'Ẹ káàbọ̀' } },
      { RUACH_SMS_API_KEY: apiKey, RUACH_SMS_CLIENT_ID: 'client', RUACH_SMS_SENDER_ID: senderId },
    );
    expect(result?.providerMessageId).toBe('test-id');
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      ClientId: 'client',
      Is_Unicode: true,
      MobileNumbers: phone,
    });
  } finally {
    fetch.mockRestore();
  }
});

for (const [id, key, field] of [
  ['afro-sms', 'AFROSMS_RECEIPT_URL', 'callback'],
  ['burst-sms', 'BURST_SMS_RECEIPT_URL', 'dlr_callback'],
  ['smsmode', 'SMSMODE_RECEIPT_URL', 'callbackUrlStatus'],
  ['kannel', 'KANNEL_RECEIPT_URL', ''],
]) {
  test(`${id} sends the configured HTTPS receipt gateway`, async () => {
    const adapter = ProviderRegistry.getModule(id)?.adapter;
    if (!adapter) throw Error(id);
    const f = fixtures[id];
    const url = 'https://relay.example.com/sms';
    expect(adapter.hasSetup?.({ ...f.config, [key]: 'http://insecure.example' })).toBe(false);
    const fetch = spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(typeof f.success === 'string' ? f.success : JSON.stringify(f.success), { status: f.status ?? 200 }),
    );
    try {
      const result = await adapter.send(sms, { ...f.config, [key]: url });
      expect(result.success).toBe(true);
      const init = fetch.mock.calls[0][1];
      if (id === 'kannel') {
        expect(result.providerMessageId).toMatch(/^[a-f0-9]{20}$/);
        const headers = new Headers(init?.headers);
        expect(headers.get('X-Kannel-DLR-Mask')).toBe('3');
        expect(headers.get('X-Kannel-DLR-Url')).toBe(`${url}?reference=${result.providerMessageId}&status=%d`);
      } else
        expect(init?.body instanceof FormData ? init.body.get(field) : JSON.parse(String(init?.body))[field]).toBe(url);
    } finally {
      fetch.mockRestore();
    }
  });
}
