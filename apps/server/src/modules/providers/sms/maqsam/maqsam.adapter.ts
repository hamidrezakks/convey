import { OutboundSms } from '../outbound';
import { maqsamTransformer } from './maqsam.transformer';
import type { MaqsamAdapterConfig } from './types';

export class MaqsamSmsAdapter extends OutboundSms {
  constructor(config?: MaqsamAdapterConfig) {
    super(maqsamTransformer, config);
  }
}
