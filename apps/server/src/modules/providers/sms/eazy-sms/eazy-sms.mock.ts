import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class EazySmsMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url.startsWith('https://api.eazy.im/v3/channels/') && url.endsWith('@sms.eazy.im');
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ id }, { status: 200 });
  }
}
export const eazySmsMock = new EazySmsMockHandler();
