import type { ProviderModule } from '../../core/provider-module';
import { withSmsReceipts } from '../receipts';
import { SmsmodeSmsAdapter } from './smsmode.adapter';
import { smsmodeMock } from './smsmode.mock';

export const adapter = new SmsmodeSmsAdapter();

export const smsmodeSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  webhook: adapter.webhook,
  mock: withSmsReceipts(adapter.id, smsmodeMock),
};

export * from './smsmode.adapter';
export * from './smsmode.mock';
export * from './smsmode.transformer';
export * from './types';
export default smsmodeSmsModule;
