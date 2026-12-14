import { Hono } from 'hono';
import { env } from '../../config/env';
import type { AppEnv } from '../../http/env';
import { sanitizeServerErrorMessage } from '../../http/security';
import { formatZodValidationDetails, parseJsonBody } from '../../http/validation';
import { MessagingDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { type TenantScope, TenantScopeError } from '../auth/tenant-scope';
import { IdempotencyConflictError } from './idempotency.service';
import {
  BulkSendMessageRequestSchema,
  DomainValidationError,
  ErrorCode,
  SendMessageRequestSchema,
  SystemOverloadError,
  TemplatePreviewRequestSchema,
} from './messaging.types';
import { ScopedMessagingService } from './scoped-messaging.service';
import { TemplateEngine } from './template-engine';

export { formatZodValidationDetails };

export function jsonResponse(body: unknown, status = 200, traceHeader?: string): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (traceHeader) {
    headers.traceparent = traceHeader;
  }
  return new Response(JSON.stringify(body), {
    status,
    headers,
  });
}

export function jsonErrorResponse(
  code: string,
  message: string,
  status = 400,
  details?: unknown,
  traceHeader?: string,
): Response {
  return jsonResponse(
    {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    status,
    traceHeader,
  );
}

export const messagingController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('standard'))
  .post(
    '/bulk',
    withOpenApi(MessagingDocs.bulkSendMessage, async (c) => {
      const traceHeader = c.get('traceHeader');
      const auth = c.get('auth') as TenantScope;

      const parsed = await parseJsonBody(c, BulkSendMessageRequestSchema, {
        message: 'Invalid bulk message request',
        transform: (raw) => (Array.isArray(raw) ? { messages: raw } : raw),
      });
      if (!parsed.ok) return parsed.response;

      try {
        const results = await ScopedMessagingService.acceptBulkMessages(auth, parsed.data.messages);
        return jsonResponse({ total: results.length, items: results }, 202, traceHeader);
      } catch (error) {
        if (error instanceof TenantScopeError)
          return jsonErrorResponse('FORBIDDEN', error.message, 403, undefined, traceHeader);
        throw error;
      }
    }),
  )
  .post(
    '/',
    withOpenApi(MessagingDocs.sendMessage, async (c) => {
      const traceHeader = c.get('traceHeader');
      const auth = c.get('auth') as TenantScope;

      const parsed = await parseJsonBody(c, SendMessageRequestSchema, {
        message: 'Invalid message request',
      });
      if (!parsed.ok) return parsed.response;

      try {
        const result = await ScopedMessagingService.acceptMessage(auth, parsed.data);
        return jsonResponse(result.body, result.statusCode, traceHeader);
      } catch (err: unknown) {
        if (err instanceof TenantScopeError)
          return jsonErrorResponse('FORBIDDEN', err.message, 403, undefined, traceHeader);
        if (err instanceof IdempotencyConflictError) {
          return jsonErrorResponse(ErrorCode.IDEMPOTENCY_CONFLICT, err.message, 409, undefined, traceHeader);
        }
        if (err instanceof SystemOverloadError) {
          const res = jsonErrorResponse(ErrorCode.SERVICE_UNAVAILABLE, err.message, 503, undefined, traceHeader);
          res.headers.set('Retry-After', String(err.retryAfterSeconds));
          return res;
        }
        if (err instanceof DomainValidationError) {
          return jsonErrorResponse(ErrorCode.VALIDATION_ERROR, err.message, 400, undefined, traceHeader);
        }
        return jsonErrorResponse(
          ErrorCode.SERVER_ERROR,
          sanitizeServerErrorMessage((err as Error)?.message || 'Internal dispatch failure', env.NODE_ENV),
          500,
          undefined,
          traceHeader,
        );
      }
    }),
  )
  .get(
    '/:messageId',
    withOpenApi(MessagingDocs.getMessageStatus, async (c) => {
      const traceHeader = c.get('traceHeader');
      const messageId = c.req.param('messageId') ?? '';
      const includeTimeline = c.req.query('include') === 'timeline';

      const status = await ScopedMessagingService.getMessageStatus(
        c.get('auth') as TenantScope,
        messageId,
        includeTimeline,
      );

      if (!status) {
        return jsonErrorResponse(ErrorCode.NOT_FOUND, `Message ${messageId} not found`, 404, undefined, traceHeader);
      }

      return jsonResponse(status, 200, traceHeader);
    }),
  )
  .get(
    '/:messageId/timeline',
    withOpenApi(MessagingDocs.getMessageTimeline, async (c) => {
      const traceHeader = c.get('traceHeader');
      const messageId = c.req.param('messageId') ?? '';

      const status = await ScopedMessagingService.getMessageStatus(c.get('auth') as TenantScope, messageId, true);
      if (!status) {
        return jsonErrorResponse(ErrorCode.NOT_FOUND, `Message ${messageId} not found`, 404, undefined, traceHeader);
      }

      return jsonResponse({ messageId, timeline: status.timeline || [] }, 200, traceHeader);
    }),
  )
  .get(
    '/:messageId/trace',
    withOpenApi(MessagingDocs.getMessageTrace, async (c) => {
      const traceHeader = c.get('traceHeader');
      const messageId = c.req.param('messageId') ?? '';

      const traceReport = await ScopedMessagingService.getMessageDeliveryTrace(c.get('auth') as TenantScope, messageId);
      if (!traceReport) {
        return jsonErrorResponse(
          ErrorCode.NOT_FOUND,
          `Message ${messageId} not found for trace evaluation`,
          404,
          undefined,
          traceHeader,
        );
      }

      return jsonResponse(traceReport, 200, traceHeader);
    }),
  )
  .post(
    '/templates/preview',
    withOpenApi(MessagingDocs.previewTemplate, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, TemplatePreviewRequestSchema, {
        message: 'Invalid template preview payload',
      });
      if (!parsed.ok) return parsed.response;

      const rendered = TemplateEngine.render(parsed.data.template, parsed.data.variables, parsed.data.recipient);
      return jsonResponse(rendered, 200, traceHeader);
    }),
  );
