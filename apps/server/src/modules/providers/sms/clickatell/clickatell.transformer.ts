import { accepted, json, object, type Protocol, single } from '../outbound';

// Clickatell REST X-Version 1
export const clickatellTransformer: Protocol = {
  id: 'clickatell',
  required: ['apiKey'],
  request: (c, to, text) =>
    json(
      'https://api.clickatell.com/rest/message',
      { text, to: [to] },
      { Authorization: `Bearer ${c.apiKey}`, 'X-Version': '1', Accept: 'application/json' },
    ),
  accept: (r, status) => {
    const result = single(object(r.data).message);
    return status === 202 && result.accepted === true ? accepted(result.apiMessageId) : undefined;
  },
};
