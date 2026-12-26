// Try a change first: what a raise, another rent or another car does, before you say yes. Nothing is written until then.
'use strict';

const TRY = { raise: 'A raise or a new job', rent: 'Another rent', car: 'Another car' };
const tryCard = (kind) => openCard(TRY[kind], { raise: raiseTry, rent: rentTry, car: carTry }[kind](App.state()), true);
const tryPart = () => partAt('try', 'Try a change first', h('p', { class: 'sub' }, 'What would it do to your month, your loan, the home and the day work becomes optional? Nothing changes until you say so.'),
  h('div', { class: 'line', style: 'margin-top:14px' }, Object.entries(TRY).map(([kind, text]) => h('button', { type: 'button', class: 'alt', onclick: () => tryCard(kind) }, text))));

// ---------- now, and then ----------
const monthNo = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)), aDay = (left) => round(left * 12 / 365);
const timeSpan = (n) => [n >= 12 && count(Math.floor(n / 12), 'year'), n % 12 > 0 && count(n % 12, 'month')].filter(Boolean).join(' and ');
function thenTable({ before: a, after: b }, pays) {
  const month = (d, none) => (d ? monthName(d.slice(0, 7), { month: 'short', year: 'numeric' }) : none), loans = a.end || b.end || a.interest || b.interest;
  const line = (label, f, same = f(a) === f(b)) => h('tr', null, h('th', { scope: 'row' }, label), h('td', null, f(a)), h('td', { class: same ? 'same' : null }, same ? 'the same' : f(b)));
  return h('table', { class: 'lines sides then' }, h('thead', null, h('tr', null, h('td'), h('th', { scope: 'col' }, 'Now'), h('th', { scope: 'col' }, 'Then'))), h('tbody', null,
    pays && line('Each pay', (x) => cashText(round(x.pay))), line('To savings, a month', (x) => cashText(round(x.aside))), line('Bills and loans', (x) => cashText(round(x.bills))), line('Left for each day', (x) => cashText(aDay(x.left))),
    loans && line('Loans gone by', (x) => month(x.end, 'no end')), loans && line('Interest until then', (x) => cashText(round(x.interest))),
    a.home && b.home && line(`A home of ${cashText(a.home.price)}`, (x) => month(x.home.by, 'out of reach')), line('Work is optional at', (x) => (x.free === null ? 'not yet' : `age ${Math.floor(x.free)}`), a.free === b.free || Math.abs(a.free - b.free) < 0.25)));
}
// The same in words, and only what moves.
function thenText({ before: a, after: b }) {
  const out = [], way = (n) => `${timeSpan(Math.abs(n))} ${n < 0 ? 'sooner' : 'later'}`;
  if (b.left < 0) out.push(h('span', { class: 'mark' }, `The month would be ${cashText(round(-b.left))} short.`));
  if (a.end && b.end && monthNo(a.end) !== monthNo(b.end)) out.push(`The loans are gone ${way(monthNo(b.end) - monthNo(a.end))}, and ${b.interest < a.interest ? `${cashText(round(a.interest - b.interest))} of interest stays with you` : `cost ${cashText(round(b.interest - a.interest))} more in interest`}.`);
  if (a.home && b.home) {
    if (a.home.by && b.home.by && a.home.by !== b.home.by) out.push(`The home comes ${way(monthNo(b.home.by) - monthNo(a.home.by))}.`);
    if (!a.home.by !== !b.home.by) out.push(b.home.by ? 'The home comes within reach.' : 'The home is out of reach then.');
  }
  const n = a.free === null || b.free === null ? 0 : Math.round((b.free - a.free) * 12);
  if (Math.abs(n) >= 3) out.push(`Work becomes optional about ${way(n)}.`);
  return h('p', null, out.length ? out.flatMap((x) => [x, ' ']) : 'Your later stays where it is.');
}
const FROM = [['life', 'My days'], ['savings', 'My savings']];
const lessSaved = (pct) => pct !== App.state().settings.savePct && h('p', null, `You would set aside ${pct}% of a pay instead of ${App.state().settings.savePct}%.`);

// ---------- a raise ----------
const OFTEN = { week: 'every week', '2weeks': 'every two weeks', twice: 'twice a month', month: 'once a month' };
const payText = (n) => cashText(round(n));
// What is left of a salary, line by line. The pay follows from it, but the payslip has the last word.
function payTable(list, every) {
  const cols = list.map((g) => ({ g, t: Pay.takeHome(g, every) })), line = (label, f) => h('tr', null, h('th', { scope: 'row' }, label), cols.map((c) => h('td', null, f(c.t)))), [a, b] = cols.map((c) => c.t);
  const year = (g) => round(C.sum(Pay.payYear(g, every), (x) => x.net));
  return [h('table', { class: 'lines sides' }, h('thead', null, h('tr', null, h('td'), cols.map((c) => h('th', { scope: 'col' }, cashText(c.g))))), h('tbody', null, line('Before tax', (t) => cashText(t.gross)), line('Income tax', (t) => cashText(-t.tax)), line('CPP', (t) => cashText(-t.cpp)), line('EI', (t) => cashText(-t.ei)), line('In your account', (t) => cashText(t.net)))),
    b && b.gross > a.gross && h('p', null, 'Of every extra dollar, ', h('b', null, `${round((b.net - a.net) / (b.gross - a.gross) * 100)} cents`), ' reach you.'),
    h('p', { class: 'sub small' }, `In a whole year ${cols.map((c) => `${cashText(year(c.g))} of the ${cashText(c.g)}`).join(', and ')} is yours. Worked out for Ontario in ${Pay.YEAR} with the formulas the CRA gives to employers. What your work takes off for a pension or benefits is not in it.`)];
}
const callOff = () => h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => C.dropRaise(L, App.today), 'Called off. Your pay stays as it is.'); } }, 'Call it off');
function raiseTry(L) {
  const S = L.settings, { next, was, ...pay } = S.pay, ours = S.province === 'ON', name = (d) => when(d, { weekday: 'short', month: 'short', day: 'numeric', year: d.slice(0, 4) === App.today.slice(0, 4) ? undefined : 'numeric' });
  const days = C.comingPaydays(pay, C.periodOf(App.today).start, { week: 30, '2weeks': 16, twice: 14, month: 8 }[pay.every]), soon = days.find((d) => d > App.today), loans = C.openDebts(L, App.today).filter((d) => d.pay);
  if (next && !days.includes(next.from)) days.push(next.from);
  const first = h('select', { onchange: () => show() }, days.map((d) => h('option', { value: d, selected: d === (next ? next.from : soon) }, `${name(d)}${d <= App.today ? ', paid already' : ''}`)));
  const now = moneyBox(L.home.gross, { oninput: () => guess() }), then = moneyBox(next && next.gross, { oninput: () => guess() }), net = moneyBox(next && next.amount, { oninput: () => show() });
  const said = h('div', { class: 'stack' }), how = h('div', { class: 'folds' }), out = h('div', { class: 'stack', 'aria-live': 'polite' }), save = h('button', { class: 'go' }), split = h('div', { class: 'stack' });
  let share = 0, rest = next && next.plus ? next.plus.id : '';
  const typed = (box) => C.parseAmount(box.input.value), change_ = () => ({ type: 'raise', amount: typed(net), from: first.value, share, gross: typed(then), to: rest || null });
  put(split, h('div', { class: 'field' }, h('span', null, 'How much of it goes into your life?'), choices([[0, 'None of it'], [10, 'A tenth'], [25, 'A quarter'], [50, 'Half']], share, (x) => { share = x; show(); }, 'How much of it goes into your life')),
    loans.length > 0 && h('div', { class: 'field' }, h('span', null, 'And the rest?'), choices([['', 'To savings'], ...loans.map((d) => [d.id, `To ${called(d)}`])], rest, (x) => { rest = x; show(); }, 'Where the rest goes')));
  const guess = () => { const t = ours && Pay.takeHome(typed(then), pay.every); if (t) net.input.value = C.money(t.net).digits; show(); };
  // A pay is higher once CPP and EI are paid up for the year, so in January it goes down. Without that, a raise looks smaller than it is.
  // And one that doesn't fit the salary can mean that one of them isn't right.
  const notes = (n) => {
    const [a, b] = [now, then].map((box) => (ours && typed(box) ? Pay.takeHome(typed(box), pay.every) : null)), more = C.r2(n - S.pay.amount), late = a && a.later && S.pay.amount > a.net + 5 && S.pay.amount <= a.later.most + 5;
    return [h('p', null, more > 0 ? ['That is ', h('span', { class: 'mark' }, payText(more), ' more'), ` than the ${payText(S.pay.amount)} you get now, ${OFTEN[pay.every]}.`] : more < 0 ? `That is ${payText(-more)} less than the ${payText(S.pay.amount)} you get now.` : 'That is what you get now.'),
      late && b && n > a.net && h('p', null, `Your pay is higher at the end of a year, when CPP and EI are paid up. In January they start again: on ${cashText(typed(now))} it would go down to about ${payText(a.net)}. So the raise really brings `, h('b', null, `${payText(n - a.net)} a pay`), '.'),
      a && a.net > S.pay.amount * 1.05 && h('p', null, `On ${cashText(typed(now))} a pay comes to about ${payText(a.net)}, and yours is ${payText(S.pay.amount)}. Is that salary the new one already? Then write the old one there. Or your work takes off a pension or benefits, and that makes the new pay smaller too.`),
      a && S.pay.amount > Math.max(a.net, a.later ? a.later.most : 0) * 1.03 && h('p', null, `On ${cashText(typed(now))} a pay comes to about ${payText(a.net)}, and yours is ${payText(S.pay.amount)}. Is that salary still right?`),
      b && b.later && Math.abs(n - b.net) < 1 && h('p', { class: 'sub' }, `From about ${monthName(`${Pay.YEAR}-${String(b.later.month).padStart(2, '0')}`, { month: 'long' })} it is more, up to ${payText(b.later.most)}, because CPP and EI are paid up then.`)];
  };
  const show = () => {
    const n = typed(net), list = [now, then].map(typed).filter((g, i, all) => g && all.indexOf(g) === i).sort((x, y) => x - y), same = !n || (n === S.pay.amount && !next), open = how.querySelector('details')?.open;
    put(how, ours && list.length > 0 && panel('pay-how', 'How that is worked out', payTable(list, pay.every)));
    if (open) how.querySelector('details').open = true;
    put(said, n ? notes(n) : null); split.hidden = !(n > S.pay.amount); save.hidden = same;
    if (same) { put(out); return; }
    const x = C.tryOut(typed(now) ? { ...L, home: { ...L.home, gross: typed(now) } } : L, change_(), App.today);
    put(out, h('h3', null, 'What it does'), thenTable(x, true), thenText(x));
    save.textContent = first.value > App.today ? `Start it on ${shortDay(first.value)}` : 'My pay is this now';
  };
  show();
  return [next && h('p', null, `From ${fullDay(next.from)} your pay is `, cash(next.amount), '. ', callOff()), form(() => {
    const a = net.read();
    if (a === null || save.hidden) return;
    const x = change_(), g = typed(now);
    closeCard();
    change((X) => { if (g) X.home.gross = g; C.useRaise(X, x, App.today); }, x.from > App.today ? `From ${shortDay(x.from)} your pay is ${cashText(a)}. Until then nothing changes.` : `Your pay is ${cashText(a)} now.`);
  }, h('div', { class: 'grid2' }, field('Your salary now, a year', now, 'Before tax.'), field('The new one', then, 'Before tax.')),
  h('div', { class: 'grid2' }, field('What lands each payday', net, ours ? 'Filled in from the salary. Your payslip knows better, so change it when you have one.' : 'After tax. The CRA’s payroll calculator can tell you, or the first payslip.'), field('First payday with it', first)), said, how, split, out, save),
  h('p', { class: 'sub small' }, 'Paid on other days too? ', h('button', { type: 'button', class: 'quiet', style: 'padding-block:0;min-height:0', onclick: () => openSettings() }, 'Change those in Settings'), ' once the first pay is in.')];
}

// ---------- the rent ----------
function rentTry(L) {
  const b = C.rentBill(L), was = b ? b.amount : 0, key = App.today.slice(0, 7), n = moneyBox(b && b.next ? b.next.amount : 0, { placeholder: was ? C.money(was).digits : '', oninput: () => show() }), out = h('div', { class: 'stack', 'aria-live': 'polite' }), save = h('button', { class: 'go' });
  const keys = Array.from({ length: 13 }, (_, i) => C.shiftPeriod(key, i).key), from = h('select', { onchange: () => show() }, keys.map((k, i) => h('option', { value: k, selected: b && b.next ? k === b.next.from : i === 1 }, monthName(k))));
  let way = 'life';
  const show = () => {
    const a = C.parseAmount(n.input.value), more = a && C.r2(a - was);
    save.hidden = !more;
    if (!more) { put(out); return; }
    const x = C.tryOut(L, { type: 'rent', amount: a, out: way }, App.today), rule = was && more > 0 && C.rentRule(L, was, a, from.value);
    put(out, was > 0 && h('p', null, 'That is ', h('span', { class: 'mark' }, cash(Math.abs(more)), more > 0 ? ' more' : ' less'), ' a month, or ', cash(Math.abs(more) * 12), ' a year.'), rule && h('p', null, 'Staying in the same home? ', rentText(rule, from.value)),
      way === 'savings' && lessSaved(x.pct), h('h3', null, 'What it does'), thenTable(x), thenText(x));
    save.textContent = from.value > key ? `Use it from ${inMonth(from.value)}` : 'My rent is this now';
  };
  show();
  return form(() => {
    const a = n.read();
    if (a === null || save.hidden) return;
    const x = { amount: a, from: from.value, out: way };
    closeCard();
    change((X) => { C.useRent(X, x, App.today); C.riseSeen(X, C.rentBill(X).id, App.today); }, x.from > key ? `Rent: ${cashText(a)} from ${inMonth(x.from)}.` : `Rent: ${cashText(a)}.`);
  }, h('div', { class: 'grid2' }, field('The new rent, a month', n, was ? `It is ${cashText(was)} now.` : 'Your part, if you share it.'), field('From', from)), h('div', { class: 'field' }, h('span', null, 'Where does the difference come from?'), choices(FROM, way, (v) => { way = v; show(); }, 'Where the difference comes from')), out, save);
}

// ---------- another car ----------
function carTry(L) {
  const old = L.debts.filter((d) => C.isCar(d) && C.owed(d, App.today) > 0), mine = L.things.find((x) => x.car), have = Math.max(0, C.savings(L)), look = { oninput: () => show() };
  const tag = moneyBox(0, look), trade = h('input', { type: 'checkbox', checked: old.length > 0 || !!mine, onchange: () => show() }), worth = moneyBox(mine ? round(C.thingNow(mine, App.today)) : 0, { placeholder: '0', ...look }), down = moneyBox(0, { placeholder: '0', ...look });
  const rate = h('input', { type: 'text', inputmode: 'decimal', maxlength: 5, value: 7, ...look }), years = h('select', { onchange: () => show() }, [3, 4, 5, 6, 7, 8].map((y) => h('option', { value: y, selected: y === 5 }, `${y} years`))), cover = moneyBox(C.carCover(L), { placeholder: '0', ...look });
  const out = h('div', { class: 'stack', 'aria-live': 'polite' }), worthField = field('What the dealer gives for it', worth);
  let way = 'life';
  const show = () => {
    const [a, w, d, i] = [tag, worth, down, cover].map((box) => C.parseAmount(box.input.value) || 0), r = Number(rate.value.replace(',', '.').replace('%', '')), ok = r >= 0 && r < 60 && rate.value.trim() !== '';
    worthField.hidden = !trade.checked; rate.classList.toggle('bad', !ok); down.input.classList.toggle('bad', d > have);
    if (!a || !ok || d > have) { put(out, d > have && h('p', { class: 'oops' }, `There is ${cashText(have)} in your savings.`)); return; }
    const x = C.tryOut(L, { type: 'car', tag: a, trade: trade.checked, worth: trade.checked ? w : 0, down: d, rate: r, years: Number(years.value), insurance: i, out: way }, App.today), goes = trade.checked && x.owed > 0;
    put(out, h('p', null, x.price > 0 && [`With ${L.settings.province === 'ON' ? 'HST' : 'sales tax'}${trade.checked && w > 0 ? ', and the old car taken off,' : ''} it comes to `, cash(x.price), '. '], goes && ['The ', cash(x.owed), ' you still owe on the old one goes on top. '], x.loan > 0 ? ['So the new loan is ', h('b', null, cash(x.loan)), '.'] : 'It takes no loan.'),
      x.loan > 0 && h('p', null, 'It costs ', h('span', { class: 'mark' }, cash(x.pay), ' a month'), ` until ${monthName(x.end.slice(0, 7))}, and `, cash(round(x.interest)), ' of that is interest.'),
      x.back > 0 && h('p', null, cash(x.back), ' is left over for your savings.'),
      x.under > 0 && h('p', null, h('span', { class: 'mark' }, `You owe ${cashText(round(x.under))} more than the old car brings in.`), ' That part moves into the new loan, and you pay interest on it again. Every payment you make first makes it smaller.'),
      way === 'savings' && lessSaved(x.pct), h('h3', null, 'What it does'), thenTable(x), thenText(x),
      h('p', { class: 'sub small' }, 'Nothing is written down here. When you buy it, add the new loan under Debt. Ask for the insurance quote before you sign: another car can cost a lot more to insure.'));
  };
  show();
  return form(() => show(), h('div', { class: 'grid2' }, field('Its price, before tax', tag), field('Money down, from savings', down)), tickLine(trade, 'I trade in the car I have'), worthField,
    h('div', { class: 'grid2' }, field('Interest, %', rate, 'Ask your bank too, not only the dealer.'), field('Paid off in', years), field('Insurance, a month', cover, C.carCover(L) > 0 && `It is ${cashText(C.carCover(L))} now.`)),
    h('div', { class: 'field' }, h('span', null, 'Where does the difference come from?'), choices(FROM, way, (v) => { way = v; show(); }, 'Where the difference comes from')), out);
}
