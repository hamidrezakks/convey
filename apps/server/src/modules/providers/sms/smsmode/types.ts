export type SmsmodeAdapterConfig = Record<string, unknown> & {
  receiptUrl?: string;
  accessToken?: string;
  from?: string;
};
