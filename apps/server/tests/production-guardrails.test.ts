import { afterEach, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { app } from '../src';
import { env } from '../src/config/env';
import { db } from '../src/db';
import { apiKeys, teamOwners, tenants } from '../src/db/schema';
import { testProxyConnectivity } from '../src/modules/providers/core/transport/transport-client';
import { ChaosEngine } from '../src/utils/chaos-engine';
import { hashString } from '../src/utils/crypto';

describe('Production guardrails on dev/diagnostic surfaces', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origEnableChaos = process.env.ENABLE_CHAOS_ENGINE;
  const origEnvNodeEnv = env.NODE_ENV;
  const origBypass = env.CONVEY_REQUIRE_AUTH;
  const origAllowPrivateProxy = env.CONVEY_ALLOW_PRIVATE_PROXY;

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    if (origEnableChaos === undefined) {
      delete process.env.ENABLE_CHAOS_ENGINE;
    } else {
      process.env.ENABLE_CHAOS_ENGINE = origEnableChaos;
    }
    (env as { NODE_ENV: string }).NODE_ENV = origEnvNodeEnv;
    (env as { CONVEY_REQUIRE_AUTH: boolean }).CONVEY_REQUIRE_AUTH = origBypass;
    (env as { CONVEY_ALLOW_PRIVATE_PROXY: boolean }).CONVEY_ALLOW_PRIVATE_PROXY = origAllowPrivateProxy;
  });

  test('ChaosEngine stays disabled and refuses enable() in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENABLE_CHAOS_ENGINE = 'true';
    const engine = new ChaosEngine({ enabled: true });
    expect(engine.isEnabled()).toBe(false);
    expect(() => engine.enable()).toThrow('ChaosEngine cannot be enabled in production');
    expect(() => engine.configure({ enabled: true })).toThrow('ChaosEngine cannot be enabled in production');
    await expect(engine.executeFaultInjection('ses')).resolves.toBeUndefined();
  });

  test('testProxyConnectivity rejects loopback/private proxy hosts and non-HTTPS/private target URLs', async () => {
    const privateRes = await testProxyConnectivity(
      { enabled: true, type: 'http', host: '127.0.0.1', port: 8080 },
      'https://api.resend.com/emails',
    );
    expect(privateRes.success).toBe(false);
    expect(privateRes.error).toContain('public');

    const badSchemeRes = await testProxyConnectivity(
      { enabled: true, type: 'http', host: '1.1.1.1', port: 8080 },
      'http://169.254.169.254/latest/meta-data',
    );
    expect(badSchemeRes.success).toBe(false);
    expect(badSchemeRes.error).toContain('HTTPS');

    const credsInUrlRes = await testProxyConnectivity(
      { enabled: true, type: 'http', host: '1.1.1.1', port: 8080 },
      'https://user:pass@api.resend.com/emails',
    );
    expect(credsInUrlRes.success).toBe(false);
    expect(credsInUrlRes.error).toContain('HTTPS');

    // Even when CONVEY_ALLOW_PRIVATE_PROXY is true, target URL must remain HTTPS and public
    (env as { CONVEY_ALLOW_PRIVATE_PROXY: boolean }).CONVEY_ALLOW_PRIVATE_PROXY = true;
    const privateTargetWithPrivateProxy = await testProxyConnectivity(
      { enabled: true, type: 'http', host: '127.0.0.1', port: 8080 },
      'https://127.0.0.1/probe',
    );
    expect(privateTargetWithPrivateProxy.success).toBe(false);
    expect(privateTargetWithPrivateProxy.error).toContain('public');
  });

  test('POST /v1/admin/providers/seed-all rejects unauthenticated (401) and ORG_ADMIN (403) in production', async () => {
    const tenantId = crypto.randomUUID();
    const suffix = tenantId.slice(0, 8);
    const team = `guardrails_team_${suffix}`;
    const keyId = `guardrails_key_${suffix}`;
    const rawApiKey = `convey_live_guardrails_${tenantId}`;

    await db.insert(tenants).values({
      id: tenantId,
      name: 'Guardrails Test Tenant',
      slug: `guardrails_${suffix}`,
      status: 'active',
    });
    await db.insert(teamOwners).values({ team, tenantId });
    await db.insert(apiKeys).values({
      id: keyId,
      tenantId,
      team,
      keyHash: hashString(rawApiKey),
      name: 'Guardrails Org Admin Key',
      role: 'ORG_ADMIN',
      scope: 'platform',
      active: true,
    });

    try {
      (env as { NODE_ENV: string }).NODE_ENV = 'production';
      (env as { CONVEY_REQUIRE_AUTH: boolean }).CONVEY_REQUIRE_AUTH = false;

      const unauthRes = await app.fetch(
        new Request('http://localhost/v1/admin/providers/seed-all', { method: 'POST' }),
      );
      expect(unauthRes.status).toBe(401);

      const adminRes = await app.fetch(
        new Request('http://localhost/v1/admin/providers/seed-all', {
          method: 'POST',
          headers: { Authorization: `Bearer ${rawApiKey}` },
        }),
      );
      expect(adminRes.status).toBe(403);
      const body = (await adminRes.json()) as { error?: { code?: string; message?: string } };
      expect(body.error?.code).toBe('FORBIDDEN');
    } finally {
      await db.delete(apiKeys).where(eq(apiKeys.id, keyId));
      await db.delete(teamOwners).where(eq(teamOwners.team, team));
      await db.delete(tenants).where(eq(tenants.id, tenantId));
    }
  });
});
