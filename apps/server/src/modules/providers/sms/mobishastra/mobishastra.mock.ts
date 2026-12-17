import type { ProviderMockHandler } from '../../core/provider-module';

export class MobishastraMockHandler implements ProviderMockHandler {
  matchesRequest(url: string) {
    return url === 'https://mshastra.com/sendsms_api_json.aspx';
  }
  buildResponse() {
    return new Response(
      '<response><message><msg_id>12345</msg_id><number>12025550123</number><str_response>Send Successful</str_response></message></response>',
      { status: 200 },
    );
  }
}
export const mobishastraMock = new MobishastraMockHandler();
