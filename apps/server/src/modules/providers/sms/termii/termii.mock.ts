import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class TermiiMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://v3.api.termii.com/api/sms/send';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ code: 'ok', message_id: id }, { status: 200 });
  }
}
export const termiiMock = new TermiiMockHandler();
