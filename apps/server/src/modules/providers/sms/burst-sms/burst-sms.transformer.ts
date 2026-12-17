import { accepted, basic, object, type Protocol } from '../outbound';

// Kudosity TransmitSMS send-sms.json
export const burstSmsTransformer: Protocol = {
  id: 'burst-sms',
  optional: ['receiptUrl'],
  required: ['apiKey', 'apiSecret'],
  request: (c, to, message) => {
    const body = new FormData();
    body.set('to', to);
    if (c.receiptUrl) body.set('dlr_callback', c.receiptUrl);
    body.set('message', message);
    return {
      url: 'https://api.transmitsms.com/send-sms.json',
      headers: { Authorization: basic(c.apiKey, c.apiSecret) },
      body,
    };
  },
  accept: (r) => (object(r.error).code === 'SUCCESS' && r.recipients === 1 ? accepted(r.message_id) : undefined),
};
