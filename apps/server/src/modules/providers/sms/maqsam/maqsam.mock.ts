import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class MaqsamMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://api.maqsam.com/v2/sms';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ message: { identifier: id } }, { status: 200 });
  }
}
export const maqsamMock = new MaqsamMockHandler();
