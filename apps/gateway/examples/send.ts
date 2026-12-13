// Run one submission: bun apps/gateway/examples/send.ts [--bulk]
const origin = process.env.GATEWAY_URL?.replace(/\/$/, '');
const apiKey = process.env.CONVEY_API_KEY;
const requestKey = process.env.REQUEST_KEY;
if (!origin || !apiKey || !requestKey) {
  throw new Error('GATEWAY_URL, CONVEY_API_KEY, and REQUEST_KEY are required');
}
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--bulk')) throw new Error('Usage: send.ts [--bulk]');
const bulk = args[0] === '--bulk';
function message(userId: string) {
  return {
    userId,
    idempotencyKey: `${requestKey}:${userId}`,
    category: 'transactional',
    country: 'US',
    channels: [
      { channel: 'email', content: { subject: 'Order confirmed', text: 'Thank you for your order.' } },
      { channel: 'sms', content: { text: 'Your order is confirmed.' } },
    ],
  };
}
const payload = bulk ? { messages: ['alice', 'bob'].map(message) } : message(process.env.USER_ID || 'alice');
const response = await fetch(`${origin}/v1/messages${bulk ? '/bulk' : ''}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
  signal: AbortSignal.timeout(20000),
});
const result = await response.text();
console.log(`HTTP ${response.status}\n${result}`);
if (!response.ok) process.exitCode = 1;

export {};
