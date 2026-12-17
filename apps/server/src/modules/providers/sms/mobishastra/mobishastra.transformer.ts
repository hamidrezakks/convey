import { accepted, json, type Protocol, single } from '../outbound';

// MobiShastra sendsms_api_json
export const mobishastraTransformer: Protocol = {
  id: 'mobishastra',
  required: ['username', 'password', 'senderId'],
  request: (c, number, text) => {
    const unicode = Buffer.byteLength(text) !== text.length;
    const msg = unicode ? Buffer.from(text, 'utf16le').swap16().toString('hex') : text;
    return json('https://mshastra.com/sendsms_api_json.aspx', [
      { user: c.username, pwd: c.password, number, msg, sender: c.senderId, language: unicode ? 'Unicode' : 'English' },
    ]);
  },
  accept: (_r, _status, raw) => {
    if (raw.startsWith('[')) {
      let record: unknown;
      try {
        record = JSON.parse(raw);
      } catch {
        return;
      }
      const message = single(record);
      return message.response === 'send success' && typeof message.number === 'string' && /^\d+$/.test(message.number)
        ? accepted(message.msg_id)
        : undefined;
    }
    return accepted(
      /^(?:<\?xml[^>]*>\s*)?<response>\s*<message>\s*<msg_id>\s*(\d+)\s*<\/msg_id>\s*<number>\s*\d+\s*<\/number>\s*<str_response>\s*Send Successful\s*<\/str_response>\s*<\/message>\s*<\/response>$/.exec(
        raw,
      )?.[1],
    );
  },
};
