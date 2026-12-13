import { describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import type { AppEnv } from '../src/http/env';
import { UserRole } from '../src/modules/auth/access-policy';
import { createAuthMiddleware, createAuthVerifier } from '../src/modules/auth/auth.middleware';

describe('Hono Auth Middleware (requireAuth)', () => {
  it('calls verifier once per request and sets auth on context', async () => {
    let calls = 0;
    const verifier = createAuthVerifier(async (key) => {
      calls++;
      if (key === 'valid_dev_key') {
        return {
          valid: true,
          apiKeyId: 'key_1',
          tenantId: 'ten_1',
          team: 'payments',
          keyName: 'dev',
          role: UserRole.DEVELOPER,
          scope: 'tenant',
          isSandbox: false,
          sandboxOnly: false,
        };
      }
      return { valid: false, error: 'Invalid' };
    });

    const requireTestAuth = createAuthMiddleware(verifier);
    const app = new Hono<AppEnv>({ strict: false })
      .use('/standard/*', requireTestAuth('standard'))
      .get('/standard/check', (c) => {
        const auth = c.get('auth');
        return c.json({ team: auth.team, role: auth.role });
      })
      .use('/shared/*', requireTestAuth('shared-config'))
      .get('/shared/check', (c) => c.json({ ok: true }))
      .use('/platform/*', requireTestAuth('platform'))
      .get('/platform/check', (c) => c.json({ ok: true }));

    const res = await app.fetch(
      new Request('http://localhost/standard/check', {
        headers: { 'x-api-key': 'valid_dev_key' },
      }),
    );
    expect(res.status).toBe(200);
    expect(calls).toBe(1);
    expect(await res.json()).toEqual({ team: 'payments', role: UserRole.DEVELOPER });

    const unauth = await app.fetch(
      new Request('http://localhost/standard/check', { headers: { 'x-api-key': 'bad_key' } }),
    );
    expect(unauth.status).toBe(401);

    const platformDenied = await app.fetch(
      new Request('http://localhost/platform/check', { headers: { 'x-api-key': 'valid_dev_key' } }),
    );
    expect(platformDenied.status).toBe(403);
  });

  it('blocks sandbox keys on shared-config routes but allows them on standard routes', async () => {
    const verifier = createAuthVerifier(async () => ({
      valid: true,
      apiKeyId: 'key_sbx',
      tenantId: 'ten_1',
      team: 'payments',
      keyName: 'sbx',
      role: UserRole.ORG_ADMIN,
      scope: 'platform',
      isSandbox: true,
      sandboxOnly: true,
    }));

    const requireTestAuth = createAuthMiddleware(verifier);
    const app = new Hono<AppEnv>({ strict: false })
      .use('/standard/*', requireTestAuth('standard'))
      .get('/standard/ok', (c) => c.json({ sandbox: c.get('auth').isSandbox }))
      .use('/shared/*', requireTestAuth('shared-config'))
      .get('/shared/nope', (c) => c.json({ ok: true }));

    const stdRes = await app.fetch(
      new Request('http://localhost/standard/ok', { headers: { 'x-api-key': 'sk_test_123' } }),
    );
    expect(stdRes.status).toBe(200);

    const sharedRes = await app.fetch(
      new Request('http://localhost/shared/nope', { headers: { 'x-api-key': 'sk_test_123' } }),
    );
    expect(sharedRes.status).toBe(403);
  });
});
