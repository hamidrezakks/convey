import { OutboundSms } from '../outbound';
import { ringCentralTransformer } from './ring-central.transformer';
import type { RingCentralAdapterConfig } from './types';

export class RingCentralSmsAdapter extends OutboundSms {
  constructor(config?: RingCentralAdapterConfig) {
    super(ringCentralTransformer, config);
  }
}
