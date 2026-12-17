import { OutboundSms } from '../outbound';
import { burstSmsTransformer } from './burst-sms.transformer';
import type { BurstSmsAdapterConfig } from './types';

export class BurstSmsSmsAdapter extends OutboundSms {
  constructor(config?: BurstSmsAdapterConfig) {
    super(burstSmsTransformer, config);
  }
}
