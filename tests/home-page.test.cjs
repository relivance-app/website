// The landing page: the waitlist form is connected, and every file it names is on the site.
// Run: node --test tests/home-page.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');

test('the waitlist form has its address and its security check', () => {
  assert.match(html, /const ENDPOINT = 'https:\/\/[a-z]+\.supabase\.co\/functions\/v1\/waitlist-signup';/);
  assert.match(html, /<form class="waitlist" id="waitlist" data-turnstile-sitekey="0x[\w-]+"/);
});

test('every file it names exists, and nothing is embedded', () => {
  const files = new Set([...html.matchAll(/["'(]\/?(assets\/[\w./-]+)["')]/g)].map(([, file]) => file));
  assert.ok(files.size > 25);
  for (const file of files) assert.ok(existsSync(join(root, file)), file);
  assert.ok(!html.includes(';base64,'));
});

test('no preview controls', () => assert.ok(!/id="pv"|class="pv"/.test(html)));
