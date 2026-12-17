import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class SmsmodeMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://rest.smsmode.com/sms/v1/messages';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ messageId: id, status: { value: 'ENROUTE' } }, { status: 201 });
  }
}
export const smsmodeMock = new SmsmodeMockHandler();
