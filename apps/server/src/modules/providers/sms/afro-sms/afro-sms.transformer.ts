import { accepted, json, object, type Protocol } from '../outbound';

// AfroMessage send API
export const afroSmsTransformer: Protocol = {
  id: 'afro-sms',
  required: ['apiKey', 'senderId'],
  request: (c, to, message) =>
    json(
      'https://api.afromessage.com/api/send',
      { sender: c.senderId, to: `+${to}`, message },
      { Authorization: `Bearer ${c.apiKey}` },
    ),
  accept: (r) => (r.acknowledge === 'success' ? accepted(object(r.response).message_id) : undefined),
};
