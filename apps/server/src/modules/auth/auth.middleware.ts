import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { env } from '../../config/env';
import { db } from '../../db';
import { apiKeys, teamOwners, tenants } from '../../db/schema';
import type { AppEnv } from '../../http/env';
import { type BunNativeRedis, redisClient } from '../../queues/connection';
import { hashString } from '../../utils/crypto';
import { logger } from '../../utils/logger';
import { BoundedLruCache } from '../../utils/lru-cache';
import { formatPubSubChannel } from '../../utils/redis-keys';
import { type AuthIdentity, authError, authorizeRequest, UserRole } from './access-policy';

export type ApiKeyValidationResult = Partial<AuthIdentity> & { valid: boolean; error?: string };

export interface AuthInvalidationPayload {
  keyHash?: string;
  apiKeyId?: string;
  tenantId?: string;
}

type InternalApiKeyLookupResult = ApiKeyValidationResult & { expiresAt?: Date | null };

interface CachedApiKeyEntry {
  keyHash: string;
  result: ApiKeyValidationResult;
  expiresAtMs?: number;
}

const apiKeyCache = new BoundedLruCache<string, CachedApiKeyEntry>({ maxCapacity: 5000 });
let authPubSubClient: BunNativeRedis | null = null;

function getAuthInvalidationChannel(): string {
  return formatPubSubChannel('auth:invalidate');
}

/**
 * Evicts cached API key validation entries globally or matching a specific keyHash, apiKeyId, or tenantId.
 */
export function clearApiKeyCache(filter?: AuthInvalidationPayload): void {
  if (!filter) {
    apiKeyCache.clear();
    return;
  }
  if (!filter.keyHash && !filter.apiKeyId && !filter.tenantId) {
    return;
  }
  if (filter.keyHash && !filter.apiKeyId && !filter.tenantId) {
    apiKeyCache.delete(filter.keyHash);
    return;
  }
  for (const [cacheKey, entry] of apiKeyCache.entries()) {
    const matchesKeyHash = filter.keyHash !== undefined && entry.keyHash === filter.keyHash;
    const matchesApiKeyId = filter.apiKeyId !== undefined && entry.result.apiKeyId === filter.apiKeyId;
    const matchesTenantId = filter.tenantId !== undefined && entry.result.tenantId === filter.tenantId;
    if (matchesKeyHash || matchesApiKeyId || matchesTenantId) {
      apiKeyCache.delete(cacheKey);
    }
  }
}

/**
 * Wraps an API key lookup function with opt-in LRU caching when `getTtlMs() > 0`.
 * Negative/invalid results are never cached.
 */
export function createCachedKeyValidator(
  lookup: (apiKeyRaw: string) => Promise<InternalApiKeyLookupResult>,
  getTtlMs: () => number = () => env.API_KEY_CACHE_TTL_MS,
): (apiKeyRaw: string) => Promise<ApiKeyValidationResult> {
  return async (apiKeyRaw: string): Promise<ApiKeyValidationResult> => {
    const ttlMs = getTtlMs();
    if (!apiKeyRaw || !Number.isFinite(ttlMs) || ttlMs <= 0) {
      const raw = await lookup(apiKeyRaw);
      const { expiresAt: _expiresAt, ...publicResult } = raw;
      return publicResult;
    }

    const keyHash = hashString(apiKeyRaw);
    const cached = apiKeyCache.get(keyHash);
    if (cached) {
      if (cached.expiresAtMs !== undefined && Date.now() >= cached.expiresAtMs) {
        apiKeyCache.delete(keyHash);
      } else {
        return { ...cached.result };
      }
    }

    const raw = await lookup(apiKeyRaw);
    const { expiresAt, ...publicResult } = raw;
    if (publicResult.valid) {
      const expiresAtMs = expiresAt ? expiresAt.getTime() : undefined;
      const effectiveTtlMs = expiresAtMs !== undefined ? Math.min(ttlMs, expiresAtMs - Date.now()) : ttlMs;
      if (effectiveTtlMs > 0) {
        apiKeyCache.set(keyHash, { keyHash, result: { ...publicResult }, expiresAtMs }, effectiveTtlMs);
      }
    }
    return publicResult;
  };
}

/**
 * Publishes an auth cache invalidation event across all API replicas via Redis PubSub.
 */
export async function publishAuthInvalidation(payload: AuthInvalidationPayload): Promise<void> {
  try {
    await redisClient.publish(getAuthInvalidationChannel(), JSON.stringify(payload));
  } catch (err) {
    logger.warn('AuthMiddleware', `Failed to publish auth invalidation: ${(err as Error).message}`);
  }
}

/**
 * Subscribes to Redis PubSub auth invalidation events to evict revoked/updated keys immediately across replicas.
 */
export async function initAuthInvalidationSubscriber(): Promise<void> {
  if (authPubSubClient) return;
  let client: BunNativeRedis | null = null;
  try {
    const channel = getAuthInvalidationChannel();
    client = redisClient.duplicate();
    authPubSubClient = client;
    client.on('error', (err: Error) => {
      logger.warn('AuthMiddleware', `Auth PubSub subscriber error: ${err?.message || String(err)}`);
    });
    client.on('message', (_chan: string, message: string) => {
      if (!message) return;
      try {
        const payload = JSON.parse(message) as AuthInvalidationPayload;
        if (payload && typeof payload === 'object') {
          clearApiKeyCache(payload);
        }
      } catch {
        logger.warn('AuthMiddleware', 'Ignoring malformed auth invalidation PubSub payload');
      }
    });
    let subscribeError: unknown = null;
    await client.subscribe(channel, (err: unknown) => {
      if (err) {
        subscribeError = err;
        logger.warn('AuthMiddleware', `Auth PubSub subscribe failed: ${(err as Error).message}`);
      }
    });
    if (subscribeError) {
      authPubSubClient = null;
      await client.quit().catch(() => {});
    }
  } catch (err) {
    authPubSubClient = null;
    if (client) {
      await client.quit().catch(() => {});
    }
    logger.warn('AuthMiddleware', `Failed to initialize auth PubSub subscriber: ${(err as Error).message}`);
  }
}

/**
 * Closes the dedicated Redis PubSub subscriber client used for auth cache invalidation.
 */
export async function closeAuthPubSub(): Promise<void> {
  if (!authPubSubClient) return;
  const client = authPubSubClient;
  authPubSubClient = null;
  await client.quit().catch(() => {});
}

async function lookupApiKeyInDb(apiKeyRaw: string): Promise<InternalApiKeyLookupResult> {
  if (!apiKeyRaw) return { valid: false, error: 'API Key missing' };
  const [row] = await db
    .select({
      id: apiKeys.id,
      tenantId: apiKeys.tenantId,
      team: apiKeys.team,
      keyName: apiKeys.name,
      role: apiKeys.role,
      scope: apiKeys.scope,
      sandboxOnly: apiKeys.sandboxOnly,
      expiresAt: apiKeys.expiresAt,
    })
    .from(apiKeys)
    .innerJoin(tenants, eq(apiKeys.tenantId, tenants.id))
    .innerJoin(teamOwners, and(eq(apiKeys.team, teamOwners.team), eq(apiKeys.tenantId, teamOwners.tenantId)))
    .where(
      and(
        eq(apiKeys.keyHash, hashString(apiKeyRaw)),
        eq(apiKeys.active, true),
        or(isNull(apiKeys.expiresAt), gt(apiKeys.expiresAt, new Date())),
        eq(tenants.status, 'active'),
      ),
    );
  if (!row || !Object.values(UserRole).includes(row.role as UserRole) || !['tenant', 'platform'].includes(row.scope)) {
    return { valid: false, error: 'Invalid or expired API Key' };
  }
  return {
    valid: true,
    apiKeyId: row.id,
    tenantId: row.tenantId,
    team: row.team,
    keyName: row.keyName,
    role: row.role as UserRole,
    scope: row.scope as AuthIdentity['scope'],
    isSandbox: row.sandboxOnly,
    sandboxOnly: row.sandboxOnly,
    expiresAt: row.expiresAt,
  };
}

export const validateApiKey = createCachedKeyValidator(lookupApiKeyInDb);

export function extractApiKeyFromHeaders(headers: Record<string, string | undefined>): string | null {
  const authorization = headers.authorization || headers.Authorization;
  if (authorization?.startsWith('Bearer ')) return authorization.slice(7).trim();
  return (headers['x-api-key'] || headers['X-API-Key'])?.trim() || null;
}

export interface AuthResult extends Partial<AuthIdentity> {
  authenticated: boolean;
  errorResponse?: Response;
}

export function createAuthVerifier(lookup: typeof validateApiKey) {
  return async (
    headers: Record<string, string | undefined>,
    requireAuth = env.CONVEY_REQUIRE_AUTH,
  ): Promise<AuthResult> => {
    const key = extractApiKeyFromHeaders(headers);
    const requestedSandbox = headers['x-convey-sandbox'] === 'true' || headers['x-convey-environment'] === 'sandbox';
    if (!key) {
      if (requireAuth || env.NODE_ENV === 'production')
        return { authenticated: false, errorResponse: authError(401, 'API credentials required') };
      return {
        authenticated: false,
        tenantId: 'default-tenant',
        team: 'default-team',
        keyName: 'local-development',
        role: UserRole.ORG_ADMIN,
        scope: 'platform',
        isSandbox: requestedSandbox,
        developmentBypass: true,
      };
    }
    const result = await lookup(key);
    if (!result.valid) return { authenticated: false, errorResponse: authError(401, 'Invalid or expired API Key') };
    return {
      ...result,
      authenticated: true,
      sandboxOnly: result.sandboxOnly || key.startsWith('sk_test_'),
      isSandbox: result.isSandbox || key.startsWith('sk_test_') || requestedSandbox,
    };
  };
}

export const verifyApiAuth = createAuthVerifier(validateApiKey);

export function requireRoles(allowedRoles: UserRole[], currentRole?: UserRole | string) {
  const authorized =
    currentRole !== undefined && (allowedRoles.includes(currentRole as UserRole) || currentRole === UserRole.ORG_ADMIN);
  return { authorized, errorResponse: authorized ? undefined : authError(403, 'Insufficient permissions') };
}

export async function guardApiRequest(headers: Record<string, string | undefined>, method: string, platform = false) {
  const auth = await verifyApiAuth(headers);
  if (auth.errorResponse) return auth.errorResponse;
  return authorizeRequest(auth as AuthIdentity, method, platform);
}

export type AuthPolicy = 'standard' | 'shared-config' | 'platform';

export function createAuthMiddleware(verifier: typeof verifyApiAuth) {
  return (policy: AuthPolicy = 'standard') =>
    createMiddleware<AppEnv>(async (c, next) => {
      const auth = await verifier(c.req.header());
      if (auth.errorResponse) return auth.errorResponse;

      if (policy === 'shared-config' && auth.sandboxOnly) {
        return authError(403, 'Sandbox keys cannot access shared configuration resources');
      }

      const denied = authorizeRequest(auth as AuthIdentity, c.req.method, policy === 'platform');
      if (denied) return denied;

      c.set('auth', auth as AuthResult & AuthIdentity);
      await next();
    });
}

export const requireAuth = createAuthMiddleware(verifyApiAuth);
