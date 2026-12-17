import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class AfroSmsMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://api.afromessage.com/api/send';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ acknowledge: 'success', response: { message_id: id } }, { status: 200 });
  }
}
export const afroSmsMock = new AfroSmsMockHandler();
