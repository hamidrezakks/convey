import { accepted, json, type Protocol } from '../outbound';

// iSendSMS messages v1
export const isendSmsTransformer: Protocol = {
  id: 'isend-sms',
  required: ['apiKey', 'senderId'],
  validate: (c) => /^[1-9]\d*$/.test(c.senderId),
  request: (c, to, message) =>
    json(
      'https://www.isendsms.com/api/v1/messages/send',
      {
        sender_ids: [c.senderId],
        mobile_numbers: [`+${to}`],
        type: 'SMS',
        message,
        recurring: false,
        delivery_report: false,
      },
      { Authorization: `Bearer ${c.apiKey}`, Accept: 'application/json' },
    ),
  accept: (r, status) =>
    status === 201 &&
    r.type === 'SMS' &&
    ['Pending', 'Queued', 'Processing', 'Processed', 'Scheduled'].includes(String(r.status))
      ? accepted(r.id)
      : undefined,
};
