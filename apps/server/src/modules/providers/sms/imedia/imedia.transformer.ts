import { accepted, json, type Protocol } from '../outbound';

// iMedia Mobile Branding SMSBrandname SendSMS
export const imediaTransformer: Protocol = {
  id: 'imedia',
  required: ['token', 'senderId'],
  request: (c, to, message) =>
    json(
      'https://api.mobilebranding.vn/api/SMSBrandname/SendSMS',
      { to: `+${to}`, from: c.senderId, message, scheduled: '', requestId: '', useUnicode: 1, type: 1 },
      { token: c.token },
    ),
  accept: (r) => (r.errorCode === '000' ? accepted(r.referentId) : undefined),
};
