// Puts the pages on the screen and keeps them up to date.
'use strict';

// Another page must not wrap this one, or it could watch the passcode being typed.
if (window.top !== window) { document.body.replaceChildren(); throw new Error('Hachibu does not open inside another page.'); }

// The lock and the recovery code come before everything else.
function pageNow(L) {
  if (!L) return 'locked';
  if (App.store.lock && !App.store.lock.kept) return 'code';
  if (!L.started) return 'setup';
  if (App.choosing || (!App.store.lock && !L.settings.open)) return 'choose';
  return App.page;
}

function draw() {
  App.today = C.iso(new Date());
  const L = App.state(), page = pageNow(L), open = page === App.page;
  look(L);
  if (!L) { closeCard(); card.replaceChildren(); document.querySelector('.toast')?.remove(); App.echo = null; } // nothing of it stays on the screen
  const tabs = document.getElementById('tabs');
  tabs.hidden = document.getElementById('settings').hidden = !open;
  document.getElementById('when').textContent = open ? when(App.today, { weekday: 'long', month: 'long', day: 'numeric' }) : '';
  if (L?.started) C.ensureMonth(L, App.today);
  if (!tabs.childElementCount) for (const [id, name] of PAGES) tabs.append(h('button', { type: 'button', 'data-page': id, onclick: () => go(id) }, name));
  for (const b of tabs.children) { if (b.dataset.page === App.page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }

  const sheet = document.getElementById('sheet'), held = document.activeElement?.id;
  const folds = [...sheet.querySelectorAll('details[id]')].map((d) => [d.id, d.open]);
  sheet.replaceChildren(App.pages[page]());
  for (const [id, open] of folds) { const d = document.getElementById(id); if (d) d.open = open; }
  if (page === 'locked') sheet.querySelector('.field input').focus();
  else if (App.refocus) { App.refocus = false; document.querySelector('.boxes input')?.focus(); }
  else if (held && held !== 'sheet') document.getElementById(held)?.focus({ preventScroll: true });
}

// The colours are remembered outside the ledger too, so the lock screen has them. They say nothing about money.
function look(L) {
  const root = document.documentElement, was = JSON.parse(localStorage.getItem('hachibu.look') || 'null') || {};
  const { theme = 'auto', tint: id } = L ? L.settings : was, tint = tintOf(id);
  if (theme === 'auto') delete root.dataset.theme; else root.dataset.theme = theme;
  root.dataset.tint = tint;
  if (theme !== was.theme || tint !== was.tint) { try { localStorage.setItem('hachibu.look', JSON.stringify({ theme, tint })); } catch { /* no room; it is only a colour */ } }
  paintBar();
}
// The strip above the page on a phone takes the page's own colour.
function paintBar() {
  const bar = document.querySelector('meta[name=theme-color]');
  if (!bar) return;
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  dot.fillStyle = getComputedStyle(document.body).backgroundColor; dot.fillRect(0, 0, 1, 1);
  bar.content = `rgb(${[...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).join(', ')})`;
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
  Core: C, Vault, fetch: laptop ? (...a) => fetch(...a) : async () => { throw new TypeError('the browser keeps this ledger'); }, local: localStorage,
  onChange: draw, onStatus: status, wait: (again) => setTimeout(again, 4000),
});
App.store.load().then(() => {
  draw();
  if (!laptop && (!App.state() || App.state().started)) navigator.storage?.persist?.(); // asks the browser not to clear the ledger to free up space
});

// ---------- locking by itself ----------
let hiddenAt = 0, touched = Date.now();
function lockIfLeft() {
  const L = App.state();
  if (!L || !App.store.lock) return;
  // Choosing a file or a place to send a copy covers the page on some phones. That is not leaving.
  const after = App.picking ? Math.max(2, L.settings.lockAfter) : L.settings.lockAfter;
  const quiet = Date.now() - (hiddenAt || touched), limit = hiddenAt ? after : Math.max(5, after);
  if (quiet >= limit * 60000) App.store.shut();
}
for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(e, () => { touched = Date.now(); }, { passive: true });
setInterval(lockIfLeft, 10000);

document.getElementById('settings').addEventListener('click', () => openSettings());
document.getElementById('name').addEventListener('click', nameCard);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  lockIfLeft();
  if (document.hidden) return;
  hiddenAt = 0; touched = Date.now(); App.picking = false;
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
  let running = !!navigator.serviceWorker.controller, newer = false, worker = null;
  navigator.serviceWorker.register('sw.js').then((r) => { worker = r; }).catch(() => { /* still works while there is a connection */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { newer = running; running = true; }); // the very first one is this same version
  // Asked for in Settings. True when a newer version is ready, one reload away. Fails without a connection.
  App.findNewer = async () => {
    const r = await navigator.serviceWorker.ready;
    await r.update();
    const coming = r.installing || r.waiting;
    if (coming && !newer) await new Promise((done, failed) => {
      navigator.serviceWorker.addEventListener('controllerchange', done, { once: true });
      coming.addEventListener('statechange', () => { if (coming.state === 'redundant') failed(new Error('a file did not arrive whole')); });
    });
    return newer;
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) worker?.update().catch(() => { /* no connection right now */ });
    else if (newer && (!App.state() || App.state().started) && !App.code && !card.open && !App.draft?.amount) location.reload();
  });
}

// Safari has no closedby yet, so a click on the backdrop closes the card by hand.
const card = document.getElementById('card');
if (!('closedBy' in HTMLDialogElement.prototype)) card.addEventListener('click', (e) => {
  const r = card.getBoundingClientRect();
  if (e.target === card && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) card.close();
});
