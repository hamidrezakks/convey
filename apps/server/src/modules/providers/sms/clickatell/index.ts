import type { ProviderModule } from '../../core/provider-module';
import { withSmsReceipts } from '../receipts';
import { ClickatellSmsAdapter } from './clickatell.adapter';
import { clickatellMock } from './clickatell.mock';

export const adapter = new ClickatellSmsAdapter();

export const clickatellSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  webhook: adapter.webhook,
  mock: withSmsReceipts(adapter.id, clickatellMock),
};

export * from './clickatell.adapter';
export * from './clickatell.mock';
export * from './clickatell.transformer';
export * from './types';
export default clickatellSmsModule;
