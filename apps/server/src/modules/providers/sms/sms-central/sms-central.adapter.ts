import { OutboundSms } from '../outbound';
import { smsCentralTransformer } from './sms-central.transformer';
import type { SmsCentralAdapterConfig } from './types';

export class SmsCentralSmsAdapter extends OutboundSms {
  constructor(config?: SmsCentralAdapterConfig) {
    super(smsCentralTransformer, config);
  }
}
