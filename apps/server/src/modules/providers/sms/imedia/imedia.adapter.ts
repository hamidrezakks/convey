import { OutboundSms } from '../outbound';
import { imediaTransformer } from './imedia.transformer';
import type { ImediaAdapterConfig } from './types';

export class ImediaSmsAdapter extends OutboundSms {
  constructor(config?: ImediaAdapterConfig) {
    super(imediaTransformer, config);
  }
}
