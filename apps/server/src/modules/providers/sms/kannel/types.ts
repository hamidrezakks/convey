export type KannelAdapterConfig = Record<string, unknown> & {
  receiptUrl?: string;
  gatewayUrl?: string;
  username?: string;
  password?: string;
  from?: string;
};
