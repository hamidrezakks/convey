import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody } from '../../http/validation';
import { BatchesDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { BatchesService } from './batches.service';

const CreateBatchSchema = z.object({
  totalCount: z.number().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const batchesController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post(
    '/',
    withOpenApi(BatchesDocs.createBatch, async (c) => {
      const parsed = await parseJsonBody(c, CreateBatchSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const batch = await BatchesService.createBatch({
        tenantId: auth.tenantId,
        team: auth.team,
        totalCount: parsed.data.totalCount,
        metadata: parsed.data.metadata,
      });

      return c.json({ success: true, batch }, 201);
    }),
  )
  .get(
    '/',
    withOpenApi(BatchesDocs.listBatches, async (c) => {
      const auth = c.get('auth');
      const list = await BatchesService.listBatches(auth.tenantId, auth.team);
      return c.json({ success: true, batches: list });
    }),
  )
  .get(
    '/:batchId',
    withOpenApi(BatchesDocs.getBatch, async (c) => {
      const auth = c.get('auth');
      const batch = await BatchesService.getBatch(auth.tenantId, auth.team, c.req.param('batchId') ?? '');
      if (!batch) {
        return c.json({ success: false, error: 'Batch not found' }, 404);
      }
      return c.json({ success: true, batch });
    }),
  )
  .post(
    '/:batchId/pause',
    withOpenApi(BatchesDocs.pauseBatch, async (c) => {
      const auth = c.get('auth');
      const updated = await BatchesService.pauseBatch(auth.tenantId, auth.team, c.req.param('batchId') ?? '');
      if (!updated) {
        return c.json({ success: false, error: 'Batch not found or cannot be paused' }, 404);
      }
      return c.json({ success: true, batch: updated });
    }),
  )
  .post(
    '/:batchId/resume',
    withOpenApi(BatchesDocs.resumeBatch, async (c) => {
      const auth = c.get('auth');
      const updated = await BatchesService.resumeBatch(auth.tenantId, auth.team, c.req.param('batchId') ?? '');
      if (!updated) {
        return c.json({ success: false, error: 'Batch not found or cannot be resumed' }, 404);
      }
      return c.json({ success: true, batch: updated });
    }),
  )
  .post(
    '/:batchId/cancel',
    withOpenApi(BatchesDocs.cancelBatch, async (c) => {
      const auth = c.get('auth');
      const updated = await BatchesService.cancelBatch(auth.tenantId, auth.team, c.req.param('batchId') ?? '');
      if (!updated) {
        return c.json({ success: false, error: 'Batch not found or cannot be cancelled' }, 404);
      }
      return c.json({ success: true, batch: updated });
    }),
  );
