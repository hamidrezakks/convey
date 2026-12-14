import { describe, expect, spyOn, test } from 'bun:test';
import { Hono } from 'hono';
import { env, parseEnv } from '../src/config/env';
import {
  createBodyLimitMiddleware,
  createCorsOriginResolver,
  createIngressRateLimiter,
  extractClientIp,
  sanitizeServerErrorMessage,
  verifyMetricsAuth,
} from '../src/http/security';
import { app } from '../src/index';
import { redisClient } from '../src/queues/connection';

describe('HTTP security hardening helpers & env defaults', () => {
  test('parseEnv defaults ENABLE_SWAGGER=false and CORS_ALLOWED_ORIGINS="" in production', () => {
    const prodEnv = parseEnv({
      NODE_ENV: 'production',
      CONVEY_REQUIRE_AUTH: 'true',
      PAYLOAD_ENCRYPTION_KEY: 'a_very_secure_32_char_prod_key_!!',
    });
    expect(prodEnv.ENABLE_SWAGGER).toBe(false);
    expect(prodEnv.CORS_ALLOWED_ORIGINS).toBe('');
    expect(prodEnv.MAX_BODY_BYTES).toBe(1_048_576);
    expect(prodEnv.MAX_BULK_BODY_BYTES).toBe(5_242_880);
    expect(prodEnv.CONVEY_ROLE).toBe('all');
    expect(prodEnv.API_KEY_CACHE_TTL_MS).toBe(0);
    expect(prodEnv.SHUTDOWN_READINESS_GRACE_MS).toBe(2000);
    expect(prodEnv.INGRESS_RATE_LIMIT_PER_MIN).toBe(600);
    expect(prodEnv.CONVEY_ALLOW_PRIVATE_PROXY).toBe(false);
    expect(prodEnv.SHUTDOWN_DRAIN_TIMEOUT_MS).toBe(10_000);
  });

  test('parseEnv defaults ENABLE_SWAGGER=true and SHUTDOWN_READINESS_GRACE_MS=0 outside production', () => {
    const devEnv = parseEnv({ NODE_ENV: 'development' });
    expect(devEnv.ENABLE_SWAGGER).toBe(true);
    expect(devEnv.SHUTDOWN_READINESS_GRACE_MS).toBe(0);

    const overrideProd = parseEnv({
      NODE_ENV: 'production',
      CONVEY_REQUIRE_AUTH: 'true',
      PAYLOAD_ENCRYPTION_KEY: 'a_very_secure_32_char_prod_key_!!',
      ENABLE_SWAGGER: 'true',
      CORS_ALLOWED_ORIGINS: 'https://console.convey.dev',
      METRICS_AUTH_TOKEN: 'metrics-tok',
      CONVEY_ALLOW_PRIVATE_PROXY: 'true',
      CONVEY_ROLE: 'worker',
      SHUTDOWN_READINESS_GRACE_MS: '5000',
      SHUTDOWN_DRAIN_TIMEOUT_MS: '15000',
      API_KEY_CACHE_TTL_MS: '30000',
    });
    expect(overrideProd.ENABLE_SWAGGER).toBe(true);
    expect(overrideProd.CORS_ALLOWED_ORIGINS).toBe('https://console.convey.dev');
    expect(overrideProd.METRICS_AUTH_TOKEN).toBe('metrics-tok');
    expect(overrideProd.CONVEY_ALLOW_PRIVATE_PROXY).toBe(true);
    expect(overrideProd.CONVEY_ROLE).toBe('worker');
    expect(overrideProd.SHUTDOWN_READINESS_GRACE_MS).toBe(5000);
    expect(overrideProd.SHUTDOWN_DRAIN_TIMEOUT_MS).toBe(15_000);
    expect(overrideProd.API_KEY_CACHE_TTL_MS).toBe(30_000);
  });

  test('createCorsOriginResolver denies unknown origins in production and allows allowlisted origins', () => {
    const resolveProd = createCorsOriginResolver('https://console.convey.dev, https://app.convey.dev', 'production');
    expect(resolveProd('https://console.convey.dev')).toBe('https://console.convey.dev');
    expect(resolveProd('https://evil.example')).toBe('');

    const resolveClosed = createCorsOriginResolver('', 'production');
    expect(resolveClosed('https://any.example')).toBe('');

    const resolveDev = createCorsOriginResolver(undefined, 'development');
    expect(resolveDev('http://localhost:5173')).toBe('*');

    const resolveWildcard = createCorsOriginResolver('*', 'production');
    expect(resolveWildcard('https://any.example')).toBe('*');
  });

  test('bodyLimit middleware rejects oversized payloads with HTTP 413 PAYLOAD_TOO_LARGE', async () => {
    const testApp = new Hono();
    testApp.use('*', createBodyLimitMiddleware(64));
    testApp.post('/webhook', async (c) => c.text(await c.req.text()));

    const res = await testApp.fetch(
      new Request('http://localhost/webhook', {
        method: 'POST',
        body: 'x'.repeat(128),
      }),
    );
    expect(res.status).toBe(413);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  test('verifyMetricsAuth validates bearer token when configured and sanitizeServerErrorMessage hides details in prod', () => {
    expect(verifyMetricsAuth(undefined, undefined)).toBe(true);
    expect(verifyMetricsAuth(undefined, 'secret_metrics_token')).toBe(false);
    expect(verifyMetricsAuth('Bearer wrong', 'secret_metrics_token')).toBe(false);
    expect(verifyMetricsAuth('Bearer secret_metrics_token', 'secret_metrics_token')).toBe(true);

    expect(sanitizeServerErrorMessage('SQL syntax error near users', 'production')).toBe('Internal server error');
    expect(sanitizeServerErrorMessage('SQL syntax error near users', 'development')).toBe(
      'SQL syntax error near users',
    );
  });

  test('extractClientIp reads first x-forwarded-for or falls back to x-real-ip', async () => {
    const testApp = new Hono();
    testApp.get('/ip', (c) => c.text(extractClientIp(c)));

    const res1 = await testApp.fetch(
      new Request('http://localhost/ip', {
        headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
      }),
    );
    expect(await res1.text()).toBe('203.0.113.10');

    const res2 = await testApp.fetch(
      new Request('http://localhost/ip', {
        headers: { 'x-real-ip': '198.51.100.4' },
      }),
    );
    expect(await res2.text()).toBe('198.51.100.4');
  });

  test('createIngressRateLimiter enforces limit with 429 and fails open when Redis throws', async () => {
    let calls = 0;
    const incrSpy = spyOn(redisClient, 'incr').mockImplementation(async () => {
      calls += 1;
      return calls;
    });
    const expireSpy = spyOn(redisClient, 'expire').mockResolvedValue(1);

    try {
      const testApp = new Hono();
      testApp.use('*', createIngressRateLimiter({ bucket: 'webhooks', limitPerMinute: 2 }));
      testApp.post('/v1/webhooks/test', (c) => c.json({ ok: true }));

      const r1 = await testApp.fetch(new Request('http://localhost/v1/webhooks/test', { method: 'POST' }));
      expect(r1.status).toBe(200);
      expect(expireSpy).toHaveBeenCalledTimes(1);

      const r2 = await testApp.fetch(new Request('http://localhost/v1/webhooks/test', { method: 'POST' }));
      expect(r2.status).toBe(200);

      const r3 = await testApp.fetch(new Request('http://localhost/v1/webhooks/test', { method: 'POST' }));
      expect(r3.status).toBe(429);
      expect(r3.headers.get('Retry-After')).toBe('60');

      incrSpy.mockRejectedValueOnce(new Error('Redis down'));
      const r4 = await testApp.fetch(new Request('http://localhost/v1/webhooks/test', { method: 'POST' }));
      expect(r4.status).toBe(200);
    } finally {
      incrSpy.mockRestore();
      expireSpy.mockRestore();
    }
  });

  test('app enforces METRICS_AUTH_TOKEN and ENABLE_SWAGGER gates', async () => {
    const prevToken = env.METRICS_AUTH_TOKEN;
    const prevSwagger = env.ENABLE_SWAGGER;

    try {
      env.METRICS_AUTH_TOKEN = 'secret_metrics_token';
      const unauthMetrics = await app.fetch(new Request('http://localhost/metrics'));
      expect(unauthMetrics.status).toBe(401);

      const badMetrics = await app.fetch(
        new Request('http://localhost/metrics', { headers: { Authorization: 'Bearer wrong' } }),
      );
      expect(badMetrics.status).toBe(401);

      const okMetrics = await app.fetch(
        new Request('http://localhost/metrics', { headers: { Authorization: 'Bearer secret_metrics_token' } }),
      );
      expect(okMetrics.status).toBe(200);

      env.ENABLE_SWAGGER = false;
      const swaggerRes = await app.fetch(new Request('http://localhost/swagger'));
      expect(swaggerRes.status).toBe(404);
      const swaggerJsonRes = await app.fetch(new Request('http://localhost/swagger/json'));
      expect(swaggerJsonRes.status).toBe(404);
    } finally {
      env.METRICS_AUTH_TOKEN = prevToken;
      env.ENABLE_SWAGGER = prevSwagger;
    }
  });
});
