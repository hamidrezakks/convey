import { accepted, basic, json, object, type Protocol } from '../outbound';

// Maqsam SMS v2
export const maqsamTransformer: Protocol = {
  id: 'maqsam',
  required: ['accessKeyId', 'accessSecret', 'senderId'],
  request: (c, to, message) =>
    json(
      'https://api.maqsam.com/v2/sms',
      { to: `+${to}`, message, sender: c.senderId },
      { Authorization: basic(c.accessKeyId, c.accessSecret) },
    ),
  accept: (r) => (r.error || r.status === 'error' ? undefined : accepted(object(r.message).identifier)),
};
