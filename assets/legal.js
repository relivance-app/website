// Privacy Policy and Terms of Use: the contents list. The pages read the same without it.
const list = document.querySelector('.toc');
const box = list.querySelector('details');
const summary = box.querySelector('summary');
const links = [...box.querySelectorAll('a')];
const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
const phone = matchMedia('(max-width: 960px)');

// Beside the text on a wide window (always open), a closed bar on a narrow one.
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
  if (item) { const items = box.querySelector('ol'); items.scrollTop = item.offsetTop - items.clientHeight / 2; }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && phone.matches && box.open) { close(); summary.focus(); }
});

// Mark the section being read, and keep its entry in view inside the list.
let current = null;
const mark = () => {
  list.classList.toggle('is-pinned', list.getBoundingClientRect().top < 73);
  const line = innerHeight * 0.3;
  let index = sections.findLastIndex((section) => section.getBoundingClientRect().top <= line);
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) index = links.length - 1;
  const next = links[index] || null;
  if (next === current) return;
  current?.removeAttribute('aria-current');
  next?.setAttribute('aria-current', 'true');
  current = next;
  if (!next || phone.matches) return;
  const item = next.getBoundingClientRect(), view = list.getBoundingClientRect();
  if (item.top < view.top + 40) list.scrollTop -= view.top + 40 - item.top;
  else if (item.bottom > view.bottom - 40) list.scrollTop += item.bottom - view.bottom + 40;
};
addEventListener('scroll', mark, { passive: true });
addEventListener('resize', mark);
mark();
