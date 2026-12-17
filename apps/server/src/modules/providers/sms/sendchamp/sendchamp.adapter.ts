import { OutboundSms } from '../outbound';
import { sendchampTransformer } from './sendchamp.transformer';
import type { SendchampAdapterConfig } from './types';

export class SendchampSmsAdapter extends OutboundSms {
  constructor(config?: SendchampAdapterConfig) {
    super(sendchampTransformer, config);
  }
}
