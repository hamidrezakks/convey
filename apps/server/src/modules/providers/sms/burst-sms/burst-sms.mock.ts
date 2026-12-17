import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class BurstSmsMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://api.transmitsms.com/send-sms.json';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ message_id: id, recipients: 1, error: { code: 'SUCCESS' } }, { status: 200 });
  }
}
export const burstSmsMock = new BurstSmsMockHandler();
