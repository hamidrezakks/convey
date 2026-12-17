import { accepted, json, type Protocol } from '../outbound';

// SimpleTexting v2 messages
export const simpletextingTransformer: Protocol = {
  id: 'simpletexting',
  required: ['apiKey', 'from'],
  request: (c, to, text) =>
    json(
      'https://api-app2.simpletexting.com/v2/api/messages',
      { contactPhone: `+${to}`, accountPhone: c.from, mode: 'SINGLE_SMS_STRICTLY', text },
      { Authorization: `Bearer ${c.apiKey}` },
    ),
  accept: (r) =>
    r.error || r.errors || ['FAILED', 'REJECTED', 'ERROR'].includes(String(r.status).toUpperCase())
      ? undefined
      : accepted(r.id),
};
