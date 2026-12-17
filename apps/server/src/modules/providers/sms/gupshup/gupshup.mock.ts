import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class GupshupMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://enterprise.smsgupshup.com/GatewayAPI/rest';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return new Response(`success | 12025550123 | ${id}`, { status: 200 });
  }
}
export const gupshupMock = new GupshupMockHandler();
