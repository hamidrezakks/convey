import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class RuachSmsMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://app.notify.ng/api/v2/SendSMS';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ ErrorCode: 0, Data: [{ MessageId: id }] }, { status: 200 });
  }
}
export const ruachSmsMock = new RuachSmsMockHandler();
