import { OutboundSms } from '../outbound';
import { kannelTransformer } from './kannel.transformer';
import type { KannelAdapterConfig } from './types';

export class KannelSmsAdapter extends OutboundSms {
  constructor(config?: KannelAdapterConfig) {
    super(kannelTransformer, config);
  }
}
