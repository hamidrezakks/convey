import type { ProviderModule } from '../../core/provider-module';
import { withSmsReceipts } from '../receipts';
import { RingCentralSmsAdapter } from './ring-central.adapter';
import { ringCentralMock } from './ring-central.mock';

export const adapter = new RingCentralSmsAdapter();

export const ringCentralSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  webhook: adapter.webhook,
  mock: withSmsReceipts(adapter.id, ringCentralMock),
};

export * from './ring-central.adapter';
export * from './ring-central.mock';
export * from './ring-central.transformer';
export * from './types';
export default ringCentralSmsModule;
