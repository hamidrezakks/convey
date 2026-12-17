import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { staticClient } from 'fumadocs-core/search/client/orama-static';

const output = new URL('./out/', import.meta.url);
const read = (file) => readFile(new URL(file, output), 'utf8');

assert.match(await read('index.html'), /Convey/);
assert.match(await read('docs/index.html'), /Convey/);
assert.match(await read('docs/gateway/index.html'), /Recipient Gateway/);
assert.equal(JSON.parse(await read('healthz')).status, 'ok');

// Run the same search client as the browser against the exported file.
globalThis.fetch = async (path) => {
  assert.equal(path, '/api/search');
  return new Response(await read('api/search'));
};
const results = await staticClient().search('gateway');
assert.ok(
  results.some(({ url }) => url === '/docs/gateway'),
  'Gateway missing from static search',
);
