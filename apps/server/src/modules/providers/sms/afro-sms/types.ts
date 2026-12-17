export type AfroSmsAdapterConfig = Record<string, unknown> & {
  receiptUrl?: string;
  apiKey?: string;
  senderId?: string;
};
