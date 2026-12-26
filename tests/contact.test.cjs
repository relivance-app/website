// The contact form, with a fake page, Turnstile and service. Run: node --test tests/contact.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const code = readFileSync(join(__dirname, '..', 'assets', 'contact.js'), 'utf8');

class Element {
  constructor() { Object.assign(this, { value: '', textContent: '', hidden: false, dataset: {}, events: {}, attrs: {} }); }
  addEventListener(name, fn) { this.events[name] = fn; }
  setAttribute(name, value) { this.attrs[name] = value; }
  removeAttribute(name) { delete this.attrs[name]; }
  focus() { this.focused = true; }
}
function page({ origin = 'https://relivance.app', reply = () => ({ ok: true, json: async () => ({ code: 'sent' }) }) } = {}) {
  const ids = Object.fromEntries(['contact-form', 'name', 'email', 'message', 'contact-status', 'website', 'contact-done'].map((id) => [id, new Element()]));
  const button = new Element(), calls = [], scripts = [];
  let settings, resets = 0, uuid = 0;
  ids['contact-form'].querySelector = () => button;
  ids['contact-form'].dataset.turnstileSitekey = 'mock';
  ids['contact-done'].hidden = true;
  const window = { turnstile: { render: (_, s) => { settings = s; return 1; }, reset: () => { resets++; } } };
  vm.runInNewContext(code, {
    window, location: { origin }, TextEncoder, AbortSignal, matchMedia: () => ({ matches: false }), crypto: { randomUUID: () => `id-${++uuid}` },
    document: { getElementById: (id) => ids[id], createElement: () => ({}), head: { appendChild: (s) => scripts.push(s) } },
    fetch: async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return reply(calls.length); },
    setTimeout: (fn) => { setImmediate(fn); },
  });
  const fill = (values) => { for (const [id, value] of Object.entries(values)) ids[id].value = value; };
  return {
    ids, button, calls, scripts, fill, window,
    ready: () => { ids['contact-form'].events.focusin(); window.contactTurnstileReady(); },
    solve: (token) => settings.callback(token), get resets() { return resets; }, get settings() { return settings; },
    submit: () => ids['contact-form'].events.submit({ preventDefault() {} }),
    status: () => ids['contact-status'].textContent,
  };
}
const good = { name: ' Imani ', email: ' imani@example.com ', message: ' Hello ' };

test('sends the trimmed message once and shows Message Sent', async () => {
  const p = page(); p.fill(good); p.ready(); p.solve('t1');
  assert.equal(p.settings.action, 'contact_message');
  await p.submit();
  assert.deepEqual(p.calls[0].body, { messageId: 'id-1', name: 'Imani', email: 'imani@example.com', message: 'Hello', website: '', captchaToken: 't1' });
  assert.equal(p.ids['contact-form'].hidden, true);
  assert.equal(p.ids['contact-done'].hidden, false);
});

test('a wrong address or an empty message is named and nothing is sent', async () => {
  const p = page(); p.fill({ ...good, email: 'nope' }); p.ready(); p.solve('t1'); await p.submit();
  assert.equal(p.ids.email.attrs['aria-invalid'], 'true');
  p.fill({ ...good, message: '  ' }); await p.submit();
  assert.equal(p.ids.message.attrs['aria-invalid'], 'true');
  assert.equal(p.ids.email.attrs['aria-invalid'], undefined);
  assert.equal(p.calls.length, 0);
});

test('a failure never says sent; the retry keeps the message ID, a changed message gets a new one', async () => {
  const p = page({ reply: () => ({ ok: false, json: async () => ({ code: 'unavailable' }) }) });
  p.fill(good); p.ready();
  p.solve('t1'); await p.submit();
  assert.match(p.status(), /wasn’t sent.*hello@relivance\.app/);
  assert.equal(p.ids['contact-done'].hidden, true);
  assert.equal(p.button.disabled, false);
  assert.equal(p.resets, 1);
  p.solve('t2'); await p.submit();
  p.fill({ message: 'Changed' }); p.solve('t3'); await p.submit();
  assert.deepEqual(p.calls.map((c) => c.body.messageId), ['id-1', 'id-1', 'id-2']);
});

test('when the check cannot load, the page points to email', async () => {
  const p = page(); p.fill(good); p.ids['contact-form'].events.focusin(); p.scripts[0].onerror(); await p.submit();
  assert.match(p.status(), /hello@relivance\.app/);
  assert.equal(p.calls.length, 0);
});

test('without a security check, and on a preview, nothing is sent', async () => {
  const p = page(); p.fill(good); p.ready(); await p.submit();
  assert.match(p.status(), /security check/);
  const local = page({ origin: 'http://localhost:4187' }); local.fill(good); await local.submit();
  assert.match(local.status(), /preview/);
  assert.equal(p.calls.length + local.calls.length, 0);
  assert.equal(local.scripts.length, 0);
});
