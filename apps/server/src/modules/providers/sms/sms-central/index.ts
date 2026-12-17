import type { ProviderModule } from '../../core/provider-module';
import { withSmsReceipts } from '../receipts';
import { SmsCentralSmsAdapter } from './sms-central.adapter';
import { smsCentralMock } from './sms-central.mock';

export const adapter = new SmsCentralSmsAdapter();

export const smsCentralSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  webhook: adapter.webhook,
  mock: withSmsReceipts(adapter.id, smsCentralMock),
};

export * from './sms-central.adapter';
export * from './sms-central.mock';
export * from './sms-central.transformer';
export * from './types';
export default smsCentralSmsModule;
