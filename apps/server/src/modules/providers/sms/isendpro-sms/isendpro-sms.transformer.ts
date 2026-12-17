import { json, object, type Protocol, single } from '../outbound';

// iSendPro REST JSON /cgi-bin/sms
export const isendproSmsTransformer: Protocol = {
  id: 'isendpro-sms',
  required: ['apiKey', 'sender'],
  request: (c, num, sms) =>
    json('https://apirest.isendpro.com/cgi-bin/sms', { keyid: c.apiKey, num, sms, emetteur: c.sender }),
  accept: (r) => {
    const result = single(object(r.etat).etat);
    return (result.code === '0' || result.code === 0) && typeof result.tel === 'string' && /^\d+$/.test(result.tel)
      ? { success: true }
      : undefined;
  },
};
