// The ledger: four answers, where the money went, bills, yearly costs, and the small steps.
'use strict';

App.pages.ledger = () => {
  const L = App.state(), tab = App.tab || 'month', page = { month: monthPage, debt: debtPage, credit: creditPage, car: carPage }[tab];
  return h('div', null, h('nav', { class: 'index', 'aria-label': 'Parts of the ledger' }, TABS.map(([id, name]) => h('button', { type: 'button', id: 'tab-' + id, 'aria-current': tab === id && 'page', onclick: () => { App.tab = id; draw(); window.scrollTo(0, 0); } }, name))), page(L));
};

function monthPage(L) {
  const now = App.today.slice(0, 7);
  const key = App.ledgerKey && App.ledgerKey <= now ? App.ledgerKey : now;
  const v = C.monthView(L, key, App.today);
  const first = L.started.slice(0, 7);
  const turn = (n) => () => { App.ledgerKey = C.shiftPeriod(key, n).key; draw(); };
  return [
    h('div', { class: 'lead line', style: 'justify-content:space-between' }, h('h1', null, monthName(key)),
      h('div', { class: 'line' }, key > first && h('button', { type: 'button', class: 'alt', onclick: turn(-1) }, 'Earlier'), key < now && h('button', { type: 'button', class: 'alt', onclick: turn(1) }, 'Later'))),
    !L.months[key] ? h('section', { class: 'part' }, h('p', null, 'Nothing was written this month.')) : h('div', { class: 'two' },
      h('div', null, answersPart(L, v), wherePart(L, v), linesByDay(L, v)),
      h('div', null, stepPart(L, v), key === now && billsPart(L), key === now && yearlyPart(L)))];
}

function answersPart(L, v) {
  const k = v.kaizen;
  const swatch = (c) => h('i', { class: 'key', style: `background:var(--${c})` });
  return part('The four answers', rows(
    row('How much is coming in?', cash(v.income + v.kept)),
    row('How much do I want to save?', h('span', null, cash(v.setAside), v.moved ? h('span', { class: 'tag' }, `${cashText(v.moved)} moved`) : null)),
    row('How much am I going to spend?', cash(v.limit + v.kept)),
    row([swatch('bill'), 'Bills'], cash(v.bills)), row([swatch('need'), 'Needs'], cash(v.needs)), row([swatch('want'), 'Wants'], cash(v.wants)),
    row(v.left < 0 ? 'Past the line' : v.live ? 'Left' : 'Left over', v.left < 0 ? h('span', { class: 'mark' }, cash(-v.left)) : cash(v.left), 'sum'),
    row('How can I make this better?', h('span', { class: 'hand', style: 'text-align:end' }, k ? kaizenText(k) : 'Nothing chosen yet'))),
    v.live && h('button', { type: 'button', class: 'quiet', onclick: openMonth }, 'Answer them again'));
}

function wherePart(L, v) {
  const leaks = C.leaks(L, v.key), top = v.byCat[0] ? v.byCat[0].total : 0;
  if (!v.byCat.length) return partAt('where', 'Where it went', h('p', { class: 'sub' }, 'Every line you write is added up here by kind.'));
  return partAt('where', 'Where it went',
    h('ul', { class: 'rows' }, v.byCat.map((c) => h('li', { style: 'display:block' }, h('div', { style: 'display:flex;justify-content:space-between;gap:12px' }, h('span', null, c.name, h('span', { class: 'tag' }, count(c.count, 'time')), c.id === 'car' && v.live && h('button', { type: 'button', class: 'quiet small', style: 'margin-inline-start:8px;min-height:0;padding:0', onclick: () => go('ledger', 'car') }, 'see each kind')), cash(c.total)),
      h('div', { class: 'bar', style: 'margin-top:6px;height:10px' }, h('i', { class: c.kind === 'want' ? 'want' : '', style: `width:${Math.max(1, c.total / top * 100)}%` }))))),
    leaks.total > 0 && h('p', { style: 'margin-top:16px' }, 'Going out quietly this month: ', h('span', { class: 'mark' }, cash(leaks.total)), ` on ${leaks.items.slice(0, 3).map((i) => i.name.toLowerCase()).join(', ')}. In a year that is `, cash(leaks.total * 12), '.'));
}

function linesByDay(L, v) {
  const loans = C.loanLines(L, v.start, v.end < App.today ? v.end : App.today); // these write themselves
  const days = [...new Set([...v.entries, ...loans].map((e) => e.date))].sort().reverse();
  if (!days.length) return null;
  return part('Every line', days.map((d, i) => {
    const list = v.entries.filter((e) => e.date === d), auto = loans.filter((x) => x.date === d), total = C.sum(list, (e) => e.amount) + C.sum(auto, (x) => x.paid);
    const fold = panel('day-' + d, [cap(day(d)), h('span', { class: 'tag' }, cashText(C.r2(total)))], h('ul', { class: 'rows' }, list.map(entryRow), auto.map(loanRow)));
    fold.open = i < 3;
    return fold;
  }));
}

// ---------- kaizen: one step a month, and the staircase it builds ----------
function stepPart(L, v) {
  const st = C.kaizenStatus(L, v.key, App.today), k = v.kaizen;
  const text = !k ? null : st.state === 'kept' ? 'Kept.' : st.state === 'missed' ? 'It slipped this time. Pick something smaller next month.' : k.type === 'fewer' ? `${st.used} of ${st.allow} used so far.` : k.type === 'cancel' ? 'Cancel it with the company, then remove it from your bills below.' : k.type === 'more' ? 'Counts once every payday this month is stamped.' : k.type === 'loan' ? 'Counts once the bigger payment has gone out. Ask your lender to take it too.' : 'Tick it off when the month is done.';
  const months = Object.keys(L.months).sort().slice(-6).map((key) => ({ key, moved: C.monthView(L, key, '').moved }));
  const top = Math.max(1, ...months.map((m) => m.moved));
  return partAt('kaizen', 'One small step', k ? [h('p', null, h('span', { class: 'hand' }, kaizenText(k))), h('p', { class: 'sub' }, text)] : h('p', { class: 'sub' }, 'No step chosen for this month.'),
    v.live && h('div', { class: 'line', style: 'margin-top:12px' }, k && k.type === 'own' && st.state === 'going' && h('button', { type: 'button', class: 'go', onclick: () => { App.freshHabit = 'kaizen'; change((X) => { X.months[v.key].kaizen.done = true; }, 'Kept.'); } }, 'I did it'), h('button', { type: 'button', class: 'alt', onclick: kaizenCard }, k ? 'Choose another' : 'Choose a step')),
    months.some((m) => m.moved) && [h('h3', { style: 'margin-top:22px' }, 'Set aside, month by month'), h('div', { class: 'steps' }, months.map((m) => h('div', null, cashText(round(m.moved)), h('i', { style: `height:${round(m.moved / top * 84)}px` }), monthName(m.key, { month: 'short' }))))]);
}

// ---------- bills ----------
function billsPart(L) {
  const line = (b) => h('li', null, h('button', { type: 'button', class: 'row', onclick: () => billCard(b) }, h('span', null, h('span', { class: 'hand' }, b.name), b.kind === 'sub' && b.used === false ? h('span', { class: 'mark small', style: 'margin-inline-start:8px' }, 'not used') : b.kind === 'sub' ? h('span', { class: 'tag' }, 'subscription') : null), cash(b.amount)));
  const loans = L.months[App.today.slice(0, 7)].bills.filter((b) => b.kind === 'loan'), all = [...L.bills, ...loans];
  const loan = (b) => h('li', null, h('button', { type: 'button', class: 'row', onclick: () => go('ledger', 'debts') }, h('span', null, h('span', { class: 'hand' }, b.name), h('span', { class: 'tag' }, 'this month')), cash(b.amount)));
  return partAt('bills', 'Bills every month', all.length ? h('ul', { class: 'rows' }, L.bills.map(line), loans.map(loan), row(loans.length ? 'This month' : 'A month', cash(C.r2(C.sum(all, (b) => b.amount))), 'sum')) : h('p', { class: 'sub' }, 'No bills yet.'),
    h('button', { type: 'button', class: 'alt', style: 'margin-top:12px', onclick: () => billCard(null) }, 'Add a bill'));
}
function billCard(b, typed = {}) {
  const name = h('input', { type: 'text', maxlength: 40, value: b ? b.name : typed.name || '' }), n = moneyBox(b ? b.amount : typed.amount || 0);
  let kind = b ? (b.kind === 'sub' ? (b.used === false ? 'idle' : 'sub') : 'bill') : 'bill';
  openCard(b ? b.name : 'Add a bill', form(() => {
    const a = n.read();
    if (a === null) return;
    closeCard();
    const next = { name: name.value.trim() || 'Bill', amount: a, kind: kind === 'bill' ? 'bill' : 'sub', used: kind !== 'idle' };
    change((L) => { if (b) Object.assign(L.bills.find((x) => x.id === b.id), next); else L.bills.push({ id: C.uid(), ...next }); }, b ? 'Bill changed.' : 'Bill added.');
  }, field('Name', name), field('Amount a month', n, 'Hydro and heating climb in winter. Put in what you expect this month.'),
    choices([['bill', 'A bill'], ['sub', 'A subscription I use'], ['idle', 'A subscription I don’t use']], kind, (x) => { kind = x; }, 'Kind of bill'),
    h('div', { class: 'line' }, h('button', { class: 'go' }, 'Save'), b && h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); change((L) => { L.bills = L.bills.filter((x) => x.id !== b.id); }, `${b.name} is off the list. That frees ${cashText(b.amount)} a month.`); } }, 'It’s cancelled'))));
}

// ---------- once-a-year costs, each with its own jar ----------
const YEARLY = [['Winter tires', 11], ['Gifts and holidays', 12], ['Flight home', 12], ['Car insurance', 6], ['Winter clothes', 10], ['Summer trip', 7], ['Dentist and glasses', 9], ['Tax filing', 4], ['Memberships', 1], ['Moving', 7]];
function yearlyPart(L) {
  const key = App.today.slice(0, 7);
  return partAt('yearly', 'Costs that come once a year', h('p', { class: 'sub' }, 'Each one gets a jar, filled a little every month, so December and tire season are already paid for.'),
    L.yearly.length ? h('ul', { class: 'rows', style: 'margin-top:8px' }, L.yearly.map((y) => { const have = C.jar(L, y, key); return h('li', { style: 'display:block' }, h('button', { type: 'button', class: 'row', onclick: () => jarCard(y) }, h('span', null, h('span', { class: 'hand' }, y.name), h('span', { class: 'tag' }, monthName(y.due, { month: 'short', year: 'numeric' }))), h('span', null, cash(have), h('span', { class: 'tag' }, 'of ' + cashText(y.amount)))), h('div', { class: 'bar', style: 'margin-top:6px;height:10px' }, h('i', { style: `width:${Math.min(100, have / y.amount * 100)}%` }))); })) : null,
    h('button', { type: 'button', class: 'alt', style: 'margin-top:14px', onclick: yearlyCard }, 'Add a yearly cost'));
}
function yearlyCard() {
  const L = App.state(), key = App.today.slice(0, 7);
  const name = h('input', { type: 'text', maxlength: 40 }), n = moneyBox(0), due = h('input', { type: 'month', min: key, value: C.shiftPeriod(key, 6).key }), out = h('p', { class: 'sub' });
  const show = () => { const a = C.parseAmount(n.input.value), d = due.value; if (!a || !/^\d{4}-\d\d$/.test(d) || d < key) { out.textContent = ''; return; } const X = structuredClone(L); C.addYearly(X, { name: 'x', amount: a, due: d }, App.today); C.ensureMonth(X, App.today); out.textContent = `That is ${cashText(X.months[key].bills.at(-1).amount)} a month until ${monthName(d)}.`; };
  n.input.addEventListener('input', show); due.addEventListener('input', show);
  const quick = h('div', { class: 'chips' }, YEARLY.filter(([x]) => !L.yearly.some((y) => y.name === x)).map(([x, m]) => h('button', { type: 'button', class: 'chip', onclick: () => { name.value = x; const y = Number(key.slice(0, 4)), mm = String(m).padStart(2, '0'); due.value = `${y}-${mm}` >= key ? `${y}-${mm}` : `${y + 1}-${mm}`; n.input.focus(); show(); } }, x)));
  openCard('A cost that comes once a year', [quick, form(() => {
    const a = n.read(), ok = due.value >= key;
    due.classList.toggle('bad', !ok); name.classList.toggle('bad', !name.value.trim());
    if (a === null || !ok || !name.value.trim()) return;
    closeCard();
    change((X) => C.addYearly(X, { name: name.value.trim(), amount: a, due: due.value, every: 12 }, App.today), 'Jar added.');
  }, field('What it is', name), h('div', { class: 'grid2' }, field('What it costs', n), field('When it is due', due)), out, h('button', { class: 'go' }, 'Start the jar'))]);
}
function jarCard(y, cost = y.amount) {
  const have = C.jar(App.state(), y, App.today.slice(0, 7)), n = moneyBox(cost);
  openCard(y.name, [h('p', null, cash(have), ' in the jar of ', cash(y.amount), `, due ${monthName(y.due)}.`), form(() => {
    const a = n.read();
    if (a === null) return;
    closeCard();
    change((L) => C.payYearly(L, y.id, a, App.today), a > have ? `Paid. ${cashText(C.r2(a - have))} of it came out of this month.` : 'Paid from its jar.');
  }, field('It came. What did it cost?', n), h('div', { class: 'line' }, h('button', { class: 'go' }, 'Pay it from the jar'), h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); change((L) => { L.yearly = L.yearly.filter((x) => x.id !== y.id); }, 'Jar removed.'); } }, 'Remove this jar')))]);
}
