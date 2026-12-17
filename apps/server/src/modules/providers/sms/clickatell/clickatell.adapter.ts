import { OutboundSms } from '../outbound';
import { clickatellTransformer } from './clickatell.transformer';
import type { ClickatellAdapterConfig } from './types';

export class ClickatellSmsAdapter extends OutboundSms {
  constructor(config?: ClickatellAdapterConfig) {
    super(clickatellTransformer, config);
  }
}
