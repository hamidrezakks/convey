import { Channel, COMPLETE_88_PROVIDER_CATALOG, isNativeProviderIncomplete } from '@convey/shared';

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
const entries = COMPLETE_88_PROVIDER_CATALOG.map(({ id, displayName, channel, requiredEnvVars }) => ({
  id,
  name: displayName,
  channel,
  fields: requiredEnvVars.filter((field) => field.required).map((field) => field.label),
}));
if (!entries.some(({ id, channel }) => id === 'infobip' && channel === Channel.SMS)) {
  entries.push({ id: 'infobip', name: 'Infobip SMS', channel: Channel.SMS, fields: ['API key', 'Base URL'] });
}

export const providers = entries
  .map((entry) => ({
    ...entry,
    group: groups[entry.channel],
    status: isNativeProviderIncomplete(entry.id)
      ? 'Disabled'
      : ['resend', 'twilio'].includes(entry.id)
        ? 'Offline tested'
        : 'Unverified',
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

export type WebsiteProvider = (typeof providers)[number];
