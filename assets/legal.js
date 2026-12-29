// Privacy Policy, Terms of Use and Impressum: the header's colour, the landing page's sheet motion and the contents list.
// The pages read the same without it.
const root = document.documentElement;
const header = document.querySelector('.site-header');
const open = document.querySelector('.doc-open');
const opening = open.querySelector('.doc-hero');
const sheet = document.querySelector('.doc-sheet');
const end = document.querySelector('.doc-end');
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// The title in single words: they fade one by one as the sheet slides over them, like the landing page's headline.
const title = open.querySelector('.doc-title');
title.innerHTML = title.textContent.trim().split(/\s+/).map((word) => `<span class="w">${word}</span>`).join(' ');
const words = [...title.querySelectorAll('.w')];

/* ---------- Contents (Privacy Policy, Terms of Use) ---------- */
const list = document.querySelector('.toc');
let mark = () => {};
if (list) {
  const box = list.querySelector('details');
  const summary = box.querySelector('summary');
  const now = summary.querySelector('.toc__now');
  const label = now.textContent;
  const items = box.querySelector('ol');
  const links = [...box.querySelectorAll('a')];
  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  const phone = matchMedia('(max-width: 960px)');

  // Beside the text on a wide window (always open), a closed card on a narrow one.
  const fit = () => {
    box.open = !phone.matches;
    if (phone.matches) summary.removeAttribute('tabindex'); else summary.tabIndex = -1;
  };
  fit();
  phone.addEventListener('change', fit);
  summary.addEventListener('click', (event) => { if (!phone.matches) event.preventDefault(); });

  // On a phone the open list closes after a choice, a tap outside, or Escape.
  const close = () => { if (phone.matches) box.open = false; };
  links.forEach((link) => link.addEventListener('click', close));
  document.addEventListener('click', (event) => { if (!box.contains(event.target)) close(); });
  box.addEventListener('toggle', () => { // open at the section being read
    const item = phone.matches && box.open && box.querySelector('[aria-current]');
    if (item) items.scrollTop = item.offsetTop - items.clientHeight / 2;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && phone.matches && box.open) { close(); summary.focus(); }
  });

  // Mark the section being read, fill the line up to it, and keep its entry in view inside the list.
  let current = null;
  mark = () => {
    const line = innerHeight * 0.3;
    let index = sections.findLastIndex((section) => section.getBoundingClientRect().top <= line);
    if (innerHeight + scrollY >= root.scrollHeight - 2) index = links.length - 1;
    const text = sections[0].parentElement.getBoundingClientRect();
    list.style.setProperty('--read', clamp01((line - text.top) / (text.height - innerHeight * 0.4)).toFixed(4));
    const next = links[index] || null;
    if (next === current) return;
    current?.removeAttribute('aria-current');
    next?.setAttribute('aria-current', 'true');
    current = next;
    now.textContent = next ? `${next.firstElementChild.textContent}. ${next.lastChild.textContent}` : label;
    items.style.setProperty('--fill', next ? next.offsetTop + next.offsetHeight - 12 : 0);
    if (!next || phone.matches) return;
    const item = next.getBoundingClientRect(), view = list.getBoundingClientRect();
    if (item.top < view.top + 40) list.scrollTop -= view.top + 40 - item.top;
    else if (item.bottom > view.bottom - 40) list.scrollTop += item.bottom - view.bottom + 40;
  };
}

/* ---------- Sheets ---------- */
const draw = () => {
  const height = open.offsetHeight, from = height + open.offsetTop, top = sheet.getBoundingClientRect().top, last = end.getBoundingClientRect().top;
  const tone = last <= 34 ? 'end' : top <= 34 ? 'light' : 'deep';
  if (header.dataset.tone !== tone) header.dataset.tone = tone;
  root.style.backgroundColor = scrollY < height ? 'var(--bar-low)' : ''; // the colour behind the page when it is pulled down
  mark();
  if (!motion.matches) return;
  const start = height - parseFloat(getComputedStyle(root).getPropertyValue('--r')) || from;
  const covered = clamp01(scrollY / Math.max(1, Math.min(start, height) - 40));
  words.forEach((word, i) => {
    const q = clamp01((covered - 0.12 - i * 0.14) / 0.3);
    word.style.opacity = q ? (1 - q).toFixed(3) : ''; word.style.filter = q ? `blur(${(q * 9).toFixed(1)}px)` : '';
  });
  opening.style.transform = covered ? `translate3d(0, ${(-covered * 46).toFixed(1)}px, 0) scale(${(1 - covered * 0.05).toFixed(4)})` : '';
  opening.style.opacity = covered ? (1 - covered * 0.7).toFixed(3) : '';
  sheet.style.setProperty('--round', clamp01(top / 110).toFixed(3));
  end.style.setProperty('--round', clamp01(last / 110).toFixed(3));
};
const measure = () => { open.style.setProperty('--top', `${Math.min(0, innerHeight - open.offsetHeight)}px`); draw(); };
let frame = 0;
addEventListener('scroll', () => { frame ||= requestAnimationFrame(() => { frame = 0; draw(); }); }, { passive: true });
addEventListener('resize', measure);
motion.addEventListener('change', () => location.reload());
measure();

// A link to one section (relivance.app/privacy/#your-rights): the text moves while the fonts load, and Safari does not
// correct for that. Go there once more when they are ready, unless the visitor has already moved on.
const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
if (target) {
  let moved = false;
  const stop = () => { moved = true; };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((name) => addEventListener(name, stop, { once: true, passive: true }));
  const settle = () => { if (!moved) target.scrollIntoView({ behavior: 'instant' }); };
  Promise.all([document.fonts.ready, document.readyState === 'complete' || new Promise((done) => addEventListener('load', done, { once: true }))]).then(() => { settle(); requestAnimationFrame(settle); });
}

// The warm light of the opening follows the pointer slowly, as on the landing page.
if (motion.matches && matchMedia('(hover: hover)').matches) {
  let x = null, y = 0, toX = 0, toY = 0, run = 0;
  const go = () => {
    x += (toX - x) * 0.05; y += (toY - y) * 0.05;
    open.style.setProperty('--mx', `${x.toFixed(1)}px`); open.style.setProperty('--my', `${y.toFixed(1)}px`);
    run = Math.abs(toX - x) + Math.abs(toY - y) > 0.5 ? requestAnimationFrame(go) : 0;
  };
  open.addEventListener('pointermove', (event) => {
    const area = open.getBoundingClientRect();
    if (x === null) { x = area.width * 0.7; y = area.height * 0.24; }
    toX = event.clientX - area.left; toY = event.clientY - area.top;
    run ||= requestAnimationFrame(go);
  });
}
