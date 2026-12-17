import type { ProviderModule } from '../../core/provider-module';
import { IsendSmsSmsAdapter } from './isend-sms.adapter';
import { isendSmsMock } from './isend-sms.mock';

export const adapter = new IsendSmsSmsAdapter();

export const isendSmsSmsModule: ProviderModule = {
  id: adapter.id,
  channel: adapter.channel,
  capabilities: adapter.capabilities,
  adapter: adapter,
  mock: isendSmsMock,
};

export * from './isend-sms.adapter';
export * from './isend-sms.mock';
export * from './isend-sms.transformer';
export * from './types';
export default isendSmsSmsModule;
