import { OutboundSms } from '../outbound';
import { gupshupTransformer } from './gupshup.transformer';
import type { GupshupAdapterConfig } from './types';

export class GupshupSmsAdapter extends OutboundSms {
  constructor(config?: GupshupAdapterConfig) {
    super(gupshupTransformer, config);
  }
}
