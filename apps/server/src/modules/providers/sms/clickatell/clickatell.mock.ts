import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class ClickatellMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://api.clickatell.com/rest/message';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json({ data: { message: [{ accepted: true, apiMessageId: id }] } }, { status: 202 });
  }
}
export const clickatellMock = new ClickatellMockHandler();
