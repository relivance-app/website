// Privacy Policy, Terms of Use and Impressum. The contents list must match the headings, and every link in it must land.
// Run: node --test tests/legal-pages.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

for (const page of ['privacy', 'terms']) {
  const html = readFileSync(join(__dirname, '..', page, 'index.html'), 'utf8');

  test(`${page}: contents list matches the headings`, () => {
    const contents = [...html.matchAll(/<li><a href="#([^"]+)"><span>(\w+)<\/span>(.*?)<\/a><\/li>/g)].map(([, id, number, title]) => ({ id, heading: `${number}. ${title}` }));
    const sections = [...html.matchAll(/<section class="doc-section" id="([^"]+)">\s*<h2>(.*?)<\/h2>/g)].map(([, id, heading]) => ({ id, heading }));
    assert.equal(sections.length, html.match(/<h2>/g).length);
    assert.deepEqual(contents, sections);
    assert.equal(new Set(sections.map((s) => s.id)).size, sections.length);
  });
}

for (const page of ['privacy', 'terms', 'impressum']) {
  const html = readFileSync(join(__dirname, '..', page, 'index.html'), 'utf8');

  test(`${page}: uses the landing page's design files`, () => {
    for (const file of ['tokens.css', 'components.css', 'legal.css']) assert.ok(html.includes(`href="/assets/${file}"`), file);
    assert.ok(!html.includes('/styles.css'));
  });
}

test('every page: light or dark is set before first paint, and the header starts in the opening\'s colour', () => {
  for (const page of ['privacy', 'terms', 'impressum']) {
    const html = readFileSync(join(__dirname, '..', page, 'index.html'), 'utf8');
    assert.match(html, /<head>[\s\S]*setAttribute\('data-theme'[\s\S]*<\/head>/);
    assert.ok(html.includes('<header class="site-header" data-tone="deep">'));
    assert.ok(html.includes('src="/assets/legal.js"'));
  }
});
