import { describe, expect, test } from 'bun:test';
import { serveConsole } from '../server';

describe('Web console reverse proxy allowlist', () => {
  test('does not proxy /metrics, /swagger, or /health/readiness to upstream server', async () => {
    for (const path of ['/metrics', '/swagger', '/swagger/json', '/health/readiness']) {
      const res = await serveConsole(new Request(`http://localhost:5173${path}`));
      expect(res.status).not.toBe(503);
      expect(res.headers.get('content-type')).not.toContain('text/plain; version=0.0.4');
    }
  });
});
