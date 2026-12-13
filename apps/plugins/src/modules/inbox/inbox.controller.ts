import { Hono } from 'hono';
import { z } from 'zod';
import { type PluginsEnv, pluginAuth } from '../../auth';
import { parseJsonBody, parseQuery } from '../../validation';
import { InboxService } from './inbox.service';

const CreateInboxSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  recipientId: z.string(),
  title: z.string(),
  body: z.string(),
  ctaUrl: z.string().optional(),
  iconUrl: z.string().optional(),
  category: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

const FeedQuerySchema = z.object({
  tenantId: z.string(),
  page: z.coerce.number().default(1),
  limit: z.coerce.number().default(20),
  unreadOnly: z.stringbool().default(false),
});

const NotificationIdsSchema = z.object({
  tenantId: z.string(),
  notificationIds: z.array(z.string()),
});

const TenantBodySchema = z.object({
  tenantId: z.string(),
});

const FeedSseQuerySchema = z.object({
  tenantId: z.string(),
});

export const inboxController = new Hono<PluginsEnv>({ strict: false })
  .use('*', pluginAuth)
  .post('/', async (c) => {
    const parsed = await parseJsonBody(c, CreateInboxSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const notification = await InboxService.createNotification(parsed.data);
      return c.json({ success: true, notification }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/:recipientId', async (c) => {
    const parsed = parseQuery(c, FeedQuerySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const feed = await InboxService.getFeed({
      tenantId: parsed.data.tenantId,
      team: (identity as { team: string }).team,
      recipientId: c.req.param('recipientId'),
      page: parsed.data.page,
      limit: parsed.data.limit,
      unreadOnly: parsed.data.unreadOnly,
    });

    return c.json({ success: true, ...feed });
  })
  .patch('/:recipientId/read', async (c) => {
    const parsed = await parseJsonBody(c, NotificationIdsSchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await InboxService.markAsRead(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      parsed.data.notificationIds,
      (identity as { team: string }).team,
    );

    return c.json({ success: true, ...result });
  })
  .patch('/:recipientId/read-all', async (c) => {
    const parsed = await parseJsonBody(c, TenantBodySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await InboxService.markAllAsRead(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      (identity as { team: string }).team,
    );
    return c.json(result);
  })
  .patch('/:recipientId/archive', async (c) => {
    const parsed = await parseJsonBody(c, NotificationIdsSchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await InboxService.archiveNotifications(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      parsed.data.notificationIds,
      (identity as { team: string }).team,
    );

    return c.json({ success: true, ...result });
  })
  .get('/:recipientId/feed', async (c) => {
    const parsed = parseQuery(c, FeedSseQuerySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const initialFeed = await InboxService.getFeed({
      tenantId: parsed.data.tenantId,
      team: (identity as { team: string }).team,
      recipientId: c.req.param('recipientId'),
      limit: 10,
    });

    let interval: ReturnType<typeof setInterval> | undefined;

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();

        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ unreadCount: initialFeed.unreadCount })}\n\n`),
        );

        for (const item of initialFeed.items) {
          controller.enqueue(encoder.encode(`event: notification\ndata: ${JSON.stringify(item)}\n\n`));
        }

        interval = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`event: ping\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`));
          } catch {
            if (interval) clearInterval(interval);
          }
        }, 10000);
      },
      cancel() {
        if (interval) clearInterval(interval);
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  });
