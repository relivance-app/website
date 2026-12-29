// Website statistics (assets/analytics.js): what is sent, when, and that nothing typed is ever in it.
// Run: node --test tests/analytics.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const read = (file) => readFileSync(join(__dirname, '..', file), 'utf8');
const source = read('assets/analytics.js');
const IMPORT = "import('./vendor/posthog-1.467.3.js')";

class Target {
  constructor(props = {}) { Object.assign(this, props); this.on = {}; }
  addEventListener(name, fn) { (this.on[name] ??= []).push(fn); }
  fire(name) { (this.on[name] ?? []).forEach((fn) => fn({})); }
}

function page({ path = '/', origin = 'https://relivance.app', library = true } = {}) {
  assert.equal(source.split(IMPORT).length, 2);
  const sent = [], timers = new Map();
  let nextTimer = 0, load, observer, options;
  const link = (hero) => new Target({ closest: (s) => (s === '.hero' && hero ? {} : null), getAttribute: () => (path === '/' ? '#join' : '/#join') });
  const links = path === '/' ? [link(false), link(true)] : [link(false)];
  const demos = path === '/' ? ['interaction', 'contacts', 'goals'].map((demo) => new Target({ dataset: { demo } })) : [];
  const email = path === '/' ? new Target({ value: '' }) : null;
  const document = new Target({
    hidden: false,
    querySelectorAll: (s) => ({ 'a[href$="#join"]': links, '[data-demo]': demos })[s],
    querySelector: (s) => { assert.equal(s, '#waitlist #email'); return email; },
  });
  const posthog = {
    init: (_, o) => { options = o; },
    capture: (event, properties) => { const e = options.before_send({ uuid: 'u', event, properties: { ...properties }, timestamp: 't' }); if (e) sent.push(JSON.parse(JSON.stringify([e.event, e.properties]))); },
  };
  vm.runInNewContext(source.replace(IMPORT, 'loadPostHog()'), {
    document, URL, URLSearchParams, location: { origin, pathname: path },
    loadPostHog: () => new Promise((resolve, reject) => { load = () => (library ? resolve({ default: posthog }) : reject(new Error('blocked'))); }),
    IntersectionObserver: class { constructor(fn, o) { assert.equal(o.threshold, 0.5); observer = { fn, watching: new Set() }; } observe(el) { observer.watching.add(el); } unobserve(el) { observer.watching.delete(el); } },
    setTimeout: (fn, ms) => { assert.equal(ms, 5000); timers.set(++nextTimer, fn); return nextTimer; }, clearTimeout: (id) => timers.delete(id),
  });
  return {
    sent, links, demos, email, document, timers,
    loaded: async () => { load?.(); await new Promise((r) => setImmediate(r)); },
    show: (el, on) => { if (observer.watching.has(el)) observer.fn([{ target: el, isIntersecting: true, intersectionRatio: on ? 0.5 : 0.3 }]); },
    elapse: () => { const run = [...timers.values()]; timers.clear(); run.forEach((fn) => fn()); },
    beforeSend: (event) => options.before_send(event),
  };
}

test('each join button is counted by where it is, once per page load', async () => {
  const p = page(); await p.loaded();
  p.links[1].fire('click'); p.links[1].fire('click'); p.links[0].fire('click');
  assert.deepEqual(p.sent, [['join_button_clicked', { button: 'hero' }], ['join_button_clicked', { button: 'header' }]]);
  const legal = page({ path: '/privacy/' }); await legal.loaded();
  legal.links[0].fire('click');
  assert.deepEqual(legal.sent, [['join_button_clicked', { button: 'other_page' }]]);
});

test('starting the form is counted once, without what is typed', async () => {
  const p = page(); await p.loaded();
  for (const value of ['m', 'ma', 'maya@example.com']) { p.email.value = value; p.email.fire('input'); }
  assert.deepEqual(p.sent, [['waitlist_form_started', {}]]);
});

test('whoever joins has started, also when the browser filled in the address silently', async () => {
  const p = page(); await p.loaded();
  p.document.fire('relivance:waitlist-joined');
  assert.deepEqual(p.sent.map(([e]) => e), ['waitlist_form_started', 'waitlist_joined']);
});

test('a demo counts after 5 seconds on screen; scrolling past or another tab starts over', async () => {
  const p = page(); await p.loaded();
  const [meeting, , goals] = p.demos;
  p.show(meeting, true); p.show(meeting, false); p.elapse();
  assert.deepEqual(p.sent, []);
  p.show(meeting, true); p.document.hidden = true; p.document.fire('visibilitychange'); p.elapse();
  assert.deepEqual(p.sent, []);
  p.document.hidden = false; p.document.fire('visibilitychange'); p.elapse();
  assert.deepEqual(p.sent, [['demo_watched', { demo: 'interaction' }]]);
  p.show(meeting, true); p.document.fire('visibilitychange'); p.elapse();
  p.show(goals, true); p.elapse();
  assert.deepEqual(p.sent.slice(1), [['demo_watched', { demo: 'goals' }]]);
});

test('what happens before the library is loaded is not lost; a blocked library changes nothing', async () => {
  const p = page();
  p.links[1].fire('click'); p.email.fire('input');
  assert.deepEqual(p.sent, []);
  await p.loaded();
  assert.deepEqual(p.sent.map(([e]) => e), ['join_button_clicked', 'waitlist_form_started']);
  const blocked = page({ library: false }); await blocked.loaded();
  blocked.links[0].fire('click'); blocked.document.fire('relivance:waitlist-joined');
  assert.deepEqual(blocked.sent, []);
});

test('previews send nothing and listen to nothing', async () => {
  const p = page({ origin: 'http://localhost:5173' }); await p.loaded();
  assert.deepEqual([p.links[0].on, p.email.on, p.document.on], [{}, {}, {}]);
});

test('other events and details never leave the page', async () => {
  const p = page(); await p.loaded();
  assert.equal(p.beforeSend({ event: '$autocapture', properties: {} }), null);
  const e = p.beforeSend({ event: 'join_button_clicked', properties: { button: 'hero', email: 'maya@example.com', $ip: '1.2.3.4' } });
  assert.deepEqual(JSON.parse(JSON.stringify(e.properties)), { button: 'hero' });
});

test('the pages have what the statistics look for', () => {
  const home = read('index.html');
  assert.equal(home.match(/href="#join"/g).length, 2);
  assert.match(home, /<header class="site-header"[\s\S]*?href="#join"[\s\S]*?<\/header>/);
  assert.match(home, /<section class="hero[ "][\s\S]*?href="#join"[\s\S]*?<\/section>/);
  assert.match(home, /<form class="waitlist" id="waitlist"[\s\S]*?<input id="email"[\s\S]*?<\/form>/);
  assert.deepEqual([...home.matchAll(/ data-demo="(\w+)"/g)].map((m) => m[1]), ['interaction', 'contacts', 'goals']);
  assert.match(home, /relivance:waitlist-joined/);
  for (const file of ['privacy', 'terms', 'impressum']) assert.equal(read(`${file}/index.html`).match(/href="\/#join"/g).length, 1, file);
});
