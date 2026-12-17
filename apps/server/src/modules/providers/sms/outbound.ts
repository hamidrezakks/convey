import type { ProviderAdapter } from '../core/provider-adapter';
import { normalizeProviderConfig } from '../core/provider-config';
import { httpErrorCategory, providerFetch } from '../core/provider-http';
import { Channel, ErrorCategory, type ProviderSendOptions, type ProviderSendResult } from '../core/provider-types';

type Config = Record<string, string>;
type Fields = Record<string, unknown>;
export type Submission = { url: string; headers: Config; body: string | URLSearchParams | FormData };
export type Protocol = {
  id: string;
  required: string[];
  optional?: string[];
  validate?: (config: Config) => boolean;
  request: (config: Config, phone: string, text: string) => Submission;
  token?: (config: Config) => Submission;
  accept: (data: Fields, status: number, raw: string) => ProviderSendResult | undefined;
};

export function object(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : {};
}
export function single(value: unknown) {
  return object(Array.isArray(value) && value.length === 1 ? value[0] : undefined);
}
export function accepted(id: unknown): ProviderSendResult | undefined {
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    return { success: true, providerMessageId: String(id) };
  if (
    typeof id === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,254}$/.test(id) &&
    !['0', 'null', 'undefined'].includes(id)
  )
    return { success: true, providerMessageId: id };
}
export function basic(user: string, secret: string) {
  return `Basic ${Buffer.from(`${user}:${secret}`).toString('base64')}`;
}
export function json(url: string, payload: unknown, headers: Config = {}): Submission {
  return { url, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(payload) };
}
export function form(url: string, payload: Config, headers: Config = {}): Submission {
  return {
    url,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(payload),
  };
}
function failure(code: string, category = ErrorCategory.PERMANENT): ProviderSendResult {
  return { success: false, error: { code, category, message: code.replaceAll('_', ' ') } };
}
function rejected(status: number) {
  if (status === 408 || status === 504) return failure('SMS_ACCEPTANCE_UNCONFIRMED', ErrorCategory.UNKNOWN);
  return failure(`SMS_HTTP_${status}`, httpErrorCategory(status));
}

async function post({ url, headers, body }: Submission) {
  return providerFetch(url, { method: 'POST', headers, body });
}

// These integrations submit one SMS only. No unsigned callback can advance delivery state.
export class OutboundSms implements ProviderAdapter {
  readonly channel = Channel.SMS;
  readonly capabilities = {
    supportsBulk: false,
    supportsDeliveryReceipts: false,
    supportsReadReceipts: false,
    supportsAttachments: false,
    supportsTemplates: false,
    supportsMedia: false,
  };
  readonly id: string;
  constructor(
    private readonly protocol: Protocol,
    private readonly defaults: Fields = {},
  ) {
    this.id = protocol.id;
  }
  private config(input: Fields) {
    const normalized = normalizeProviderConfig(this.id, { ...this.defaults, ...input });
    const config: Config = {};
    for (const key of this.protocol.required) {
      const value = normalized[key];
      if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value)) return;
      config[key] = value.trim();
    }
    for (const key of this.protocol.optional ?? []) {
      const value = normalized[key];
      if (value == null || value === '') continue;
      if (typeof value !== 'string' || /[\r\n]/.test(value)) return;
      if (value.trim()) config[key] = value.trim();
    }
    if (!this.protocol.validate || this.protocol.validate(config)) return config;
  }
  hasSetup(input: Fields = {}) {
    return !!this.config(input);
  }
  transformResponse(response: unknown, status = 200, raw?: unknown): ProviderSendResult {
    if (status < 200 || status >= 300) return rejected(status);
    const data = object(response);
    if (data.success === false || data.success === 'false' || data.status === 'error' || data.status === 'failed')
      return failure('SMS_REJECTED');
    const body = typeof raw === 'string' ? raw : typeof response === 'string' ? response : '';
    return (
      this.protocol.accept(data, status, body.trim()) ?? failure('SMS_ACCEPTANCE_UNCONFIRMED', ErrorCategory.UNKNOWN)
    );
  }
  async send(options: ProviderSendOptions, input: Fields = {}): Promise<ProviderSendResult> {
    const config = this.config(input);
    if (!config) return failure('MISSING_CREDENTIALS');
    const to = options.recipient.phone ?? options.recipient.to;
    const phone = Array.isArray(to) && to.length === 1 ? to[0] : to;
    if (typeof phone !== 'string' || !/^\+?[1-9]\d{6,14}$/.test(phone)) return failure('INVALID_RECIPIENT');
    const text = options.content.text ?? options.content.body;
    if (
      typeof text !== 'string' ||
      !text.trim() ||
      options.content.mediaUrl?.length ||
      options.content.attachments?.length
    )
      return failure('INVALID_PAYLOAD');
    if (this.protocol.token) {
      try {
        const auth = await post(this.protocol.token(config));
        if (!auth.ok) return failure(`TOKEN_HTTP_${auth.status}`, httpErrorCategory(auth.status));
        const token = object(await auth.json()).access_token;
        if (typeof token !== 'string' || !token.trim() || /\s/.test(token)) return failure('INVALID_TOKEN_RESPONSE');
        config.accessToken = token;
      } catch {
        return failure('TOKEN_REQUEST_FAILED', ErrorCategory.TRANSIENT);
      }
    }
    let request: Submission;
    try {
      request = this.protocol.request(config, phone.replace(/^\+/, ''), text);
    } catch {
      return failure('INVALID_PAYLOAD');
    }
    try {
      const response = await post(request);
      if (!response.ok) return rejected(response.status);
      const raw = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        /* Some gateways return plain text or XML. */
      }
      return this.transformResponse(parsed, response.status, raw);
    } catch {
      // A connection loss after submission can mean the SMS is already queued.
      return failure('SMS_ACCEPTANCE_UNCONFIRMED', ErrorCategory.UNKNOWN);
    }
  }
}
