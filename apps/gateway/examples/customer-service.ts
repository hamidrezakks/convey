// Run from the repository root. This is a local reference API with synthetic data.
import { timingSafeEqual } from 'node:crypto';

const token = process.env.CUSTOMER_TOKEN;
if (!token) throw new Error('Set CUSTOMER_TOKEN to a dedicated customer-service credential');

// This credential is granted exactly one scope; headers never choose another tenant.
const scope = {
  tenantId: process.env.EXAMPLE_TENANT_ID || 'demo-tenant',
  team: process.env.EXAMPLE_TEAM || 'orders',
  isSandbox: false,
};
const expectedAuth = Buffer.from(`Bearer ${token}`);
const profiles = new Map([
  ['alice', { emailAddress: 'alice@example.test', mobileNumber: '+12025550101' }],
  ['bob', { emailAddress: 'bob@example.test', mobileNumber: '+12025550102' }],
]);

function customerRecord(userId: string) {
  // In a real service, query by the authorized tenant/team/sandbox AND userId.
  // Translate your existing profile fields into Convey recipient fields here.
  const profile = profiles.get(userId);
  return profile
    ? { ...scope, userId, recipients: { email: profile.emailAddress, phone: profile.mobileNumber } }
    : undefined;
}

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.env.CUSTOMER_PORT || 4000),
  maxRequestBodySize: 4 << 20,
  async fetch(request) {
    const auth = Buffer.from(request.headers.get('authorization') || '');
    if (auth.length !== expectedAuth.length || !timingSafeEqual(auth, expectedAuth)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (
      request.headers.get('x-convey-tenant-id') !== scope.tenantId ||
      request.headers.get('x-convey-team') !== scope.team ||
      request.headers.get('x-convey-sandbox') !== String(scope.isSandbox)
    ) {
      return Response.json({ error: 'Scope not permitted for this credential' }, { status: 403 });
    }

    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/v1/customers/resolve') {
      let input: unknown;
      try {
        input = await request.json();
      } catch {
        return Response.json({ error: 'Invalid JSON' }, { status: 400 });
      }
      if (!input || typeof input !== 'object') return Response.json({ error: 'Invalid body' }, { status: 400 });
      const body = input as Record<string, unknown>;
      if (body.tenantId !== scope.tenantId || body.team !== scope.team || body.isSandbox !== scope.isSandbox) {
        return Response.json({ error: 'Body scope does not match credential' }, { status: 403 });
      }
      if (
        !Array.isArray(body.userIds) ||
        body.userIds.length < 1 ||
        body.userIds.length > 100 ||
        !body.userIds.every((id): id is string => typeof id === 'string' && id.trim() !== '' && id.length <= 512)
      ) {
        return Response.json({ error: 'Expected 1–100 user IDs' }, { status: 400 });
      }
      // Missing users are omitted, allowing independent batched submissions to succeed.
      const customers = [...new Set(body.userIds)].flatMap((id) => {
        const record = customerRecord(id);
        return record ? [record] : [];
      });
      return Response.json({ customers });
    }

    if (request.method === 'GET' && url.pathname.startsWith('/v1/customers/')) {
      if (url.searchParams.get('team') !== scope.team) {
        return Response.json({ error: 'Query scope mismatch' }, { status: 403 });
      }
      let userId: string;
      try {
        userId = decodeURIComponent(url.pathname.slice('/v1/customers/'.length));
      } catch {
        return Response.json({ error: 'Invalid user ID' }, { status: 400 });
      }
      const record = customerRecord(userId);
      return record ? Response.json(record) : Response.json({ error: 'Customer not found' }, { status: 404 });
    }
    return Response.json({ error: 'Not found' }, { status: 404 });
  },
});
console.log(`Example customer API: ${server.url}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void server.stop();
  });
}
