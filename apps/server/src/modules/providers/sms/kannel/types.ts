export type KannelAdapterConfig = Record<string, unknown> & {
  gatewayUrl?: string;
  username?: string;
  password?: string;
  from?: string;
};
