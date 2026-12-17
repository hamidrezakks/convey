import { accepted, json, type Protocol, single } from '../outbound';

// Ruach Notify SendSMS v2
export const ruachSmsTransformer: Protocol = {
  id: 'ruach-sms',
  required: ['apiKey', 'clientId', 'senderId'],
  request: (c, to, text) =>
    json('https://app.notify.ng/api/v2/SendSMS', {
      ApiKey: c.apiKey,
      ClientId: c.clientId,
      SenderId: c.senderId,
      MobileNumbers: to,
      Message: text,
      Is_Unicode: Buffer.byteLength(text) !== text.length,
      Is_Flash: false,
    }),
  accept: (r) => (r.ErrorCode === 0 || r.ErrorCode === '0' ? accepted(single(r.Data).MessageId) : undefined),
};
