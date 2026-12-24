// The file iPhones read to open relivance.app/c/… in Relivance (or its App Clip) instead of the browser.
// Run: node --test tests/app-links.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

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

test('a card opened without Relivance goes to the card page, every other unknown address stays', () => {
  const html = readFileSync(join(root, '404.html'), 'utf8');
  const [, script] = html.match(/<script>([\s\S]*?)<\/script>/);
  const goesTo = (pathname) => {
    const went = [];
    runInNewContext(script, { location: { pathname, replace: (to) => went.push(to) }, document: { documentElement: {} } });
    return went;
  };
  const code = '0123456789abcdef0123456789abcdef';
  for (const path of [`/c/${code}`, `/c/${code}/`, `/c/${code.toUpperCase()}`]) assert.deepEqual(goesTo(path), [`https://card.relivance.app/c/${code}`], path);
  for (const path of ['/c/', '/c/abc', `/c/${code}0`, `/x/c/${code}`, `/c/${code}/x`, '/nothing']) assert.deepEqual(goesTo(path), [], path);
  assert.ok(!html.includes('analytics.js'), 'the address holds the code');
});
