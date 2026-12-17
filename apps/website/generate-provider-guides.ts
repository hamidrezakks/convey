import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { COMPLETE_88_PROVIDER_CATALOG, OUTBOUND_SMS_PROVIDERS } from '@convey/shared';
import { setup, smsReceiptSetup } from './provider-setup';
import { isRequired, providers, type WebsiteProvider } from './src/lib/providers';

const root = new URL('./content/docs/integrations/', import.meta.url);
const marker = '---\ngenerated: convey-provider\n';
mkdirSync(root, { recursive: true });
const pages: string[] = [];
const code = (value: string) => `\`${value}\``;

function guide(p: WebsiteProvider) {
  const item = COMPLETE_88_PROVIDER_CATALOG.find((entry) => entry.id === p.id);
  assert.ok(item);
  const disabled = p.status === 'Disabled';
  const fields = item.requiredEnvVars.filter((field) => p.slug !== 'infobip-sms' || field.key !== 'INFOBIP_FROM_EMAIL');
  const category = p.group === 'WhatsApp' ? 'chat' : p.group === 'Tools' ? 'tool' : p.group.toLowerCase();
  const path = `apps/server/src/modules/providers/${category}/${p.id === 'msteams' ? 'msTeams' : p.id}`;
  const desc = disabled
    ? `Check why ${p.name} is disabled and review the planned SMS credentials.`
    : `Set up ${p.name} and register its credentials with the Convey admin API.`;
  const lines = [
    `${marker}title: ${JSON.stringify(p.name)}`,
    `description: ${JSON.stringify(desc)}`,
    '---',
    '',
    `**${p.status}** · Channel ${code(p.channel)} · Provider ID ${code(p.id)}`,
    '',
    '## Setup',
    '',
  ];
  if (disabled) {
    lines.push(
      setup[p.slug],
      '',
      `Convey blocks native registration and delivery for ${p.name} pending vendor contract testing. Supplying credentials cannot enable this adapter. Leave these fields unset.`,
      '',
      'For local testing, use the [sandbox](/docs/sandbox). For a native SMS integration, follow the [Twilio setup guide](/docs/integrations/twilio).',
      '',
      '## Planned credentials',
      '',
    );
  } else {
    assert.ok(setup[p.slug], p.slug);
    if (p.id === 'infobip')
      lines.push(
        '**Shared registration.** Infobip email and SMS use the same provider ID. Registering the other channel updates this record. Use separate deployments if you need both configurations.',
        '',
      );
    lines.push(
      setup[p.slug],
      ...(OUTBOUND_SMS_PROVIDERS.includes(p.id)
        ? [
            '',
            'Use one international recipient and plain text. Send acceptance leaves the message dispatched until a terminal report arrives.',
            '',
            '## Delivery receipts',
            '',
            smsReceiptSetup[p.id],
            '',
            ...(['maqsam', 'mobishastra', 'sendchamp'].includes(p.id)
              ? [
                  `For [direct callbacks](/docs/webhooks#direct-sms-callbacks), set ${code(`CONVEY_SMS_RECEIPT_TOKEN_${p.id.toUpperCase()}`)} on the server and register ${code(`https://convey.example.com/v1/webhooks/${p.id}/status?receipt_token=TOKEN`)} with your host and private token. Keep the URL secret.`,
                  '',
                  'Alternatively, use the signed gateway below.',
                  '',
                ]
              : []),
            `Set ${code(`CONVEY_WEBHOOK_SECRET_${p.id.toUpperCase().replaceAll('-', '_')}`)} on the server and your [trusted gateway](/docs/webhooks#signed-sms-receipts). Have the gateway sign and POST the report to ${code(`/v1/webhooks/${p.id}/status`)}.`,
          ]
        : []),
      '',
      '## Credentials',
      '',
      'Use the keys below in your server environment. The example copies them into the registration request. Keep secrets out of client code and source control.',
      '',
    );
  }
  lines.push('| Environment variable | Required | Value |', '| --- | --- | --- |');
  for (const f of fields) {
    const description =
      f.key === 'RESEND_API_KEY'
        ? 'API key authorized to send from your domain'
        : f.key === 'TWILIO_FROM_NUMBER'
          ? 'SMS sender number in E.164 format'
          : f.key === 'EXPO_ACCESS_TOKEN'
            ? 'Expo application access token'
            : f.description;
    lines.push(
      `| ${code(f.key)} | ${isRequired(f.key, f.required) ? 'Yes' : 'No'} | ${description.replaceAll('|', '&#124;')} |`,
    );
  }
  if (disabled) {
    lines.push(
      '',
      '## Check availability locally',
      '',
      'Run this from the repository root after installing dependencies. It reads the same availability flag as the registration service without sending a request.',
      '',
      '```bash',
      `bun -e 'import { isNativeProviderIncomplete } from "./packages/shared/src";`,
      `console.log(isNativeProviderIncomplete("${p.id}") ? "Disabled" : "Review adapter status")'`,
      '```',
      '',
      'Expect ' +
        code('Disabled') +
        '. If the flag changes, review the adapter and its contract tests before configuring a sender.',
    );
  } else {
    lines.push(
      '',
      '## Register with Convey',
      '',
      'Use an isolated Convey instance. Registration can activate routing or update an existing provider, even with ' +
        code('isPrimary: false') +
        '.',
      '',
      '1. Set ' +
        code('CONVEY_URL') +
        ' to your trusted Convey origin and ' +
        code('CONVEY_ADMIN_KEY') +
        ' to a [platform administrator key](/docs/authentication).',
      '2. Set ' +
        code('UNIT_COST_USD') +
        ' to your estimated cost per unit in USD and supply the required variables above. Omit unused optional variables.',
      `3. Save this as ${code(`register-${p.slug}.ts`)} and run ${code(`bun register-${p.slug}.ts`)}.`,
      '',
      '```ts',
      'function required(key: string) {',
      '  const value = process.env[key];',
      '  if (!value?.trim()) throw new Error(`Missing ${key}`);',
      '  return value;',
      '}',
      '',
      'const credentials = {',
      ...fields.map(
        (f) =>
          `  ${f.key}: ${isRequired(f.key, f.required) ? `required("${f.key}")` : `process.env.${f.key} || undefined`},`,
      ),
      '};',
      'const unitCost = Number(required("UNIT_COST_USD"));',
      'if (!Number.isFinite(unitCost) || unitCost < 0) throw new Error("Invalid cost");',
      '',
      'const endpoint = new URL("/v1/admin/providers/register", required("CONVEY_URL"));',
      'const response = await fetch(endpoint, {',
      '  method: "POST",',
      '  headers: {',
      '    Authorization: `Bearer ${required("CONVEY_ADMIN_KEY")}`,',
      '    "Content-Type": "application/json",',
      '  },',
      '  body: JSON.stringify({',
      `    providerId: "${p.id}",`,
      `    channel: "${p.channel}",`,
      '    credentials, unitCost, baseCurrency: "USD", isPrimary: false,',
      '  }),',
      '});',
      'if (!response.ok) throw new Error(`Registration failed (${response.status})`);',
      'console.log("Registration accepted");',
      '```',
      '',
      '## Verify the configuration',
      '',
      `Use the same admin key to check for ${code(p.id)} on ${code(p.channel)}. A successful registration confirms that Convey stored the configuration. It does not verify the upstream credentials.`,
      '',
      '```bash',
      'curl -fsS -H "Authorization: Bearer $CONVEY_ADMIN_KEY" "$CONVEY_URL/v1/admin/providers/configured" |',
      `  jq '.[] | select(.providerId == "${p.id}" and .channel == "${p.channel}") | {providerId, channel}'`,
      '```',
      '',
      'If you receive a 403, check platform scope and the administrator role. Before routing production traffic, test with a controlled destination and check the [message lifecycle](/docs/message-lifecycle). Sandbox runs skip live delivery.',
    );
  }
  const links = [
    '[Provider directory](/docs/providers)',
    `[Adapter source](https://github.com/hamidrezakks/convey/tree/main/${path})`,
  ];
  if (
    !disabled &&
    item.docsUrl?.startsWith('https://') &&
    !item.docsUrl.includes('convey.io') &&
    p.slug !== 'infobip-sms'
  )
    links.push(`[${p.id === 'imedia' ? 'Public integration reference' : 'Vendor documentation'}](${item.docsUrl})`);
  return [...lines, '', '## References', '', links.join(' · '), ''].join('\n');
}

for (const group of ['Email', 'SMS', 'WhatsApp', 'Push', 'Chat', 'Tools']) {
  pages.push(`---${group}---`);
  for (const p of providers.filter((entry) => entry.group === group)) {
    assert.ok(!pages.includes(p.slug));
    pages.push(p.slug);
    writeFileSync(new URL(`${p.slug}.mdx`, root), guide(p));
  }
}
for (const file of readdirSync(root)) {
  if (
    file.endsWith('.mdx') &&
    !pages.includes(file.slice(0, -4)) &&
    readFileSync(new URL(file, root), 'utf8').startsWith(marker)
  )
    unlinkSync(new URL(file, root));
}
writeFileSync(new URL('meta.json', root), JSON.stringify({ title: 'Provider setup', pages }, null, 2));
