export type EazySmsAdapterConfig = Record<string, unknown> & {
  apiKey?: string;
  channelId?: string;
  senderId?: string;
};
