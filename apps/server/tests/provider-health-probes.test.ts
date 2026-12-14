import { afterEach, describe, expect, test } from 'bun:test';
import { SlackChatAdapter } from '../src/modules/providers/chat/slack/slack.adapter';
import { ProviderRegistry } from '../src/modules/providers/core/provider-registry';
import { PostmarkEmailAdapter } from '../src/modules/providers/email/postmark/postmark.adapter';
import { ResendEmailAdapter } from '../src/modules/providers/email/resend/resend.adapter';
import { SendgridEmailAdapter } from '../src/modules/providers/email/sendgrid/sendgrid.adapter';
import { TwilioSmsAdapter } from '../src/modules/providers/sms/twilio/twilio.adapter';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetchOnce(handler: (url: string, init?: RequestInit) => Response | Promise<Response>): string[] {
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    return handler(url, init);
  }) as unknown as typeof globalThis.fetch;
  return calls;
}

describe('Flagship Provider Read-Only Health Probes', () => {
  test('ResendEmailAdapter.probeHealth queries /domains?limit=1 and maps 200 vs 401 vs missing key', async () => {
    const adapter = new ResendEmailAdapter();

    const calls = mockFetchOnce((url, init) => {
      expect(url).toBe('https://api.resend.com/domains?limit=1');
      expect(init?.method).toBe('GET');
      expect(init?.redirect).toBe('error');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer re_test_key');
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    });

    const okRes = await adapter.probeHealth({ apiKey: 're_test_key' });
    expect(okRes.healthy).toBe(true);
    expect(okRes.message).toBe('HTTP 200');
    expect(calls).toHaveLength(1);

    mockFetchOnce(() => new Response('unauthorized', { status: 401 }));
    const errRes = await adapter.probeHealth({ apiKey: 're_bad_key' });
    expect(errRes.healthy).toBe(false);
    expect(errRes.message).toBe('HTTP 401');

    const uncalled = mockFetchOnce(() => {
      throw new Error('should not fetch');
    });
    const missingRes = await adapter.probeHealth({ apiKey: '' });
    expect(missingRes.healthy).toBe(false);
    expect(uncalled).toHaveLength(0);
  });

  test('SendgridEmailAdapter.probeHealth queries /v3/scopes', async () => {
    const adapter = new SendgridEmailAdapter();

    const calls = mockFetchOnce((url, init) => {
      expect(url).toBe('https://api.sendgrid.com/v3/scopes');
      expect(init?.method).toBe('GET');
      expect(init?.redirect).toBe('error');
      return new Response(JSON.stringify({ scopes: ['mail.send'] }), { status: 200 });
    });
    const okRes = await adapter.probeHealth({ apiKey: 'SG.valid' });
    expect(okRes.healthy).toBe(true);
    expect(calls).toHaveLength(1);

    mockFetchOnce(() => new Response('forbidden', { status: 403 }));
    const failRes = await adapter.probeHealth({ apiKey: 'SG.bad' });
    expect(failRes.healthy).toBe(false);
    expect(failRes.message).toBe('HTTP 403');

    const missingRes = await adapter.probeHealth({});
    expect(missingRes.healthy).toBe(false);
  });

  test('PostmarkEmailAdapter.probeHealth queries /server with X-Postmark-Server-Token', async () => {
    const adapter = new PostmarkEmailAdapter();

    const calls = mockFetchOnce((url, init) => {
      expect(url).toBe('https://api.postmarkapp.com/server');
      expect(init?.method).toBe('GET');
      const headers = init?.headers as Record<string, string>;
      expect(headers['X-Postmark-Server-Token']).toBe('pm_tok');
      return new Response(JSON.stringify({ ID: 1 }), { status: 200 });
    });
    const okRes = await adapter.probeHealth({ serverToken: 'pm_tok' });
    expect(okRes.healthy).toBe(true);
    expect(calls).toHaveLength(1);

    mockFetchOnce(() => new Response('unauthorized', { status: 401 }));
    const failRes = await adapter.probeHealth({ serverToken: 'pm_bad' });
    expect(failRes.healthy).toBe(false);

    const missingRes = await adapter.probeHealth({});
    expect(missingRes.healthy).toBe(false);
  });

  test('TwilioSmsAdapter.probeHealth queries Accounts/{SID}.json', async () => {
    const adapter = new TwilioSmsAdapter();

    const calls = mockFetchOnce((url, init) => {
      expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC123.json');
      expect(init?.method).toBe('GET');
      expect(init?.redirect).toBe('error');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe(`Basic ${Buffer.from('AC123:tok').toString('base64')}`);
      return new Response(JSON.stringify({ sid: 'AC123' }), { status: 200 });
    });
    const okRes = await adapter.probeHealth({ accountSid: 'AC123', authToken: 'tok' });
    expect(okRes.healthy).toBe(true);
    expect(calls).toHaveLength(1);

    mockFetchOnce(() => new Response('unauthorized', { status: 401 }));
    const failRes = await adapter.probeHealth({ accountSid: 'AC123', authToken: 'bad' });
    expect(failRes.healthy).toBe(false);

    const missingRes = await adapter.probeHealth({ accountSid: 'AC123' });
    expect(missingRes.healthy).toBe(false);
  });

  test('SlackChatAdapter.probeHealth uses auth.test for botToken and returns unsupported for webhook-only', async () => {
    const adapter = new SlackChatAdapter();

    const calls = mockFetchOnce((url, init) => {
      expect(url).toBe('https://slack.com/api/auth.test');
      expect(init?.method).toBe('POST');
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    const okRes = await adapter.probeHealth({ botToken: 'xoxb-valid' });
    expect(okRes.healthy).toBe(true);
    expect(calls).toHaveLength(1);

    mockFetchOnce(() => new Response(JSON.stringify({ ok: false, error: 'invalid_auth' }), { status: 200 }));
    const apiErrRes = await adapter.probeHealth({ botToken: 'xoxb-bad' });
    expect(apiErrRes.healthy).toBe(false);
    expect(apiErrRes.message).toBe('invalid_auth');

    const uncalled = mockFetchOnce(() => {
      throw new Error('webhook-only must not send messages');
    });
    const webhookOnlyRes = await adapter.probeHealth({ webhookUrl: 'https://hooks.slack.com/services/T/B/X' });
    expect(webhookOnlyRes.healthy).toBe(false);
    expect(webhookOnlyRes.unsupported).toBe(true);
    expect(uncalled).toHaveLength(0);
  });

  test('ProviderRegistry.probeProviderHealth delegates to adapter probeHealth', async () => {
    mockFetchOnce(() => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    const result = await ProviderRegistry.probeProviderHealth('resend', { apiKey: 're_registry_test' });
    expect(result.healthy).toBe(true);
    expect(result.unsupported).toBeUndefined();
  });
});
