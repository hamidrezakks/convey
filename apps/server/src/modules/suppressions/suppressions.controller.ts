import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody, parseQuery } from '../../http/validation';
import { SuppressionsDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { SuppressionsService } from './suppressions.service';

const SuppressionItemSchema = z.object({
  identifier: z.string(),
  identifierType: z.string().optional(),
  reason: z.string(),
  category: z.string().optional(),
  country: z.string().optional(),
  channel: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
});

const BulkAddSuppressionsSchema = z.object({
  items: z.array(SuppressionItemSchema),
});

const ListSuppressionsQuerySchema = z.object({
  limit: z.string().optional(),
  offset: z.string().optional(),
  channel: z.string().optional(),
  category: z.string().optional(),
  reason: z.string().optional(),
  search: z.string().optional(),
});

export const suppressionsController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post(
    '/bulk',
    withOpenApi(SuppressionsDocs.bulkAddSuppressions, async (c) => {
      const parsed = await parseJsonBody(c, BulkAddSuppressionsSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const parsedItems = parsed.data.items.map((item) => ({
        ...item,
        startsAt: item.startsAt ? new Date(item.startsAt) : undefined,
        endsAt: item.endsAt ? new Date(item.endsAt) : undefined,
      }));

      const suppressions = await SuppressionsService.bulkAddSuppressions(auth.team, parsedItems);
      return c.json({ success: true, count: suppressions.length, suppressions });
    }),
  )
  .post(
    '/',
    withOpenApi(SuppressionsDocs.addSuppression, async (c) => {
      const parsed = await parseJsonBody(c, SuppressionItemSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const supp = await SuppressionsService.addSuppression({
        team: auth.team,
        identifier: parsed.data.identifier,
        identifierType: parsed.data.identifierType,
        reason: parsed.data.reason,
        category: parsed.data.category,
        country: parsed.data.country,
        channel: parsed.data.channel,
        startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : undefined,
        endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : undefined,
      });

      return c.json({ success: true, suppression: supp });
    }),
  )
  .get(
    '/',
    withOpenApi(SuppressionsDocs.listSuppressions, async (c) => {
      const parsed = parseQuery(c, ListSuppressionsQuerySchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const result = await SuppressionsService.listSuppressions({
        team: auth.team,
        limit: parsed.data.limit ? Number.parseInt(parsed.data.limit, 10) : undefined,
        offset: parsed.data.offset ? Number.parseInt(parsed.data.offset, 10) : undefined,
        channel: parsed.data.channel,
        category: parsed.data.category,
        reason: parsed.data.reason,
        search: parsed.data.search,
      });

      return c.json(result);
    }),
  )
  .delete(
    '/:id',
    withOpenApi(SuppressionsDocs.deleteSuppression, async (c) => {
      const auth = c.get('auth');
      const deleted = await SuppressionsService.deleteSuppression(auth.team, c.req.param('id') ?? '');
      if (!deleted) {
        return c.json({ error: 'Suppression record not found' }, 404);
      }
      return c.json({ success: true });
    }),
  );
