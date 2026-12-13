import type { Context, Input } from 'hono';
import type { z } from 'zod';
import { ErrorCode } from '../modules/messaging/messaging.types';
import type { AppEnv } from './env';

export function formatZodValidationDetails(issues: z.ZodIssue[]) {
  return issues.map((issue) => ({
    path: issue.path.join('.'),
    code: issue.code,
    message: issue.message,
  }));
}

function buildValidationError(code: string, message: string, details: unknown, traceHeader?: string): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (traceHeader) {
    headers.traceparent = traceHeader;
  }
  return new Response(
    JSON.stringify({
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    }),
    { status: 400, headers },
  );
}

export async function readOptionalJson<
  T = Record<string, unknown>,
  P extends string = string,
  I extends Input = Record<string, never>,
>(c: Context<AppEnv, P, I>): Promise<T> {
  try {
    const parsed = await c.req.json();
    return (parsed ?? {}) as T;
  } catch {
    return {} as T;
  }
}

export async function parseJsonBody<
  S extends z.ZodType,
  P extends string = string,
  I extends Input = Record<string, never>,
>(
  c: Context<AppEnv, P, I>,
  schema: S,
  options?: { code?: string; message?: string; transform?: (raw: unknown) => unknown },
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: Response }> {
  const traceHeader = c.get('traceHeader');
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return {
      ok: false,
      response: buildValidationError(
        options?.code ?? ErrorCode.VALIDATION_ERROR,
        options?.message ?? 'Invalid JSON request body',
        undefined,
        traceHeader,
      ),
    };
  }

  const input = options?.transform ? options.transform(raw) : raw;
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      response: buildValidationError(
        options?.code ?? ErrorCode.VALIDATION_ERROR,
        options?.message ?? 'Invalid request payload',
        formatZodValidationDetails(parsed.error.issues),
        traceHeader,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

export function parseQuery<S extends z.ZodType, P extends string = string, I extends Input = Record<string, never>>(
  c: Context<AppEnv, P, I>,
  schema: S,
  options?: { code?: string; message?: string },
): { ok: true; data: z.infer<S> } | { ok: false; response: Response } {
  const traceHeader = c.get('traceHeader');
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success) {
    return {
      ok: false,
      response: buildValidationError(
        options?.code ?? ErrorCode.VALIDATION_ERROR,
        options?.message ?? 'Invalid query parameters',
        formatZodValidationDetails(parsed.error.issues),
        traceHeader,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}
