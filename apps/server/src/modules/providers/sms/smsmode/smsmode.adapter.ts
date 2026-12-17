import { OutboundSms } from '../outbound';
import { smsmodeTransformer } from './smsmode.transformer';
import type { SmsmodeAdapterConfig } from './types';

export class SmsmodeSmsAdapter extends OutboundSms {
  constructor(config?: SmsmodeAdapterConfig) {
    super(smsmodeTransformer, config);
  }
}
