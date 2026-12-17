import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class SimpletextingMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://api-app2.simpletexting.com/v2/api/messages';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ id }, { status: 200 });
  }
}
export const simpletextingMock = new SimpletextingMockHandler();
