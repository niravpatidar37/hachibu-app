// Loans and debts: what is owed, what each payment does, and the small habits that end one early.
'use strict';

// A daruma gets one eye with the promise and the other when it is kept. The first is its own left,
// the one on the right as you look at it.
function daruma(done, fresh) {
  const eye = (x, open, now) => [s('circle', { cx: x, cy: 38, r: 8, fill: '#fffdf8', stroke: '#2a211c', 'stroke-width': 1.8 }), open && s('circle', { class: now ? 'paint' : null, cx: x, cy: 38, r: 4.6, fill: '#2a211c' })];
  const line = (d, w, colour) => s('path', { d, fill: 'none', stroke: colour || '#2a211c', 'stroke-width': w, 'stroke-linecap': 'round' });
  return s('svg', { class: 'daruma', viewBox: '0 0 80 84', role: 'img', 'aria-label': done ? 'A daruma with both eyes painted' : 'A daruma with one eye painted, waiting for the other' },
    s('path', { d: 'M40 3C61 3 77 21 77 46C77 69 62 81 40 81C18 81 3 69 3 46C3 21 19 3 40 3Z', fill: '#cf3b25' }),
    s('path', { d: 'M40 19C57 19 66 28 66 41C66 54 55 60 40 60C25 60 14 54 14 41C14 28 23 19 40 19Z', fill: '#f7e6cf' }),
    line('M20 29Q28 20 37 27', 4), line('M60 29Q52 20 43 27', 4), eye(29, done, fresh), eye(51, true), line('M37 49Q40 51.500 43 49', 2), line('M30 54Q40 58 50 54', 2),
    line('M14 67Q22 62 27 72', 2.6, '#f3c24b'), line('M66 67Q58 62 53 72', 2.6, '#f3c24b'), line('M33 75Q40 68 47 75', 2.6, '#f3c24b'));
}

// The name inside a sentence: "the car loan", but "the Visa" and "the Honda loan".
const called = (d) => (/^(Car|Student|Personal|Bank|Family|Credit) (loan|card)$/.test(d.name) ? d.name.toLowerCase() : d.name);

// ---------- in the ledger ----------
function debtsPart(L) {
  const open = C.openDebts(L, App.today).sort((a, b) => b.rate - a.rate), done = L.debts.filter((d) => d.done), fresh = App.freshEye;
  App.freshEye = null;
  return partAt('debts', 'What you owe',
    !open.length && h('p', { class: 'sub' }, done.length ? 'Nothing. Every eye is painted.' : 'A car loan, a card, money from a friend. Write it here once. Its payments join your bills by themselves, and the loan counts itself down.'),
    open.length > 0 && h('ul', { class: 'debts' }, open.map((d) => debtRow(d))),
    done.length > 0 && h('ul', { class: 'debts' }, done.map((d) => h('li', null, h('button', { type: 'button', onclick: () => paidOffCard(d) }, daruma(true, fresh === d.id), h('span', null, h('span', { class: 'pair' }, h('span', { class: 'hand' }, d.name), h('span', { class: 'sub' }, 'paid off')), h('span', { class: 'sub small' }, monthName(d.done.slice(0, 7)))))))),
    h('button', { type: 'button', class: 'alt', style: 'margin-top:14px', onclick: () => debtForm(null) }, open.length ? 'Add another' : 'Add a loan or a debt'),
    open.length > 0 && h('div', { class: 'folds' }, soonerPanel(open), rulesPanel(open)));
}
const share = (d) => Math.max(0, Math.min(100, (1 - C.owed(d, App.today) / Math.max(d.start, 1)) * 100));
function debtRow(d) {
  const next = C.nextLoanPayment(d, App.today), f = C.forecast(d, App.today, d.plus);
  return h('li', null, h('button', { type: 'button', onclick: () => loanCard(d) }, daruma(false), h('span', null,
    h('span', { class: 'pair' }, h('span', { class: 'hand' }, d.name), cash(C.owed(d, App.today))),
    h('span', { class: 'bar' }, h('i', { style: `width:${share(d)}%` })),
    h('span', { class: 'sub small' }, !next ? `No regular payment. Leaving it costs about ${cashText(monthlyCost(d))} a month.` : f.end ? `Next on ${shortDay(next.date)}: ${cashText(next.paid)}, of which ${cashText(next.interest)} is interest. Gone by ${monthName(f.end.slice(0, 7))}.` : 'The payment does not cover the interest, so this grows.'))));
}
const monthlyCost = (d) => C.r2(C.owed(d, App.today) * d.rate / 1200);

// Payments the loan makes by itself, shown on the day they went out.
const loanRow = (x) => h('li', null, h('button', { type: 'button', class: 'row', onclick: () => { const d = App.state().debts.find((y) => y.id === x.debt); if (x.extra) sentCard(x); else if (d.done) paidOffCard(d); else loanCard(d); } }, h('span', null, h('span', { class: 'hand' }, x.name), h('span', { class: 'tag' }, x.extra ? 'extra, from savings' : `with the bills, ${cashText(x.interest)} interest`)), cash(x.paid)));

const sentCard = (x) => openCard(`Extra on the ${called(x)}`, [h('p', null, cash(x.paid), ' from savings, ', day(x.date), '. Removing it puts the money back in savings and on the loan.'),
  h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); change((L) => C.removeEntry(L, x.extra), 'Line removed.'); } }, 'Remove this line')]);

// ---------- one loan ----------
function loanCard(d) {
  const f = C.forecast(d, App.today, d.plus), next = C.nextLoanPayment(d, App.today);
  openCard(d.name, [
    h('div', { class: 'promise' }, daruma(false), h('div', null, h('p', { class: 'sub' }, 'Still owed'), h('span', { class: 'figure' }, cash(C.owed(d, App.today))),
      h('p', null, !f ? ['At ', String(d.rate), '%, leaving it there costs about ', cash(monthlyCost(d)), ' a month.'] : f.end ? ['Gone by ', h('b', null, monthName(f.end.slice(0, 7))), `, in ${count(f.payments, 'payment')}. Interest until then: `, cash(f.interest), '.'] : h('span', { class: 'mark' }, 'The payment does not cover the interest, so this loan grows.')))),
    next && h('p', { class: 'sub' }, `Next payment, ${shortDay(next.date)}: ${cashText(next.paid)}. ${cashText(next.interest)} of it is interest, ${cashText(C.r2(next.paid - next.interest))} comes off the loan.`),
    f && plusForm(d), extraForm(d),
    h('button', { type: 'button', class: 'quiet', onclick: () => debtForm(d) }, 'Change the balance, rate or payment'),
  ], true);
}
// Sakidori: the extra leaves with the payment, before it can be spent on anything else.
function plusForm(d) {
  const top = Math.max(100, Math.ceil(d.pay.amount / 100) * 50, d.plus), out = h('p', { 'aria-live': 'polite' }), size = h('b', { style: 'white-space:nowrap' }), keep = h('button', { class: 'go' }, 'Add it to every payment');
  const slide = range({ min: 0, max: top, step: 5, value: d.plus, 'aria-label': 'Extra with every payment', oninput: () => show() });
  const show = () => {
    const n = Number(slide.value), f = C.forecast(d, App.today, n);
    size.textContent = n ? '+' + cashText(n) : 'nothing extra'; keep.disabled = n === d.plus; keep.textContent = n || !d.plus ? 'Add it to every payment' : 'Stop the extra';
    if (!f.end) put(out, 'Still not enough to cover the interest.');
    else if (!n) put(out, h('span', { class: 'sub' }, 'Slide to see what a little more does.'));
    else if (f.saved === null) put(out, 'With that it does end: ', h('b', null, monthName(f.end.slice(0, 7))), '.');
    else put(out, 'Gone by ', h('b', null, monthName(f.end.slice(0, 7))), `, ${count(f.fewer, 'payment')} sooner, and `, h('span', { class: 'mark' }, cash(f.saved)), ' of interest stays with you.');
  };
  show();
  return h('div', { class: 'inset stack' }, form(() => { const n = Number(slide.value); closeCard(); change((L) => C.changeDebt(L, d.id, { plus: n }, App.today), n ? `${cashText(n)} extra with every payment. Ask your lender to take it too.` : 'Back to the regular payment.'); },
    h('h3', null, 'A little more with every payment'), h('div', { class: 'line', style: 'flex-wrap:nowrap' }, slide, size), out, keep));
}
function extraForm(d, alone) {
  const L = App.state(), v = C.monthView(L, App.today.slice(0, 7), App.today), have = C.savings(L), living = C.goals(L, App.today).living, all = C.payoffToday(d, App.today);
  const n = moneyBox(0, { oninput: () => show() }), out = h('p', { class: 'sub small', 'aria-live': 'polite' }), where = choices([['month', 'From this month'], ['savings', 'From savings']], 'month', () => show(), 'Where it comes from');
  const show = () => {
    const a = Math.min(C.parseAmount(n.input.value) || 0, all), saves = a && d.pay ? interestSpared(d, a) : 0, short = where.value === 'savings' && a > 0 && have - a < living;
    put(out, where.value === 'savings' ? `You have ${cashText(have)} in savings. ` : `${cashText(Math.max(0, v.left))} left this month. `, a > 0 && a === all ? 'That clears it. ' : saves > 0 ? `Sent today, it keeps ${cashText(saves)} of interest with you. ` : '', short && h('span', { class: 'mark' }, `That leaves less than a month of living (${cashText(round(living))}) in savings. Keep at least that.`));
  };
  show();
  return h('div', { class: alone ? 'stack' : 'inset stack' }, form(() => {
    const a = n.read(), pays = where.value;
    if (a === null) return;
    n.input.classList.toggle('bad', pays === 'savings' && Math.min(a, all) > have);
    if (pays === 'savings' && Math.min(a, all) > have) return;
    closeCard();
    change((X) => C.payExtra(X, d.id, a, pays, App.today), `${cashText(Math.min(a, all))} off the ${called(d)}.`);
  }, !alone && h('h3', null, 'Send something extra now'), field('How much', n), where, out, h('button', { class: alone ? 'go' : 'alt' }, 'I sent it')));
}
// What sending `n` today saves over the rest of the loan, against leaving everything as it is.
function interestSpared(d, n) {
  const X = structuredClone(App.state()), was = C.forecast(d, App.today, d.plus);
  C.payExtra(X, d.id, n, 'savings', App.today);
  const y = X.debts.find((x) => x.id === d.id), now = C.forecast(y, App.today, y.plus);
  return was.end && (!now || now.end) ? Math.max(0, C.r2(was.interest - (now ? now.interest : 0))) : 0;
}
const extraCard = (d) => openCard(`Something extra on the ${called(d)}`, extraForm(d, true));

function debtForm(d) {
  const L = App.state(), was = d ? C.owed(d, App.today) : 0;
  const name = h('input', { type: 'text', maxlength: 30, value: d ? d.name : 'Car loan' }), b = moneyBox(was), r = h('input', { type: 'text', inputmode: 'decimal', maxlength: 6, value: d ? d.rate : '' });
  const pay = payEditor(d ? d.pay || { every: 'none' } : { every: '2weeks', amount: 0, date: null }, () => {}, { how: 'How often you pay', amount: 'One payment', hint: 'What the lender takes each time.', date: 'The next payment', one: 'Payment day', two: ['First payment', 'Second payment'], none: 'No regular payment' });
  const twin = L.bills.find((x) => /\b(car|auto|vehicle|truck|loan|osap|visa|mastercard)\b/i.test(x.name) && !/insur/i.test(x.name));
  const bill = !(d && d.pay) && L.bills.length > 0 && h('select', null, h('option', { value: '' }, 'No'), L.bills.map((x) => h('option', { value: x.id, selected: twin === x }, `Yes: ${x.name}, ${cashText(x.amount)}`)));
  openCard(d ? d.name : 'A loan or a debt', form(() => {
    const a = b.read(d && /\d/.test(b.input.value)), x = Number(r.value.replace(',', '.').replace('%', '')), p = pay.read(), ok = r.value.trim() !== '' && x >= 0 && x < 100;
    r.classList.toggle('bad', !ok);
    if (a === null || !ok || p === null) return;
    closeCard();
    const next = { name: name.value.trim() || 'Debt', balance: a, rate: x, pay: p || null, bill: p && bill ? bill.value : null };
    change((X) => { if (d) C.changeDebt(X, d.id, next, App.today); else C.addDebt(X, next, App.today); }, d ? 'Changed.' : p ? `${next.name} is in the ledger. Its payments count with the bills from now on.` : `${next.name} is in the ledger.`);
  }, field('Name', name), h('div', { class: 'grid2' }, field('What you owe today', b, 'Copy it from your lender’s app or last statement.'), field('Yearly interest, %', r, 'On the agreement. A card is often around 20.')), pay,
    bill && field('Is that payment in your list of bills already?', bill, 'If so, it leaves that list, so it isn’t counted twice.'),
    h('p', { class: 'sub small' }, 'Interest is counted by the day on what is left, the way most car loans do it. If your lender’s balance differs by a few dollars, theirs is right: write it here.'),
    h('div', { class: 'line' }, h('button', { class: 'go' }, d ? 'Save the change' : 'Write it down'), d && h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((X) => { X.debts = X.debts.filter((z) => z.id !== d.id); }, `${d.name} removed.`); } }, 'Remove'))));
}
function paidOffCard(d) {
  openCard(`${d.name}, paid off`, [h('div', { class: 'promise' }, daruma(true), h('p', null, `Finished on ${when(d.done, { month: 'long', day: 'numeric', year: 'numeric' })}. Both eyes are painted.`)),
    h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => { L.debts = L.debts.filter((z) => z.id !== d.id); }, `${d.name} removed.`); } }, 'Take it off the page')]);
}

// ---------- how to be done sooner ----------
function soonerPanel(open) {
  const first = open[0], loan = open.find((d) => d.pay), way = (mark, title, text, button) => h('li', null, mark, h('div', null, h('h3', null, title), h('p', null, text), button));
  const to = (text, f) => h('button', { type: 'button', class: 'quiet', onclick: f }, text);
  return panel('debts-sooner', 'Four Japanese ways to be done sooner', h('ul', { class: 'ways' },
    way(stamp('先取', true), 'Sakidori: take it first', 'Add the extra to the payment itself. It leaves with the rest, so you never see it in your account and never miss it.', loan && to(`Try it on the ${called(loan)}`, () => loanCard(loan))),
    way(stamp('つもり', true), 'Tsumori: as if you had bought it', 'You nearly bought something and let it go. Act as if you did, and send that money to the loan while it still feels like a win.', to('Send what I didn’t spend', () => extraCard(first))),
    way(stamp('改善', true), 'Kaizen: a little more each month', 'Raise the extra by the price of one lunch. When you stop noticing it, raise it again.', to('Choose this month’s step', kaizenCard)),
    way(daruma(false), 'Daruma: one eye now, one when it’s done', 'In Japan you paint one eye of the doll when you make a promise, and the other when you keep it. Yours looks at you with one eye until the last payment.')));
}
function rulesPanel(open) {
  const [first] = open, small = open.reduce((a, b) => (C.owed(b, App.today) < C.owed(a, App.today) ? b : a));
  return panel('debts-rules', 'Before you send extra',
    open.length > 1 && h('p', null, 'Pay what is due on all of them, and send every extra dollar to the ', h('span', { class: 'hand' }, called(first)), `. At ${first.rate}% it costs you the most.`, small !== first && [' If you need a win soon, clear the ', h('span', { class: 'hand' }, called(small)), ' first: it is the smallest. That costs a little more.']),
    h('p', null, 'Anything late comes before all of this. Then keep a month of living in savings, so one bad week doesn’t end up on a card.'),
    h('p', null, 'A bank has to let you clear a car loan at any time without a penalty, and take part of it early on any payment day. Other lenders follow your province’s rules, so read the prepayment line in your agreement. Ask that the extra goes to the principal, and keep the payment the same: that is what ends it sooner.'),
    h('p', { class: 'sub small' }, 'Bank Act, section 627.28. In Ontario also the Consumer Protection Act, 2002, section 76. A lease is not a loan, and ending one early can cost a lot.'));
}
