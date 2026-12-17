import { timingSafeEqual } from 'node:crypto';
import { object } from './sms-fields';

type Mapping = { id: string; status: string; delivered: string[]; failed: string[] };
function path(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]+(?:\.[\w-]+){0,7}$/.test(value);
}
function labels(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'string' && v.trim().length > 0);
}

// These two providers do not publish a common delivery report schema.
// Configure paths and terminal values only from confirmed account reports.
export function receiptMapping(providerId: string): Mapping | undefined {
  if (providerId !== 'maqsam' && providerId !== 'mobishastra') return;
  const raw = process.env[`CONVEY_SMS_RECEIPT_MAP_${providerId.toUpperCase()}`];
  if (!raw) return;
  try {
    const { id, status, delivered, failed } = object(JSON.parse(raw));
    if (!path(id) || !path(status) || id === status || !labels(delivered) || !labels(failed)) return;
    const ok = delivered.map((v) => v.toLowerCase());
    const errors = failed.map((v) => v.toLowerCase());
    if (ok.some((v) => errors.includes(v))) return;
    return { id, status, delivered: ok, failed: errors };
  } catch {
    return;
  }
}
export function readField(record: Record<string, unknown>, field: string): unknown {
  let current: unknown = record;
  for (const key of field.split('.')) {
    const parent = object(current);
    if (!Object.hasOwn(parent, key)) return;
    current = parent[key];
  }
  return current;
}

// Opt-in, provider-specific callback credential for vendors without signed delivery reports.
// Never use the signed gateway's shared secret as a URL credential.
export function verifyDirectSmsCallback(providerId: string, req: Request): boolean {
  if (req.method !== 'POST' || !['sendchamp', 'maqsam', 'mobishastra'].includes(providerId)) return false;
  if (req.headers.has('x-convey-webhook-signature') || req.headers.has('x-convey-webhook-timestamp')) return false;
  const url = new URL(req.url);
  if (url.pathname !== `/v1/webhooks/${providerId}/status`) return false;
  const tokens = url.searchParams.getAll('receipt_token');
  const key = providerId.toUpperCase();
  const secret = process.env[`CONVEY_SMS_RECEIPT_TOKEN_${key}`];
  if (
    !secret ||
    secret === process.env[`CONVEY_WEBHOOK_SECRET_${key}`] ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    tokens.length !== 1 ||
    !/^[a-f0-9]{64}$/.test(tokens[0])
  )
    return false;
  return (
    timingSafeEqual(Buffer.from(secret), Buffer.from(tokens[0])) &&
    (providerId === 'sendchamp' || !!receiptMapping(providerId))
  );
}
