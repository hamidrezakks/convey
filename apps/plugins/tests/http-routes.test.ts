import { beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { Channel } from '@convey/shared';
import { initializePluginTables } from '../src/db';
import { createPluginsApp, pluginsApp } from '../src/index';
import { InboxService } from '../src/modules/inbox/inbox.service';
import { createUnsubscribeRateLimiter } from '../src/modules/preferences/preferences.controller';
import { PreferencesService } from '../src/modules/preferences/preferences.service';

describe('Plugins Hono HTTP Routes', () => {
  beforeAll(async () => {
    await initializePluginTables();
  });

  it('serves GET /health', async () => {
    const res = await pluginsApp.fetch(new Request('http://localhost/health'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; service: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('@convey/plugins');
  });

  it('GET /api/v1/plugins/preferences/unsubscribe returns HTML confirmation form without mutating DB', async () => {
    const recipientId = `rec_get_unsub_${Date.now()}`;
    const pref = await PreferencesService.upsertPreferences({
      tenantId: '019ff136-0000-7000-8000-000000000001',
      team: 'growth',
      recipientId,
      email: 'preview@example.com',
    });

    const previewRes = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe?token=unsub_preview_123&topicKey=billing'),
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get('content-type')).toContain('text/html');
    expect(previewRes.headers.get('cache-control')).toBe('no-store');
    expect(previewRes.headers.get('x-content-type-options')).toBe('nosniff');
    const html = await previewRes.text();
    expect(html).toContain('<form method="POST"');
    expect(html).toContain('unsub_preview_123');
    expect(html).toContain('billing');

    const xssRes = await pluginsApp.fetch(
      new Request(
        'http://localhost/api/v1/plugins/preferences/unsubscribe?token=%22%3E%3Cscript%3Ealert(1)%3C/script%3E&topicKey=%3Cimg%20onerror=1%3E',
      ),
    );
    expect(xssRes.status).toBe(200);
    const xssHtml = await xssRes.text();
    expect(xssHtml).not.toContain('<script>');
    expect(xssHtml).toContain('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(xssHtml).toContain('&lt;img onerror=1&gt;');

    const realRes = await pluginsApp.fetch(
      new Request(`http://localhost/api/v1/plugins/preferences/unsubscribe?token=${pref.unsubscribeToken}`),
    );
    expect(realRes.status).toBe(200);
    const afterGet = await PreferencesService.getPreferences('019ff136-0000-7000-8000-000000000001', recipientId);
    expect(afterGet?.channelPreferences[Channel.EMAIL]).toBe(true);

    const missing = await pluginsApp.fetch(new Request('http://localhost/api/v1/plugins/preferences/unsubscribe'));
    expect(missing.status).toBe(400);
  });

  it('POST /api/v1/plugins/preferences/unsubscribe accepts RFC 8058 form-urlencoded with query token', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe?token=invalid_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { success: boolean; error: string };
    expect(body.error).toContain('Invalid or expired unsubscribe token');

    const recipientId = `rec_post_unsub_${Date.now()}`;
    const pref = await PreferencesService.upsertPreferences({
      tenantId: '019ff136-0000-7000-8000-000000000001',
      team: 'growth',
      recipientId,
      email: 'oneclick@example.com',
    });
    const okRes = await pluginsApp.fetch(
      new Request(`http://localhost/api/v1/plugins/preferences/unsubscribe?token=${pref.unsubscribeToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      }),
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as { success: boolean };
    expect(okBody.success).toBe(true);
    const updated = await PreferencesService.getPreferences('019ff136-0000-7000-8000-000000000001', recipientId);
    expect(updated?.channelPreferences[Channel.EMAIL]).toBe(false);
    expect(updated?.channelPreferences[Channel.WHATSAPP]).toBe(false);

    const formBodyRecipientId = `rec_form_unsub_${Date.now()}`;
    const formPref = await PreferencesService.upsertPreferences({
      tenantId: '019ff136-0000-7000-8000-000000000001',
      team: 'growth',
      recipientId: formBodyRecipientId,
      email: 'formbody@example.com',
    });
    const formBodyRes = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: formPref.unsubscribeToken, topicKey: 'newsletter' }).toString(),
      }),
    );
    expect(formBodyRes.status).toBe(200);
    const afterForm = await PreferencesService.getPreferences(
      '019ff136-0000-7000-8000-000000000001',
      formBodyRecipientId,
    );
    expect(afterForm?.topicPreferences.newsletter).toBe(false);
    expect(afterForm?.channelPreferences[Channel.EMAIL]).toBe(true);
  });

  it('rejects oversized request bodies with HTTP 413 Payload too large', async () => {
    const oversized = JSON.stringify({ token: 'x'.repeat(1_048_600) });
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: oversized,
      }),
    );
    expect(res.status).toBe(413);
    const body = (await res.json()) as { success: boolean; error: string };
    expect(body.success).toBe(false);
    expect(body.error).toBe('Payload too large');
  });

  it('enforces CORS allowlist in production and sanitizes 500 error responses', async () => {
    const prodApp = createPluginsApp({
      nodeEnv: 'production',
      corsAllowedOrigins: 'https://console.convey.dev',
    });

    const allowedRes = await prodApp.fetch(
      new Request('http://localhost/health', {
        headers: { Origin: 'https://console.convey.dev' },
      }),
    );
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers.get('access-control-allow-origin')).toBe('https://console.convey.dev');

    const deniedRes = await prodApp.fetch(
      new Request('http://localhost/health', {
        headers: { Origin: 'https://evil.example' },
      }),
    );
    expect(deniedRes.status).toBe(200);
    expect(deniedRes.headers.get('access-control-allow-origin')).toBeFalsy();

    const closedApp = createPluginsApp({
      nodeEnv: 'production',
      corsAllowedOrigins: '',
    });
    const closedRes = await closedApp.fetch(
      new Request('http://localhost/health', {
        headers: { Origin: 'https://console.convey.dev' },
      }),
    );
    expect(closedRes.headers.get('access-control-allow-origin')).toBeFalsy();

    const unsubSpy = spyOn(PreferencesService, 'handleUnsubscribe').mockRejectedValueOnce(
      new Error('SQL syntax error near recipient_preferences'),
    );
    try {
      const errRes = await prodApp.fetch(
        new Request('http://localhost/api/v1/plugins/preferences/unsubscribe?token=boom', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: 'boom' }),
        }),
      );
      expect(errRes.status).toBe(500);
      const errBody = (await errRes.json()) as { success: boolean; error: string };
      expect(errBody.error).toBe('Internal server error');
    } finally {
      unsubSpy.mockRestore();
    }
  });

  it('rate limits unsubscribe requests per IP with 429 and fails open if Redis errors', async () => {
    let count = 0;
    const fakeRedis = {
      incr: async () => {
        count += 1;
        if (count === 4) throw new Error('Redis connection lost');
        return count;
      },
      expire: async () => 1,
    };

    const { Hono } = await import('hono');
    const limitedApp = new Hono();
    limitedApp.use('/unsubscribe', createUnsubscribeRateLimiter({ redis: fakeRedis, limitPerMinute: 2 }));
    limitedApp.get('/unsubscribe', (c) => c.json({ ok: true }));

    const r1 = await limitedApp.fetch(
      new Request('http://localhost/unsubscribe', { headers: { 'x-forwarded-for': '203.0.113.5' } }),
    );
    expect(r1.status).toBe(200);

    const r2 = await limitedApp.fetch(
      new Request('http://localhost/unsubscribe', { headers: { 'x-forwarded-for': '203.0.113.5' } }),
    );
    expect(r2.status).toBe(200);

    const r3 = await limitedApp.fetch(
      new Request('http://localhost/unsubscribe', { headers: { 'x-forwarded-for': '203.0.113.5' } }),
    );
    expect(r3.status).toBe(429);
    expect(r3.headers.get('Retry-After')).toBe('60');

    const r4 = await limitedApp.fetch(
      new Request('http://localhost/unsubscribe', { headers: { 'x-forwarded-for': '203.0.113.5' } }),
    );
    expect(r4.status).toBe(200);
  });

  it('rejects missing credentials on protected plugin routes with 401', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/inbox/rec_1?tenantId=ten_1&unreadOnly=false'),
    );
    expect(res.status).toBe(401);
  });

  it('parses unreadOnly=false query param as boolean false via Zod stringbool', async () => {
    const fetchSpy = spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({ tenantId: 'ten_1', team: 'growth', role: 'DEVELOPER', isSandbox: false }),
    );
    const feedSpy = spyOn(InboxService, 'getFeed').mockResolvedValueOnce({
      items: [],
      unreadCount: 0,
      totalCount: 0,
    });
    try {
      const res = await pluginsApp.fetch(
        new Request('http://localhost/api/v1/plugins/inbox/rec_1?tenantId=ten_1&unreadOnly=false', {
          headers: { authorization: 'Bearer test_key' },
        }),
      );
      expect(res.status).toBe(200);
      expect(feedSpy).toHaveBeenCalledWith({
        tenantId: 'ten_1',
        team: 'growth',
        recipientId: 'rec_1',
        page: 1,
        limit: 20,
        unreadOnly: false,
      });
    } finally {
      fetchSpy.mockRestore();
      feedSpy.mockRestore();
    }
  });

  it('falls back to safe defaults for empty, whitespace, NaN, or non-positive env values', async () => {
    const prevRateLimit = process.env.UNSUBSCRIBE_RATE_LIMIT_PER_MIN;
    const prevMaxBodyBytes = process.env.MAX_BODY_BYTES;

    try {
      const { Hono } = await import('hono');
      let count = 0;
      const fakeRedis = {
        incr: async () => ++count,
        expire: async () => 1,
      };

      // Empty/whitespace/NaN UNSUBSCRIBE_RATE_LIMIT_PER_MIN must default to 60 (never disable rate limiting)
      for (const badVal of ['', '   ', 'not-a-number', '-5']) {
        count = 0;
        process.env.UNSUBSCRIBE_RATE_LIMIT_PER_MIN = badVal;
        const testApp = new Hono();
        testApp.use('/unsubscribe', createUnsubscribeRateLimiter({ redis: fakeRedis }));
        testApp.get('/unsubscribe', (c) => c.json({ ok: true }));

        for (let i = 0; i < 60; i++) {
          const okRes = await testApp.fetch(new Request('http://localhost/unsubscribe'));
          expect(okRes.status).toBe(200);
        }
        const limitedRes = await testApp.fetch(new Request('http://localhost/unsubscribe'));
        expect(limitedRes.status).toBe(429);
      }

      // Explicit "0" still disables rate limiting
      count = 0;
      process.env.UNSUBSCRIBE_RATE_LIMIT_PER_MIN = '0';
      const disabledApp = new Hono();
      disabledApp.use('/unsubscribe', createUnsubscribeRateLimiter({ redis: fakeRedis }));
      disabledApp.get('/unsubscribe', (c) => c.json({ ok: true }));
      const disabledRes = await disabledApp.fetch(new Request('http://localhost/unsubscribe'));
      expect(disabledRes.status).toBe(200);
      expect(count).toBe(0);

      // Empty/whitespace/NaN/non-positive MAX_BODY_BYTES must fall back to 1_048_576
      const oversized = JSON.stringify({ token: 'x'.repeat(1_048_600) });
      for (const badMax of ['', '   ', 'abc', '0', '-10']) {
        process.env.MAX_BODY_BYTES = badMax;
        const appWithFallbackLimit = createPluginsApp();
        const smallRes = await appWithFallbackLimit.fetch(new Request('http://localhost/health'));
        expect(smallRes.status).toBe(200);

        const largeRes = await appWithFallbackLimit.fetch(
          new Request('http://localhost/api/v1/plugins/preferences/unsubscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: oversized,
          }),
        );
        expect(largeRes.status).toBe(413);
      }
    } finally {
      if (prevRateLimit === undefined) delete process.env.UNSUBSCRIBE_RATE_LIMIT_PER_MIN;
      else process.env.UNSUBSCRIBE_RATE_LIMIT_PER_MIN = prevRateLimit;
      if (prevMaxBodyBytes === undefined) delete process.env.MAX_BODY_BYTES;
      else process.env.MAX_BODY_BYTES = prevMaxBodyBytes;
    }
  });
});
