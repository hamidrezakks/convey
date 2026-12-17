import {
  Channel,
  COMPLETE_88_PROVIDER_CATALOG,
  isNativeProviderIncomplete,
  OUTBOUND_SMS_PROVIDERS,
} from '@convey/shared';

const groups = {
  [Channel.EMAIL]: 'Email',
  [Channel.SMS]: 'SMS',
  [Channel.WHATSAPP]: 'WhatsApp',
  [Channel.PUSH]: 'Push',
  [Channel.SLACK]: 'Chat',
  [Channel.CHAT]: 'Chat',
  [Channel.TOOL]: 'Tools',
};

// The shared configuration catalog is keyed by ID. The server also registers
// Infobip's SMS adapter under the same ID as its email adapter.
export function isRequired(key: string, required = false) {
  return required || key === 'EXPO_ACCESS_TOKEN' || key === 'GENERIC_SMS_AUTH_TOKEN';
}

const entries = COMPLETE_88_PROVIDER_CATALOG.map(({ id, displayName, channel, requiredEnvVars }) => ({
  id,
  name: displayName,
  channel,
  fields: requiredEnvVars.filter((field) => isRequired(field.key, field.required)).map((field) => field.label),
}));
if (!entries.some(({ id, channel }) => id === 'infobip' && channel === Channel.SMS)) {
  entries.push({ id: 'infobip', name: 'Infobip SMS', channel: Channel.SMS, fields: ['API key', 'Base URL'] });
}

export const providers = entries
  .map((entry) => ({
    ...entry,
    slug: entry.id === 'infobip' ? `infobip-${entry.channel.toLowerCase()}` : entry.id,
    group: groups[entry.channel],
    status: isNativeProviderIncomplete(entry.id)
      ? 'Disabled'
      : ['resend', 'twilio'].includes(entry.id) || OUTBOUND_SMS_PROVIDERS.includes(entry.id)
        ? 'Offline tested'
        : 'Unverified',
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

export type WebsiteProvider = (typeof providers)[number];
