import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class SendchampMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://api.sendchamp.com/api/v1/sms/send';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ status: 'success', data: { id, reference: id, status: 'processing' } }, { status: 200 });
  }
}
export const sendchampMock = new SendchampMockHandler();
