import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class ImediaMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://api.mobilebranding.vn/api/SMSBrandname/SendSMS';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ errorCode: '000', referentId: id }, { status: 200 });
  }
}
export const imediaMock = new ImediaMockHandler();
