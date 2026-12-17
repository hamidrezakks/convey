import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class UnifonicMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://el.cloud.unifonic.com/rest/SMS/messages';
  }
  buildResponse({ providerMessageId: id }: ProviderMockResponseParams) {
    return Response.json(
      { success: true, errorCode: 'ER-00', data: { Status: 'Sent', MessageID: id } },
      { status: 200 },
    );
  }
}
export const unifonicMock = new UnifonicMockHandler();
