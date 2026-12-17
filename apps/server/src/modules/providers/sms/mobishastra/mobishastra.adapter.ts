import { OutboundSms } from '../outbound';
import { mobishastraTransformer } from './mobishastra.transformer';
import type { MobishastraAdapterConfig } from './types';

export class MobishastraSmsAdapter extends OutboundSms {
  constructor(config?: MobishastraAdapterConfig) {
    super(mobishastraTransformer, config);
  }
}
