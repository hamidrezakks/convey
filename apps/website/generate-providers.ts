import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { providers } from './src/lib/providers';

const path = new URL('./content/docs/providers.mdx', import.meta.url);
const source = readFileSync(path, 'utf8');
const lines = [
  '## Provider directory',
  '',
  'Select a provider for setup steps, credential keys and a code example. Infobip shares one registration ID across email and SMS. Registering the second channel updates the same record.',
  '',
  '**Offline tested** marks focused contract suites. **Unverified** indicates an implementation without that qualification. **Disabled** adapters reject native sends. Live delivery remains unverified for every entry.',
];
for (const group of ['Email', 'SMS', 'WhatsApp', 'Push', 'Chat', 'Tools']) {
  const rows = providers.filter((p) => p.group === group);
  lines.push(
    '',
    `### ${group} (${rows.length})`,
    '',
    '| Provider | Channel and ID | Status | Setup fields |',
    '| --- | --- | --- | --- |',
  );
  for (const p of rows) {
    lines.push(
      `| [${p.name}](/docs/integrations/${p.slug}) | \`${p.channel}\` / \`${p.id}\` | ${p.status} | ${p.fields.join(', ') || 'Optional'} |`,
    );
  }
}
const directory = lines.join('\n');
const updated = source.replace(
  /## Provider directory[\s\S]*?## Readiness Evidence/,
  () => `${directory}\n\n## Readiness Evidence`,
);
assert.ok(updated.includes(directory), 'Missing provider directory section');
if (process.argv.includes('--check')) {
  assert.ok(source === updated, 'Run bun apps/website/generate-providers.ts to refresh the directory');
  const adapters = ['email', 'sms', 'push', 'chat', 'tool'].flatMap((category) => {
    const root = new URL(`../server/src/modules/providers/${category}/`, import.meta.url);
    return readdirSync(root)
      .filter((id) => existsSync(new URL(`${id}/index.ts`, root)))
      .map((id) => `${category}/${id.toLowerCase()}`);
  });
  const listed = providers.map(({ group, id }) => {
    const category = group === 'WhatsApp' ? 'chat' : group === 'Tools' ? 'tool' : group.toLowerCase();
    return `${category}/${id}`;
  });
  assert.deepEqual(listed.sort(), adapters.sort(), 'Website must cover every server adapter');
} else {
  writeFileSync(path, updated);
}
