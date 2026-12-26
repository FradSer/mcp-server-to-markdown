import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('both clients use valid JSON and pass credentials via env', async () => {
  for (const path of ['README.md', 'README.zh-CN.md']) {
    const doc = await readFile(path, 'utf8');
    const configs = Array.from(doc.matchAll(/^\s*\x60{3}json\s*\n([\s\S]*?)\x60{3}/gm))
      .filter(([, body]) => body.includes('"mcpServers"'));
    assert.equal(configs.length, 2);
    for (const [, body] of configs) {
      const entry = JSON.parse(body).mcpServers['to-markdown'];
      assert.equal(entry.command, 'mcp-server-to-markdown');
      assert.ok(entry.env.CLOUDFLARE_API_TOKEN && entry.env.CLOUDFLARE_ACCOUNT_ID);
      assert.deepEqual(entry.args ?? [], []);
    }
  }
});

test('stdio tool uploads each file and handles HTTP failures', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'markdown-'));
  t.after(() => rm(folder, {recursive: true, force: true}));
  const client = new Client({name: 'test', version: '1.0.0'});
  t.after(() => client.close());
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--require', './tests/mock-cloudflare.cjs', 'dist/index.js'],
    env: {CLOUDFLARE_API_TOKEN: 'test-token', CLOUDFLARE_ACCOUNT_ID: 'test-account'}
  });
  await client.connect(transport);
  assert.equal((await client.listTools()).tools[0].name, 'to-markdown');
  const names = ['a file.txt', '中文.txt', 'fail.txt'];
  const paths = names.map(name => join(folder, name));
  await Promise.all(paths.map((path, i) => writeFile(path, 'text-' + i)));
  const call = filePaths => client.callTool({name: 'to-markdown', arguments: {filePaths}});
  const ok = await call(paths.slice(0, 2));
  assert.ok(!ok.isError);
  const parsed = JSON.parse(ok.content[0].text);
  assert.deepEqual(parsed.map(r => r.filename), names.slice(0, 2));
  assert.deepEqual(parsed.map(r => r.description), ['text-0', 'text-1']);
  const denied = await call(paths.slice(2));
  assert.ok(denied.isError);
  assert.match(denied.content[0].text, /HTTP 403/);
  assert.doesNotMatch(denied.content[0].text, /test-token/);
  assert.ok((await call([])).isError);
});
