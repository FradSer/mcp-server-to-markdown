import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('the packaged server starts and lists its tool offline', { timeout: 30000 }, async t => {
  const client = new Client({name: 'container-test', version: '1.0.0'});
  t.after(() => client.close());
  const transport = new StdioClientTransport({
    command: 'docker',
    args: [
      'run', '--rm', '--init', '-i', '--network=none',
      '-e', 'CLOUDFLARE_API_TOKEN=offline-test',
      '-e', 'CLOUDFLARE_ACCOUNT_ID=offline-test',
      'to-markdown:test'
    ]
  });
  await client.connect(transport);
  assert.ok((await client.listTools()).tools.some(tool => tool.name === 'to-markdown'));
});
