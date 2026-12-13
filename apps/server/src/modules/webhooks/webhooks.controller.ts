import { Hono } from 'hono';
import type { AppEnv } from '../../http/env';
import { parseJsonBody } from '../../http/validation';
import { WebhooksDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import type { TenantScope } from '../auth/tenant-scope';
import { jsonErrorResponse, jsonResponse } from '../messaging/messaging.controller';
import { ClientReceiptSchema, ErrorCode, WebhookStatus } from '../messaging/messaging.types';
import { ScopedMessagingService } from '../messaging/scoped-messaging.service';
import { WebhookFlowType, WebhooksService } from './webhooks.service';

const TRANSPARENT_GIF_BUFFER = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

export function resolveWebhookHttpStatus(status: WebhookStatus): number {
  return status === WebhookStatus.UNAUTHORIZED ? 401 : 200;
}

export function buildPixelGifResponse(): Response {
  return new Response(TRANSPARENT_GIF_BUFFER, {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}

function handleHubChallengeVerification(provider: string, query: Record<string, string | undefined>): Response {
  const result = WebhooksService.verifyHubChallenge(provider, query);
  if (result.verified && result.challenge) {
    return new Response(result.challenge, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain',
      },
    });
  }
  return new Response('Forbidden', { status: 403 });
}

export const webhooksController = new Hono<AppEnv>({ strict: false })
  // --- Meta / WhatsApp Webhook Handshake Verification (GET) ---
  .get(
    '/webhooks/:provider',
    withOpenApi(WebhooksDocs.hubHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider') ?? '', c.req.query());
    }),
  )
  .get(
    '/webhooks/:provider/status',
    withOpenApi(WebhooksDocs.hubStatusHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider') ?? '', c.req.query());
    }),
  )
  .get(
    '/webhooks/:provider/incoming',
    withOpenApi(WebhooksDocs.hubIncomingHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider') ?? '', c.req.query());
    }),
  )
  .get(
    '/webhooks/:provider/inbound',
    withOpenApi(WebhooksDocs.hubInboundHandshake, (c) => {
      return handleHubChallengeVerification(c.req.param('provider') ?? '', c.req.query());
    }),
  )

  // --- Dedicated WhatsApp Status Webhook (Delivery / Read / Failure Receipts) ---
  .post(
    '/webhooks/:provider/status',
    withOpenApi(WebhooksDocs.ingestStatus, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider') ?? '',
        rawBody,
        c.req.header(),
        c.req.raw,
        WebhookFlowType.STATUS,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // --- Dedicated WhatsApp Incoming Messages (2-Way Session Customer Replies) ---
  .post(
    '/webhooks/:provider/incoming',
    withOpenApi(WebhooksDocs.ingestIncoming, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider') ?? '',
        rawBody,
        c.req.header(),
        c.req.raw,
        WebhookFlowType.INCOMING,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // Inbound alias for WhatsApp incoming
  .post(
    '/webhooks/:provider/inbound',
    withOpenApi(WebhooksDocs.ingestInboundAlias, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider') ?? '',
        rawBody,
        c.req.header(),
        c.req.raw,
        WebhookFlowType.INCOMING,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // --- Unified Inbound Provider Webhook (SendGrid, Twilio, Resend, Cequens, Infobip, etc.) ---
  .post(
    '/webhooks/:provider',
    withOpenApi(WebhooksDocs.ingestProviderWebhook, async (c) => {
      const rawBody = await c.req.text();
      const result = await WebhooksService.ingestWebhook(
        c.req.param('provider') ?? '',
        rawBody,
        c.req.header(),
        c.req.raw,
      );
      return jsonResponse({ status: result.status, received: true }, resolveWebhookHttpStatus(result.status));
    }),
  )

  // --- Email Open Tracking Pixel (1x1 Transparent GIF) ---
  .get(
    '/t/:token',
    withOpenApi(WebhooksDocs.openTrackingPixel, async (c) => {
      await WebhooksService.ingestTrackingPixel(c.req.param('token') ?? '');
      return buildPixelGifResponse();
    }),
  )

  // --- Client Delivery Receipts (In-App SDKs / Mobile Client Read Receipts) ---
  .post(
    '/receipts',
    requireAuth('standard'),
    withOpenApi(WebhooksDocs.clientReceipt, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, ClientReceiptSchema, {
        code: ErrorCode.INVALID_PAYLOAD,
        message: 'Invalid client receipt payload',
      });
      if (!parsed.ok) return parsed.response;

      const scope = c.get('auth') as TenantScope;
      if (!(await ScopedMessagingService.getMessageStatus(scope, parsed.data.messageId))) {
        return jsonErrorResponse('NOT_FOUND', 'Message not found', 404, undefined, traceHeader);
      }

      await WebhooksService.ingestClientReceipt(parsed.data);
      return jsonResponse({ status: WebhookStatus.ACCEPTED, received: true }, 202, traceHeader);
    }),
  );
