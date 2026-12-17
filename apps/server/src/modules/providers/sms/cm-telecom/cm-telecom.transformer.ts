import { json, type Protocol, single } from '../outbound';

// CM.com Business Messaging v1.0
export const cmTelecomTransformer: Protocol = {
  id: 'cm-telecom',
  required: ['productToken', 'from'],
  reference: 'always',
  request: (c, to, text, reference) =>
    json('https://gw.messaging.cm.com/v1.0/message', {
      messages: {
        authentication: { productToken: c.productToken },
        msg: [
          {
            reference,
            from: c.from,
            to: [{ number: `+${to}` }],
            body: { type: 'auto', content: text },
            allowedChannels: ['SMS'],
          },
        ],
      },
    }),
  accept: (r) => (r.statusCode === 201 && single(r.details).status === 'Accepted' ? { success: true } : undefined),
};
