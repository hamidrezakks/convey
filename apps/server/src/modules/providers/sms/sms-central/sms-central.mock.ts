import type { ProviderMockHandler } from '../../core/provider-module';

export class SmsCentralMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://my.smscentral.com.au/api/v3.0';
  }
  buildResponse() {
    return new Response('0', { status: 200 });
  }
}
export const smsCentralMock = new SmsCentralMockHandler();
