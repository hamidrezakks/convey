export type BurstSmsAdapterConfig = Record<string, unknown> & {
  receiptUrl?: string;
  apiKey?: string;
  apiSecret?: string;
};
