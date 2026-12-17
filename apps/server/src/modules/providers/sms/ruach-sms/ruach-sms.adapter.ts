import { OutboundSms } from '../outbound';
import { ruachSmsTransformer } from './ruach-sms.transformer';
import type { RuachSmsAdapterConfig } from './types';

export class RuachSmsSmsAdapter extends OutboundSms {
  constructor(config?: RuachSmsAdapterConfig) {
    super(ruachSmsTransformer, config);
  }
}
