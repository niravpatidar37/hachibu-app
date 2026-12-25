// Puts the pages on the screen and keeps them up to date.
'use strict';

function draw() {
  App.today = C.iso(new Date());
  const L = App.state();
  const root = document.documentElement;
  if (L.settings.theme === 'auto') delete root.dataset.theme; else root.dataset.theme = L.settings.theme;
  const started = !!L.started;
  const tabs = document.getElementById('tabs');
  tabs.hidden = document.getElementById('settings').hidden = !started;
  document.getElementById('when').textContent = started ? when(App.today, { weekday: 'long', month: 'long', day: 'numeric' }) : '';
  if (started) C.ensureMonth(L, App.today);
  if (!tabs.childElementCount) for (const [id, name] of PAGES) tabs.append(h('button', { type: 'button', 'data-page': id, onclick: () => go(id) }, name));
  paintBar();
  for (const b of tabs.children) { if (b.dataset.page === App.page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }

  const sheet = document.getElementById('sheet'), held = document.activeElement?.id;
  const folds = [...sheet.querySelectorAll('details[id]')].map((d) => [d.id, d.open]);
  sheet.replaceChildren(App.pages[started ? App.page : 'setup']());
  for (const [id, open] of folds) { const d = document.getElementById(id); if (d) d.open = open; }
  if (App.refocus) { App.refocus = false; document.querySelector('.boxes input')?.focus(); }
  else if (held && held !== 'sheet') document.getElementById(held)?.focus({ preventScroll: true });
}

// The strip above the page on a phone takes the page's own colour.
function paintBar() {
  const bar = document.querySelector('meta[name=theme-color]');
  if (bar) bar.content = getComputedStyle(document.body).backgroundColor;
}

const NOTICES = {
  unsaved: 'Hachibu is closed, so your last change is waiting here. Open it again from the desktop icon and it will save itself.',
  full: 'Your last change could not be saved, because this device is out of space. Download a copy in Settings before you close this page.',
};
function status(s) {
  App.status = s;
  const n = document.getElementById('notice');
  n.hidden = !NOTICES[s];
  n.textContent = NOTICES[s] || '';
}

// Hachibu.exe always answers at "localhost". Anywhere else this is the phone version, and the browser keeps the ledger.
const laptop = location.hostname === 'localhost';
App.store = Store.createStore({
  Core: C, fetch: laptop ? (...a) => fetch(...a) : async () => { throw new TypeError('the browser keeps this ledger'); }, local: localStorage,
  onChange: draw, onStatus: status, wait: (again) => setTimeout(again, 4000),
});
App.store.load().then(() => {
  draw();
  if (!laptop && App.state().started) navigator.storage?.persist?.(); // asks the browser not to clear the ledger to free up space
});

document.getElementById('settings').addEventListener('click', openSettings);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (C.iso(new Date()) !== App.today && !card.open) draw();
  App.store.refresh();
});
window.addEventListener('storage', () => App.store.refresh());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintBar);
setInterval(() => { if (C.iso(new Date()) !== App.today && !document.getElementById('card').open) draw(); }, 30000);
window.addEventListener('beforeunload', (e) => { if (NOTICES[App.status]) e.preventDefault(); });

// The phone version runs without a connection. A newer version is switched to while nobody is
// looking, and never over something half typed.
if (!laptop && 'serviceWorker' in navigator) {
  const running = !!navigator.serviceWorker.controller;
  let newer = false, worker = null;
  navigator.serviceWorker.register('sw.js').then((r) => { worker = r; }).catch(() => { /* still works while there is a connection */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { newer = running; });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) worker?.update().catch(() => { /* no connection right now */ });
    else if (newer && App.state().started && !card.open && !App.draft?.amount) location.reload();
  });
}

// Safari has no closedby yet, so a click on the backdrop closes the card by hand.
const card = document.getElementById('card');
if (!('closedBy' in HTMLDialogElement.prototype)) card.addEventListener('click', (e) => {
  const r = card.getBoundingClientRect();
  if (e.target === card && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) card.close();
});
