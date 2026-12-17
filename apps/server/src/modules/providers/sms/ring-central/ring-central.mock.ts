import type { ProviderMockHandler, ProviderMockResponseParams } from '../../core/provider-module';

export class RingCentralMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url.startsWith('https://platform.ringcentral.com/restapi/');
  }
  buildResponse({ providerMessageId: id, url }: ProviderMockResponseParams) {
    if (url.endsWith('/oauth/token')) return Response.json({ access_token: 'mock-access-token' });
    return Response.json({ id, messageStatus: 'Queued' }, { status: 200 });
  }
}
export const ringCentralMock = new RingCentralMockHandler();
