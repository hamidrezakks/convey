import { OutboundSms } from '../outbound';
import { isendproSmsTransformer } from './isendpro-sms.transformer';
import type { IsendproSmsAdapterConfig } from './types';

export class IsendproSmsSmsAdapter extends OutboundSms {
  constructor(config?: IsendproSmsAdapterConfig) {
    super(isendproSmsTransformer, config);
  }
}
