// Mottainai: before something new, ask about the old one. And sell what only takes up space.
'use strict';

App.pages.wants = () => {
  const L = App.state(), v = C.monthView(L, App.today.slice(0, 7), App.today);
  return h('div', null, lead('Before you buy', 'Is the old one really finished, or do you just want something new? Write it here first. Most wants fade while they wait.'),
    h('div', { class: 'two' }, h('div', null, askPart(L, v), waitingPart(L, v)), h('div', null, keptPart(L), sellPart(L))));
};

const STATES = [['works', 'The old one still works'], ['fixable', 'It can be repaired'], ['gone', 'It’s really finished'], ['none', 'I never had one']];
function askPart(L, v) {
  const rate = C.taxOf(L.settings.province);
  let tag = '', state = null;
  const name = h('input', { type: 'text', id: 'want', maxlength: 60, placeholder: 'What do you want to buy?', 'aria-label': 'What do you want to buy?' });
  const boxes = digitBoxes('', (x) => { tag = x; show(); }, 'Price on the tag, in dollars');
  const taxed = h('input', { type: 'checkbox', checked: true, onchange: () => show() });
  const fix = moneyBox(0, { oninput: () => show() });
  const fixField = field('What would the repair cost?', fix); fixField.hidden = true;
  const out = h('div', { class: 'stack', 'aria-live': 'polite' });
  const oops = h('p', { class: 'oops', role: 'alert' });
  const read = () => { const n = C.parseAmount(tag); return n === null ? null : taxed.checked ? C.withTax(n, L.settings.province) : n; };
  let advice = null;
  function show() {
    const price = read(), cost = C.parseAmount(fix.input.value) || 0;
    oops.textContent = ''; advice = null;
    if (price === null) { put(out); return; }
    const days = C.daysOfMoney(price, v.usualDay);
    const bits = [h('p', null, 'It will really cost ', cash(price), days ? [', which is ', h('span', { class: 'mark' }, h('b', null, count(days, 'day'))), ' of everyday money.'] : '.')];
    if (state) {
      advice = C.wantAdvice({ state, price, fixCost: state === 'fixable' ? cost || price : 0, usualDay: v.usualDay });
      const text = { fix: () => ['Repair it. That keeps ', cash(advice.saves), ' with you.'], keep: () => ['Then it can wait a month. If you still want it after that, buy it with a clear head.'], wait: () => [advice.wait === 1 ? 'Sleep on it for one night.' : 'Give it a week, and look for a used one while you wait.'] }[advice.path]();
      if (state !== 'fixable' || cost) bits.push(h('p', { style: 'font-size:1.125rem' }, text)); else advice = null;
    }
    put(out, ...bits);
  }
  const submit = (how) => {
    const price = read();
    if (!name.value.trim()) { oops.textContent = 'Write what it is first.'; name.focus(); return; }
    if (price === null) { oops.textContent = 'Write the price on the tag.'; boxes.input.focus(); return; }
    if (!state || !advice) { oops.textContent = state === 'fixable' ? 'Find out what the repair would cost.' : 'Say how the old one is doing.'; return; }
    const w = { name: name.value.trim(), price, state, fixCost: state === 'fixable' ? C.parseAmount(fix.input.value) : 0, wait: advice.wait };
    App.freshHabit = how ? 'mottainai' : null;
    change((X) => { const id = C.addWant(X, w, App.today); if (how) C.closeWant(X, id, how, App.today); }, how ? `${cashText(advice.saves)} not spent.` : `On the list until ${shortDay(C.addDays(App.today, advice.wait))}.`);
  };
  return part(null, form(() => submit(null), h('div', { class: 'stack' }, name, h('div', { class: 'line', style: 'gap:10px 22px' }, boxes, h('label', { class: 'tick' }, taxed, `Add ${rate}% tax`)),
    choices(STATES, null, (x) => { state = x; fixField.hidden = x !== 'fixable'; show(); }, 'How is the old one?'), fixField, out, oops,
    h('div', { class: 'line' }, h('button', { class: 'go' }, 'Put it on the list'), h('button', { type: 'button', class: 'alt', onclick: () => submit(state === 'fixable' ? 'fixed' : 'kept') }, 'I don’t need it after all')))));
}

function waitingPart(L) {
  const list = L.wants.filter((w) => w.status === 'waiting').sort((a, b) => (a.until < b.until ? -1 : 1));
  return part('Waiting', list.length ? h('ul', { class: 'rows' }, list.map((w) => { const d = C.daysBetween(App.today, w.until); return h('li', null, h('button', { type: 'button', class: 'row', onclick: () => wantCard(w) }, h('span', null, h('span', { class: 'hand' }, w.name), d <= 0 ? h('span', { class: 'mark small', style: 'margin-inline-start:8px' }, 'decide now') : h('span', { class: 'tag' }, `${count(d, 'day')} to go`)), cash(w.price))); })) : h('p', { class: 'sub' }, 'Nothing is waiting. The next thing you nearly buy goes here.'));
}
function wantCard(w) {
  const end = (how, text) => () => { closeCard(); App.freshHabit = 'mottainai'; change((L) => C.closeWant(L, w.id, how, App.today), text); };
  openCard(w.name, [h('p', null, cash(w.price), ` with tax. On the list since ${shortDay(w.added)}, until ${shortDay(w.until)}.`),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: end('kept', `Let go. ${cashText(w.price)} not spent.`) }, 'Let it go'),
      w.fixCost > 0 && h('button', { type: 'button', class: 'alt', onclick: end('fixed', `Repaired. ${cashText(w.price - w.fixCost)} not spent.`) }, `I repaired it for ${cashText(w.fixCost)}`), h('button', { type: 'button', class: 'alt', onclick: () => buyCard(w) }, 'I’m buying it'))]);
}
function buyCard(w) {
  const n = moneyBox(w.price);
  openCard(`Buying the ${w.name}`, [w.until > App.today && h('p', null, `It still has ${count(C.daysBetween(App.today, w.until), 'day')} to wait. Your call.`), form(() => { const a = n.read(); if (a === null) return; closeCard(); change((L) => C.closeWant(L, w.id, 'bought', App.today, a), 'Bought, and written in the ledger.'); }, field('What you paid, tax included', n, 'A pay-later plan does not make it cheaper. Write the full price.'), h('button', { class: 'go' }, 'Write it down'))]);
}

function keptPart(L) {
  const done = L.wants.filter((w) => w.saved > 0).slice(-6).reverse(), total = C.notSpent(L), debt = C.firstDebt(L, App.today);
  return partAt('kept', 'Not spent', h('span', { class: 'figure' }, cash(total)), h('p', { class: 'sub' }, total ? 'This is only real if some of it moves. Send a part to savings while it still feels like a win.' : 'What you repair or let go adds up here.'),
    total > 0 && h('div', { class: 'line', style: 'margin-top:12px' }, h('button', { type: 'button', class: 'alt', onclick: () => moveCard('What could move to savings?', 'kept') }, 'Move some to savings'),
      debt && h('button', { type: 'button', class: 'alt', onclick: () => extraCard(debt) }, `Send some to ${called(debt)}`)),
    done.length > 0 && h('ul', { class: 'rows', style: 'margin-top:10px' }, done.map((w) => row([h('span', { class: 'hand' }, w.name), h('span', { class: 'tag' }, w.status === 'fixed' ? 'repaired' : 'let go')], cash(w.saved)))));
}
function moveCard(title, kind) {
  const n = moneyBox(0);
  openCard(title, form(() => { const a = n.read(); if (a === null) return; closeCard(); change((L) => { C.addSaving(L, App.today, a, kind === 'kept' ? 'extra' : kind, 'Wants I let go'); L.entries.push({ id: C.uid(), date: App.today, amount: a, cat: 'unexpected', note: 'Moved to savings' }); }, `${cashText(a)} set aside.`); }, field('Amount', n, 'Taken from this month’s everyday money.'), h('button', { class: 'go' }, 'I moved it')));
}

function sellPart(L) {
  const sold = C.sum(L.savings.filter((x) => x.kind === 'sold'), (x) => x.amount);
  const name = h('input', { type: 'text', id: 'sell', maxlength: 60, placeholder: 'Headphones, a winter coat', 'aria-label': 'Something you don’t use' });
  return partAt('sold', 'Sell what you don’t use', h('p', { class: 'sub' }, 'Anything untouched for two years. Marketplace and Kijiji cost nothing to list on, and the money goes straight to savings.'),
    h('ul', { class: 'rows' }, L.sell.map((x) => h('li', null, h('span', { class: 'hand' }, x.name), h('span', { class: 'line' }, h('button', { type: 'button', class: 'alt', onclick: () => soldCard(x) }, 'Sold'), h('button', { type: 'button', class: 'quiet', 'aria-label': `Remove ${x.name}`, onclick: () => change((X) => { X.sell = X.sell.filter((y) => y.id !== x.id); }) }, 'Remove')))), sold > 0 && row('Sold so far', cash(sold), 'sum')),
    form(() => { const t = name.value.trim(); if (t) change((X) => X.sell.push({ id: C.uid(), name: t })); }, h('div', { class: 'edit', style: 'grid-template-columns:minmax(0,1fr) auto;margin-top:10px' }, name, h('button', { class: 'alt' }, 'Add'))));
}
function soldCard(x) {
  const n = moneyBox(0);
  openCard(`Sold: ${x.name}`, form(() => { const a = n.read(); if (a === null) return; closeCard(); App.freshHabit = 'mottainai'; change((L) => { C.addSaving(L, App.today, a, 'sold', x.name); L.sell = L.sell.filter((y) => y.id !== x.id); }, `${cashText(a)} straight to savings.`); }, field('What you got for it', n), h('button', { class: 'go' }, 'To savings')));
}
