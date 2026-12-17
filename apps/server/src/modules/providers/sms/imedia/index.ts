import type { ProviderModule } from '../../core/provider-module';
import { withSmsReceipts } from '../receipts';
import { ImediaSmsAdapter } from './imedia.adapter';
import { imediaMock } from './imedia.mock';

export const adapter = new ImediaSmsAdapter();

export const imediaSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  webhook: adapter.webhook,
  mock: withSmsReceipts(adapter.id, imediaMock),
};

export * from './imedia.adapter';
export * from './imedia.mock';
export * from './imedia.transformer';
export * from './types';
export default imediaSmsModule;
