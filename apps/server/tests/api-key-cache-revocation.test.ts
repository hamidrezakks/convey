import { afterAll, afterEach, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { app } from '../src';
import { env } from '../src/config/env';
import { db } from '../src/db';
import { apiKeys, auditLogs, teamOwners, tenants } from '../src/db/schema';
import {
  clearApiKeyCache,
  closeAuthPubSub,
  createCachedKeyValidator,
  initAuthInvalidationSubscriber,
  publishAuthInvalidation,
  validateApiKey,
} from '../src/modules/auth/auth.middleware';
import { hashString } from '../src/utils/crypto';

const initialCacheTtlMs = env.API_KEY_CACHE_TTL_MS;
const createdTenantIds: string[] = [];
const createdAuditResourceIds: string[] = [];

async function waitForCondition(predicate: () => Promise<boolean> | boolean, timeoutMs = 1500): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  return await predicate();
}

describe('Opt-in API key cache & admin revocation', () => {
  afterEach(async () => {
    clearApiKeyCache();
    (env as { API_KEY_CACHE_TTL_MS: number }).API_KEY_CACHE_TTL_MS = initialCacheTtlMs;
    await closeAuthPubSub();
  });

  afterAll(async () => {
    for (const resourceId of createdAuditResourceIds) {
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, resourceId));
    }
    for (const tenantId of createdTenantIds) {
      await db.delete(apiKeys).where(eq(apiKeys.tenantId, tenantId));
      await db.delete(teamOwners).where(eq(teamOwners.tenantId, tenantId));
      await db.delete(tenants).where(eq(tenants.id, tenantId));
    }
  });

  test('caches positive validations when ttlMs > 0 and skips cache when ttlMs === 0', async () => {
    let dbCalls = 0;
    const underlying = async (raw: string) => {
      dbCalls++;
      return raw === 'valid_key' ? { valid: true, apiKeyId: 'key_1', tenantId: 't1', team: 'tm1' } : { valid: false };
    };

    const uncachedLookup = createCachedKeyValidator(underlying, () => 0);
    await uncachedLookup('valid_key');
    await uncachedLookup('valid_key');
    expect(dbCalls).toBe(2);

    dbCalls = 0;
    const cachedLookup = createCachedKeyValidator(underlying, () => 5000);
    await cachedLookup('valid_key');
    await cachedLookup('valid_key');
    expect(dbCalls).toBe(1);

    // Never caches invalid keys
    await cachedLookup('bad_key');
    await cachedLookup('bad_key');
    expect(dbCalls).toBe(3);

    // clearApiKeyCache evicts cached entries immediately
    clearApiKeyCache();
    await cachedLookup('valid_key');
    expect(dbCalls).toBe(4);
  });

  test('BoundedLruCache TTL expires cached entries and clamps to apiKeys.expiresAt without leaking expiresAt', async () => {
    let unitCalls = 0;
    const shortTtlLookup = createCachedKeyValidator(
      async () => {
        unitCalls++;
        return { valid: true, apiKeyId: 'key_ttl', tenantId: 't_ttl', team: 'tm_ttl' };
      },
      () => 35,
    );

    await shortTtlLookup('ttl_key');
    await shortTtlLookup('ttl_key');
    expect(unitCalls).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 60));
    await shortTtlLookup('ttl_key');
    expect(unitCalls).toBe(2);

    // Zero/past expiresAt skips caching even when ttlMs > 0
    let pastCalls = 0;
    const pastLookup = createCachedKeyValidator(
      async () => {
        pastCalls++;
        return {
          valid: true,
          apiKeyId: 'key_past',
          tenantId: 't_past',
          team: 'tm_past',
          expiresAt: new Date(Date.now() - 10),
        };
      },
      () => 30_000,
    );
    const pastResult = await pastLookup('past_key');
    expect('expiresAt' in pastResult).toBe(false);
    await pastLookup('past_key');
    expect(pastCalls).toBe(2);

    // Real DB key with short expiresAt clamps cache TTL even when API_KEY_CACHE_TTL_MS=30000
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const tenantId = crypto.randomUUID();
    const team = `team_exp_${suffix}`;
    const expRaw = `sk_exp_${suffix}`;
    createdTenantIds.push(tenantId);

    await db.insert(tenants).values({ id: tenantId, name: 'Expiry Test', slug: team, status: 'active' });
    await db.insert(teamOwners).values({ team, tenantId });
    await db.insert(apiKeys).values({
      id: `key_exp_${suffix}`,
      tenantId,
      team,
      keyHash: hashString(expRaw),
      name: 'expiring',
      role: 'DEVELOPER',
      scope: 'tenant',
      active: true,
      expiresAt: new Date(Date.now() + 80),
    });

    (env as { API_KEY_CACHE_TTL_MS: number }).API_KEY_CACHE_TTL_MS = 30_000;

    const beforeExpiry = await validateApiKey(expRaw);
    expect(beforeExpiry.valid).toBe(true);
    expect('expiresAt' in beforeExpiry).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, 110));
    const afterExpiry = await validateApiKey(expRaw);
    expect(afterExpiry.valid).toBe(false);
  });

  test('clearApiKeyCache supports targeted eviction by keyHash, apiKeyId, and tenantId', async () => {
    let calls = 0;
    const lookup = createCachedKeyValidator(
      async (raw: string) => {
        calls++;
        if (raw === 'k1') return { valid: true, apiKeyId: 'id_1', tenantId: 'ten_1', team: 'tm_1' };
        if (raw === 'k2') return { valid: true, apiKeyId: 'id_2', tenantId: 'ten_1', team: 'tm_1' };
        if (raw === 'k3') return { valid: true, apiKeyId: 'id_3', tenantId: 'ten_2', team: 'tm_2' };
        return { valid: false };
      },
      () => 30_000,
    );

    await lookup('k1');
    await lookup('k2');
    await lookup('k3');
    expect(calls).toBe(3);

    // Evict only k1 by keyHash
    clearApiKeyCache({ keyHash: hashString('k1') });
    await lookup('k1');
    await lookup('k2');
    await lookup('k3');
    expect(calls).toBe(4);

    // Evict only k2 by apiKeyId
    clearApiKeyCache({ apiKeyId: 'id_2' });
    await lookup('k1');
    await lookup('k2');
    await lookup('k3');
    expect(calls).toBe(5);

    // Evict all keys for ten_1 (k1 and k2), leaving k3 cached
    clearApiKeyCache({ tenantId: 'ten_1' });
    await lookup('k1');
    await lookup('k2');
    await lookup('k3');
    expect(calls).toBe(7);
  });

  test('Redis PubSub auth:invalidate evicts cached keys across subscribers', async () => {
    await initAuthInvalidationSubscriber();

    let calls = 0;
    const lookup = createCachedKeyValidator(
      async (raw: string) => {
        calls++;
        return raw === 'pubsub_key'
          ? { valid: true, apiKeyId: 'key_pubsub_1', tenantId: 'ten_pubsub', team: 'tm_pubsub' }
          : { valid: false };
      },
      () => 30_000,
    );

    await lookup('pubsub_key');
    await lookup('pubsub_key');
    expect(calls).toBe(1);

    await publishAuthInvalidation({ apiKeyId: 'key_pubsub_1' });

    const evicted = await waitForCondition(async () => {
      const before = calls;
      await lookup('pubsub_key');
      return calls > before;
    });
    expect(evicted).toBe(true);
  });

  test('POST /v1/admin/api-keys/:id/revoke enforces tenant/team scope, is idempotent, records audit log, and invalidates cache', async () => {
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const tenantId = crypto.randomUUID();
    const otherTenantId = crypto.randomUUID();
    const team = `team_rev_${suffix}`;
    const otherTeam = `team_other_${suffix}`;
    const adminRaw = `sk_admin_${suffix}`;
    const auditorRaw = `sk_auditor_${suffix}`;
    const targetRaw = `sk_target_${suffix}`;
    const targetId = `key_target_${suffix}`;
    const otherTargetId = `key_other_${suffix}`;

    createdTenantIds.push(tenantId, otherTenantId);
    createdAuditResourceIds.push(targetId, otherTargetId);

    await db.insert(tenants).values([
      { id: tenantId, name: 'Revoke Test', slug: team, status: 'active' },
      { id: otherTenantId, name: 'Other Tenant', slug: otherTeam, status: 'active' },
    ]);
    await db.insert(teamOwners).values([
      { team, tenantId },
      { team: otherTeam, tenantId: otherTenantId },
    ]);
    await db.insert(apiKeys).values([
      {
        id: `key_admin_${suffix}`,
        tenantId,
        team,
        keyHash: hashString(adminRaw),
        name: 'admin',
        role: 'ORG_ADMIN',
        scope: 'platform',
        active: true,
      },
      {
        id: `key_auditor_${suffix}`,
        tenantId,
        team,
        keyHash: hashString(auditorRaw),
        name: 'auditor',
        role: 'AUDITOR',
        scope: 'platform',
        active: true,
      },
      {
        id: targetId,
        tenantId,
        team,
        keyHash: hashString(targetRaw),
        name: 'target',
        role: 'DEVELOPER',
        scope: 'tenant',
        active: true,
      },
      {
        id: otherTargetId,
        tenantId: otherTenantId,
        team: otherTeam,
        keyHash: hashString(`sk_other_${suffix}`),
        name: 'other-target',
        role: 'DEVELOPER',
        scope: 'tenant',
        active: true,
      },
    ]);

    // Enable opt-in cache so we prove revocation evicts cached positive entries immediately
    (env as { API_KEY_CACHE_TTL_MS: number }).API_KEY_CACHE_TTL_MS = 30_000;

    expect((await validateApiKey(targetRaw)).valid).toBe(true);
    const sessionBefore = await app.fetch(
      new Request('http://localhost/v1/auth/session', {
        headers: { Authorization: `Bearer ${targetRaw}` },
      }),
    );
    expect(sessionBefore.status).toBe(200);

    // Non-ORG_ADMIN platform role (AUDITOR) cannot revoke keys
    const forbiddenRes = await app.fetch(
      new Request(`http://localhost/v1/admin/api-keys/${targetId}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auditorRaw}` },
      }),
    );
    expect(forbiddenRes.status).toBe(403);

    // Cross-tenant / cross-team revocation must return 404 and leave other key active
    const crossTenantRes = await app.fetch(
      new Request(`http://localhost/v1/admin/api-keys/${otherTargetId}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminRaw}` },
      }),
    );
    expect(crossTenantRes.status).toBe(404);
    const [otherRow] = await db.select().from(apiKeys).where(eq(apiKeys.id, otherTargetId));
    expect(otherRow.active).toBe(true);

    // Missing key returns 404
    const notFoundRes = await app.fetch(
      new Request(`http://localhost/v1/admin/api-keys/key_missing_${suffix}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminRaw}` },
      }),
    );
    expect(notFoundRes.status).toBe(404);

    // Admin revokes target key
    const res = await app.fetch(
      new Request(`http://localhost/v1/admin/api-keys/${targetId}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminRaw}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, apiKeyId: targetId });

    // Even with API_KEY_CACHE_TTL_MS=30000, local cache is invalidated immediately
    expect((await validateApiKey(targetRaw)).valid).toBe(false);
    const sessionAfter = await app.fetch(
      new Request('http://localhost/v1/auth/session', {
        headers: { Authorization: `Bearer ${targetRaw}` },
      }),
    );
    expect(sessionAfter.status).toBe(401);

    const [row] = await db.select().from(apiKeys).where(eq(apiKeys.id, targetId));
    expect(row.active).toBe(false);

    const auditsAfterFirst = await db.select().from(auditLogs).where(eq(auditLogs.resourceId, targetId));
    expect(auditsAfterFirst).toHaveLength(1);
    expect(auditsAfterFirst[0].action).toBe('API_KEY_REVOKE');
    expect(auditsAfterFirst[0].resourceType).toBe('api_key');

    // Re-revoking an already-revoked key is idempotent (200) without updating updatedAt or inserting a duplicate audit log
    await new Promise((resolve) => setTimeout(resolve, 15));
    const secondRes = await app.fetch(
      new Request(`http://localhost/v1/admin/api-keys/${targetId}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminRaw}` },
      }),
    );
    expect(secondRes.status).toBe(200);
    expect(await secondRes.json()).toEqual({ success: true, apiKeyId: targetId });

    const [rowAfterSecond] = await db.select().from(apiKeys).where(eq(apiKeys.id, targetId));
    expect(rowAfterSecond.updatedAt.getTime()).toBe(row.updatedAt.getTime());

    const auditsAfterSecond = await db.select().from(auditLogs).where(eq(auditLogs.resourceId, targetId));
    expect(auditsAfterSecond).toHaveLength(1);

    // Even if another replica deactivated a key in DB while this replica still has a warm cache entry,
    // idempotent revocation still clears local cache for the keyHash
    const warmId = `key_warm_${suffix}`;
    const warmRaw = `sk_warm_${suffix}`;
    await db.insert(apiKeys).values({
      id: warmId,
      tenantId,
      team,
      keyHash: hashString(warmRaw),
      name: 'warm-inactive',
      role: 'DEVELOPER',
      scope: 'tenant',
      active: true,
    });
    expect((await validateApiKey(warmRaw)).valid).toBe(true);
    await db.update(apiKeys).set({ active: false }).where(eq(apiKeys.id, warmId));
    // Still cached before idempotent revoke
    expect((await validateApiKey(warmRaw)).valid).toBe(true);
    const idempotentClearRes = await app.fetch(
      new Request(`http://localhost/v1/admin/api-keys/${warmId}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminRaw}` },
      }),
    );
    expect(idempotentClearRes.status).toBe(200);
    expect((await validateApiKey(warmRaw)).valid).toBe(false);
  });
});
