import { accepted, basic, form, json, type Protocol } from '../outbound';

// RingCentral JWT OAuth and REST v1.0 SMS
export const ringCentralTransformer: Protocol = {
  id: 'ring-central',
  required: ['clientId', 'clientSecret', 'serverUrl', 'jwtToken', 'from'],
  validate: (c) => c.serverUrl === 'https://platform.ringcentral.com',
  token: (c) =>
    form(
      `${c.serverUrl}/restapi/oauth/token`,
      { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: c.jwtToken },
      { Authorization: basic(c.clientId, c.clientSecret) },
    ),
  request: (c, to, text) =>
    json(
      `${c.serverUrl}/restapi/v1.0/account/~/extension/~/sms`,
      { from: { phoneNumber: c.from }, to: [{ phoneNumber: `+${to}` }], text },
      { Authorization: `Bearer ${c.accessToken}` },
    ),
  accept: (r) => (['Queued', 'Sent', 'Delivered'].includes(String(r.messageStatus)) ? accepted(r.id) : undefined),
};
