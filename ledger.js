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
  const first = C.firstMonth(L), before = key < L.started.slice(0, 7);
  const turn = (n) => () => { App.ledgerKey = C.shiftPeriod(key, n).key; draw(); };
  return [
    h('div', { class: 'lead line', style: 'justify-content:space-between' }, h('h1', null, monthName(key)),
      h('div', { class: 'line' }, key > first && h('button', { type: 'button', class: 'alt', onclick: turn(-1) }, 'Earlier'), key < now && h('button', { type: 'button', class: 'alt', onclick: turn(1) }, 'Later'))),
    !L.months[key] ? [h('section', { class: 'part' }, h('p', null, v.entries.length ? `${before ? 'This was before your ledger began' : 'The ledger stayed closed this month'}, so there is no plan to compare with. These are the lines you wrote for it.` : 'Nothing was written this month.')), v.entries.length > 0 && [wherePart(L, v), linesByDay(L, v)]] : h('div', { class: 'two' },
      h('div', null, answersPart(L, v), key === now && bankPart(L), key < now && backPart(L, key), wherePart(L, v), key === now && backPart(L, key), linesByDay(L, v)),
      h('div', null, stepPart(L, v), key === now && billsPart(L), key === now && yearlyPart(L)))];
}

function answersPart(L, v) {
  const k = v.kaizen;
  const swatch = (c) => h('i', { class: 'key', style: `background:var(--${c})` });
  return part('The four answers', rows(
    row('How much is coming in?', cash(v.income + v.kept)),
    row('How much do I want to save?', h('span', null, cash(v.setAside), v.moved ? h('span', { class: 'tag' }, `${cashText(v.moved)} moved`) : null)),
    row('How much am I going to spend?', cash(v.limit + v.kept)),
    row([swatch('bill'), 'Bills'], cash(v.bills)), v.partial && row(`Of the rest, the share for ${count(C.daysBetween(v.from, v.end) + 1, 'day')}`, cash(v.pot)), row([swatch('need'), 'Needs'], cash(v.needs)), row([swatch('want'), 'Wants'], cash(v.wants)),
    row(v.left < 0 ? 'Past the line' : v.live ? 'Left' : 'Left over', v.left < 0 ? h('span', { class: 'mark' }, cash(-v.left)) : cash(v.left), 'sum'),
    row('How can I make this better?', h('span', { class: 'hand', style: 'text-align:end' }, k ? kaizenText(k) : 'Nothing chosen yet'))),
    v.partial && h('p', { class: 'sub small' }, `Your first page began on ${shortDay(v.from)}, so it only gets the money for the days from then on.`),
    v.live && h('button', { type: 'button', class: 'quiet', onclick: openMonth }, 'Answer them again'));
}

function wherePart(L, v) {
  const leaks = C.leaks(L, v.key), top = v.where[0] ? v.where[0].total : 0, before = C.sum(v.early.filter((e) => !e.src), (e) => e.amount);
  if (!v.where.length) return partAt('where', 'Where it went', h('p', { class: 'sub' }, 'Every line you write is added up here by kind.'));
  return partAt('where', 'Where it went',
    h('ul', { class: 'rows' }, v.where.map((c) => h('li', { style: 'display:block' }, h('div', { style: 'display:flex;justify-content:space-between;gap:12px' }, h('span', null, c.name, h('span', { class: 'tag' }, count(c.count, 'time')), c.id === 'car' && v.live && h('button', { type: 'button', class: 'quiet small', style: 'margin-inline-start:8px;min-height:0;padding:0', onclick: () => go('ledger', 'car') }, 'see each kind')), cash(c.total)),
      h('div', { class: 'bar', style: 'margin-top:6px;height:10px' }, h('i', { class: c.kind === 'want' ? 'want' : '', style: `width:${Math.max(1, c.total / top * 100)}%` }))))),
    before > 0 && h('p', { class: 'sub small', style: 'margin-top:12px' }, `${cashText(before)} of it was before ${shortDay(v.from)}, when your first page began, so it doesn’t come off what’s left.`),
    leaks.total > 0 && h('p', { style: 'margin-top:16px' }, 'Going out quietly this month: ', h('span', { class: 'mark' }, cash(leaks.total)), ` on ${leaks.items.slice(0, 3).map((i) => i.name.toLowerCase()).join(', ')}. In a year that is `, cash(leaks.total * 12), '.'));
}

// A bill on the day it went out. It writes itself, like a loan payment.
const billRow = (x) => { const b = App.state().bills.find((y) => y.id === x.id) || App.state().ended.find((y) => y.id === x.id); return h('li', null, h('button', { type: 'button', class: 'row', onclick: () => { if (App.state().bills.includes(b)) billCard(b); else if (b) endedCard(b); } }, h('span', null, h('span', { class: 'hand' }, x.name), h('span', { class: 'tag' }, x.state === 'out' ? 'bill, off your bank balance' : x.state === 'in' ? 'bill, before the balance you typed' : 'bill')), cash(x.amount))); };
function linesByDay(L, v) {
  const bills = C.billLines(L, v.key, App.today).filter((x) => x.state !== 'coming' && x.date >= (v.from || v.start)), loans = C.loanLines(L, v.start, v.end < App.today ? v.end : App.today); // these write themselves
  const days = [...new Set([...v.early, ...v.entries, ...loans, ...bills].map((e) => e.date))].sort().reverse();
  if (!days.length) return null;
  return part('Every line', days.map((d, i) => {
    const list = [...v.early, ...v.entries].filter((e) => e.date === d), auto = loans.filter((x) => x.date === d), due = bills.filter((x) => x.date === d), total = C.sum(list, (e) => e.amount) + C.sum(auto, (x) => x.paid) + C.sum(due, (x) => x.amount);
    const fold = panel('day-' + d, [cap(day(d)), h('span', { class: 'tag' }, cashText(C.r2(total)))], h('ul', { class: 'rows' }, list.map(entryRow), due.map(billRow), auto.map(loanRow)));
    fold.open = i < 3;
    return fold;
  }));
}

// ---------- a finished month next to your usual ones ----------
// On a finished page it is about that month, and on the running one about the last.
function backPart(L, key) {
  const live = key === App.today.slice(0, 7), at = live ? C.shiftPeriod(key, -1).key : key, r = C.lookBack(L, at), from = live && !r && C.lookFrom(L, App.today);
  if (!r) return from ? partAt('back', 'What rose and what fell', h('p', { class: 'sub' }, `From ${fullDay(from)} on you see here what you spent more on than usual, and what less. It needs three full months of entries for that.`)) : null;
  const names = r.usual.map((k) => inMonth(k)), { now, diff } = r.total, line = (x) => h('li', null, h('span', null, x.name, h('span', { class: 'sub small', style: 'display:block' }, `${cashText(round(x.now))}, usually ${cashText(round(x.usual))}${x.big ? `. Most of the difference is ${x.big.note}, ${cashText(x.big.amount)}` : ''}`)), plusMinus(x.diff));
  return partAt('back', `${inMonth(at)} next to your usual months`, h('p', null, 'Without the bills you spent ', cash(round(now)), Math.abs(diff) < 10 ? ', about as much as usual.' : [', ', diff > 0 ? [h('span', { class: 'mark' }, cash(round(diff))), ' more'] : [cash(round(-diff)), ' less'], ' than usual.']),
    r.up.length > 0 && [h('h3', { style: 'margin-top:16px' }, 'More than usual'), h('ul', { class: 'rows' }, r.up.map(line))], r.down.length > 0 && [h('h3', { style: 'margin-top:16px' }, 'Less than usual'), h('ul', { class: 'rows' }, r.down.map(line))],
    !r.up.length && !r.down.length && h('p', null, 'No kind of spending stands out.'),
    r.bills.length > 0 && [h('h3', { style: 'margin-top:16px' }, 'Bills that changed'), h('ul', { class: 'rows' }, r.bills.map((b) => h('li', null, h('span', null, b.name, h('span', { class: 'sub small', style: 'display:block' }, !b.was ? `new, ${cashText(b.now)} a month` : !b.now ? `gone, it was ${cashText(b.was)}` : `${cashText(b.was)} before, ${cashText(b.now)} now`)), plusMinus(C.r2(b.now - b.was)))))],
    h('p', { class: 'sub small', style: 'margin-top:14px' }, `Your usual is the average of ${names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(' and ')}.`));
}
// The same in one line, for the page where a new month is planned.
function backText(L, key) {
  const r = C.lookBack(L, key), say = (x) => `${x.name} ${cashText(Math.abs(round(x.diff)))} ${x.diff > 0 ? 'more' : 'less'}`, list = r ? [...r.up.slice(0, 2), ...r.down.slice(0, 1)] : [];
  return list.length > 0 && h('p', { class: 'sub' }, `Next to your usual months: ${list.map(say).join(', ')}.`);
}

// ---------- kaizen: one step a month, and the staircase it builds ----------
function stepPart(L, v) {
  const st = C.kaizenStatus(L, v.key, App.today), k = v.kaizen;
  const text = !k ? null : st.state === 'kept' ? 'Kept.' : st.state === 'missed' ? 'It slipped this time. Pick something smaller next month.' : k.type === 'fewer' ? `${st.used} of ${st.allow} used so far.` : k.type === 'cancel' ? 'Cancel it with the company, then tap it in your bills below and say so.' : k.type === 'more' ? 'Counts once every payday this month is stamped.' : k.type === 'loan' ? 'Counts once the bigger payment has gone out. Ask your lender to take it too.' : 'Tick it off when the month is done.';
  const months = Object.keys(L.months).sort().slice(-6).map((key) => ({ key, moved: C.monthView(L, key, '').moved }));
  const top = Math.max(1, ...months.map((m) => m.moved));
  return partAt('kaizen', 'One small step', k ? [h('p', null, h('span', { class: 'hand' }, kaizenText(k))), h('p', { class: 'sub' }, text)] : h('p', { class: 'sub' }, 'No step chosen for this month.'),
    v.live && h('div', { class: 'line', style: 'margin-top:12px' }, k && k.type === 'own' && st.state === 'going' && h('button', { type: 'button', class: 'go', onclick: () => { App.freshHabit = 'kaizen'; change((X) => { X.months[v.key].kaizen.done = true; }, 'Kept.'); } }, 'I did it'), h('button', { type: 'button', class: 'alt', onclick: kaizenCard }, k ? 'Choose another' : 'Choose a step')),
    months.some((m) => m.moved) && [h('h3', { style: 'margin-top:22px' }, 'Set aside, month by month'), h('div', { class: 'steps' }, months.map((m) => h('div', null, cashText(round(m.moved)), h('i', { style: `height:${round(m.moved / top * 84)}px` }), monthName(m.key, { month: 'short' }))))]);
}

// ---------- bills ----------
const seeSince = () => { App.tab = 'month'; App.ledgerKey = null; draw(); const el = document.getElementById('since'); if (el) el.open = true; (el || document.getElementById('bank')).scrollIntoView({ block: 'center' }); };
const inMonth = (key) => monthName(key, { month: 'long' }), CHANGE = () => h('span', { class: 'link' }, 'change');
function billsPart(L) {
  const now = App.today.slice(0, 7), loans = L.months[now].bills.filter((b) => b.kind === 'loan'), ending = L.ended.filter((b) => b.last >= now), over = L.ended.filter((b) => b.last < now).reverse();
  const rises = C.billRises(L, App.today), soon = C.renewals(L, App.today), flag = (b) => { const x = rises.find((y) => y.id === b.id && !y.coming), r = soon.find((y) => y.id === b.id); return [x && h('span', { class: 'mark small', style: 'margin-inline-start:8px;white-space:nowrap' }, `up ${cashText(x.more)}`), r && h('span', { class: 'tag' }, r.state === 'past' ? `renewed in ${inMonth(r.when)}` : `renews in ${inMonth(r.when)}`)]; };
  const about = (b) => (b.kind === 'sub' && b.used === false ? h('span', { class: 'mark small', style: 'margin-inline-start:8px' }, 'not used') : b.kind === 'sub' ? h('span', { class: 'tag' }, 'subscription') : null);
  const states = C.billLines(L, now, App.today), gone = states.filter((x) => x.state !== 'coming'), where = (b) => { const x = states.find((y) => y.id === b.id); return x && h('span', { class: 'sub small', style: 'display:block' }, x.state === 'coming' ? `Goes out on ${shortDay(x.date)}` : x.state === 'out' ? `Went out on ${shortDay(x.date)}, ${cashText(x.left)} left in the bank` : x.state === 'in' ? `Went out on ${shortDay(x.date)}, already in the balance you typed` : `Went out on ${shortDay(x.date)}`, !x.day && '. It has no day yet, so the 1st counts'); };
  const line = (b, right, f, ...more) => h('li', null, h('button', { type: 'button', class: 'row', onclick: f }, h('span', null, h('span', { class: 'hand' }, b.name), more), right));
  const mine = L.bills.map((b) => (b.amount ? line(b, cash(b.amount), () => billCard(b), about(b), flag(b), b.next && h('span', { class: 'tag' }, `${cashText(b.next.amount)} from ${inMonth(b.next.from)}`), CHANGE(), where(b)) : line(b, h('span', { class: 'sub' }, `from ${inMonth(b.next.from)}`), () => billCard(b), h('span', { class: 'tag' }, cashText(b.next.amount)), CHANGE())));
  const last = ending.map((b) => line(b, cash(b.amount), () => endedCard(b), h('span', { class: 'tag' }, b.last === now ? 'for the last time' : `until ${inMonth(b.last)}`), CHANGE()));
  const paid = loans.map((b) => line(b, cash(b.amount), () => go('ledger', 'debts'), h('span', { class: 'tag' }, 'this month')));
  const all = [...mine, ...last, ...paid], total = C.sum([...L.bills, ...ending, ...loans], (b) => b.amount), subs = C.sum(over.filter((b) => b.kind === 'sub'), (b) => b.amount);
  return partAt('bills', 'Bills every month', all.length ? [h('p', { class: 'sub small' }, 'Tap one to change it, or when it’s cancelled.'), h('ul', { class: 'rows' }, all, row(loans.length || ending.length || L.bills.some((b) => b.next) ? 'This month' : 'A month', cash(total), 'sum'))] : h('p', { class: 'sub' }, 'No bills yet.'),
    gone.length > 0 && h('p', { class: 'sub small', style: 'margin-top:10px' }, L.bank.length ? [`${cashText(C.sum(gone, (x) => x.amount))} went out so far this month. `, h('button', { type: 'button', class: 'quiet', onclick: seeSince }, 'See it in the bank account')] : ['Type your bank balance once, and each bill comes off it on its day. ', h('button', { type: 'button', class: 'quiet', onclick: () => bankCard() }, 'Add my balance')]),
    carAskPart(L, true), h('div', { class: 'line', style: 'margin-top:12px' }, h('button', { type: 'button', class: 'alt', onclick: () => billCard(null) }, 'Add a bill'), L.bills.some((b) => b.amount > 0 && C.comparable(b)) && h('button', { type: 'button', class: 'quiet', onclick: renewMonths }, 'When do they renew?')),
    over.length > 0 && h('div', { style: 'margin-top:16px' }, panel('ended', ['Cancelled or ended', h('span', { class: 'tag' }, over.length)], h('ul', { class: 'rows' }, over.map((b) => line(b, cash(b.amount), () => endedCard(b), h('span', { class: 'tag' }, `after ${monthName(b.last, { month: 'short', year: 'numeric' })}`)))),
      subs > 0 && h('p', { class: 'sub small' }, 'Without the subscriptions you cancelled, ', h('span', { class: 'mark' }, cash(subs * 12)), ' a year stays with you.'))));
}
// `typed` fills in a new one: what was written elsewhere, for the car or not, and the `line` it was written as.
function billCard(b, typed = {}) {
  const now = App.today.slice(0, 7), next = C.shiftPeriod(now, 1).key, later = b && b.next, fresh = !b || !b.amount;
  const was = b ? C.isCar(b) : !!typed.car, car = h('input', { type: 'checkbox', checked: was, onchange: () => { car.told = true; } }), about = (text) => typed.car || (b && C.covers(b) ? 'insurance' : C.carKind(text) || (/insur/i.test(text) ? 'insurance' : 'other')), byName = () => C.isCar({ name: name.value, car: b ? b.car : undefined });
  const name = h('input', { type: 'text', maxlength: 40, value: b ? b.name : typed.name || '', oninput: () => { if (!car.told) car.checked = was || byName(); fit(); } }), n = moneyBox(b ? b.amount || later.amount : typed.amount || 0, { oninput: () => show() });
  const tick = tickLine(car, 'It’s for the car, so it shows there too'), fit = () => { const L = App.state(), text = name.value.trim(); tick.hidden = !was && !(text && !(b && b.kind === 'sub') && C.hasCar(L) && (/insur/i.test(text) || [null, 'car'].includes(C.guessCat(text, L)))); }; // not for rent or a phone
  fit();
  let kind = b && b.kind === 'sub' ? (b.used === false ? 'idle' : 'sub') : 'bill';
  const from = choices([[now, 'This month'], [next, `From ${inMonth(next)}`]], b && !b.amount ? later.from : now, null, 'Since when'), since = h('div', { class: 'field' }, h('span', null, fresh ? 'When it is paid first' : 'The new amount starts'), from);
  const same = () => !fresh && C.parseAmount(n.input.value) === b.amount, show = () => { since.hidden = same(); };
  const kinds = choices([['bill', 'A bill'], ['sub', 'A subscription I use'], ['idle', 'A subscription I don’t use']], kind, (x) => { kind = x; end.textContent = kind === 'bill' ? 'It has ended' : 'I cancelled it'; }, 'Kind of bill');
  const rise = b && C.billRises(App.state(), App.today).find((x) => x.id === b.id), renews = b && (C.comparable(b) || b.renews) && monthPick(b.renews);
  const end = h('button', { type: 'button', class: 'alt', onclick: () => endCard(b) }, kind === 'bill' ? 'It has ended' : 'I cancelled it'), out = dayPick(b ? b.day : typed.day);
  show();
  openCard(b ? b.name : 'Add a bill', [rise && h('p', null, riseFact(rise), ' ', h('button', { type: 'button', class: 'quiet', style: 'padding-block:0;min-height:0', onclick: () => riseCard(rise) }, 'What can I do?')), later && !fresh && h('p', null, `From ${inMonth(later.from)} it is `, cash(later.amount), '. ', h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => C.changeBill(L, b.id, { amount: b.amount, from: now }, App.today), `${b.name} stays at ${cashText(b.amount)}.`); } }, 'Leave it as it is')), form(() => {
    const a = n.read(), start = from.value;
    if (a === null) return;
    closeCard();
    const text = { name: name.value.trim() || 'Bill', kind: kind === 'bill' ? 'bill' : 'sub', used: kind !== 'idle', day: Number(out.value) || null, ...(typed.car || car.checked !== byName() ? { car: car.checked ? about(name.value) : false } : {}) };
    change((L) => { if (typed.line) C.lineToBill(L, typed.line.id, { ...text, amount: a, from: start }, App.today); else C.changeBill(L, b && b.id, same() ? text : { ...text, amount: a, from: start }, App.today); if (renews && renews.read() !== b.renews) C.setRenew(L, b.id, renews.read()); }, start > now && !same() ? `${text.name}: ${cashText(a)} from ${inMonth(start)}.` : b ? 'Bill changed.' : typed.car ? `${text.name}, ${cashText(a)} a month, is in your bills now.` : 'Bill added.');
  }, field('Name', name), field('Amount a month', n, kind === 'bill' && !was && (!b || C.priceKind(b) === 'power') && 'Hydro and heating climb in winter. Put in what you expect this month.'), since, kinds, h('div', { class: 'grid2' }, field('The day it goes out', out, 'So the balance in the bank knows when.'), renews && field('The month it renews', renews, 'For a nudge to compare prices before that.')), tick,
    typed.line && typed.line.date.slice(0, 7) === now && h('p', { class: 'sub small' }, `The ${cashText(typed.line.amount)} from ${shortDay(typed.line.date)} becomes this month’s payment, so it counts once.`),
    h('div', { class: 'line' }, h('button', { class: 'go' }, 'Save'), b && end, b && h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => { L.bills = L.bills.filter((x) => x.id !== b.id); }, `${b.name} removed.`); } }, 'Remove it')))]);
}
// Cancelling is done with the company. Here it only has to be known which month pays for it last.
function endCard(b) {
  const now = App.today.slice(0, 7), [before, next] = [-1, 1].map((k) => C.shiftPeriod(now, k).key), sub = b.kind === 'sub', year = `${cashText(C.r2(b.amount * 12))} a year`;
  const until = (last, said) => () => { closeCard(); change((L) => C.endBill(L, b.id, last, App.today), said); };
  openCard(`${b.name} ${sub ? 'is cancelled' : 'has ended'}`, [h('p', { class: 'sub' }, 'Which payment was the last one?'), h('ul', { class: 'rows' },
    cardRow(`This month’s`, `${inMonth(now)} still counts ${cashText(b.amount)}. From ${inMonth(next)} on it’s gone.`, until(now, `${b.name} ends with ${inMonth(now)}. That frees ${year}.`)),
    cardRow('One more next month', `For a notice period. It’s gone after ${inMonth(next)}.`, until(next, `${b.name} ends with ${inMonth(next)}. That frees ${year}.`)),
    cardRow('Last month’s, or earlier', `Nothing goes out this month, so ${cashText(b.amount)} comes free now.`, until(before, `${b.name} is off the list. That frees ${year}.`)))], true);
}
function endedCard(b) {
  openCard(b.name, [h('p', null, `${b.last >= App.today.slice(0, 7) ? 'Its last payment is in' : 'It ended with'} ${monthName(b.last)}. It was `, cash(b.amount), ' a month, or ', cash(b.amount * 12), ' a year.'),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); change((L) => C.bringBack(L, b.id, App.today), `${b.name} is back in your bills.`); } }, 'I have it again'),
      h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => { L.ended = L.ended.filter((x) => x.id !== b.id); }, `${b.name} removed.`); } }, 'Remove it'))], true);
}

// ---------- once-a-year costs, each with its own jar ----------
const YEARLY = [['Winter tires', 11], ['Gifts and holidays', 12], ['Flight home', 12], ['Car insurance', 6], ['Winter clothes', 10], ['Summer trip', 7], ['Dentist and glasses', 9], ['Tax filing', 4], ['Memberships', 1], ['Moving', 7]];
function yearlyPart(L) {
  const key = App.today.slice(0, 7);
  return partAt('yearly', 'Costs that come once a year', h('p', { class: 'sub' }, 'Each one gets a jar, filled a little every month, so December and tire season are already paid for.'),
    L.yearly.length ? h('ul', { class: 'rows', style: 'margin-top:8px' }, L.yearly.map((y) => { const have = C.jar(L, y, key); return h('li', { style: 'display:block' }, h('button', { type: 'button', class: 'row', onclick: () => jarCard(y) }, h('span', null, h('span', { class: 'hand' }, y.name), h('span', { class: 'tag' }, monthName(y.due, { month: 'short', year: 'numeric' })), CHANGE()), h('span', null, cash(have), h('span', { class: 'tag' }, 'of ' + cashText(y.amount)))), h('div', { class: 'bar', style: 'margin-top:6px;height:10px' }, h('i', { style: `width:${Math.min(100, have / y.amount * 100)}%` }))); })) : null,
    h('button', { type: 'button', class: 'alt', style: 'margin-top:14px', onclick: () => yearlyCard() }, 'Add a yearly cost'));
}
function yearlyCard(y) { // a new one, or `y` to change
  const L = App.state(), key = App.today.slice(0, 7), old = y && y.id ? y : null, settled = old && old.paid && old.paid.key === key; // paid this month: its share is fixed until the next
  const name = h('input', { type: 'text', maxlength: 40, value: old ? old.name : '' }), n = moneyBox(old ? old.amount : 0), due = h('input', { type: 'month', min: key, value: old ? old.due : C.shiftPeriod(key, 6).key }), out = h('p', { class: 'sub' }), fits = () => /^\d{4}-\d\d$/.test(due.value) && due.value >= key;
  const show = () => { const a = C.parseAmount(n.input.value); if (!a || !fits() || settled) { out.textContent = ''; return; } const X = structuredClone(L); if (old) C.changeYearly(X, old.id, { name: 'x', amount: a, due: due.value }, App.today); else C.addYearly(X, { name: 'x', amount: a, due: due.value }, App.today); out.textContent = `That is ${cashText(C.yearlyShare(X, old ? X.yearly.find((x) => x.id === old.id) : X.yearly.at(-1), key))} a month until ${monthName(due.value)}.`; };
  n.input.addEventListener('input', show); due.addEventListener('input', show); show();
  const quick = !old && h('div', { class: 'chips' }, YEARLY.filter(([x]) => !L.yearly.some((z) => z.name === x)).map(([x, m]) => h('button', { type: 'button', class: 'chip', onclick: () => { name.value = x; const year = Number(key.slice(0, 4)), mm = String(m).padStart(2, '0'); due.value = `${year}-${mm}` >= key ? `${year}-${mm}` : `${year + 1}-${mm}`; n.input.focus(); show(); } }, x)));
  openCard(old ? `Change ${old.name}` : 'A cost that comes once a year', [quick, form(() => {
    const a = n.read(), ok = fits();
    due.classList.toggle('bad', !ok); name.classList.toggle('bad', !name.value.trim());
    if (!ok) out.textContent = 'Pick this month or a later one.';
    if (a === null || !ok || !name.value.trim()) return;
    closeCard();
    const next = { name: name.value.trim(), amount: a, due: due.value };
    change((X) => { if (old) C.changeYearly(X, old.id, next, App.today); else C.addYearly(X, { ...next, every: 12 }, App.today); }, old ? 'Jar changed.' : 'Jar added.');
  }, field('What it is', name), h('div', { class: 'grid2' }, field('What it costs', n), field('When it is due', due)), out, h('button', { class: 'go' }, old ? 'Save the change' : 'Start the jar'))]);
}
function jarCard(y, cost = y.amount) {
  const have = C.jar(App.state(), y, App.today.slice(0, 7)), n = moneyBox(cost);
  openCard(y.name, [h('p', null, cash(have), ' in the jar of ', cash(y.amount), `, due ${monthName(y.due)}.`), form(() => {
    const a = n.read();
    if (a === null) return;
    closeCard();
    change((L) => C.payYearly(L, y.id, a, App.today), a >= y.amount + 0.5 ? `Paid. It went up by ${cashText(C.r2(a - y.amount))}.` : a > have ? `Paid. ${cashText(C.r2(a - have))} of it came out of this month.` : 'Paid from its jar.');
  }, field('It came. What did it cost?', n), h('div', { class: 'line' }, h('button', { class: 'go' }, 'Pay it from the jar'), h('button', { type: 'button', class: 'alt', onclick: () => yearlyCard(y) }, 'Change it'), h('button', { type: 'button', class: 'quiet', onclick: () => { const before = C.dropYearly(structuredClone(App.state()), y.id, App.today); closeCard(); change((L) => C.dropYearly(L, y.id, App.today), before ? `Jar removed. The ${cashText(before)} in it is in your savings now.` : 'Jar removed.'); } }, 'Remove it')))]);
}
