import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type CodeLanguage, tokenizeCode } from './syntax-highlight';

describe('tokenizeCode', () => {
  it('returns empty array for empty input', () => {
    assert.deepEqual(tokenizeCode('', 'ts'), []);
  });

  it('losslessly reconstructs original source across every supported language', () => {
    const samples: Array<{ lang: CodeLanguage; code: string }> = [
      {
        lang: 'ts',
        code: `// OTP challenge\nimport { Convey } from '@convey/sdk';\nconst ttl = 86400;\nawait client.messages.send({ team: 'orders' });`,
      },
      {
        lang: 'py',
        code: `# Python SDK\nfrom convey import Convey\nres = client.messages.send(country="US", count=2)`,
      },
      {
        lang: 'go',
        code: `// Go SDK\npackage main\nfunc main() {\n\tstatus := 202\n\tmsg := "accepted"\n}`,
      },
      {
        lang: 'bash',
        code: `# 30-second simulator\ncurl -X POST http://localhost:3000/v1/messages \\\n  -H "Authorization: Bearer $CONVEY_API_KEY" \\\n  -d '{"team": "orders"}'`,
      },
      {
        lang: 'json',
        code: `{\n  "messageId": "msg_01J0N7",\n  "total": 2,\n  "dryRun": true\n}`,
      },
      {
        lang: 'sql',
        code: `-- Local tenant\nINSERT INTO tenants (id, status) VALUES ('local-tenant', 'active');`,
      },
    ];

    for (const sample of samples) {
      const tokens = tokenizeCode(sample.code, sample.lang);
      const rebuilt = tokens.map((t) => t.value).join('');
      assert.equal(rebuilt, sample.code);
      assert.equal(
        tokens.some((t) => t.type !== 'plain'),
        true,
      );
    }
  });

  it('classifies comments, strings, keywords, numbers, and json keys accurately', () => {
    const jsonTokens = tokenizeCode('{"state": "accepted", "total": 2}', 'json');
    assert.equal(jsonTokens.find((t) => t.value === '"state"')?.type, 'key');
    assert.equal(jsonTokens.find((t) => t.value === '"accepted"')?.type, 'string');
    assert.equal(jsonTokens.find((t) => t.value === '2')?.type, 'number');

    const tsTokens = tokenizeCode('// comment\nconst ok = true;', 'ts');
    assert.equal(tsTokens.find((t) => t.value === '// comment')?.type, 'comment');
    assert.equal(tsTokens.find((t) => t.value === 'const')?.type, 'keyword');
    assert.equal(tsTokens.find((t) => t.value === 'true')?.type, 'keyword');
  });
});
