import { OutboundSms } from '../outbound';
import { afroSmsTransformer } from './afro-sms.transformer';
import type { AfroSmsAdapterConfig } from './types';

export class AfroSmsSmsAdapter extends OutboundSms {
  constructor(config?: AfroSmsAdapterConfig) {
    super(afroSmsTransformer, config);
  }
}
