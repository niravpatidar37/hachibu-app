// The first page of the ledger, and the settings that can change it later.
'use strict';

const EVERY = [['2weeks', 'Every two weeks'], ['twice', 'Twice a month'], ['week', 'Every week'], ['month', 'Once a month']];
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const nth = (d) => (d === 31 ? 'last day' : d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'));

const PAYDAY = { how: 'How often you are paid', amount: 'One paycheque, after tax', hint: 'What lands in your account. If it changes, use a low one.', date: 'Any payday, past or next', one: 'Payday', two: ['First payday', 'Second payday'] };
// Also used for a loan, with other words. With `none` it can say there is no regular payment, and reads as false.
function payEditor(pay, changed, say = PAYDAY) {
  const p = { every: pay.every, days: (pay.days || [15, 31]).slice(), date: pay.date };
  const amount = moneyBox(pay.amount, { oninput: () => changed() });
  const slot = h('div'), both = h('div', { class: 'grid2' }, field(say.amount, amount, say.hint), slot);
  const pick = (i, label) => field(label, h('select', { onchange: (e) => { p.days[i] = Number(e.target.value); changed(); } }, DAYS.map((d) => h('option', { value: d, selected: d === p.days[i] }, nth(d)))));
  function days() {
    both.hidden = p.every === 'none';
    if (p.every === 'week' || p.every === '2weeks') slot.replaceChildren(field(say.date, h('input', { type: 'date', value: p.date || '', onchange: (e) => { p.date = e.target.value; e.target.classList.remove('bad'); changed(); } })));
    else if (p.every === 'twice') { if (p.days.length < 2) p.days = [15, 31]; slot.replaceChildren(h('div', { class: 'grid2' }, pick(0, say.two[0]), pick(1, say.two[1]))); }
    else { p.days = p.days.slice(0, 1); slot.replaceChildren(pick(0, say.one)); }
  }
  days();
  const el = h('div', { class: 'stack' },
    choices(say.none ? [...EVERY, ['none', say.none]] : EVERY, p.every, (v) => { p.every = v; days(); changed(); }, say.how), both);
  el.read = () => {
    if (p.every === 'none') return false;
    const n = amount.read();
    const byDate = p.every === 'week' || p.every === '2weeks';
    if (byDate && !p.date) { slot.querySelector('input').classList.add('bad'); return null; }
    return n === null ? null : { every: p.every, amount: n, date: byDate ? p.date : null, days: byDate ? null : p.days };
  };
  el.draft = () => ({ ...p, amount: C.parseAmount(amount.input.value) || 0 });
  return el;
}

function billsEditor(list, kind, names, changed) {
  const rows_ = h('div', { class: 'stack' });
  const add = (b) => {
    const name = h('input', { type: 'text', value: b.name, maxlength: 40, 'aria-label': 'Name', placeholder: 'What is it?' });
    const n = moneyBox(b.amount, { 'aria-label': 'Amount a month', oninput: () => changed() });
    const line = h('div', { class: 'edit' }, name, n, h('button', { type: 'button', class: 'quiet', 'aria-label': `Remove ${b.name || 'this line'}`, onclick: () => { line.remove(); changed(); } }, '×'));
    line.read = () => { const a = C.parseAmount(n.input.value); return a ? { id: b.id || C.uid(), name: name.value.trim() || 'Bill', amount: a, kind: b.kind || kind, used: b.used !== false } : null; };
    line.draft = () => ({ name: name.value, amount: C.parseAmount(n.input.value) || 0 });
    rows_.append(line);
  };
  list.forEach(add);
  names.forEach((x) => add({ name: x, amount: 0 }));
  const el = h('div', { class: 'stack' }, rows_, h('button', { type: 'button', class: 'alt', onclick: () => { add({ name: '', amount: 0 }); rows_.lastChild.querySelector('input').focus(); } }, 'Add another'));
  el.read = () => [...rows_.children].map((x) => x.read()).filter(Boolean);
  el.draft = () => [...rows_.children].map((x) => x.draft());
  return el;
}

// What a full month looks like with these numbers, in one sentence.
function planPreview(pay, pct, bills, base) {
  const L = C.newLedger();
  L.started = '2000-01-01';
  Object.assign(L.settings, { pay, savePct: pct, livingBase: base || pay.amount * C.usualCheques(pay) });
  L.bills = bills;
  const p = C.shiftPeriod(App.today.slice(0, 7), 1);
  C.ensureMonth(L, p.start);
  const usual = pay.amount * C.usualCheques(pay), aside = C.usualCheques(pay) * C.toMove(L.settings, pay.amount, false);
  const total = C.sum(bills, (b) => b.amount), daily = Math.floor((usual - aside - total) / 30.4);
  return { move: C.toMove(L.settings, pay.amount, false), living: usual - aside, bills: total, daily, room: Math.max(0, Math.floor(100 - total * 115 / usual)) };
}

// A phone may close the app while you look up a number in another one. What was typed so far waits here.
const FIRST = 'hachibu.first-page';
App.pages.setup = () => {
  const L = App.state(), was = JSON.parse(localStorage.getItem(FIRST) || 'null') || {};
  const oops = h('p', { class: 'oops', role: 'alert' });
  const out = h('p', { style: 'font-size:1.1875rem' });
  const age = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, value: was.age ?? (L.goal.age || '') });
  const homeAge = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, value: was.homeAge ?? L.home.age });
  const freeAge = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, value: was.freeAge ?? L.goal.free });
  const gross = moneyBox(was.gross || L.home.gross);
  const cashNow = moneyBox(was.cash, { placeholder: '0' }), invested = moneyBox(was.invested, { placeholder: '0' });
  const prov = h('select', null, C.PROVINCES.map((p) => h('option', { value: p.id, selected: p.id === (was.province || L.settings.province) }, p.name)));
  const wantsHome = h('input', { type: 'checkbox', checked: was.wantsHome ?? L.home.on });
  let pct = was.pct || 20;
  const pctOut = h('b', null, pct + '%');
  const slide = range({ min: 5, max: 70, value: pct, 'aria-label': 'Percent set aside', oninput: () => { pct = Number(slide.value); pctOut.textContent = pct + '%'; show(); } });
  const show = () => {
    const now = pay.read && C.parseAmount(pay.querySelector('.cash input').value);
    if (!now) { put(out, 'Fill in your paycheque and this line will show what a month looks like.'); return; }
    const every = [...pay.querySelectorAll('[role=radio]')].findIndex((b) => b.getAttribute('aria-checked') === 'true');
    const r = planPreview({ every: EVERY[every][0], amount: now, date: App.today, days: [15, 31] }, pct, [...bills.read(), ...subs.read()]);
    if (r.daily <= 0) put(out, h('span', { class: 'mark' }, 'Too tight.'), ' Bills are ', cash(r.bills), ' of the ', cash(r.living), ' you would live on. ', r.room >= 5 ? `Start at ${r.room}% and let it grow.` : 'Start at 5% and work on the biggest bill first.');
    else put(out, 'Each payday, move ', cash(r.move), ' first. A month to live on is ', cash(r.living), r.bills ? [', of which ', cash(r.bills), ' is bills'] : '', '. That leaves about ', h('span', { class: 'mark' }, cash(r.daily), ' a day'), '.');
  };
  const pay = payEditor(was.pay || L.settings.pay, () => show());
  const bills = billsEditor(was.bills || [], 'bill', was.bills ? [] : ['Rent', 'Phone', 'Internet', 'Hydro and heating', 'Insurance'], () => show());
  const subs = billsEditor(was.subs || [], 'sub', was.subs ? [] : ['Netflix', 'Spotify'], () => show());
  const whole = (el, lo, hi) => { const n = Number(el.value); const ok = Number.isInteger(n) && n >= lo && n <= hi; el.classList.toggle('bad', !ok); return ok ? n : null; };

  const keep = () => {
    const n = (box) => C.parseAmount(box.input.value) || 0;
    try { localStorage.setItem(FIRST, JSON.stringify({ pay: pay.draft(), gross: n(gross), province: prov.value, bills: bills.draft(), subs: subs.draft(), pct, age: age.value, cash: n(cashNow), invested: n(invested), freeAge: freeAge.value, wantsHome: wantsHome.checked, homeAge: homeAge.value })); } catch { /* no room to keep it */ }
  };
  const save = () => {
    const p = pay.read(), a = whole(age, 15, 90), f = whole(freeAge, 30, 90), ha = wantsHome.checked ? whole(homeAge, 18, 90) : 35;
    const have = cashNow.read(true), inv = invested.read(true), g = gross.read(true);
    if (!p || a === null || f === null || ha === null || have === null || inv === null || g === null) { oops.textContent = 'A few boxes still need a number. They are outlined in red.'; document.querySelector('.bad')?.focus(); return; }
    localStorage.removeItem(FIRST);
    App.store.mutate((X) => {
      X.started = App.today;
      Object.assign(X.settings, { province: prov.value, pay: p, livingBase: p.amount * C.usualCheques(p), savePct: pct, opening: have });
      X.bills = [...bills.read(), ...subs.read()];
      X.invest.value = inv;
      Object.assign(X.goal, { age: a, on: App.today, free: f });
      Object.assign(X.home, { on: wantsHome.checked, age: ha, gross: g });
      const m = C.ensureMonth(X, App.today);
      X.months[m.key].opened = App.today;
    });
    window.scrollTo(0, 0);
  };
  show();
  const file = copyPicker();
  return h('form', { style: 'max-width:760px;margin-inline:auto', onsubmit: (e) => { e.preventDefault(); save(); }, oninput: keep, onchange: keep, onclick: () => { if (!App.state().started) keep(); } },
    navigator.standalone === false && h('section', { class: 'part next', style: 'margin-bottom:22px' }, h('h2', null, 'First, put Hachibu on your home screen'),
      h('p', null, 'Tap Share, then Add to Home Screen, and leave Open as Web App on. If you don’t see Share, it is in Safari’s page menu.'),
      h('p', null, 'Then open Hachibu from its new icon and fill this in there. What you type in Safari doesn’t carry over.')),
    lead('The first page of your ledger', 'Hachibu means eight parts out of ten. Put two parts of every paycheque away first, and live on the other eight.'),
    h('div', { style: 'padding:0 6px 16px' }, eightParts(), h('p', { class: 'sub', style: 'margin-top:12px' }, 'Five minutes now, two minutes an evening after that. Everything here can be changed later. It stays on this device, behind a passcode you choose at the end.')),
    h('div', { class: 'line', style: 'padding:0 6px 14px;gap:0 8px' }, h('span', null, 'Have a ledger already?'), h('button', { type: 'button', class: 'quiet', onclick: () => file.click() }, 'Restore a copy'), file),
    part('How much money is coming in?', pay, h('div', { class: 'grid2', style: 'margin-top:20px' }, field('Yearly salary before tax', gross, 'Only used to work out what home a lender would agree to.'), field('Province or territory', prov, 'Price tags here leave out the tax. The app adds it back.'))),
    part('What goes out every month, no matter what?', h('p', { class: 'sub' }, 'Your share, if you split them. Leave a line blank to skip it. A car loan or a card has its own place in the Ledger, where it counts itself down.'), bills, h('h3', { style: 'margin:24px 0 10px' }, 'Subscriptions'), subs),
    part('How much do you want to save?', h('div', { class: 'line', style: 'flex-wrap:nowrap' }, slide, pctOut), out,
      h('p', { class: 'sub small', style: 'margin-top:10px' }, '20% is the hachibu way: stop at eight parts out of ten. If that is not possible yet, start smaller and add a little each month.')),
    part('Where do you stand, and where are you going?', h('div', { class: 'grid2' },
      field('Your age', age), field('Savings today', cashNow), field('Investments today', invested, 'TFSA, RRSP, FHSA, shares.'), field('I want to stop working by', freeAge)),
      h('label', { class: 'tick', style: 'margin-top:14px' }, wantsHome, 'I want to buy a home by the age of', h('span', { style: 'width:76px' }, homeAge))),
    h('div', { class: 'stack', style: 'padding:20px 6px' }, oops, h('button', { class: 'go' }, 'Open my ledger')));
};

// ---------- settings ----------
const TINTS = [['blue', 'Indigo'], ['plum', 'Aubergine'], ['clay', 'Persimmon'], ['grey', 'Sumi ink'], ['matcha', 'Matcha']];
const tintOf = (id) => (TINTS.some(([x]) => x === id) ? id : TINTS[0][0]); // the green of older versions is gone
async function openSettings(at) { // `at`: the heading to open it at
  const L = App.state(), S = L.settings;
  const raise = h('input', { type: 'checkbox', checked: true });
  const raiseRow = h('label', { class: 'tick', hidden: true }, raise, 'This is a raise. Keep my living costs where they are.');
  const pay = payEditor(S.pay, () => { const n = C.parseAmount(pay.querySelector('.cash input').value); raiseRow.hidden = !(n > S.pay.amount); });
  const prov = h('select', null, C.PROVINCES.map((p) => h('option', { value: p.id, selected: p.id === S.province }, p.name)));
  const out = h('b', null, S.savePct + '%');
  const slide = range({ min: 5, max: 70, value: S.savePct, 'aria-label': 'Percent set aside', oninput: () => { out.textContent = slide.value + '%'; } });
  const tint = choices(TINTS.map(([id, name]) => [id, [h('i', { class: 'dot', 'data-tint': id }), name]]), tintOf(S.tint), (v) => change((X) => { X.settings.tint = v; }), 'Colour');
  const theme = choices([['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], S.theme, (v) => change((X) => { X.settings.theme = v; }), 'Light or dark');
  const where = h('p', { class: 'sub small' });
  if (App.store.mode === 'disk') fetch('/api/where').then((r) => r.json()).then((x) => { where.textContent = `Saved on this PC in ${x.folder}. A copy is kept for each day you write.`; }).catch(() => {});
  else where.textContent = 'Saved on this device only. If the device is lost or its browser data is cleared, the ledger goes with it, so save a copy somewhere else now and then.';
  const file = copyPicker();
  openCard('Settings', [
    form(() => {
      const p = pay.read();
      if (!p) return;
      closeCard();
      change((X) => {
        const old = X.settings.livingBase, usual = p.amount * C.usualCheques(p);
        const isRaise = p.amount > X.settings.pay.amount && raise.checked;
        Object.assign(X.settings, { pay: p, livingBase: isRaise ? old : usual, savePct: Number(slide.value), province: prov.value });
      }, 'Plan changed.');
    }, h('h2', null, 'Pay'), pay, raiseRow, field('Set aside from each cheque', h('div', { class: 'line', style: 'flex-wrap:nowrap' }, slide, out)), field('Province or territory', prov), h('button', { class: 'go' }, 'Save the plan')),
    h('h2', { style: 'margin-top:28px' }, 'Colours'), tint, theme,
    h('button', { type: 'button', class: 'quiet', onclick: whereCard }, 'Where is everything?'),
    lockPart(),
    h('h2', { style: 'margin-top:28px' }, 'Your data'), where,
    h('p', { class: 'sub small' }, copyOpensWith()),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'alt', onclick: download }, 'Download a copy'), h('button', { type: 'button', class: 'alt', onclick: () => file.click() }, 'Restore a copy'), file,
      h('button', { type: 'button', class: 'quiet', onclick: startOver }, 'Start over')),
    h('h2', { style: 'margin-top:28px' }, 'New versions'), newerPart(),
    h('p', { class: 'sub small', style: 'margin-top:28px' }, 'A tool for keeping your own books, not financial advice. Rules and limits were checked in December 2026.'),
  ], !!at);
  if (at) [...document.querySelectorAll('#card h2')].find((x) => x.textContent === at)?.scrollIntoView();
}
// The phone fetches new versions by itself. On the PC the pages are read from their folder each time.
function newerPart() {
  if (!App.findNewer) return h('p', { class: 'sub small' }, 'On this PC, a change in the code shows the next time you open Hachibu. Your phone gets it once it is published.');
  let found = null;
  const b = h('button', { type: 'button', class: 'alt', onclick: async () => {
    if (found) { location.reload(); return; }
    b.disabled = true; b.textContent = 'Looking…';
    found = await App.findNewer().catch(() => null);
    b.disabled = found === false;
    b.textContent = found ? 'Open the new version' : found === false ? 'You have the newest version' : 'Couldn’t reach it. Try again';
  } }, 'Look for a new version');
  return h('div', { class: 'stack' }, h('p', { class: 'sub small' }, 'They arrive by themselves. Open Hachibu with internet and it fetches the new one, and the next time you open it, that is the one you see. Your ledger stays as you left it.'), b);
}
const copyOpensWith = () => (!App.store.lock ? 'A copy can be read by anyone who gets the file.'
  : App.store.lock.strong ? 'A copy is locked too. It opens with your passcode or your recovery code.'
  : 'A copy is locked too. It opens only with your recovery code, because a short passcode is easy to guess for whoever gets the file.');
// Saving a copy also tells the reminder to rest for a month.
async function download() {
  const saved = () => { if (App.store.mode === 'browser') App.store.mutate((L) => { if (L.started) L.nextCopy = C.addDays(App.today, 30); }); };
  App.picking = true;
  const copy = new File([await App.store.copy()], `hachibu-${App.today}.json`, { type: 'application/json' });
  // On a phone the share sheet can put the copy in Files, Drive or an email.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [copy] })) {
    if (await navigator.share({ files: [copy] }).then(() => true, () => false)) saved(); // false: closed without choosing
    App.picking = false;
    return;
  }
  const a = h('a', { href: URL.createObjectURL(copy), download: copy.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  App.picking = false;
  saved();
}
function copyPicker() {
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onclick: () => { App.picking = true; }, oncancel: () => { App.picking = false; }, onchange: () => { App.picking = false; if (file.files[0]) restore(file.files[0]); file.value = ''; } });
  return file;
}
const swap = (L, doc) => { for (const k of Object.keys(L)) delete L[k]; Object.assign(L, doc); };
async function restore(f) {
  let doc = null;
  try { doc = JSON.parse(await f.text()); } catch { /* not JSON */ }
  if (!App.state()) return; // locked while the file was being picked
  if (doc?.box && Array.isArray(doc.lock?.keys)) { lockedCopyCard(doc); return; }
  if (!doc || !doc.v || !Array.isArray(doc.entries) || !doc.settings) { toast('That file is not a Hachibu ledger.'); return; }
  useCopy(doc);
}
// The lock belongs to a device, not to a copy: what comes out is kept behind the passcode used here.
function lockedCopyCard(doc) {
  const either = doc.lock.keys.length > 1, oops = alertLine(), go_ = h('button', { class: 'go' }, 'Open the copy');
  const box = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 200 });
  openCard('This copy is locked', [form(async () => {
    const text = await busy(go_, 'Opening…', () => Vault.openWith(doc, box.value).catch(() => null));
    if (text && App.state()) { useCopy(JSON.parse(text)); return; }
    oops.textContent = either ? 'That does not open this copy.' : 'That is not the recovery code for this copy.';
    box.select();
  }, field(either ? 'Its passcode or recovery code' : 'Its recovery code', box, 'The one from the device it was made on.'), oops, go_)]);
}
function useCopy(doc) {
  const settings = { ...C.newLedger().settings, ...doc.settings, open: App.state().settings.open, lockAfter: App.state().settings.lockAfter };
  const use = () => { localStorage.removeItem(FIRST); closeCard(); change((L) => swap(L, { ...C.newLedger(), ...doc, settings }), 'Copy restored.'); };
  if (!App.state().started) { use(); return; } // nothing here to replace yet
  openCard('Replace what is here?', [h('p', null, `The copy has ${count(doc.entries.length, 'line')}. The ledger open now has ${count(App.state().entries.length, 'line')} and will be replaced.`),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: use }, 'Replace it'), h('button', { type: 'button', class: 'alt', onclick: closeCard }, 'Keep what is here'))]);
}
function startOver() {
  openCard('Start over?', [h('p', null, 'This clears every line, goal and stamp. Download a copy first if you might want them back.'),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'alt', onclick: download }, 'Download a copy'), h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); App.page = 'today'; App.store.mutate((L) => swap(L, C.newLedger())); } }, 'Clear everything'))]);
}
