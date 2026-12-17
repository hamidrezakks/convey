import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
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

const index = await read('llms.txt');
const full = await read('llms-full.txt');
assert.match(index, /^# Convey\n/);
assert.match(index, /https:\/\/convey\.kks\.sh\/llms-full\.txt/);
assert.doesNotMatch(full, /fumadocs-ui|<\/?(?:Tabs?|Cards?|Callout)\b|\]\(\/docs\//);
const fences = (text) => text.match(/^```[^\n]*\n[\s\S]*?^```$/gm) ?? [];
for (const file of await readdir(new URL('./content/docs/', import.meta.url), { recursive: true })) {
  if (!file.endsWith('.mdx')) continue;
  const path = `llms/${file.slice(0, -1).replace('integrations/', 'integration-')}`;
  assert.ok(index.includes(`(https://convey.kks.sh/${path})`), path);
  const markdown = await read(path);
  const slug = file.slice(0, -4);
  const html = await read(slug === 'index' ? 'docs/index.html' : `docs/${slug}/index.html`);
  assert.match(html, /<h1\b/);
  for (const [, target] of markdown.matchAll(/\]\(https:\/\/convey\.kks\.sh\/(llms\/[\w-]+\.md)/g)) {
    assert.ok(index.includes(`(https://convey.kks.sh/${target})`), `${file} links to missing ${target}`);
  }
  assert.match(markdown, /^# /);
  assert.ok(full.includes(markdown), path);
  const source = await readFile(new URL(`./content/docs/${file}`, import.meta.url), 'utf8');
  assert.deepEqual(fences(markdown), fences(source), path);
  for (const [, label] of source.matchAll(/<Tab value="([^"]+)">/g)) {
    assert.ok(markdown.includes(`**${label}**`), label);
  }
}

const providerResults = await staticClient().search('pagerduty');
assert.ok(providerResults.some(({ url }) => url === '/docs/providers'));
const directory = await read('llms/providers.md');
for (const channel of ['EMAIL', 'SMS']) {
  assert.ok(directory.includes(`\`${channel}\` / \`infobip\``));
}
assert.match(directory, /`unifonic` \| Offline tested/);
for (const id of ['eazy-sms', 'imedia', 'ruach-sms']) {
  assert.ok(directory.includes(`/integration-${id}.md) | \`SMS\` / \`${id}\` | Offline tested`));
}
assert.ok(providerResults.some(({ url }) => url === '/docs/integrations/pagerduty'));
const { providers } = await import('./src/lib/providers.ts');
for (const p of providers) {
  const file = `llms/integration-${p.slug}.md`;
  assert.ok(directory.includes(`/${file})`), file);
  const guide = await read(file);
  if (p.status === 'Disabled') {
    assert.ok(guide.includes(`isNativeProviderIncomplete("${p.id}")`), file);
    assert.doesNotMatch(guide, /providers\/register/);
    continue;
  }
  assert.ok(guide.includes(`providerId: "${p.id}"`) && guide.includes(`channel: "${p.channel}"`), file);
  // Only use the required variables from the published snippet. Never contact a vendor.
  const credentials = {};
  const examples = {
    EAZYSMS_CHANNEL_ID: 'test@sms.eazy.im',
    KANNEL_GATEWAY_URL: 'https://gateway.test/cgi-bin/sendsms',
    ISEND_SMS_SENDER_ID: '123',
    RINGCENTRAL_SERVER_URL: 'https://platform.ringcentral.com',
    SENDCHAMP_ROUTE_ID: 'dnd',
  };
  for (const [, key] of guide.matchAll(/^ {2}(\w+): required\("\1"\),$/gm)) {
    credentials[key] =
      key === 'FCM_SERVICE_ACCOUNT_JSON'
        ? JSON.stringify({ client_email: 'local', private_key: 'local', project_id: 'local' })
        : (examples[key] ?? 'local');
  }
  const category = p.group === 'WhatsApp' ? 'chat' : p.group === 'Tools' ? 'tool' : p.group.toLowerCase();
  const folder = p.id === 'msteams' ? 'msTeams' : p.id;
  const { default: module } = await import(`../server/src/modules/providers/${category}/${folder}/index.ts`);
  assert.ok(module.adapter.hasSetup(credentials), file);
}
