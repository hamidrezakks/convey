import { observeProviderResponse } from '../../../utils/provider-retry-context';
import { ErrorCategory } from './provider-types';

/** Queue workers own retries; adapters must keep network/body waits bounded. */
export function providerFetch(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(15_000);
  return globalThis
    .fetch(input, {
      ...init,
      redirect: 'error',
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
    })
    .then(observeProviderResponse);
}

export interface HealthProbeOutcome {
  ok: boolean;
  message?: string;
  unsupported?: boolean;
}

export async function runHealthProbe(
  probeFn: (signal: AbortSignal) => Promise<HealthProbeOutcome>,
): Promise<{ healthy: boolean; latencyMs: number; message?: string; unsupported?: boolean }> {
  const start = performance.now();
  try {
    const outcome = await probeFn(AbortSignal.timeout(5_000));
    const latencyMs = Math.round(performance.now() - start);
    return {
      healthy: outcome.ok,
      latencyMs,
      ...(outcome.message ? { message: outcome.message } : {}),
      ...(outcome.unsupported ? { unsupported: outcome.unsupported } : {}),
    };
  } catch (err: unknown) {
    return {
      healthy: false,
      latencyMs: Math.round(performance.now() - start),
      message: (err as Error).message,
    };
  }
}

export function httpErrorCategory(status: number): ErrorCategory {
  if (status === 429) return ErrorCategory.RATE_LIMITED;
  if (status === 408 || status >= 500) return ErrorCategory.TRANSIENT;
  return ErrorCategory.PERMANENT;
}
