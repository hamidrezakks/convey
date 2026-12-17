import type { Protocol } from '../outbound';

// Kannel 1.4 sendsms HTTP POST
export const kannelTransformer: Protocol = {
  id: 'kannel',
  optional: ['receiptUrl'],
  required: ['gatewayUrl', 'username', 'password', 'from'],
  validate: (c) => {
    try {
      const u = new URL(c.gatewayUrl);
      return (
        u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && u.pathname.endsWith('/sendsms')
      );
    } catch {
      return false;
    }
  },
  reference: 'callback',
  request: (c, to, text, reference) => ({
    url: c.gatewayUrl,
    headers: {
      'Content-Type': 'text/plain; charset=UTF-8',
      'X-Kannel-Username': c.username,
      'X-Kannel-Password': c.password,
      'X-Kannel-From': c.from,
      ...(reference
        ? { 'X-Kannel-DLR-Mask': '3', 'X-Kannel-DLR-Url': `${c.receiptUrl}?reference=${reference}&status=%d` }
        : {}),
      'X-Kannel-To': `+${to}`,
    },
    body: text,
  }),
  accept: (_r, status, raw) => (status === 202 && raw === '0: Accepted for delivery' ? { success: true } : undefined),
};
