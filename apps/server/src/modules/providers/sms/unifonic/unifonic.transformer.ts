import { accepted, form, object, type Protocol } from '../outbound';

// Unifonic REST SMS messages
export const unifonicTransformer: Protocol = {
  id: 'unifonic',
  required: ['appSid', 'senderId'],
  request: (c, to, text) =>
    form(
      'https://el.cloud.unifonic.com/rest/SMS/messages',
      { AppSid: c.appSid, SenderID: c.senderId, Recipient: to, Body: text, responseType: 'JSON', async: 'false' },
      { Accept: 'application/json' },
    ),
  accept: (r) => {
    const data = object(r.data);
    return (r.success === true || r.success === 'true') &&
      (!r.errorCode || r.errorCode === 'ER-00') &&
      ['Queued', 'Sent'].includes(String(data.Status))
      ? accepted(data.MessageID)
      : undefined;
  },
};
