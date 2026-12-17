import { form, type Protocol } from '../outbound';

// SMS Central Australia v3.0
export const smsCentralTransformer: Protocol = {
  id: 'sms-central',
  required: ['username', 'password', 'from'],
  reference: 'always',
  request: (c, to, text, reference) =>
    form('https://my.smscentral.com.au/api/v3.0', {
      USERNAME: c.username,
      PASSWORD: c.password,
      ACTION: 'send',
      ...(reference ? { REFERENCE: reference } : {}),
      ORIGINATOR: c.from,
      RECIPIENT: to,
      MESSAGE_TEXT: text,
    }),
  accept: (_r, status, raw) => (status === 200 && raw === '0' ? { success: true } : undefined),
};
