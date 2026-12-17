import { accepted, json, object, type Protocol } from '../outbound';

// Sendchamp SMS v1
export const sendchampTransformer: Protocol = {
  id: 'sendchamp',
  required: ['publicKey', 'routeId', 'senderName'],
  validate: (c) => ['non_dnd', 'dnd', 'international'].includes(c.routeId),
  request: (c, to, message) =>
    json(
      'https://api.sendchamp.com/api/v1/sms/send',
      { to: [to], message, sender_name: c.senderName, route: c.routeId },
      { Authorization: `Bearer ${c.publicKey}`, Accept: 'application/json' },
    ),
  accept: (r) => (r.status === 'success' ? accepted(object(r.data).business_id) : undefined),
};
