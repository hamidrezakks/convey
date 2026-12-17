/** These incomplete placeholders must not be advertised as usable native integrations. */
export const INCOMPLETE_NATIVE_PROVIDERS = [] as const;
export function isNativeProviderIncomplete(providerId: string): boolean {
  return (INCOMPLETE_NATIVE_PROVIDERS as readonly string[]).includes(providerId);
}

/** Single-recipient SMS adapters using signed gateway delivery reports. */
export const OUTBOUND_SMS_PROVIDERS: readonly string[] = [
  'afro-sms',
  'burst-sms',
  'clickatell',
  'cm-telecom',
  'eazy-sms',
  'gupshup',
  'imedia',
  'isend-sms',
  'isendpro-sms',
  'kannel',
  'maqsam',
  'mobishastra',
  'ring-central',
  'ruach-sms',
  'sendchamp',
  'simpletexting',
  'sms-central',
  'smsmode',
  'termii',
  'unifonic',
];
