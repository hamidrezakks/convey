import { OutboundSms } from '../outbound';
import { eazySmsTransformer } from './eazy-sms.transformer';
import type { EazySmsAdapterConfig } from './types';

export class EazySmsSmsAdapter extends OutboundSms {
  constructor(config?: EazySmsAdapterConfig) {
    super(eazySmsTransformer, config);
  }
}
