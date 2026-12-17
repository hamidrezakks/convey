import { accepted, json, type Protocol } from '../outbound';

// Spotler Message API v3 (Eazy SMS)
export const eazySmsTransformer: Protocol = {
  id: 'eazy-sms',
  required: ['apiKey', 'channelId'],
  optional: ['senderId'],
  validate: (c) => /^[a-zA-Z0-9_+-][a-zA-Z0-9_.+-]*@sms\.eazy\.im$/.test(c.channelId),
  request: (c, to, text) =>
    json(
      `https://api.eazy.im/v3/channels/${c.channelId}/messages/${to}@sms.eazy.im`,
      { message: { type: 'text', text }, senderId: c.senderId },
      { Authorization: `Bearer ${c.apiKey}` },
    ),
  accept: (r) => (r.error || r.errors || r.status === 'rejected' ? undefined : accepted(r.id)),
};
