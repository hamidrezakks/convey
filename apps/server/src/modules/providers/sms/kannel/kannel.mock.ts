import type { ProviderMockHandler } from '../../core/provider-module';

export class KannelMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return new URL(url).pathname.endsWith('/sendsms');
  }
  buildResponse() {
    return new Response('0: Accepted for delivery', { status: 202 });
  }
}
export const kannelMock = new KannelMockHandler();
