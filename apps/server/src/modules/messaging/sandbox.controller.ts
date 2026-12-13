import { and, eq, gte, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { db } from '../../db';
import { messages } from '../../db/schema';
import type { AppEnv } from '../../http/env';
import { SandboxDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';

export const sandboxController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('standard'))
  .get(
    '/messages',
    withOpenApi(SandboxDocs.listMessages, async (c) => {
      const auth = c.get('auth');
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400 * 1000);
      const sandboxMsgs = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.team, auth.team),
            eq(messages.isSandbox, true),
            gte(messages.createdAt, thirtyDaysAgo),
            lte(messages.createdAt, now),
          ),
        )
        .limit(100);

      return c.json({ messages: sandboxMsgs });
    }),
  )
  .delete(
    '/messages',
    withOpenApi(SandboxDocs.deleteMessages, async (c) => {
      const auth = c.get('auth');
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400 * 1000);
      const result = await db
        .delete(messages)
        .where(
          and(
            eq(messages.team, auth.team),
            eq(messages.isSandbox, true),
            gte(messages.createdAt, thirtyDaysAgo),
            lte(messages.createdAt, now),
          ),
        )
        .returning({ id: messages.id });

      return c.json({ success: true, count: result.length });
    }),
  );
