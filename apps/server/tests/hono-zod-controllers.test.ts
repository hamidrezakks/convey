import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { Hono } from 'hono';
import { env } from '../src/config/env';
import { batchesController } from '../src/modules/messaging/batches.controller';
import { suppressionsController } from '../src/modules/suppressions/suppressions.controller';
import { templatesController } from '../src/modules/templates/templates.controller';
import { TemplatesService } from '../src/modules/templates/templates.service';
import { webhookSubscriptionsController } from '../src/modules/webhooks/webhook-subscriptions.controller';

describe('Hono + Zod v4 Shared Config Controllers', () => {
  const originalRequireAuth = env.CONVEY_REQUIRE_AUTH;

  beforeAll(() => {
    env.CONVEY_REQUIRE_AUTH = false;
  });

  afterAll(() => {
    env.CONVEY_REQUIRE_AUTH = originalRequireAuth;
  });

  const app = new Hono({ strict: false })
    .route('/v1/batches', batchesController)
    .route('/v1/suppressions', suppressionsController)
    .route('/v1/templates', templatesController)
    .route('/v1/webhook-subscriptions', webhookSubscriptionsController);

  it('routes GET /v1/templates/partials to the static partials handler rather than /:slug', async () => {
    const partialsSpy = spyOn(TemplatesService, 'listPartials').mockResolvedValueOnce([]);
    const slugSpy = spyOn(TemplatesService, 'getTemplateBySlug');
    try {
      const res = await app.fetch(new Request('http://localhost/v1/templates/partials'));
      expect(res.status).toBe(200);
      const body = (await res.json()) as { success: boolean; partials?: unknown[] };
      expect(body.success).toBe(true);
      expect(body.partials).toEqual([]);
      expect(partialsSpy).toHaveBeenCalledTimes(1);
      expect(slugSpy).not.toHaveBeenCalled();
    } finally {
      partialsSpy.mockRestore();
      slugSpy.mockRestore();
    }
  });

  it('validates payloads with Zod v4 and returns 400 VALIDATION_ERROR', async () => {
    const batchRes = await app.fetch(
      new Request('http://localhost/v1/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totalCount: 0 }),
      }),
    );
    expect(batchRes.status).toBe(400);
    const batchErr = (await batchRes.json()) as { error: { code: string } };
    expect(batchErr.error.code).toBe('VALIDATION_ERROR');

    const webhookRes = await app.fetch(
      new Request('http://localhost/v1/webhook-subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'not-a-uri', events: ['message.delivered'] }),
      }),
    );
    expect(webhookRes.status).toBe(400);
    const webhookErr = (await webhookRes.json()) as { error: { code: string } };
    expect(webhookErr.error.code).toBe('VALIDATION_ERROR');
  });
});
