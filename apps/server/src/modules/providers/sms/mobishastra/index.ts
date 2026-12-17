import type { ProviderModule } from '../../core/provider-module';
import { withSmsReceipts } from '../receipts';
import { MobishastraSmsAdapter } from './mobishastra.adapter';
import { mobishastraMock } from './mobishastra.mock';

export const adapter = new MobishastraSmsAdapter();

export const mobishastraSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  webhook: adapter.webhook,
  mock: withSmsReceipts(adapter.id, mobishastraMock),
};

export * from './mobishastra.adapter';
export * from './mobishastra.mock';
export * from './mobishastra.transformer';
export * from './types';
export default mobishastraSmsModule;
