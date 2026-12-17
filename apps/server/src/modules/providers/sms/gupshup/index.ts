import type { ProviderModule } from '../../core/provider-module';
import { withSmsReceipts } from '../receipts';
import { GupshupSmsAdapter } from './gupshup.adapter';
import { gupshupMock } from './gupshup.mock';

export const adapter = new GupshupSmsAdapter();

export const gupshupSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  webhook: adapter.webhook,
  mock: withSmsReceipts(adapter.id, gupshupMock),
};

export * from './gupshup.adapter';
export * from './gupshup.mock';
export * from './gupshup.transformer';
export * from './types';
export default gupshupSmsModule;
