import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody, parseQuery } from '../../http/validation';
import { DlqDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import type { TenantScope } from '../auth/tenant-scope';
import { DlqService } from './dlq.service';
import { jsonResponse } from './messaging.controller';
import { DlqMutatedReplaySchema } from './messaging.types';

const DlqQuerySchema = z.object({
  team: z.string().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
  offset: z.coerce.number().min(0).default(0),
});

const DlqReplaySchema = z.object({
  messageIds: z.array(z.string()).min(1, 'messageIds array must contain at least 1 message ID'),
});

export const dlqController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('standard'))
  .get(
    '/',
    withOpenApi(DlqDocs.listFailedMessages, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = parseQuery(c, DlqQuerySchema, {
        code: 'INVALID_REQUEST',
        message: 'Invalid query parameters',
      });
      if (!parsed.ok) return parsed.response;

      const { limit, offset } = parsed.data;
      const scope = c.get('auth') as TenantScope;
      const result = await DlqService.listFailedMessages({
        team: scope.developmentBypass ? parsed.data.team : scope.team,
        limit,
        offset,
        isSandbox: scope.developmentBypass ? undefined : scope.isSandbox,
      });
      return jsonResponse(result, 200, traceHeader);
    }),
  )
  .post(
    '/replay',
    withOpenApi(DlqDocs.replayFailedMessages, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, DlqReplaySchema, {
        code: 'INVALID_REQUEST',
        message: 'messageIds array is required',
      });
      if (!parsed.ok) return parsed.response;

      const result = await DlqService.replayFailedMessages(parsed.data.messageIds, c.get('auth') as TenantScope);
      return jsonResponse(result, 200, traceHeader);
    }),
  )
  .post(
    '/replay-mutated',
    withOpenApi(DlqDocs.replayMutatedMessages, async (c) => {
      const traceHeader = c.get('traceHeader');
      const parsed = await parseJsonBody(c, DlqMutatedReplaySchema, {
        code: 'INVALID_REQUEST',
        message: 'Invalid mutated replay payload',
      });
      if (!parsed.ok) return parsed.response;

      const result = await DlqService.replayMutatedMessages(parsed.data, c.get('auth') as TenantScope);
      return jsonResponse(result, 200, traceHeader);
    }),
  );
