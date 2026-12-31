// The credit score: where it stands, what lifts it, in the order that works soonest, and the cards.
// Sources: FCAC, Equifax Canada, TransUnion Canada and CMHC. They are listed in the README.
'use strict';

const BUREAU = { equifax: 'Equifax', transunion: 'TransUnion' };
const FCAC = 'https://www.canada.ca/en/financial-consumer-agency/services/';
const outside = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

function creditPage(L) {
  const v = C.creditView(L, App.today);
  return [lead('Credit score', 'What lifts it, in the order that works soonest. Nobody can promise a number, but these are the parts that count.'), h('div', { class: 'two' },
    h('div', null, scorePart(v), planPart(L, v)), h('div', null, cardsPart(v), loanHelpPart(L), alsoPart()))];
}

// ---------- the number ----------
function scorePart(v) {
  const now = v.score, up = now && now.change !== null && now.change !== 0;
  return partAt('credit', 'Where it stands', now ? [
    h('div', { class: 'line', style: 'gap:0 14px;align-items:baseline' }, h('span', { class: 'figure', style: 'margin-bottom:4px' }, now.last), h('b', null, now.band)), scoreScale(now.last),
    h('p', null, up ? [now.change > 0 ? h('span', { class: 'mark' }, `Up ${count(now.change, 'point')}`) : `Down ${count(-now.change, 'point')}`, ` since ${when(now.lines[0].date, { month: 'long', year: 'numeric' })}. `] : '', now.next ? `${count(now.next.points, 'point')} more is “${now.next.name}”.` : 'There is nothing above this to chase.'),
    h('p', { class: 'sub small' }, `${BUREAU[now.bureau]}, ${day(now.date)}. The names are the ones Equifax Canada uses.`), scoreLine(now.lines)]
    : h('p', null, 'Write it here once a month and watch it move. Equifax shows it for free in all of Canada, TransUnion in Ontario and Quebec. Looking never lowers it.'),
  h('div', { class: 'line', style: 'margin-top:14px' }, h('button', { type: 'button', class: now ? 'alt' : 'go', onclick: scoreCard }, now ? 'Write a new score' : 'Write my score'), outside(FCAC + 'credit-reports-score/order-credit-report.html', 'Where to see it for free')));
}
// From 300 to 900. Each step is as wide as the points it covers, and the red mark is you.
function scoreScale(n) {
  const X = (x) => (x - 300) / 6, bands = C.BANDS.slice().reverse(), mine = C.scoreBand(n);
  return h('div', { class: 'scale', role: 'img', 'aria-label': `${n} on a scale from 300 to 900` }, bands.map((b, i) => h('i', { class: b === mine ? 'on' : null, style: `left:${X(b.from)}%;width:calc(${X(i + 1 < bands.length ? bands[i + 1].from : 900) - X(b.from)}% - 3px)` })), h('b', { style: `left:${X(n)}%` }), h('small', null, '300'), h('small', null, '900'));
}
function scoreLine(lines) {
  if (lines.length < 3) return null;
  const W = 560, H = 120, last = lines.slice(-12), lo = Math.min(...last.map((x) => x.score)) - 8, hi = Math.max(...last.map((x) => x.score)) + 8, days = C.daysBetween(last[0].date, last.at(-1).date) || 1;
  const X = (d) => 26 + C.daysBetween(last[0].date, d) / days * (W - 52), Y = (n) => 78 - (n - lo) / (hi - lo) * 52;
  return s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', style: 'margin-top:12px', 'aria-label': `From ${last[0].score} to ${last.at(-1).score}` },
    s('path', { d: last.map((x, i) => `${i ? 'L' : 'M'}${X(x.date).toFixed(1)} ${Y(x.score).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--need)', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    last.map((x) => s('circle', { cx: X(x.date), cy: Y(x.score), r: 5, fill: 'var(--pen)' })),
    [last[0], last.at(-1)].map((x) => [s('text', { class: 'hand', x: X(x.date), y: Y(x.score) - 13, 'text-anchor': 'middle' }, x.score), s('text', { x: X(x.date), y: 110, 'text-anchor': x === last[0] ? 'start' : 'end', dx: x === last[0] ? -18 : 18 }, monthName(x.date.slice(0, 7), { month: 'short', year: 'numeric' }))]));
}
const scoreBox = () => h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 3, placeholder: '300 to 900', 'aria-label': 'Credit score' });
function readScore(box) { const n = Number(box.value.trim() || NaN), ok = C.scoreFits(n); box.classList.toggle('bad', !ok); return ok ? n : null; }
function scoreCard() {
  const last = App.state().credit.scores.at(-1), box = scoreBox(), who = choices(Object.entries(BUREAU), last ? last.bureau : 'equifax', null, 'Which bureau');
  openCard('My credit score', form(() => { const n = readScore(box); if (n === null) return; closeCard(); change((L) => C.noteScore(L, n, who.value, App.today), `${n} written down.`); },
    field('The number', box), h('div', null, h('p', { style: 'font-weight:500;margin-bottom:6px' }, 'Where it comes from'), who, h('p', { class: 'sub small', style: 'margin-top:6px' }, 'The two count a little differently, so compare each with itself. An app like Borrowell shows Equifax, Credit Karma shows TransUnion.')), h('button', { class: 'go' }, 'Write it down')));
}

// ---------- the plan ----------
const PLAN = { late: 'Catch up on anything late', auto: 'Let every payment leave by itself', cards: 'Use less than 30% of each card', report: 'Look for mistakes in both reports', quiet: 'Don’t apply for new credit now', history: 'Keep your oldest card' };
const SHOWS = { late: 'today', auto: 'ten minutes, once', cards: 'shows in about a month', report: 'up to 30 days, if something is wrong' }; // lenders report about monthly
function planPart(L, v) {
  const set = (o, said) => change((X) => Object.assign(X.credit, o), said), go_ = (t, f) => h('button', { type: 'button', class: 'go', onclick: f }, t), alt = (t, f) => h('button', { type: 'button', class: 'alt', onclick: f }, t), quiet = (t, f) => h('button', { type: 'button', class: 'quiet', onclick: f }, t);
  const line = (...x) => h('div', { class: 'line' }, x), sub = (...x) => h('p', { class: 'sub' }, x);
  const say = {
    late: { ask: () => [h('p', null, 'Is any payment late right now? The loan, a card, the phone.'), line(go_('Nothing is late', () => set({ late: false })), alt('Something is', () => set({ late: true })))],
      do: () => [h('p', null, 'Pay that first, before any extra on the loan. If you can’t pay it all, call the lender today and ask for a plan. A missed payment can stay in your report for up to 6 years.'), line(go_('It’s caught up', () => set({ late: false }, 'Caught up.')))],
      done: () => [sub('Nothing is late. Paying on time is the most important part of the score.'), quiet('Something is late now', () => set({ late: true }))] },
    auto: { ask: () => [h('p', null, 'Write down the car loan and your cards first. Then this shows which ones you still pay by hand.'), line(go_('Add the car loan', () => debtForm(null, 'loan')), alt('Add a card', () => debtForm(null, 'card')))],
      do: (x) => [h('p', null, 'Late payments do the most damage of all. Set these up in your bank’s app, then tick them off here.', x.left.some((d) => d.limit) && ' For a card, at least the minimum.'), line(x.left.map((d, i) => (i ? alt : go_)(`${d.name}: done`, () => change((X) => C.changeDebt(X, d.id, { auto: true }, App.today), `${d.name} pays itself.`))))],
      done: () => [sub('They all pay themselves. Keep enough in the account on those days.')] },
    cards: { ask: () => [h('p', null, 'How much of a card’s limit you use is the part you can change fastest, because scores are updated at least once a month. ', v.bare.length ? `You wrote down ${v.bare.map(called).join(' and ')} already. Only the limit is missing.` : 'Write down your cards and their limits.'),
      line(v.bare.length ? v.bare.map((d, i) => (i ? alt : go_)(`Add the limit of ${called(d)}`, () => debtForm(d, 'card'))) : [go_('Add a card', () => debtForm(null, 'card')), alt('I have no card', () => set({ noCard: true }))])],
      do: (x) => [h('p', null, 'Bring each one under 30% before its statement closes. That balance is usually the one that gets reported.'), line(x.left.map((d, i) => (i ? alt : go_)(`${d.name}: pay ${cashText(d.pay)}${d.statement ? ' before ' + shortDay(d.statement) : ''}`, () => extraCard(L.debts.find((y) => y.id === d.id), d.pay))))],
      done: () => (v.cards.length ? [sub('Every card is under 30%. Keep it there, also when you pay in full each month.')] : [sub('You have none. One card without a yearly fee, used for a small bill and paid in full, would add a second kind of credit next to the loan. If a bank says no, a secured card, where you leave a deposit, does the same. Apply for one only, and only if a card doesn’t tempt you.'), quiet('I have one now', () => debtForm(null, 'card'))]) },
    report: { do: (x) => [h('p', null, 'Look for a loan that isn’t yours, or a payment marked late that wasn’t. The reports are free, correcting a mistake is free, and looking doesn’t lower the score. Equifax answers in 15 to 20 days when you ask online, TransUnion usually within 30.'), line(x.left.map((b, i) => (i ? alt : go_)(`${BUREAU[b]}: checked`, () => change((X) => C.reportChecked(X, b, App.today), `${BUREAU[b]} checked.`)))), h('p', { class: 'small' }, outside(FCAC + 'credit-reports-score/check-errors.html', 'What to look for, and how to correct it'))],
      done: () => [sub(`Both checked. Look again in ${monthName(C.addMonths(Object.values(L.credit.reports).sort()[0], 12).slice(0, 7))}.`)] },
    quiet: { keep: () => [sub('Every application is a check in your report, and many close together look like trouble. When you shop for a mortgage, ask all lenders within two weeks: that counts as one.')] },
    history: { keep: () => [sub('Also with nothing on it. It shows a longer history and keeps your total limit up. Use it now and then, unless it has a yearly fee.')] },
  };
  const item = (x) => h('li', { id: 'plan-' + x.id, class: x.state === 'done' ? 'done' : x === v.now ? 'next' : null }, h('div', null, h('h3', null, PLAN[x.id], x.state !== 'done' && SHOWS[x.id] && h('span', { class: 'tag' }, SHOWS[x.id])), say[x.id][x.state](x)));
  return partAt('plan', 'The plan', h('ol', { class: 'ladder' }, v.plan.filter((x) => x.state !== 'keep').map(item)), h('h3', { style: 'margin-top:20px' }, 'And then keep this up'), h('ul', { class: 'ladder plain' }, v.plan.filter((x) => x.state === 'keep').map(item)));
}

// ---------- cards ----------
const useText = (x) => `${x.used}% of ${cashText(x.limit)} in use.` + (x.pay > 0 ? ` Pay ${cashText(x.pay)}${x.statement ? ` before ${shortDay(x.statement)}` : ''} to get under 30%.` : x.statement ? ` Statement on ${shortDay(x.statement)}.` : '');
const meter = (used) => h('span', { class: 'meter', role: 'img', 'aria-label': `${used}% in use, the line is at 30%` }, h('i', { class: used >= C.UNDER ? 'want' : null, style: `width:${Math.min(100, used)}%` }), h('b'));
function cardsPart(v) {
  const L = App.state();
  return partAt('cards', 'Your cards', v.cards.length ? [h('ul', { class: 'debts' }, v.cards.map((x) => h('li', null, h('button', { type: 'button', onclick: () => cardCard(L.debts.find((d) => d.id === x.id)) }, h('span', null, h('span', { class: 'pair' }, h('span', { class: 'hand' }, x.name), cash(x.owed)), meter(x.used), h('span', { class: 'sub small' }, useText(x))))))),
    v.cards.length > 1 && h('p', { class: 'sub' }, `Together ${v.used}% of ${cashText(v.limit)}.`)] : h('p', { class: 'sub' }, 'With its limit and the day its statement closes, this tells you what to pay, and when, so that less than 30% shows.'),
  h('div', { class: 'line', style: 'margin-top:12px' }, v.bare.map((d) => h('button', { type: 'button', class: 'alt', onclick: () => debtForm(d, 'card') }, `Add the limit of ${called(d)}`)),
    h('button', { type: 'button', class: v.bare.length ? 'quiet' : 'alt', onclick: () => debtForm(null, 'card') }, v.cards.length + v.bare.length ? 'Add another card' : 'Add a card')));
}
function cardCard(d) {
  const x = C.creditView(App.state(), App.today).cards.find((y) => y.id === d.id), now = moneyBox(x.owed), f = inPlan(d);
  openCard(d.name, [h('div', null, h('p', { class: 'sub' }, f ? 'Still on it' : C.carried(d) && d.rate > 0 ? `On it, from the balance of ${day(x.seen)} with everything since` : `On it, as of ${day(x.seen)}`), h('span', { class: 'figure' }, cash(x.owed)), meter(x.used), h('p', { style: 'margin-top:8px' }, useText(x))),
    x.owed > 0 && C.carried(d) && [statementPart(d), h('div', { class: 'inset' }, extraForm(d))], h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); App.draft = { ...blankDraft(), card: d.id }; go('today', 'write'); } }, 'I bought something with it')), changeOr(d), f && h('div', null, h('p', null, pace(d, f)), h('p', { class: 'sub', style: 'margin-top:6px' }, nextText(d, C.nextLoanPayment(d, App.today)))),
    h('div', { class: 'inset' }, balanceForm(d, now, 'What the bank’s app shows now')), f && h('div', { class: 'inset' }, plusForm(d)), x.owed > 0 && !C.carried(d) && h('div', { class: 'inset' }, extraForm(d, { amount: x.pay })), linesPanel(d),
    !f && x.owed > 0 && !d.full && h('button', { type: 'button', class: 'alt', onclick: () => payForm(d) }, 'I pay a fixed amount every month')], true);
}
// The last statement with its minimum, and the next one with the interest that is on its way.
function statementPart(d) {
  const { wait, last, next } = C.cardDue(d, App.today), about = last.about ? 'about ' : '', late = last.due < App.today;
  return h('div', null, h('ul', { class: 'rows' },
    row([`Minimum of the ${shortDay(last.date)} statement`, h('span', { class: 'sub small', style: 'display:block' }, last.open > 0 ? [late ? h('span', { class: 'mark' }, `It was due about ${shortDay(last.due)}`) : `Due about ${shortDay(last.due)}. The statement has the exact day`, last.paid > 0 && `. ${cashText(last.paid)} of it is paid`] : 'Paid')], h('span', null, about, cash(last.least))),
    row(['Interest since then', h('span', { class: 'sub small', style: 'display:block' }, `At ${d.rate}% a year, added on ${shortDay(next.date)}`)], cash(wait)),
    row([`On the ${shortDay(next.date)} statement`, h('span', { class: 'sub small', style: 'display:block' }, `With ${cashText(next.interest)} of interest, if nothing else happens. Minimum then: about ${cashText(next.least)}`)], h('span', null, 'about ', cash(next.balance)), 'sum')),
    h('p', { class: 'sub small', style: 'margin-top:8px' }, `What you write down with “Paid with ${d.name}” is in this. Fees, and what you didn’t write, aren’t. So copy its balance from the bank’s app now and then, below.`, !d.statement && ' Add the day the statement closes under “Change it”. Until then the end of the month is used.'));
}
// What was paid and what interest came on top, each with the balance after it.
function linesPanel(d) {
  const list = C.cardLines(d, App.today).slice(-24).reverse(), L = App.state(), what = (x) => { const y = L.entries.find((e) => e.id === x.extra) || L.friends.find((f) => f.ref === x.extra); return (y && (y.note || C.catOf(y.cat).name)) || 'Bought'; };
  return list.length > 0 && panel('card-lines', 'Everything on it so far', h('ul', { class: 'rows' }, list.map((x) => h('li', null, h('span', null, h('span', { class: 'hand' }, x.bought !== undefined ? what(x) : x.posted ? 'Interest' : x.more || (x.extra && d.pay) ? 'Something extra' : x.least ? 'Minimum payment' : 'Payment'), h('span', { class: 'tag' }, shortDay(x.date))),
    h('span', { style: 'flex:none;text-align:end' }, x.bought !== undefined ? [x.bought > 0 && '+', cash(x.bought)] : x.posted ? ['+', cash(x.interest)] : cash(-x.paid), h('span', { class: 'sub small', style: 'display:block' }, `= ${cashText(x.left)}`))))));
}
const balanceForm = (d, box, label) => form(() => { const n = box.read(true); if (n === null) return; closeCard(); change((L) => C.cardBalance(L, d.id, n, App.today), `${d.name}: ${cashText(n)}.`); }, field(label, box), h('button', { class: 'alt' }, 'Write it down'));

// ---------- the loan, and what else ----------
function loanHelpPart(L) {
  const d = C.openDebts(L, App.today).filter((x) => x.pay && !x.limit).sort((a, b) => C.owed(b, App.today) - C.owed(a, App.today))[0];
  if (!d) return null;
  const n = C.paidSoFar(d, App.today).payments, name = called(d);
  return partAt('loan-helps', `What ${name} does for your score`, h('ul', { class: 'plain' },
    h('li', null, `Every payment on time counts for you.`, n > 1 && ` ${n} so far since you wrote it down here.`),
    h('li', null, 'Lenders like to see that you can handle a loan and a card, not only one of them.'),
    h('li', null, 'Paying extra saves interest, but it isn’t what moves the score fastest. If a card is over 30%, that comes first.'),
    h('li', null, 'After the last payment the score can dip for a while. That is normal, and no reason to keep a debt.')));
}
const alsoPart = () => partAt('also', 'What else can help', h('div', { class: 'folds' },
  panel('also-limit', 'A higher limit', h('p', null, 'The same spending then uses a smaller part of it. Ask the bank first whether it needs a full credit check, because that one does show. Leave it if a higher limit would tempt you.')),
  panel('also-rent', 'Your rent', h('p', null, 'Rent usually doesn’t count, but it can. Borrowell reports it to Equifax for about $10 a month. A missed month is reported too.')),
  panel('also-repair', 'Companies that promise to fix it', h('p', null, 'Nobody can erase something that is true, for any price. You can correct what is wrong yourself, for free.'), h('p', { class: 'small' }, outside(FCAC + 'debt/debt-help/alert-debt-credit-repair.html', 'The government’s warning about this'))),
  panel('also-home', 'For the home', h('p', null, `A mortgage with less than 20% down needs insurance, and that needs a score of at least ${C.INSURED}. A better score than that gets you better rates.`), h('button', { type: 'button', class: 'quiet', onclick: () => go('goals', 'home') }, 'Go to the home plan'))));
