import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class IsendSmsMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://www.isendsms.com/api/v1/messages/send';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ id, type: 'SMS', status: 'Processed' }, { status: 201 });
  }
}
export const isendSmsMock = new IsendSmsMockHandler();
