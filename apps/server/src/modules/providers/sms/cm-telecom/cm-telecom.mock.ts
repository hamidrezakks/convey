import type { ProviderMockHandler } from '../../core/provider-module';

export class CmTelecomMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://gw.messaging.cm.com/v1.0/message';
  }
  buildResponse() {
    return Response.json({ statusCode: 201, details: [{ status: 'Accepted', parts: 1 }] }, { status: 201 });
  }
}
export const cmTelecomMock = new CmTelecomMockHandler();
