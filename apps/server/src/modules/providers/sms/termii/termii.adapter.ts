import { OutboundSms } from '../outbound';
import { termiiTransformer } from './termii.transformer';
import type { TermiiAdapterConfig } from './types';

export class TermiiSmsAdapter extends OutboundSms {
  constructor(config?: TermiiAdapterConfig) {
    super(termiiTransformer, config);
  }
}
