export type RingCentralAdapterConfig = Record<string, unknown> & {
  clientId?: string;
  clientSecret?: string;
  serverUrl?: string;
  jwtToken?: string;
  from?: string;
};
