import { accepted, json, type Protocol } from '../outbound';

// Termii v3 Switch SMS
export const termiiTransformer: Protocol = {
  id: 'termii',
  required: ['apiKey', 'senderId'],
  request: (c, to, sms) =>
    json('https://v3.api.termii.com/api/sms/send', {
      to,
      from: c.senderId,
      sms,
      type: 'plain',
      channel: 'generic',
      api_key: c.apiKey,
    }),
  accept: (r) => (r.code === 'ok' ? accepted(r.message_id) : undefined),
};
