import { OutboundSms } from '../outbound';
import type { UnifonicAdapterConfig } from './types';
import { unifonicTransformer } from './unifonic.transformer';

export class UnifonicSmsAdapter extends OutboundSms {
  constructor(config?: UnifonicAdapterConfig) {
    super(unifonicTransformer, config);
  }
}
