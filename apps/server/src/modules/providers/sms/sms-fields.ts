import type { ProviderSendResult } from '../core/provider-types';

type Fields = Record<string, unknown>;
export function object(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : {};
}
export function single(value: unknown) {
  return object(Array.isArray(value) && value.length === 1 ? value[0] : undefined);
}
export function accepted(id: unknown): ProviderSendResult | undefined {
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    return { success: true, providerMessageId: String(id) };
  if (
    typeof id === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,254}$/.test(id) &&
    !['0', 'null', 'undefined'].includes(id)
  )
    return { success: true, providerMessageId: id };
}
