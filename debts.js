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

// The name inside a sentence: "the car loan", "the Visa", "my truck loan", but "OSAP" and "Dev".
const called = ({ name }) => { const n = /^(car|student|personal|bank|family|credit|my|our|line)\b/i.test(name) ? name[0].toLowerCase() + name.slice(1) : name; return /\b(loan|card|visa|master ?card|amex|line|mortgage|financing)\b/i.test(n) && !/^(the|my|our)\b/i.test(n) ? `the ${n}` : n; };

// ---------- the debt page ----------
function debtPage(L) {
  const v = C.debtsView(L, App.today), done = L.debts.filter((d) => d.done && !d.full), loans = v.list.filter((d) => d.pay), d = loans.find((x) => x.id === App.loan) || loans[0];
  return [lead('Debt', 'What you owe, what each payment really does, and how to be done sooner.'), h('div', { class: 'two' },
    h('div', null, owePart(L, v, loans, d), v.list.length || done.length ? eachPart(v, done) : null),
    h('div', null, d && yearsPart(d), soonerPart(v.list), rulesPart(v.list)))];
}

// The whole of it in one look: how much, until when, what it costs, and the line down to nothing.
function owePart(L, v, loans, d) {
  if (!v.list.length) return partAt('debts', 'What you owe', h('p', null, L.debts.some((x) => x.done) ? 'Nothing. Every eye is painted.' : 'Write your car loan down once. Its payments join your bills by themselves, and it counts itself down to the last one.'),
    h('div', { class: 'line', style: 'margin-top:14px' }, h('button', { type: 'button', class: 'go', onclick: () => debtForm(null, 'loan') }, 'Add a car loan'), h('button', { type: 'button', class: 'alt', onclick: () => debtForm(null, 'card') }, 'Add a card'), h('button', { type: 'button', class: 'quiet', onclick: () => debtForm(null, 'other') }, 'Something else')));
  const fact = (value, name) => h('div', null, h('b', null, value), h('small', null, name)), picture = h('div');
  const look = (more) => put(picture, downChart(L, d, more));
  look(d ? d.plus : 0);
  return partAt('debts', 'What you owe', h('span', { class: 'figure' }, cash(v.total)),
    h('div', { class: 'bar', role: 'img', 'aria-label': `${v.pct}% paid` }, h('i', { style: `width:${v.pct}%` })),
    h('p', { class: 'pair sub small', style: 'margin-top:6px' }, h('span', null, `${cashText(v.paid)} paid, ${v.pct}%`), h('span', null, `of ${cashText(v.borrowed)}`)),
    h('div', { class: 'facts' }, fact(v.end || v.rest ? monthName((v.end || v.rest).slice(0, 7), { month: 'short', year: 'numeric' }) : 'no end yet', v.rest ? `gone by, except ${v.stuck.map(called).join(' and ')}` : 'gone by'), fact(cashText(v.monthly), 'a month'), fact(cashText(v.interest), 'interest to come')),
    v.stuck.map((x) => h('p', { style: 'margin-top:14px' }, h('span', { class: 'mark' }, x.pay ? `The payments on ${called(x)} don’t cover the interest.` : `Nothing regular goes to ${called(x)}.`), x.pay ? ' At this pace it never ends.' : ' So it has no last day.', monthlyCost(x) > 0 && ` Leaving it costs about ${cashText(monthlyCost(x))} a month.`)),
    picture, d && h('div', { class: 'inset stack' }, loans.length > 1 && choices(loans.map((x) => [x.id, x.name]), d.id, (id) => { App.loan = id; draw(); }, 'Which loan'), plusForm(d, look)));
}

// The way down to nothing: the past as it was, what is still to come, and where a little more takes it.
function downChart(L, d, extra) {
  const plain = C.debtPath(L, App.today), better = d && extra !== d.plus && C.debtPath(L, App.today, { [d.id]: extra }), sooner = better && C.forecast(d, App.today, extra).end, W = 560, H = 212, B = 178, T = 14;
  if (plain.length < 3) return null;
  const from = plain[0].date, days = C.daysBetween(from, [plain, better || plain].map((p) => p.at(-1).date).sort().at(-1)), top = Math.max(1, ...plain.map((p) => p.left)) * 1.04;
  const X = (d) => 8 + C.daysBetween(from, d) / days * (W - 16), Y = (n) => B - n / top * (B - T), now = plain.find((p) => p.date === App.today), ends = plain.at(-1).left <= 0;
  const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)} ${Y(p.left).toFixed(1)}`).join(' ');
  const first = Number(from.slice(0, 4)) + 1, years = Array.from({ length: Math.max(0, Number(plain.at(-1).date.slice(0, 4)) - first + 1) }, (_, i) => first + i), every = Math.ceil(years.length / 6);
  const says = [ends ? `gone by ${monthName(plain.at(-1).date.slice(0, 7))}` : `then ${cashText(round(plain.at(-1).left))} is left`, sooner && `${extra ? `with ${cashText(extra)} extra` : 'without the extra'}: ${monthName(sooner.slice(0, 7))}`];
  return s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', style: 'margin-block:20px 4px', 'aria-label': `What you owe, from ${monthName(from.slice(0, 7))} on: ${says.filter(Boolean).join(', ')}.` },
    s('path', { d: `${line(plain)} L${X(plain.at(-1).date)} ${B} L8 ${B} Z`, fill: 'var(--need)', opacity: 0.16 }),
    s('path', { d: line(plain.filter((p) => p.date >= App.today)), fill: 'none', stroke: 'var(--need)', 'stroke-width': 3, 'stroke-dasharray': '2 7', 'stroke-linecap': 'round' }),
    s('path', { d: line(plain.filter((p) => p.date <= App.today)), fill: 'none', stroke: 'var(--need)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    better && s('path', { d: line(better.filter((p) => p.date >= App.today)), fill: 'none', stroke: 'var(--pen)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    s('line', { x1: 8, x2: W - 8, y1: B, y2: B, stroke: 'var(--rule-2)' }),
    years.filter((y, i) => i % every === 0).map((y) => [s('line', { x1: X(`${y}-01-01`), x2: X(`${y}-01-01`), y1: B, y2: B + 5, stroke: 'var(--rule-2)' }), s('text', { x: Math.min(W - 26, Math.max(26, X(`${y}-01-01`))), y: B + 24, 'text-anchor': 'middle' }, y)]),
    s('circle', { cx: X(now.date), cy: Y(now.left), r: 6.5, fill: 'var(--stamp)' }),
    s('text', { x: W - 8, y: T + 8, 'text-anchor': 'end' }, says[0]), says[1] && s('text', { class: 'hand', x: W - 8, y: T + 36, 'text-anchor': 'end' }, says[1]));
}

// Two parts of one payment: what comes off, and what is only the price of borrowing.
const split = (off, cost) => h('span', { class: 'bar' }, h('i', { style: `width:${off / (off + cost) * 100}%` }), h('i', { class: 'want', style: `width:${cost / (off + cost) * 100}%` }));
function eachPart(v, done) {
  const fresh = App.freshEye;
  App.freshEye = null;
  return partAt('each', v.list.length > 1 ? 'One by one' : v.list.length ? 'The next payment' : 'Paid off', h('ul', { class: 'debts' }, v.list.map(debtRow),
    done.map((d) => h('li', null, h('button', { type: 'button', onclick: () => paidOffCard(d) }, daruma(true, fresh === d.id), h('span', null, h('span', { class: 'pair' }, h('span', { class: 'hand' }, d.name), h('span', { class: 'sub' }, 'paid off')), h('span', { class: 'sub small' }, monthName(d.done.slice(0, 7)))))))),
    v.list.length > 0 && h('div', { class: 'line', style: 'margin-top:14px' }, h('button', { type: 'button', class: 'alt', onclick: () => debtForm(null, 'card') }, 'Add a card'), h('button', { type: 'button', class: 'alt', onclick: () => debtForm(null, 'loan') }, 'Add a loan'), h('button', { type: 'button', class: 'quiet', onclick: () => debtForm(null, 'other') }, 'Something else')));
}
function debtRow(d) {
  const next = C.nextLoanPayment(d, App.today), f = C.forecast(d, App.today, d.plus), off = next && C.r2(next.paid - next.interest), small = (...x) => h('span', { class: 'sub small' }, x);
  return h('li', null, h('button', { type: 'button', onclick: () => loanCard(d) }, daruma(false), h('span', null,
    h('span', { class: 'pair' }, h('span', { class: 'hand' }, d.name), cash(C.owed(d, App.today))),
    !next ? small(d.rate > 0 ? `No regular payment. At ${d.rate}%, leaving it costs about ${cashText(monthlyCost(d))} a month.` : 'No regular payment, and no interest.') : off <= 0 ? small('The payment does not cover the interest, so this grows.')
      : [split(off, next.interest), small(`${shortDay(next.date)}: ${cashText(next.paid)}. `, h('b', null, cashText(off)), ' comes off, ', h('b', null, cashText(next.interest)), ` is interest at ${d.rate}%.`)],
    f && f.end && toGo(f))));
}
const toGo = (f) => h('span', { class: 'sub small' }, `${count(f.payments, 'payment')} to go, the last one on ${when(f.end, { month: 'long', day: 'numeric', year: 'numeric' })}.`);

// Every payment to the last one, a year at a time. A year is only filled in when it is opened.
function yearsPart(d) {
  const lines = C.schedule(d, App.today), so = C.paidSoFar(d, App.today);
  if (!lines.length) return null;
  const table = (own) => h('table', { class: 'lines' }, h('thead', null, h('tr', null, ['Day', 'Paid', 'Interest', 'Still owed'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', null, own.map((x) => h('tr', null, h('td', null, shortDay(x.date)), h('td', null, cashText(x.paid)), h('td', null, cashText(x.interest)), h('td', null, cashText(x.left))))));
  return partAt('years', `Every payment on ${called(d)}`, so.payments > 0 && h('p', null, `So far ${count(so.payments, 'payment')}, `, cash(so.paid), ' in all, of which ', cash(so.interest), ' was interest.'),
    h('div', { class: 'folds' }, C.byYear(lines).map((y) => {
      const body = h('div'), fold = h('details', { id: 'y-' + y.year, ontoggle: () => { if (fold.open && !body.childElementCount) body.append(table(lines.filter((x) => x.date.startsWith(y.year)))); } },
        h('summary', null, h('span', { class: 'year' }, h('b', null, y.year), h('small', null, `${cashText(round(y.paid))} paid, ${cashText(round(y.interest))} of it interest`)), h('span', { class: 'end' }, y.left > 0 ? [h('small', null, 'then owed'), cash(round(y.left))] : h('span', { class: 'hand' }, 'gone'))), body);
      return fold;
    })));
}

// What leaving it alone costs.
const monthlyCost = (d) => C.r2(C.owed(d, App.today) * d.rate / 1200);

// Payments the loan makes by itself, shown on the day they went out.
const loanRow = (x) => h('li', null, h('button', { type: 'button', class: 'row', onclick: () => { const d = App.state().debts.find((y) => y.id === x.debt); if (x.extra) sentCard(x); else if (d.done) paidOffCard(d); else loanCard(d); } }, h('span', null, h('span', { class: 'hand' }, x.name), h('span', { class: 'tag' }, x.extra ? 'extra, from savings' : `with the bills, ${cashText(x.interest)} interest`)), cash(x.paid)));

const sentCard = (x) => openCard(`Extra on ${called(x)}`, [h('p', null, cash(x.paid), ' from savings, ', day(x.date), '. Removing it puts the money back in savings and on the loan.'),
  h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); change((L) => C.removeEntry(L, x.extra), 'Line removed.'); } }, 'Remove this line')]);

// ---------- one loan ----------
function loanCard(d) {
  if (d.limit) { cardCard(d); return; }
  const f = C.forecast(d, App.today, d.plus), next = C.nextLoanPayment(d, App.today);
  openCard(d.name, [
    h('div', { class: 'promise' }, daruma(false), h('div', null, h('p', { class: 'sub' }, 'Still owed'), h('span', { class: 'figure' }, cash(C.owed(d, App.today))),
      h('p', null, !f ? (d.rate > 0 ? ['At ', String(d.rate), '%, leaving it there costs about ', cash(monthlyCost(d)), ' a month.'] : 'It costs no interest. It only has to be paid back.') : f.end ? ['Gone by ', h('b', null, monthName(f.end.slice(0, 7))), `, in ${count(f.payments, 'payment')}. Interest until then: `, cash(f.interest), '.'] : h('span', { class: 'mark' }, 'The payment does not cover the interest, so this loan grows.')))),
    next && h('p', { class: 'sub' }, `Next payment, ${shortDay(next.date)}: ${cashText(next.paid)}. ${cashText(next.interest)} of it is interest, ${cashText(C.r2(next.paid - next.interest))} comes off the loan.`),
    f && h('div', { class: 'inset' }, plusForm(d)), h('div', { class: 'inset' }, extraForm(d)),
    h('button', { type: 'button', class: 'quiet', onclick: () => debtForm(d) }, 'Change the balance, rate or payment'),
  ], true);
}
// Sakidori: the extra leaves with the payment, before it can be spent on anything else. `look` is told
// about every amount that is tried, so the page can draw it.
function plusForm(d, look = () => {}) {
  const top = Math.max(100, Math.ceil(d.pay.amount / 100) * 50, d.plus), out = h('p', { 'aria-live': 'polite' }), size = h('b', { style: 'white-space:nowrap' }), keep = h('button', { class: 'go' }, 'Add it to every payment');
  const slide = range({ id: 'plus-' + d.id, min: 0, max: top, step: 5, value: d.plus, 'aria-label': 'Extra with every payment', oninput: () => show() });
  const by = h('input', { type: 'month', min: App.today.slice(0, 7), onchange: () => {
    const n = /^\d{4}-\d\d$/.test(by.value) ? C.plusToEndBy(d, App.today, C.shiftPeriod(by.value, 0).end) : null;
    by.classList.toggle('bad', n === null);
    if (n === null) { put(out, 'There is no payment before the end of that month.'); return; }
    Object.assign(slide, { step: 1, max: Math.max(top, n) }); slide.value = n; slide.dispatchEvent(new Event('input'));
    if (!n) put(out, 'It is gone by then without anything extra.');
  } });
  const show = () => {
    const n = Number(slide.value), f = C.forecast(d, App.today, n);
    size.textContent = n ? '+' + cashText(n) : 'nothing extra'; keep.disabled = n === d.plus; keep.textContent = n || !d.plus ? 'Add it to every payment' : 'Stop the extra';
    if (!f.end) put(out, 'Still not enough to cover the interest.');
    else if (!n) put(out, h('span', { class: 'sub' }, 'Slide to see what a little more does.'));
    else if (f.saved === null) put(out, 'With that it does end: ', h('b', null, monthName(f.end.slice(0, 7))), '.');
    else put(out, 'Gone by ', h('b', null, monthName(f.end.slice(0, 7))), `, ${count(f.fewer, 'payment')} sooner, and `, h('span', { class: 'mark' }, cash(f.saved)), ' of interest stays with you.');
    look(n);
  };
  show();
  return form(() => { const n = Number(slide.value); closeCard(); change((L) => C.changeDebt(L, d.id, { plus: n }, App.today), n ? `${cashText(n)} extra with every payment. Ask your lender to take it too.` : 'Back to the regular payment.'); },
    h('h3', null, 'A little more with every payment'), h('div', { class: 'line', style: 'flex-wrap:nowrap' }, slide, size), out, h('div', { class: 'grid2' }, field('Or pick the month you want it gone', by)), keep);
}
// Something sent on top. On a card it may pay for things that are in the ledger already.
function extraForm(d, { alone = false, amount = 0, from = d.limit && d.full ? 'written' : 'month' } = {}) {
  const L = App.state(), v = C.monthView(L, App.today.slice(0, 7), App.today), have = C.savings(L), living = C.goals(L, App.today).living, all = C.payoffToday(d, App.today), card = !!d.limit;
  const n = moneyBox(Math.min(amount, all), { oninput: () => show() }), out = h('p', { class: 'sub small', 'aria-live': 'polite' });
  const where = choices([card && ['written', 'For things already written here'], ['month', 'From this month'], ['savings', 'From savings']].filter(Boolean), from, () => show(), 'Where it comes from');
  const show = () => {
    const a = Math.min(C.parseAmount(n.input.value) || 0, all), saves = a && d.pay ? interestSpared(d, a) : 0, short = where.value === 'savings' && a > 0 && have - a < living;
    put(out, { savings: `You have ${cashText(have)} in savings. `, month: `${cashText(Math.max(0, v.left))} left this month. ${card ? 'This is for older debt on the card. What you wrote down here when you bought it is counted already. ' : ''}`, written: 'Your month stays as it is: you wrote those down when you bought them. ' }[where.value],
      a > 0 && a === all ? 'That clears it. ' : saves > 0 ? `Sent today, it keeps ${cashText(saves)} of interest with you. ` : card && a > 0 ? `That leaves ${usedAfter(d, a)}% of the limit in use. ` : '', short && h('span', { class: 'mark' }, `That leaves less than a month of living (${cashText(round(living))}) in savings. Keep at least that.`),
      where.value === 'month' && a > Math.max(0, v.left) && h('span', { class: 'mark' }, `That is ${cashText(C.r2(a - Math.max(0, v.left)))} more than the month has left.`));
  };
  show();
  return form(() => {
    const a = n.read(), pays = where.value;
    if (a === null) return;
    n.input.classList.toggle('bad', pays === 'savings' && Math.min(a, all) > have);
    if (pays === 'savings' && Math.min(a, all) > have) return;
    closeCard();
    change((X) => C.payExtra(X, d.id, a, pays, App.today), `${cashText(Math.min(a, all))} off ${called(d)}.`);
  }, !alone && h('h3', null, card ? 'I paid some of it' : 'Send something extra now'), field('How much', n), where, out, h('button', { class: alone ? 'go' : 'alt' }, card ? 'I paid it' : 'I sent it'));
}
const usedAfter = (d, n) => { const X = structuredClone(App.state()); C.payExtra(X, d.id, n, 'written', App.today); return C.creditView(X, App.today).cards.find((x) => x.id === d.id).used; };
// What sending `n` today saves over the rest of the loan, against leaving everything as it is.
function interestSpared(d, n) {
  const X = structuredClone(App.state()), was = C.forecast(d, App.today, d.plus);
  C.payExtra(X, d.id, n, 'savings', App.today);
  const y = X.debts.find((x) => x.id === d.id), now = C.forecast(y, App.today, y.plus);
  return was.end && (!now || now.end) ? Math.max(0, C.r2(was.interest - (now ? now.interest : 0))) : 0;
}
const extraCard = (d, amount, from, why) => openCard(d.limit ? `Paying ${called(d)}` : d.pay ? `Something extra on ${called(d)}` : `Paying ${called(d)} back`, [why && h('p', null, why), extraForm(d, { alone: true, amount, from })], !!why);

// ---------- writing one down ----------
const LOAN_PAY = { how: 'How often you pay', amount: 'One payment', hint: 'What the lender takes each time.', date: 'The next payment', one: 'Payment day', two: ['First payment', 'Second payment'] };
const DEBT_NAME = { loan: 'Car loan', card: 'Visa', other: '' };
function debtForm(d, pick) {
  const L = App.state(), tick = (el, text) => h('label', { class: 'tick' }, el, text), check = (on, f) => h('input', { type: 'checkbox', checked: on, onchange: f });
  let kind = pick || (!d ? 'loan' : d.limit ? 'card' : d.pay ? 'loan' : 'other'), named = !!d;
  const settled = d && !pick && (d.limit || d.pay); // what kind it is was said before
  const name = h('input', { type: 'text', maxlength: 30, value: d ? d.name : DEBT_NAME[kind], placeholder: 'Dev, the dentist, OSAP', oninput: () => { named = true; if (!car.told) car.checked = C.isCar({ name: name.value }); } });
  const owes = moneyBox(d ? C.owed(d, App.today) : 0), rate = h('input', { type: 'text', inputmode: 'decimal', maxlength: 6, value: d && (d.rate || !d.full) ? d.rate : '' }), borrowed = moneyBox(d && d.start > C.owed(d, App.today) ? d.start : 0), limit = moneyBox(d && d.limit);
  const statement = h('select', null, h('option', { value: '' }, 'I don’t know yet'), DAYS.map((x) => h('option', { value: x, selected: !!d && d.statement === x }, nth(x))));
  const auto = check(!!d && d.auto), full = check(!!d && d.full, () => show()), car = check(d ? C.isCar(d) : kind === 'loan', () => { car.told = true; });
  const pay = payEditor(d && d.pay ? d.pay : { every: '2weeks', amount: 0, date: null }, () => {}, LOAN_PAY);
  const twin = L.bills.find((x) => /\b(car|auto|vehicle|truck|loan|osap)\b/i.test(x.name) && !/insur/i.test(x.name));
  const bill = !(d && d.pay) && L.bills.length > 0 && h('select', null, h('option', { value: '' }, 'No'), L.bills.map((x) => h('option', { value: x.id, selected: twin === x }, `Yes: ${x.name}, ${cashText(x.amount)}`)));
  const autoText = h('span'), rateField = field('Yearly interest, %', rate, ' ');
  const RATE = { loan: 'On the loan agreement.', card: 'On the statement, often around 20.', other: 'Leave it empty if there is none.' };
  const loanOnly = h('div', { class: 'stack' }, pay, bill && field('Is that payment in your list of bills already?', bill, 'If so, it leaves that list, so it isn’t counted twice.'), h('div', { class: 'grid2' }, field('What you borrowed at the start', borrowed, 'Only to show how far you are. Leave it empty if you don’t know.')), tick(car, 'This is the loan for the car'));
  const cardOnly = h('div', { class: 'stack' }, h('div', { class: 'grid2' }, field('Its limit', limit), field('Day the statement closes', statement, 'On the statement, called closing or statement date.')), tick(full, 'I pay it in full every month'));
  const show = () => {
    loanOnly.hidden = kind !== 'loan'; cardOnly.hidden = kind !== 'card'; auto.parentElement.hidden = kind === 'other'; rateField.hidden = kind === 'card' && full.checked; rateField.lastChild.textContent = RATE[kind];
    autoText.textContent = kind === 'card' ? 'At least the minimum leaves my account by itself' : 'The payment leaves my account by itself';
    if (!named) { name.value = DEBT_NAME[kind]; if (!car.told) car.checked = kind === 'loan'; }
  };
  const autoTick = tick(auto, autoText);
  show();
  openCard(d ? d.name : 'A loan, a card or a debt', form(() => {
    const a = owes.read(kind === 'card' || (d && /\d/.test(owes.input.value))), x = Number(rate.value.replace(',', '.').replace('%', '')), noRate = rate.value.trim() === '', ok = noRate ? kind === 'other' || (kind === 'card' && full.checked) : x >= 0 && x < 100;
    const p = kind === 'loan' ? pay.read() : false, top = kind === 'card' ? limit.read() : 0, start = kind === 'loan' ? borrowed.read(true) : 0;
    rate.classList.toggle('bad', !ok);
    if (a === null || !ok || p === null || top === null || start === null) return;
    closeCard();
    const next = { name: name.value.trim() || 'Debt', balance: a, rate: noRate ? 0 : x, pay: p || null, bill: p && bill ? bill.value : null, borrowed: start, limit: top || null, statement: kind === 'card' && statement.value ? Number(statement.value) : null, full: kind === 'card' && full.checked, auto: kind !== 'other' && auto.checked, car: kind === 'loan' && car.checked };
    change((X) => { if (d) C.changeDebt(X, d.id, next, App.today); else C.addDebt(X, next, App.today); }, d ? 'Changed.' : p ? `${next.name} is in the ledger. Its payments count with the bills from now on.` : `${next.name} is in the ledger.`);
  }, !settled && choices([['loan', 'A loan with payments'], ['card', 'A credit card or line of credit'], ['other', 'Something else']], kind, (x) => { kind = x; show(); }, 'What kind of debt'),
    field('Name', name), h('div', { class: 'grid2' }, field('What you owe today', owes, 'Copy it from the lender’s app or the last statement.'), rateField), loanOnly, cardOnly, autoTick,
    h('p', { class: 'sub small' }, 'Interest is counted by the day on what is left, the way most car loans do it. If your lender’s balance differs by a few dollars, theirs is right: write it here.'),
    h('div', { class: 'line' }, h('button', { class: 'go' }, d ? 'Save the change' : 'Write it down'), d && h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((X) => { X.debts = X.debts.filter((z) => z.id !== d.id); }, `${d.name} removed.`); } }, 'Remove'))), true);
}
function paidOffCard(d) {
  openCard(`${d.name}, paid off`, [h('div', { class: 'promise' }, daruma(true), h('p', null, `Finished on ${when(d.done, { month: 'long', day: 'numeric', year: 'numeric' })}. Both eyes are painted.`)),
    h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => { L.debts = L.debts.filter((z) => z.id !== d.id); }, `${d.name} removed.`); } }, 'Take it off the page')]);
}

// ---------- how to be done sooner ----------
function soonerPart(open) {
  const first = open[0], loan = open.find((d) => d.pay), way = (mark, title, text, button) => h('li', null, mark, h('div', null, h('h3', null, title), h('p', null, text), button));
  const to = (text, f) => h('button', { type: 'button', class: 'quiet', onclick: f }, text);
  return partAt('sooner', 'Four Japanese ways to be done sooner', h('ul', { class: 'ways' },
    way(stamp('先取', true), 'Sakidori: take it first', 'Add the extra to the payment itself. It leaves with the rest, so you never see it in your account and never miss it.', loan && to(`Try it on ${called(loan)}`, () => loanCard(loan))),
    way(stamp('つもり', true), 'Tsumori: as if you had bought it', 'You nearly bought something and let it go. Act as if you did, and send that money to the loan while it still feels like a win.', first && to('Send what I didn’t spend', () => extraCard(first))),
    way(stamp('改善', true), 'Kaizen: a little more each month', 'Raise the extra by the price of one lunch. When you stop noticing it, raise it again.', first && to('Choose this month’s step', kaizenCard)),
    way(daruma(false), 'Daruma: one eye now, one when it’s done', 'In Japan you paint one eye of the doll when you make a promise, and the other when you keep it. Yours looks at you with one eye until the last payment.')));
}
function rulesPart(open) {
  if (!open.length) return null;
  const [first] = open, small = open.reduce((a, b) => (C.owed(b, App.today) < C.owed(a, App.today) ? b : a)), car = open.find((d) => d.pay && C.isCar(d));
  return partAt('rules', 'Before you send extra',
    open.length > 1 && h('p', null, 'Pay what is due on all of them, and send every extra dollar to ', h('span', { class: 'hand' }, called(first.rate > 0 ? first : small)), first.rate > 0 ? `. At ${first.rate}% it costs you the most.` : '. None of them costs interest, so the smallest goes first.', first.rate > 0 && small !== first && [' If you need a win soon, clear ', h('span', { class: 'hand' }, called(small)), ' first: it is the smallest. That costs a little more.']),
    h('p', null, 'Anything late comes before all of this. Then keep a month of living in savings, so one bad week doesn’t end up on a card.'),
    h('div', { class: 'folds' }, panel('rules-law', 'Is paying early allowed?', h('p', null, 'A bank has to let you clear a car loan at any time without a penalty, and take part of it early on any payment day. Other lenders follow your province’s rules, so read the prepayment line in your agreement.'), h('p', null, 'Ask that the extra goes to the principal, and keep the payment the same: that is what ends it sooner.'),
      h('p', { class: 'sub small' }, 'Bank Act, section 627.28. In Ontario also the Consumer Protection Act, 2002, section 76. A lease is not a loan, and ending one early can cost a lot.')),
      car && panel('rules-trade', 'If you want to trade the car in', h('p', null, `Find out what it is worth first. If that is less than the ${cashText(C.owed(car, App.today))} you owe, the difference doesn’t go away: it usually moves into the next loan, and you pay interest on it again.`),
        h('p', null, 'So wait until the car is worth more than the loan. Every extra payment brings that day closer. Until then an accident is a risk too, because insurance pays what the car is worth, and that may not cover what you owe.'),
        h('p', { class: 'sub small' }, 'Financial Consumer Agency of Canada, “Financial risks when buying a car”.'))));
}
