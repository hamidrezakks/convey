import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { redisClient } from '../queues/connection';
import { safeTimingCompare } from '../utils/crypto';
import { logger } from '../utils/logger';
import { formatRedisKey } from '../utils/redis-keys';

/**
 * Resolves the CORS Access-Control-Allow-Origin header value for incoming requests.
 * Fails closed (`''`) in production unless explicit origins or `*` are configured.
 */
export function createCorsOriginResolver(allowedOrigins: string | undefined, nodeEnv: string) {
  const allowSet = new Set(
    (allowedOrigins || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  return (origin: string): string => {
    if (allowSet.has('*')) return '*';
    if (allowSet.size > 0) return allowSet.has(origin) ? origin : '';
    return nodeEnv === 'production' ? '' : '*';
  };
}

/**
 * Creates a Hono body-size limiter that responds with HTTP 413 PAYLOAD_TOO_LARGE when exceeded.
 */
export function createBodyLimitMiddleware(maxSize: number) {
  return bodyLimit({
    maxSize,
    onError: (c) =>
      c.json(
        {
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request body exceeds maximum allowed size',
          },
        },
        413,
      ),
  });
}

/**
 * Verifies bearer authorization for `/metrics` when `METRICS_AUTH_TOKEN` is configured.
 */
export function verifyMetricsAuth(authHeader: string | undefined, token: string | undefined): boolean {
  if (!token) return true;
  if (!authHeader?.startsWith('Bearer ')) return false;
  return safeTimingCompare(authHeader.slice(7).trim(), token);
}

/**
 * Redacts internal error messages in production HTTP 500 responses.
 */
export function sanitizeServerErrorMessage(rawMessage: string | undefined, nodeEnv: string): string {
  if (nodeEnv === 'production') return 'Internal server error';
  return rawMessage || 'Internal server error';
}

/**
 * Extracts the client IP from reverse-proxy headers for per-IP rate limiting.
 */
export function extractClientIp(c: Context): string {
  const xff = c.req.header('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim() || 'unknown';
  return c.req.header('x-real-ip')?.trim() || 'unknown';
}

/**
 * Enforces a fixed-window per-minute ingress rate limit backed by DragonflyDB, failing open if Redis is unavailable.
 */
export function createIngressRateLimiter(options: { bucket: string; limitPerMinute: number; getLimit?: () => number }) {
  return createMiddleware(async (c, next) => {
    const limit = options.getLimit ? options.getLimit() : options.limitPerMinute;
    if (limit <= 0) {
      await next();
      return;
    }

    const ip = extractClientIp(c);
    const minuteBucket = Math.floor(Date.now() / 60_000);
    const key = formatRedisKey(`ratelimit:ingress:${options.bucket}:${ip}:${minuteBucket}`);
    try {
      const count = await redisClient.incr(key);
      if (count === 1) {
        await redisClient.expire(key, 65).catch(() => {});
      }
      if (count > limit) {
        return c.json({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } }, 429, { 'Retry-After': '60' });
      }
    } catch (err) {
      logger.warn(
        'IngressRateLimit',
        `Redis unavailable; failing open for ${options.bucket}: ${(err as Error).message}`,
      );
    }
    await next();
  });
}
