// Small building blocks shared by every page. No framework: `h` makes elements, text stays text.
'use strict';
const C = Core;
const App = { page: 'today', store: null, today: C.iso(new Date()), pages: {}, state: () => App.store.state };

function build(el, props, kids) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}
const h = (tag, props, ...kids) => build(document.createElement(tag), props, kids);
const put = (el, ...kids) => { el.replaceChildren(); return build(el, null, kids); };
const s = (tag, props, ...kids) => build(document.createElementNS('http://www.w3.org/2000/svg', tag), props, kids);

// ---------- words and numbers ----------
function cash(n, cls) {
  const m = C.money(n);
  return h('span', { class: 'amt ' + (cls || '') }, m.sign, h('i', null, m.symbol), m.digits);
}
const cashText = (n) => { const m = C.money(n); return m.sign + m.symbol + m.digits; };
const round = (n) => Math.round(n);
const count = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
const when = (d, o) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', ...o });
const day = (d) => (d === App.today ? 'today' : d === C.addDays(App.today, -1) ? 'yesterday' : when(d, { weekday: 'short', month: 'short', day: 'numeric' }));
const shortDay = (d) => when(d, { month: 'short', day: 'numeric' });
const fullDay = (d) => when(d, { month: 'long', day: 'numeric', year: d.slice(0, 4) === App.today.slice(0, 4) ? undefined : 'numeric' }); // the year only when it isn’t this one
const monthName = (key, o) => when(key + '-01', o || { month: 'long', year: 'numeric' });
const cap = (t) => t[0].toUpperCase() + t.slice(1);

// ---------- the seven habits ----------
const HABITS = [
  { id: 'kakeibo', kanji: '家計', name: 'Kakeibo', rule: 'Write down every dollar', go: 'ledger', why: 'A tap to pay feels like nothing. The same number in your own writing feels like money. That is why there is no bank sync here.' },
  { id: 'hachibu', kanji: '八分', name: 'Hara hachi bu', rule: 'Set some aside first, live on the rest', go: 'today', why: 'In Okinawa people stop eating at 80% full. Do the same with a paycheque: move the savings on payday, before anything can be spent.' },
  { id: 'kaizen', kanji: '改善', name: 'Kaizen', rule: 'One small step a month', go: 'ledger', why: 'Big resolutions break in a week. Two fewer orders, or $50 more aside, is small enough to keep.' },
  { id: 'mottainai', kanji: '勿体無い', name: 'Mottainai', rule: 'Repair, reuse, resell before buying', go: 'wants', why: '“What a waste.” Before buying new, ask whether the old one is really finished, or whether you just want something new.' },
  { id: 'shoshin', kanji: '初心', name: 'Shoshin', rule: 'Understand it before you invest', go: 'goals', why: 'A beginner’s mind asks “do I understand this?” Greed says invest everything, fear says sell everything. The question protects you from both.' },
  { id: 'gaman', kanji: '我慢', name: 'Gaman', rule: 'Sit still when markets fall', go: 'goals', why: 'Enduring with patience. When the price on the screen changes but your goal has not, the right move is usually none.' },
  { id: 'shokunin', kanji: '職人', name: 'Shokunin', rule: 'Get better at your craft', go: 'craft', why: 'Saving can only take you so far. Skill raises income, and if your life stays the same size, the raise is yours.' },
];
function stamp(text, done, fresh) {
  const lines = text.length === 4 ? [text.slice(0, 2), h('br'), text.slice(2)] : text.length === 2 ? [text[0], h('br'), text[1]] : [text];
  return h('span', { class: 'stamp' + (text.length === 3 ? ' three' : '') + (done ? ' done' : '') + (fresh ? ' fresh' : ''), 'aria-hidden': 'true' }, lines);
}

// Eight parts out of ten: what the name means, and the whole idea of the app.
const eightParts = () => h('div', { class: 'parts', role: 'img', 'aria-label': 'Ten parts: two put away, eight to live on' }, Array.from({ length: 10 }, (_, i) => h('i', { class: i < 2 ? 'away' : null })));
function nameCard() {
  const L = App.state(), pct = L && L.started ? L.settings.savePct : 20;
  openCard('Hachibu means eight parts out of ten', [
    h('div', { class: 'promise' }, stamp('八分', true), h('p', null, '八, hachi, is eight. 分, bu, is a tenth. In Okinawa people say ', h('b', null, 'hara hachi bu'), ' before a meal: eat until you are eight parts full, then stop.')),
    eightParts(),
    h('p', null, 'This app does that with a paycheque. Two parts go away first, on payday, before anything can be spent. You live on the other eight. That is the line on the bowl.'),
    pct !== 20 && h('p', null, `Yours is set to ${pct}% away and ${100 - pct}% to live on. The habit is the same: stop at the line you chose.`),
    h('p', { class: 'sub' }, 'Six more habits help you stay under it. Tap any of them on the Today page to see where it comes from.')]);
}

// ---------- form pieces ----------
function field(label, input, hint) { return h('label', { class: 'field' }, h('span', null, label), input, hint && h('small', null, hint)); }
function moneyBox(value, props) {
  const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: value ? C.money(value).digits : '', ...props });
  const box = h('span', { class: 'cash' }, h('i', null, '$'), input);
  box.input = input;
  box.read = (zero) => { const n = C.parseAmount(input.value); const ok = n !== null || (zero && /^[\s0.$]*$/.test(input.value)); input.classList.toggle('bad', !ok); return ok ? n || 0 : null; };
  return box;
}
// A slider whose filled part follows the handle.
function range(props) {
  const el = h('input', { type: 'range', ...props });
  const fill = () => el.style.setProperty('--at', (el.value - el.min) / (el.max - el.min));
  el.addEventListener('input', fill); fill();
  return el;
}
// Folded away until wanted. The id lets it stay open when the page is redrawn.
const panel = (id, title, ...kids) => h('details', { id }, h('summary', null, h('span', null, title)), h('div', { class: 'stack' }, kids));
// A row of choices where exactly one is on. `pick` gets the value.
function choices(options, value, pick, label) {
  const row = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': label }, options.map(([v, text]) => h('button', { type: 'button', class: 'chip', role: 'radio', onclick: () => { row.set(v); if (pick) pick(v); } }, text)));
  row.set = (v) => { row.value = v; options.forEach(([x], i) => row.children[i].setAttribute('aria-checked', String(x === v))); };
  row.set(value);
  return row;
}

// The amount, one digit to a box. A real text field lies on top, so typing, pasting and
// screen readers work as usual.
function digitBoxes(value, onchange, label) {
  const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': label || 'Amount in dollars', value: value || '' });
  const root = h('span', { class: 'boxes' }, input);
  function draw() {
    const [whole, cents] = input.value.split('.');
    const n = Math.max(4, whole.length);
    [...root.children].slice(1).forEach((x) => x.remove());
    root.append(h('span', { class: 'cur' }, '$'));
    for (let i = n; i > 0; i--) root.append(h('b', { class: (i % 3 === 0 && i !== n ? 'k ' : '') + (cents === undefined && i === 1 ? 'on' : '') }, whole[whole.length - i] || ''));
    root.append(h('em', null, '.'));
    for (let i = 0; i < 2; i++) root.append(h('b', { class: 'c' + (cents !== undefined && i === Math.min(1, cents.length) ? ' on' : '') }, (cents || '')[i] || ''));
  }
  input.addEventListener('input', () => {
    let v = input.value.replace(/,(?=\d{1,2}$)/, '.').replace(/[^\d.]/g, '');
    const dot = v.indexOf('.');
    if (dot >= 0) v = v.slice(0, dot).slice(0, 7) + '.' + v.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    else v = v.slice(0, 7);
    input.value = v; draw(); if (onchange) onchange(v);
  });
  root.input = input;
  root.set = (v) => { input.value = v; draw(); };
  draw();
  return root;
}

// ---------- cards and messages ----------
function openCard(title, content, still) { // `still`: something to read first, so no keyboard yet
  const card = document.getElementById('card');
  card.replaceChildren(h('button', { type: 'button', class: 'quiet x', onclick: () => card.close() }, 'Close'), h('h1', { id: 'card-title' }, title), h('div', { class: 'stack', style: 'margin-top:14px' }, content));
  if (!card.open) card.showModal();
  const first = !still && card.querySelector('input:not([type=checkbox], [type=range]), textarea');
  if (first) first.focus();
}
const closeCard = () => document.getElementById('card').close();
// `novalidate`: each form says in its own words what is missing, instead of the browser's pop-up.
const form = (submit, ...kids) => h('form', { novalidate: true, onsubmit: (e) => { e.preventDefault(); submit(); } }, kids);
const tickLine = (input, text) => h('label', { class: 'tick' }, input, text);
// What a line was paid with. Only there once a card is written down. A card has a limit; the bank is everything else.
function paidWith(value, pick, label = 'Paid with', own = 'Bank or cash') {
  const cards = App.state().debts.filter((d) => d.limit), row = cards.length > 0 && choices([[null, own], ...cards.map((d) => [d.id, d.name])], cards.some((d) => d.id === value) ? value : null, pick, label);
  const el = row ? h('div', { class: 'stack', style: 'gap:6px' }, h('span', { class: 'sub small' }, label), row) : h('div', { hidden: true });
  Object.defineProperty(el, 'card', { get: () => (row ? row.value : null) });
  return el;
}
// A big row to tap: what happened, and in small what it does.
const cardRow = (title, text, f, right) => h('li', null, h('button', { type: 'button', class: 'row', onclick: f }, h('span', null, h('b', null, title), h('br'), h('span', { class: 'sub small' }, text)), right));
// A file field out of sight, for a button to click. While a file is being picked, the app doesn't lock.
function filePicker(accept, use) {
  const file = h('input', { type: 'file', accept, hidden: true, onclick: () => { App.picking = true; }, oncancel: () => { App.picking = false; }, onchange: async () => { App.picking = false; try { if (file.files[0]) await use(file.files[0]); } finally { file.value = ''; } } }); // let go of only when it is read, and so the same file can be picked again
  return file;
}
// The day something happened: today, or any day before it. `label` is left out where the place says enough.
function dayBox(value, { label = 'When', onchange } = {}) {
  const said = h('small', { class: 'oops', role: 'alert' });
  const input = h('input', { type: 'date', value, max: App.today, 'aria-label': label ? null : 'When', onchange: () => { said.textContent = ''; input.classList.remove('bad'); if (onchange) onchange(); } });
  const el = h('label', { class: 'field' }, label && h('span', null, label), input, said);
  el.input = input;
  el.read = () => {
    const d = input.value;
    said.textContent = !d ? 'Pick a day.' : d > App.today ? 'That day is still to come. Pick today or an earlier one.' : d < '2000' ? 'Check the year.' : '';
    input.classList.toggle('bad', !!said.textContent);
    return said.textContent ? null : d;
  };
  return el;
}

let toastTimer;
function toast(text, undo) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, text, undo && h('button', { type: 'button', onclick: () => { el.remove(); undo(); } }, 'Undo'));
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), undo ? 9000 : 4500);
}

// Every change to the ledger goes through here. With `said`, a message appears that can undo it.
function change(fn, said) {
  const before = said && structuredClone(App.state());
  App.store.mutate((L) => { fn(L); C.noteDay(L, App.today); });
  if (said) toast(said, () => App.store.mutate((L) => { for (const k of Object.keys(L)) delete L[k]; Object.assign(L, structuredClone(before)); }));
}
const PAGES = [['today', 'Today'], ['ledger', 'Ledger'], ['wants', 'Wants'], ['goals', 'Goals'], ['craft', 'Craft']];
// The ledger has four parts, and each of these belongs to one of them. The rest is in the month.
const TABS = [['month', 'Month'], ['debt', 'Debt'], ['credit', 'Credit'], ['car', 'Car']];
const TAB_OF = { debts: 'debt', each: 'debt', years: 'debt', sooner: 'debt', rules: 'debt', credit: 'credit', plan: 'credit', cards: 'credit', also: 'credit', car: 'car', service: 'car', fuel: 'car' };
function go(page, anchor) {
  const at = (x) => PAGES.findIndex(([id]) => id === x);
  const move = () => {
    if (page === 'ledger') Object.assign(App, { tab: TAB_OF[anchor] || 'month', ledgerKey: null });
    App.page = page; draw(); window.scrollTo(0, 0);
    const el = anchor && document.getElementById(anchor);
    if (el && el.getBoundingClientRect().top > innerHeight * 0.4) el.scrollIntoView({ block: 'start' }); // what is in sight already stays where it is
  };
  document.documentElement.style.setProperty('--way', at(page) < at(App.page) ? -1 : 1);
  if (!document.startViewTransition || document.hidden || page === App.page) return move();
  const t = document.startViewTransition(move);
  for (const x of [t.ready, t.finished]) x.catch(() => {}); // skipped when the window is hidden mid-way; the page has changed anyway
}

function rows(...items) { return h('ul', { class: 'rows' }, items); }
const row = (left, right, cls) => h('li', { class: cls }, h('span', null, left), right);
const part = (title, ...kids) => h('section', { class: 'part' }, title && h('h2', null, title), kids);
const partAt = (id, title, ...kids) => { const el = part(title, ...kids); el.id = id; return el; };
const lead = (title, text) => h('div', { class: 'lead' }, h('h1', null, title), text && h('p', null, text));
