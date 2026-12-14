import type { Channel } from '@convey/shared';
import { RedisClient } from 'bun';
import { type Context, Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';
import { type PluginsEnv, pluginAuth } from '../../auth';
import { parseJsonBody, parseQuery } from '../../validation';
import { PreferencesService } from './preferences.service';

export interface UnsubscribeRateLimitRedis {
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

let unsubscribeRedisClient: RedisClient | null | undefined;

function getUnsubscribeRedisClient(): UnsubscribeRateLimitRedis | null {
  if (unsubscribeRedisClient !== undefined) return unsubscribeRedisClient;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    unsubscribeRedisClient = null;
    return null;
  }
  try {
    unsubscribeRedisClient = new RedisClient(redisUrl, {
      connectionTimeout: 500,
      maxRetries: 0,
      autoReconnect: false,
    });
  } catch {
    unsubscribeRedisClient = null;
  }
  return unsubscribeRedisClient;
}

/**
 * Closes any lazily opened Redis rate-limit client during graceful shutdown.
 */
export async function closeUnsubscribeRedisClient(): Promise<void> {
  if (unsubscribeRedisClient) {
    try {
      unsubscribeRedisClient.close();
    } catch {
      // Ignore close errors during shutdown
    }
    unsubscribeRedisClient = null;
  }
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function extractClientIp(c: Context): string {
  const xff = c.req.header('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim() || 'unknown';
  return c.req.header('x-real-ip')?.trim() || 'unknown';
}

/**
 * Parses an integer rate limit from env, falling back to defaultLimit on empty, non-numeric, or negative values.
 */
export function parseUnsubscribeRateLimit(raw: string | undefined, defaultLimit = 60): number {
  if (raw === undefined) return defaultLimit;
  const trimmed = raw.trim();
  if (!trimmed) return defaultLimit;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : defaultLimit;
}

/**
 * Enforces per-IP fixed-window rate limiting for unsubscribe endpoints, failing open when Redis is unavailable.
 */
export function createUnsubscribeRateLimiter(options?: {
  redis?: UnsubscribeRateLimitRedis | null;
  limitPerMinute?: number;
  getLimit?: () => number;
}) {
  return createMiddleware(async (c, next) => {
    const envLimit = parseUnsubscribeRateLimit(process.env.UNSUBSCRIBE_RATE_LIMIT_PER_MIN, 60);
    const rawLimit = options?.getLimit ? options.getLimit() : options?.limitPerMinute;
    const limit = rawLimit !== undefined && Number.isFinite(rawLimit) ? rawLimit : envLimit;

    if (limit <= 0) {
      await next();
      return;
    }

    const redis = options?.redis !== undefined ? options.redis : getUnsubscribeRedisClient();
    if (!redis) {
      await next();
      return;
    }

    const ip = extractClientIp(c);
    const minuteBucket = Math.floor(Date.now() / 60_000);
    const key = `convey:plugins:ratelimit:unsubscribe:${ip}:${minuteBucket}`;
    try {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, 65).catch(() => {});
      }
      if (count > limit) {
        return c.json({ success: false, error: 'Too many requests' }, 429, { 'Retry-After': '60' });
      }
    } catch {
      if (options?.redis === undefined) {
        await closeUnsubscribeRedisClient();
        unsubscribeRedisClient = undefined;
      }
    }
    await next();
  });
}

const TopicSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string().optional(),
  isMandatory: z.boolean().default(false),
  defaultChannels: z.array(z.string()).optional(),
});

const TopicsQuerySchema = z.object({
  tenantId: z.string(),
  team: z.string(),
});

const TenantQuerySchema = z.object({
  tenantId: z.string(),
});

const UpsertPreferencesSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  timezone: z.string().optional(),
  quietHoursStart: z.string().optional(),
  quietHoursEnd: z.string().optional(),
  channelPreferences: z.record(z.string(), z.boolean()).optional(),
  topicPreferences: z.record(z.string(), z.boolean()).optional(),
});

const CheckDispatchSchema = z.object({
  tenantId: z.string(),
  recipientId: z.string(),
  channel: z.string(),
  topicKey: z.string().optional(),
});

const UnsubscribeSchema = z.object({
  token: z.string().min(1).optional(),
  topicKey: z.string().min(1).optional(),
});

export const preferencesController = new Hono<PluginsEnv>({ strict: false })
  .use('*', pluginAuth)
  .use('/unsubscribe', createUnsubscribeRateLimiter())
  // Static routes MUST precede /:recipientId
  .post('/topics', async (c) => {
    const parsed = await parseJsonBody(c, TopicSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const topic = await PreferencesService.createOrUpdateTopic({
        tenantId: parsed.data.tenantId,
        team: parsed.data.team,
        key: parsed.data.key,
        name: parsed.data.name,
        description: parsed.data.description,
        isMandatory: parsed.data.isMandatory,
        defaultChannels: parsed.data.defaultChannels as Channel[],
      });

      return c.json({ success: true, topic }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/topics', async (c) => {
    const parsed = parseQuery(c, TopicsQuerySchema);
    if (!parsed.ok) return parsed.response;

    const topics = await PreferencesService.listTopics(parsed.data.tenantId, parsed.data.team);
    return c.json({ success: true, topics });
  })
  .post('/check', async (c) => {
    const parsed = await parseJsonBody(c, CheckDispatchSchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await PreferencesService.checkDispatchAllowed({
      tenantId: parsed.data.tenantId,
      recipientId: parsed.data.recipientId,
      team: (identity as { team: string }).team,
      channel: parsed.data.channel as Channel,
      topicKey: parsed.data.topicKey,
    });

    return c.json({ success: true, ...result });
  })
  .post('/unsubscribe', async (c) => {
    const contentType = c.req.header('content-type')?.toLowerCase() ?? '';
    let token: string | undefined;
    let topicKey: string | undefined;

    if (contentType.includes('application/x-www-form-urlencoded')) {
      const params = new URLSearchParams(await c.req.text());
      token = params.get('token')?.trim() || c.req.query('token')?.trim();
      topicKey = params.get('topicKey')?.trim() || c.req.query('topicKey')?.trim() || undefined;
    } else {
      const rawText = await c.req.text();
      if (rawText.trim().length > 0) {
        let rawJson: unknown;
        try {
          rawJson = JSON.parse(rawText);
        } catch {
          return c.json({ success: false, error: 'Invalid JSON request body' }, 400);
        }
        const parsed = UnsubscribeSchema.safeParse(rawJson);
        if (!parsed.success) {
          return c.json(
            {
              success: false,
              error: 'Validation error',
              details: parsed.error.issues.map((issue) => ({
                path: issue.path.join('.'),
                code: issue.code,
                message: issue.message,
              })),
            },
            400,
          );
        }
        token = parsed.data.token?.trim() || c.req.query('token')?.trim();
        topicKey = parsed.data.topicKey?.trim() || c.req.query('topicKey')?.trim() || undefined;
      } else {
        token = c.req.query('token')?.trim();
        topicKey = c.req.query('topicKey')?.trim() || undefined;
      }
    }

    if (!token) {
      return c.json({ success: false, error: 'Missing unsubscribe token' }, 400);
    }

    try {
      const result = await PreferencesService.handleUnsubscribe(token, topicKey);
      return c.json(result);
    } catch (err: unknown) {
      const message = (err as Error).message;
      if (message.includes('Invalid or expired unsubscribe token')) {
        return c.json({ success: false, error: message }, 400);
      }
      throw err;
    }
  })
  .get('/unsubscribe', (c) => {
    const token = c.req.query('token')?.trim();
    if (!token) {
      return c.json({ success: false, error: 'Missing unsubscribe token' }, 400);
    }
    const topicKey = c.req.query('topicKey')?.trim();
    const escapedToken = escapeHtml(token);
    const escapedTopic = topicKey ? escapeHtml(topicKey) : '';
    const topicInput = escapedTopic ? `<input type="hidden" name="topicKey" value="${escapedTopic}" />` : '';
    const topicNotice = escapedTopic
      ? `<p>You are about to unsubscribe from topic <strong>${escapedTopic}</strong>.</p>`
      : '<p>You are about to unsubscribe from all non-mandatory communications.</p>';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Confirm Unsubscribe</title>
</head>
<body>
  <main>
    <h1>Confirm Unsubscribe</h1>
    ${topicNotice}
    <form method="POST" action="/api/v1/plugins/preferences/unsubscribe">
      <input type="hidden" name="token" value="${escapedToken}" />
      ${topicInput}
      <button type="submit">Unsubscribe</button>
    </form>
  </main>
</body>
</html>`;

    return c.html(html, 200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
  })
  .get('/:recipientId', async (c) => {
    const parsed = parseQuery(c, TenantQuerySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const pref = await PreferencesService.getPreferences(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      (identity as { team: string }).team,
    );
    if (!pref) {
      return c.json({ success: false, error: 'Recipient preferences not found' }, 404);
    }
    return c.json({ success: true, preferences: pref });
  })
  .put('/:recipientId', async (c) => {
    const parsed = await parseJsonBody(c, UpsertPreferencesSchema);
    if (!parsed.ok) return parsed.response;

    const updated = await PreferencesService.upsertPreferences({
      tenantId: parsed.data.tenantId,
      team: parsed.data.team,
      recipientId: c.req.param('recipientId'),
      email: parsed.data.email,
      phone: parsed.data.phone,
      timezone: parsed.data.timezone,
      quietHoursStart: parsed.data.quietHoursStart,
      quietHoursEnd: parsed.data.quietHoursEnd,
      channelPreferences: parsed.data.channelPreferences as Record<Channel, boolean>,
      topicPreferences: parsed.data.topicPreferences,
    });

    return c.json({ success: true, preferences: updated });
  });
