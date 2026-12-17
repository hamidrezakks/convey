import { randomBytes } from 'node:crypto';
import { verifyIngressSignature } from '../../webhooks/signature';
import { parseSmsReceipts } from './receipts';
import { object } from './sms-fields';

export { accepted, object, single } from './sms-fields';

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
  request: (config: Config, phone: string, text: string, reference?: string) => Submission;
  reference?: 'always' | 'callback';
  token?: (config: Config) => Submission;
  accept: (data: Fields, status: number, raw: string) => ProviderSendResult | undefined;
};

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

// These integrations submit one SMS only. Callbacks require a verified signature or an explicitly configured callback token.
export class OutboundSms implements ProviderAdapter {
  readonly channel = Channel.SMS;
  readonly capabilities = {
    supportsBulk: false,
    supportsDeliveryReceipts: true,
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
  readonly webhook = {
    verifySignature: async (request: Request, raw: string) =>
      verifyIngressSignature(
        request,
        raw,
        process.env[`CONVEY_WEBHOOK_SECRET_${this.id.toUpperCase().replaceAll('-', '_')}`],
      ),
    parsePayload: (body: unknown) => this.parseWebhook(body),
  };
  parseWebhook(body: unknown) {
    return parseSmsReceipts(this.id, body);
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
    if (config.receiptUrl) {
      try {
        const url = new URL(config.receiptUrl);
        if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) return;
        config.receiptUrl = url.href;
      } catch {
        return;
      }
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
    const reference =
      this.protocol.reference === 'always' || (this.protocol.reference === 'callback' && config.receiptUrl)
        ? randomBytes(10).toString('hex')
        : undefined;
    let request: Submission;
    try {
      request = this.protocol.request(config, phone.replace(/^\+/, ''), text, reference);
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
      const result = this.transformResponse(parsed, response.status, raw);
      return result.success && reference ? { ...result, providerMessageId: reference } : result;
    } catch {
      // A connection loss after submission can mean the SMS is already queued.
      return failure('SMS_ACCEPTANCE_UNCONFIRMED', ErrorCategory.UNKNOWN);
    }
  }
}
