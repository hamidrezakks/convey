import { accepted, form, type Protocol } from '../outbound';

// Gupshup Enterprise GatewayAPI 1.1
export const gupshupTransformer: Protocol = {
  id: 'gupshup',
  required: ['userId', 'password', 'mask'],
  request: (c, to, text) =>
    form('https://enterprise.smsgupshup.com/GatewayAPI/rest', {
      method: 'sendMessage',
      v: '1.1',
      userid: c.userId,
      password: c.password,
      send_to: to,
      mask: c.mask,
      msg_type: Buffer.byteLength(text) !== text.length ? 'Unicode_Text' : 'text',
      msg: text,
    }),
  accept: (_r, _status, raw) => accepted(/^success[ \t]*\|[ \t]*\d+[ \t]*\|[ \t]*([\w-]+)$/i.exec(raw)?.[1]),
};
