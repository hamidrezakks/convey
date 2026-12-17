import { expect, spyOn, test } from 'bun:test';
import { Channel } from '../src/modules/messaging/messaging.types';
import { ProviderRegistry, ProviderRegistryStore } from '../src/modules/providers/core/provider-registry';
import { SmartProviderRouter } from '../src/modules/providers/core/smart-router';

test('routing retains validated database configuration for adapters without lifecycle hooks', async () => {
  const id = `mock-route-${crypto.randomUUID()}`;
  const registry = new ProviderRegistryStore();
  registry.registerModule({
    id,
    channel: Channel.SMS,
    capabilities: {
      supportsBulk: false,
      supportsDeliveryReceipts: false,
      supportsReadReceipts: false,
      supportsAttachments: false,
      supportsTemplates: false,
      supportsMedia: false,
    },
    adapter: {
      id,
      channel: Channel.SMS,
      capabilities: {
        supportsBulk: false,
        supportsDeliveryReceipts: false,
        supportsReadReceipts: false,
        supportsAttachments: false,
        supportsTemplates: false,
        supportsMedia: false,
      },
      hasSetup: (config) => config?.apiKey === 'mock',
      send: async () => ({ success: true, providerMessageId: 'mock' }),
      transformRequest: (options) => options,
      transformResponse: () => ({ success: true, providerMessageId: 'mock' }),
    },
  });

  await registry.initializeProvider(id, { apiKey: 'mock' }, Channel.SMS);
  expect(registry.getConfiguredAdaptersByChannel(Channel.SMS).some((adapter) => adapter.id === id)).toBe(true);
  expect(registry.getConfiguredAdaptersByChannel(Channel.SMS, {}).some((adapter) => adapter.id === id)).toBe(false);
  expect(registry.hasSetup(id, {}, Channel.SMS)).toBe(false);
  expect(ProviderRegistry.getModuleByChannel(Channel.SMS, id)).toBeUndefined();
});
test('an empty SMS routing pool never falls back to an email provider', () => {
  const configured = spyOn(ProviderRegistry, 'getConfiguredAdaptersByChannel').mockReturnValue([]);
  const all = spyOn(ProviderRegistry, 'getByChannel').mockReturnValue([]);
  try {
    const router = new SmartProviderRouter();
    expect(router.selectOptimalProvider(Channel.SMS)).toBe('twilio');
    expect(router.getDecisionTrace(Channel.SMS).selected).toBe('twilio');
  } finally {
    configured.mockRestore();
    all.mockRestore();
  }
});
