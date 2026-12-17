import { OutboundSms } from '../outbound';
import { cmTelecomTransformer } from './cm-telecom.transformer';
import type { CmTelecomAdapterConfig } from './types';

export class CmTelecomSmsAdapter extends OutboundSms {
  constructor(config?: CmTelecomAdapterConfig) {
    super(cmTelecomTransformer, config);
  }
}
