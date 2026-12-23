// Website statistics: PostHog (EU), cookieless. Nothing is stored on the visitor's device.
// The library is our own copy (assets/vendor), so no outside script runs on the page.

// Key of the PostHog project "Relivance Website" (public, can only send events). Empty = statistics are off.
const KEY = 'phc_r9dpYPVv5YeR4kmvkWoo5U9R4UdmPwHm8ywrquyyfY7q';

// The only details an event may carry; everything else the library adds is dropped.
const ALLOWED = new Set([
  // where the visit came from, and the page
  '$current_url', '$host', '$pathname', 'title', '$referrer', '$referring_domain',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
  // browser and device; PostHog needs the user agent and time zone to count visitors without cookies
  '$raw_user_agent', '$timezone', '$browser', '$browser_version', '$browser_language', '$os', '$device_type',
  // time on page and how far it was scrolled
  '$pageview_id', '$prev_pageview_id', '$prev_pageview_pathname', '$prev_pageview_duration',
  '$prev_pageview_max_scroll_percentage', '$prev_pageview_max_content_percentage',
  // which join button was used, which app demo was watched
  'button', 'demo',
  // needed by PostHog to accept the event
  'token', 'distinct_id', '$device_id', '$insert_id', '$time', '$lib', '$lib_version', '$cookieless_mode', '$process_person_profile',
]);

// Web addresses keep only the page and utm_ tags: no click IDs, no other parameters, no #part.
const cleanURL = (value) => {
  try {
    const url = new URL(value), kept = new URLSearchParams();
    url.searchParams.forEach((v, k) => { if (/^utm_(source|medium|campaign|content|term)$/.test(k)) kept.append(k, v); });
    const query = kept.toString();
    return url.origin + url.pathname + (query ? '?' + query : '');
  } catch (_) { return undefined; }
};
// Other sites keep only their address, never the page. PostHog's own "$direct" stays.
const cleanReferrer = (value) => {
  if (value === '$direct') return value;
  try { const url = new URL(value); return url.origin === location.origin ? url.origin + url.pathname : url.origin + '/'; } catch (_) { return undefined; }
};

const EVENTS = new Set(['$pageview', '$pageleave', 'waitlist_joined', 'waitlist_form_started', 'join_button_clicked', 'demo_watched']);

const beforeSend = (event) => {
  if (!event || !EVENTS.has(event.event)) return null;
  const properties = {};
  for (const [name, value] of Object.entries(event.properties)) if (ALLOWED.has(name) && value !== undefined && (value !== null || name === '$device_id')) properties[name] = value;
  if (properties.$current_url) properties.$current_url = cleanURL(properties.$current_url);
  if (properties.$referrer) properties.$referrer = cleanReferrer(properties.$referrer);
  return { uuid: event.uuid, event: event.event, properties, timestamp: event.timestamp };
};

// What visitors do on the page, each counted once per page load. What is typed is never read.
const DEMO_SECONDS = 5; // half of a demo on screen this long, in the open tab, counts as watched
const watchPage = (send) => {
  const sent = new Set();
  const once = (event, properties = {}) => {
    const key = event + JSON.stringify(properties);
    if (sent.has(key)) return;
    sent.add(key); send(event, properties);
  };

  document.querySelectorAll('a[href$="#join"]').forEach((link) => link.addEventListener('click', () =>
    once('join_button_clicked', { button: link.closest('.hero') ? 'hero' : link.getAttribute('href') === '#join' ? 'header' : 'other_page' })));

  const started = () => once('waitlist_form_started');
  document.querySelector('#waitlist #email')?.addEventListener('input', started);
  // A browser can fill in the address without an input event; whoever joined has started.
  document.addEventListener('relivance:waitlist-joined', () => { started(); once('waitlist_joined'); });

  const timers = new Map(), onScreen = new Set();
  const update = (el) => {
    const run = onScreen.has(el) && !document.hidden;
    if (run && !timers.has(el)) timers.set(el, setTimeout(() => { seen.unobserve(el); onScreen.delete(el); once('demo_watched', { demo: el.dataset.demo }); }, DEMO_SECONDS * 1000));
    if (!run && timers.has(el)) { clearTimeout(timers.get(el)); timers.delete(el); }
  };
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.intersectionRatio >= 0.5) onScreen.add(e.target); else onScreen.delete(e.target);
    update(e.target);
  }), { threshold: 0.5 });
  const demos = document.querySelectorAll('[data-demo]');
  demos.forEach((el) => seen.observe(el));
  document.addEventListener('visibilitychange', () => demos.forEach(update));
};

// Only the live site counts. Previews and local copies send nothing.
if (KEY && location.origin === 'https://relivance.app') {
  let early = [], capture = (...event) => early.push(event); // until the library is there
  watchPage((...event) => capture(...event));
  import('./vendor/posthog-1.467.3.js').then(({ default: posthog }) => {
    posthog.init(KEY, {
      api_host: 'https://eu.i.posthog.com',
      ui_host: 'https://eu.posthog.com',
      cookieless_mode: 'always',
      person_profiles: 'never',
      capture_pageview: true,
      capture_pageleave: true,
      autocapture: false,
      rageclick: false,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_performance: false,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_conversations: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: true,
      before_send: beforeSend,
    });
    capture = (...event) => posthog.capture(...event);
    early.forEach((event) => capture(...event));
    early = [];
  }).catch(() => { /* blocked or offline: the page works the same */ });
}
