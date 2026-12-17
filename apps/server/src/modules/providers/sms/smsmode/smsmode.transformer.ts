import { accepted, json, object, type Protocol } from '../outbound';

// smsmode REST SMS v1
export const smsmodeTransformer: Protocol = {
  id: 'smsmode',
  optional: ['receiptUrl'],
  required: ['accessToken', 'from'],
  request: (c, to, text) =>
    json(
      'https://rest.smsmode.com/sms/v1/messages',
      { callbackUrlStatus: c.receiptUrl, recipient: { to }, from: c.from, body: { text } },
      { 'X-Api-Key': c.accessToken, Accept: 'application/json' },
    ),
  accept: (r, status) =>
    status === 201 && ['ENROUTE', 'SCHEDULED'].includes(String(object(r.status).value))
      ? accepted(r.messageId)
      : undefined,
};
