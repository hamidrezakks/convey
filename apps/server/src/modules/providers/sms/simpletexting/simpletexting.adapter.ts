import { OutboundSms } from '../outbound';
import { simpletextingTransformer } from './simpletexting.transformer';
import type { SimpletextingAdapterConfig } from './types';

export class SimpletextingSmsAdapter extends OutboundSms {
  constructor(config?: SimpletextingAdapterConfig) {
    super(simpletextingTransformer, config);
  }
}
