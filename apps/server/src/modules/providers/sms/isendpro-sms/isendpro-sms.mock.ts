import type { ProviderMockHandler } from '../../core/provider-module';

export class IsendproSmsMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://apirest.isendpro.com/cgi-bin/sms';
  }
  buildResponse() {
    return Response.json({ etat: { etat: [{ code: '0', tel: '12025550123' }] } }, { status: 200 });
  }
}
export const isendproSmsMock = new IsendproSmsMockHandler();
