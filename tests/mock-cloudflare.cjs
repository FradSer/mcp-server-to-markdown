const assert = require('node:assert/strict');

// This preload runs only in the test server subprocess. No outgoing requests.
globalThis.fetch = async (url, options) => {
  assert.equal(url, 'https://api.cloudflare.com/client/v4/accounts/test-account/ai/tomarkdown');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer test-token');
  assert.equal(options.redirect, 'error');
  const files = options.body.getAll('files');
  if (files[0].name === 'fail.txt') return new Response(null, {status: 403});
  return Response.json({
    success: true,
    result: await Promise.all(files.map(async file => ({
      name: file.name, mimeType: 'text/plain', data: await file.text(), tokens: 1
    })))
  });
};
