// Contact form. The message goes to our own small service (Cloudflare), which checks Turnstile and files it in Linear.
const ENDPOINT = 'https://relivance-testflight-feedback.twilight-queen-b140.workers.dev/web/contact';
// The service and Turnstile accept only https://relivance.app; anywhere else (a preview, a file) nothing is sent.
const LIVE = location.origin === 'https://relivance.app';
const FAILED = 'Your message wasn’t sent. Please try again, or write to hello@relivance.app.';
const CHECK = 'Please complete the security check and try again.';
const EMAIL = 'Enter an email address like name@example.com.';

const $ = (id) => document.getElementById(id);
const form = $('contact-form'), name = $('name'), email = $('email'), message = $('message'), status = $('contact-status');
const button = form.querySelector('button[type=submit]');
const fields = [name, email, message];
let pending = false, token = '', widget, loading = null, waiters = [];
let sent = { content: '', id: '' }; // the same message keeps its ID, so pressing Send again never files it twice

const say = (text, field) => {
  status.textContent = text;
  for (const f of fields) { if (f === field) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid'); }
  field?.focus();
};
const settle = (value) => { token = value; const all = waiters; waiters = []; all.forEach((done) => done(value)); };
const reset = () => { token = ''; if (widget !== undefined) { try { window.turnstile.reset(widget); } catch (_) { /* gone */ } } };
const loadTurnstile = () => {
  if (loading || !LIVE) return;
  loading = document.createElement('script');
  window.contactTurnstileReady = () => {
    try {
      widget = window.turnstile.render('#contact-captcha', {
        sitekey: form.dataset.turnstileSitekey, action: 'contact_message', appearance: 'interaction-only', theme: 'auto', 'response-field': false,
        size: matchMedia('(max-width: 360px)').matches ? 'compact' : 'flexible',
        callback: settle,
        'expired-callback': () => { token = ''; },
        'timeout-callback': reset,
        'error-callback': () => settle(''),
      });
    } catch (_) { settle(''); }
  };
  loading.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=contactTurnstileReady&render=explicit';
  loading.async = true;
  loading.onerror = () => { loading = null; settle(''); }; // the next try loads it again
  document.head.appendChild(loading);
};
// Wait for the check (usually done before the message is), at most 15 s.
const nextToken = () => token ? Promise.resolve(token) : new Promise((done) => { waiters.push(done); setTimeout(() => done(token), 15000); });

form.addEventListener('focusin', loadTurnstile, { once: true });
form.addEventListener('input', () => { if (!pending && status.textContent) say(''); });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (pending) return;
  const address = email.value.trim(), text = message.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(address) || new TextEncoder().encode(address).length > 254) return say(EMAIL, email);
  if (!text) return say('Write your message.', message);
  if (!LIVE) return say('This preview doesn’t send messages. The form works on relivance.app.');
  pending = true;
  say('');
  form.setAttribute('aria-busy', 'true');
  button.disabled = true;
  fields.forEach((f) => { f.readOnly = true; });
  let used = false, done = false;
  try {
    loadTurnstile();
    const captchaToken = await nextToken();
    if (!captchaToken) return say(widget === undefined ? FAILED : CHECK); // no widget: the check itself couldn't load
    token = ''; used = true;
    const content = JSON.stringify([name.value.trim(), address, text]);
    if (content !== sent.content) sent = { content, id: crypto.randomUUID() };
    const res = await fetch(ENDPOINT, {
      method: 'POST', credentials: 'omit', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ messageId: sent.id, name: name.value.trim(), email: address, message: text, website: $('website').value, captchaToken }),
    });
    const { code } = await res.json().catch(() => ({}));
    done = res.ok && code === 'sent';
    if (done) {
      form.hidden = true;
      $('contact-done').hidden = false;
      $('contact-done').focus();
    } else if (code === 'invalid_email') say(EMAIL, email);
    else if (code === 'verification_required') say(CHECK);
    else say(FAILED);
  } catch (_) {
    say(FAILED);
  } finally {
    pending = false;
    form.removeAttribute('aria-busy');
    button.disabled = false;
    fields.forEach((f) => { f.readOnly = false; });
    if (used && !done) reset(); // a sent token is used up
  }
});
