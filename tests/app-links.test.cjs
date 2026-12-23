// The file iPhones read to open relivance.app/c/… in Relivance (or its App Clip) instead of the browser.
// Run: node --test tests/app-links.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');

test('only card links open the app; every other page stays in the browser', () => {
  const file = JSON.parse(readFileSync(join(root, '.well-known', 'apple-app-site-association'), 'utf8'));
  assert.deepEqual(file.applinks.details.map((d) => d.appIDs), [['U6RQXNSW6K.app.relivance']]);
  assert.deepEqual(file.applinks.details[0].components.map((c) => c['/']), ['/c/*']);
  assert.deepEqual(file.appclips.apps, ['U6RQXNSW6K.app.relivance.Clip']);
});

test('GitHub Pages leaves out folders that start with a dot unless .nojekyll is there', () => {
  assert.ok(existsSync(join(root, '.nojekyll')));
});
