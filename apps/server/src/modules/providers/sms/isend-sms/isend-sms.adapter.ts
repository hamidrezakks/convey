import { OutboundSms } from '../outbound';
import { isendSmsTransformer } from './isend-sms.transformer';
import type { IsendSmsAdapterConfig } from './types';

export class IsendSmsSmsAdapter extends OutboundSms {
  constructor(config?: IsendSmsAdapterConfig) {
    super(isendSmsTransformer, config);
  }
}
