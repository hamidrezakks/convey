import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody } from '../../http/validation';
import { WebhookSubscriptionsDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { WebhookSubscriptionsService } from './webhook-subscriptions.service';

const CreateSubscriptionSchema = z.object({
  url: z.url(),
  events: z.array(z.string()),
  secret: z.string().optional(),
});

export const webhookSubscriptionsController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post(
    '/',
    withOpenApi(WebhookSubscriptionsDocs.createSubscription, async (c) => {
      const parsed = await parseJsonBody(c, CreateSubscriptionSchema);
      if (!parsed.ok) return parsed.response;

      const auth = c.get('auth');
      const subscription = await WebhookSubscriptionsService.createSubscription({
        tenantId: auth.tenantId,
        team: auth.team,
        url: parsed.data.url,
        events: parsed.data.events,
        secret: parsed.data.secret,
      });

      return c.json({ success: true, subscription });
    }),
  )
  .get(
    '/',
    withOpenApi(WebhookSubscriptionsDocs.listSubscriptions, async (c) => {
      const auth = c.get('auth');
      const subscriptions = await WebhookSubscriptionsService.listSubscriptions(auth.tenantId, auth.team);
      return c.json({ subscriptions });
    }),
  )
  .delete(
    '/:id',
    withOpenApi(WebhookSubscriptionsDocs.deleteSubscription, async (c) => {
      const auth = c.get('auth');
      const deleted = await WebhookSubscriptionsService.deleteSubscription(
        auth.tenantId,
        auth.team,
        c.req.param('id') ?? '',
      );
      if (!deleted) {
        return c.json({ error: 'Subscription not found' }, 404);
      }
      return c.json({ success: true });
    }),
  )
  .post(
    '/:id/test',
    withOpenApi(WebhookSubscriptionsDocs.testSubscription, async (c) => {
      const auth = c.get('auth');
      await WebhookSubscriptionsService.triggerEventForTenant(auth.tenantId, auth.team, 'ping.test', {
        test: true,
        message: 'Convey Webhook Test Ping',
      });
      return c.json({ success: true, message: 'Test event queued for delivery' });
    }),
  );
