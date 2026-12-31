// Today: how much is left, write it down, and the one thing to do next.
'use strict';

App.pages.today = () => {
  const L = App.state();
  const v = C.monthView(L, App.today.slice(0, 7), App.today);
  return h('div', { class: 'two home' },
    h('div', null, nowPart(L, v), writePart(L, v), linesPart(L), habitsPart(L)),
    h('div', null, nextPart(L, v), glancePart(L), monthPart(L, v), seasonPart(L)));
};

// ---------- debt, credit, the car and friends, one line each ----------
function glancePart(L) {
  const v = C.debtsView(L, App.today), s_ = C.creditView(L, App.today), now = C.carView(L, App.today).now, item = C.serviceBook(L, App.today)[0];
  const tap = (name, text, right, f) => h('li', null, h('button', { type: 'button', class: 'row', onclick: f }, h('span', null, h('b', null, name), h('span', { class: 'sub small', style: 'display:block' }, text)), right)), line = (name, text, right, anchor) => tap(name, text, right, () => go('ledger', anchor));
  const start = (text) => h('span', { class: 'sub' }, text), open = C.openFriends(L), of = (way) => C.sum(open.filter((x) => x.way === way), (x) => x.left);
  const b = C.bankNow(L, App.today), x = b && C.bankAhead(L, App.today), w = C.worthView(L, App.today);
  const moved = b ? b.moves.filter((e) => e.date === App.today && ['pay', 'bill', 'loan'].includes(e.kind)) : [], gone = moved.filter((e) => e.kind !== 'pay'); // what went by itself today
  const went = moved.length > 0 && `${[moved.length > gone.length && 'your pay came in', gone.length > 1 ? `${gone.length} bills went out` : gone.length && `${gone[0].name} went out`].filter(Boolean).join(', ')} today`;
  return partAt('glance', 'At a glance', h('ul', { class: 'rows' },
    !b ? tap('Bank account', 'type it once, then it goes along', start('add it'), () => bankCard()) : b.now === null ? line('Bank account', 'the last balance is too old', start('type it'), 'bank')
      : line('Bank account', x && x.out ? h('span', { class: 'mark' }, x.out === App.today ? 'short today' : `runs short around ${shortDay(x.out)}`) : went ? went : x ? `lowest point ${x.low.date === App.today ? 'today' : `around ${shortDay(x.low.date)}: ${cashText(round(x.low.amount))}`}` : `typed on ${shortDay(b.on)}`, cash(round(b.now)), 'bank'),
    v.list.length ? line('Debt', v.end ? `gone by ${monthName(v.end.slice(0, 7))}` : v.rest ? `gone by ${monthName(v.rest.slice(0, 7))}, except ${v.stuck.map(called).join(' and ')}` : 'no last day yet', cash(round(v.total)), 'debts') : line('Debt', L.debts.some((d) => d.done) ? 'all of it is paid' : 'a car loan counts itself down here', start(L.debts.length ? 'none' : 'add it'), 'debts'),
    s_.score ? line('Credit score', s_.now ? `next: ${PLAN[s_.now.id][0].toLowerCase()}${PLAN[s_.now.id].slice(1)}` : s_.score.band.toLowerCase(), h('span', { class: 'amt' }, s_.score.last), 'credit') : line('Credit score', 'what lifts it, soonest first', start('write it'), 'credit'),
    tap('What you own minus what you owe', w.since && round(w.since.change) ? `${w.since.change > 0 ? 'up' : 'down'} ${cashText(Math.abs(round(w.since.change)))} since ${sinceDay(w.since.date)}` : 'it moves even when your account looks stuck', cash(round(w.total)), () => go('goals', 'worth')),
    line('Car', item && item.state !== 'unknown' && item.state !== 'ok' ? `${item.name.toLowerCase()}: ${item.state === 'due' ? 'due now' : 'soon'}` : 'gas, oil, brakes, this month', now && now.total ? cash(round(now.total)) : start('start'), 'car'),
    open.length > 0 && tap('Friends', of('back') ? (of('out') ? `owe you, and you owe ${cashText(of('out'))}` : 'owe you') : 'you owe', cash(of('back') || of('out')), friendsCard)),
    h('button', { type: 'button', class: 'quiet', onclick: whereCard }, 'Where is everything?'));
}

// ---------- the number ----------
function nowPart(L, v) {
  const days = count(v.daysLeft, 'day');
  const text = {
    ok: ['Left for today', v.todayLeft, v.daysLeft > 1 ? [cash(v.left), ` for the ${days} to ${shortDay(v.end)}.`] : 'Last day of the month. Whatever is left is yours to save.'],
    tight: ['Over today’s share by', -v.todayLeft, v.daysLeft > 1 ? ['Tomorrow starts at ', cash(v.tomorrow), '. ', cash(v.left), ` left to ${shortDay(v.end)}.`] : [cash(v.left), ' still under the line.']],
    over: ['Past the line by', -v.left, [`What you set aside is still safe. A new page starts in ${days}.`]],
    bills: ['Bills are over the limit by', -v.pot, ['Set aside less for now, or make one bill smaller. ', h('button', { type: 'button', class: 'quiet', onclick: () => openSettings() }, 'Change the plan')]],
  }[v.status];
  return h('section', { class: 'part hero' },
    h('div', { class: 'now' },
      h('div', null,
        h('p', { class: 'sub' }, text[0]),
        bigNumber(v.status === 'ok' ? Math.floor(text[1]) : Math.ceil(text[1]), v.status !== 'ok'),
        h('p', null, text[2]),
        v.partial && h('p', { class: 'sub small' }, `A short first page: it began on ${shortDay(v.from)}. You can write down what you spent before that too. It doesn’t lower this number.`),
        v.lean && h('p', { class: 'small' }, h('span', { class: 'mark' }, 'Lean months'), ' ', h('button', { type: 'button', class: 'quiet', onclick: leanCard }, 'See how long savings last'))),
      bowl(v)));
}

// Whole dollars only: this is a number to glance at, not to reconcile.
function bigNumber(n, marked) {
  const el = cash(n, 'big' + (C.money(n).digits.length > 4 ? ' long' : ''));
  return marked ? h('span', { class: 'mark bigmark' }, el) : el;
}

// Eat until 80% full: the bowl is the month's pay, the line is where you stop.
function bowl(v) {
  const ratio = v.lean || !v.income ? 0.8 : Math.min(1, v.limit / v.income);
  const whole = v.partial || v.lean ? Math.max(1, v.pot + (v.partial ? 0 : v.bills)) / ratio : Math.max(1, v.income + v.kept);
  const line = v.partial || v.lean ? ratio : Math.min(1, (v.limit + v.kept) / whole);
  const y = (share) => 132 - 110 * Math.max(0, Math.min(1, share));
  let from = 0;
  const layer = (n, fill) => { const a = y(from / whole); from += Math.max(0, n); const b = y(from / whole); return s('rect', { x: 0, y: b, width: 230, height: Math.max(0, a - b), fill }); };
  const shape = 'M12 22 C16 96 62 132 115 132 C168 132 214 96 218 22 Z';
  const pct = Math.round(line * 100);
  return s('svg', { class: 'bowl', viewBox: '0 0 230 150', role: 'img', 'aria-label': `A bowl filled to ${Math.round((v.partial ? v.spent : v.bills + v.spent) / whole * 100)}% of this month’s pay. The line to stop at is ${pct}%.` },
    s('defs', null, s('clipPath', { id: 'bowl' }, s('path', { d: shape })), s('pattern', { id: 'aside', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('rect', { width: 1.4, height: 7, fill: 'var(--chalk-2)' }))),
    s('g', { 'clip-path': 'url(#bowl)' },
      s('rect', { width: 230, height: 150, fill: 'rgb(255 255 255 / .07)' }),
      s('rect', { y: 22, width: 230, height: Math.max(0, y(line) - 22), fill: 'url(#aside)' }),
      v.partial ? null : layer(v.bills, 'var(--bill)'), layer(v.needs, 'var(--need)'), layer(v.wants, 'var(--want)'),
      s('rect', { y: y(line) - 1, width: 230, height: 2.5, fill: 'var(--chalk)' })),
    s('path', { d: shape, fill: 'none', stroke: 'var(--chalk)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
    s('path', { d: 'M84 133 L88 145 H142 L146 133', fill: 'none', stroke: 'var(--chalk)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
    s('text', { x: 115, y: 13, 'text-anchor': 'middle' }, `stop at ${pct}%`));
}

// ---------- write it down ----------
const blankDraft = () => ({ amount: '', note: '', cat: null, picked: false, date: App.today, car: null, carPicked: false, asIs: null, split: null, card: C.lastCard(App.state()) });
const blankSplit = (way) => ({ way, people: 2, mine: '', who: '' });
// Shared with friends: who paid, and your own part, because only that is your spending. `d.split` remembers
// what was picked, and `total` gives the amount written above. Read says undefined for a line nobody shared.
function splitFields(d, total) {
  const out = h('p', { class: 'sub', 'aria-live': 'polite' }), mine = moneyBox(0, { oninput: () => { d.split.mine = mine.input.value; say(); } }), box = h('div', { class: 'inset stack' });
  const who = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Raj and Priya', value: d.split ? d.split.who : '', oninput: () => { d.split.who = who.value; } });
  const people = h('select', { onchange: () => { Object.assign(d.split, { people: Number(people.value), mine: '' }); fill(); } }, Array.from({ length: 11 }, (_, i) => h('option', { value: i + 2, selected: !!d.split && d.split.people === i + 2 }, `${i + 2}, with you`)));
  const on = h('input', { type: 'checkbox', checked: !!d.split, onchange: () => { d.split = on.checked ? { ...blankSplit('back'), people: Number(people.value), who: who.value } : null; if (d.split) ways.set('back'); fill(); } });
  const ways = choices([['back', 'I paid for everyone'], ['out', 'A friend paid']], d.split ? d.split.way : 'back', (x) => { d.split.way = x; fill(); }, 'Who paid');
  const parts = h('div', { class: 'grid2' }, field('How many of you', people), field('Your part', mine)), part = () => (d.split.way === 'out' ? total() : /^[\s0.$]+$/.test(mine.input.value) ? 0 : C.parseAmount(mine.input.value));
  const say = () => {
    const n = total(), m = part(), back = d.split.way === 'back';
    mine.input.classList.remove('bad'); out.classList.remove('oops');
    put(out, !n ? (back ? 'Write the whole bill above, with tax and tip.' : 'Write only your own part above, with tax and tip.') : !back ? [cash(n), ' is your part. It counts now, so it won’t count again when you send the money.'] : m === null || m >= n ? 'What was your own part?' : [cash(m), ' is your spending. ', cash(C.r2(n - m)), ' is on its way back to you.']);
  };
  const fill = () => { box.hidden = !d.split; if (!d.split) return; const n = total(); parts.hidden = d.split.way === 'out'; mine.input.value = d.split.mine || (n ? C.money(C.evenPart(n, d.split.people)).digits : ''); say(); };
  put(box, ways, parts, field('With whom, if you like', who), out);
  const el = h('div', { class: 'stack' }, tickLine(on, 'Shared with friends'), box);
  el.look = fill;
  el.read = () => {
    if (!d.split) return undefined;
    const n = total(), m = part(), ok = m !== null && (d.split.way === 'out' || m < n);
    if (ok) return { way: d.split.way, mine: m, who: who.value.trim() };
    mine.input.classList.add('bad'); out.classList.add('oops'); out.textContent = 'Your part has to be less than the whole bill. If all of it was yours, untick “Shared with friends”.';
    return null;
  };
  fill();
  return el;
}
function writePart(L) {
  const d = App.draft || (App.draft = blankDraft());
  const oops = h('p', { class: 'oops', role: 'alert' });
  const boxes = digitBoxes(d.amount, (x) => { d.amount = x; oops.textContent = ''; ask.look(); split.look(); }, 'How much, in dollars'), split = splitFields(d, () => C.parseAmount(d.amount));
  const heading = () => (d.date === App.today ? 'Write it down' : `Write it down for ${d.date.slice(0, 4) === App.today.slice(0, 4) ? day(d.date) : fullDay(d.date)}`), title = h('span', null, heading());
  const on = dayBox(d.date, { label: null, onchange: () => { if (!on.read()) return; d.date = on.input.value; title.textContent = heading(); nothing.hidden = !unwritten(); more.at(d.date); ask.look(); } });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Kind of spending' });
  const more = carFields(d, false, (x) => { Object.assign(d, x); if ('car' in x) { d.carPicked = true; ask.look(); } oops.textContent = ''; });
  const card = paidWith(d.card, (x) => { d.card = x; });
  const ask = countedAsk(d, () => ({ note: d.note, amount: C.parseAmount(d.amount), date: d.date, car: d.cat === 'car' ? d.car : null }), () => { App.draft = blankDraft(); draw(); });
  const paint = () => {
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.value === d.cat));
    more.hidden = d.cat !== 'car';
    if (d.cat === 'car' && !d.carPicked) { d.car = C.carKind(d.note) || (d.note.trim() ? null : 'gas'); more.pick(d.car); } // a note it can’t place gets no kind, so nothing is filed as gas by mistake
  };
  for (const c of C.CATS.filter((x) => x.id !== 'forgotten' && x.id !== 'debt')) chips.append(h('button', { type: 'button', class: 'chip', value: c.id, onclick: () => { d.cat = c.id; d.picked = true; oops.textContent = ''; paint(); ask.look(); } }, c.name));
  const note = h('input', { type: 'text', id: 'note', maxlength: 80, autocomplete: 'off', placeholder: 'What was it for?', 'aria-label': 'What was it for?', value: d.note, oninput: () => {
    d.note = note.value;
    if (!d.picked) d.cat = C.guessCat(d.note, App.state());
    paint(); ask.look();
  } });
  paint();
  const submit = () => {
    const n = C.parseAmount(d.amount);
    if (n === null) { oops.textContent = 'Write the amount first.'; boxes.input.focus(); return; }
    if (!on.read()) return;
    if (!ask.look()) { ask.show(); return; }
    if (!d.cat) { oops.textContent = 'Pick what kind of spending it was.'; return; }
    const cut = split.read();
    if (cut === null) return;
    const about = d.cat === 'car' ? more.read(d.date, n) : {};
    if (!about) return;
    const e = { id: C.uid(), date: d.date, amount: n, note: d.note.trim(), cat: d.cat, ...about, ...(d.once ? { once: true } : {}) }, by = cut && cut.way === 'out' ? null : L.debts.find((y) => y.id === card.card); // a friend who paid didn't use your card
    App.draft = { ...blankDraft(), card: card.card }; // the next one is most likely paid the same way
    App.echo = cut ? { ...e, amount: cut.mine, cut: { ...cut, left: cut.way === 'back' ? C.r2(n - cut.mine) : n } } : e;
    App.refocus = window.matchMedia('(min-width: 821px)').matches;
    if (!App.refocus) document.activeElement?.blur(); // on a phone, put the keyboard away so the new number can be seen
    if (e.cat === 'car') showSpan(e.date);
    const said = e.date !== App.today ? `Written for ${fullDay(e.date)}. ` : '', X_ = by && structuredClone(L), write = (X) => { if (cut) C.share(X, structuredClone(e), cut); else X.entries.push({ ...e }); if (by) C.onCard(X, e.id, by.id, App.today); };
    if (by) write(X_);
    const now = by && C.owed(X_.debts.find((y) => y.id === by.id), App.today);
    change(write, by ? `${said}${now === C.owed(by, App.today) ? `It is in the balance of ${called(by)} already, from ${shortDay(by.seen || by.on)}.` : `On ${called(by)} now: ${cashText(now)}.`}` : said.trim() || false); // today shows in the number at the top, another day doesn't
    if (cut && !cut.mine) toast(`${owes({ ...cut })} ${cashText(n)}. None of it is your spending.`);
  };
  const unwritten = () => d.date === App.today && !C.isWritten(L, App.today), nothing = h('button', { type: 'button', class: 'alt', onclick: () => quietDay(App.today), hidden: !unwritten() }, 'I spent nothing today');
  return partAt('write', title,
    form(submit, h('div', { class: 'stack' },
      h('div', { class: 'line', style: 'gap:14px 24px' }, boxes, h('div', { style: 'flex:1 1 200px' }, note), h('div', { style: 'flex:0 1 170px' }, on)),
      ask, chips, more, card, split, oops,
      h('div', { class: 'line' }, h('button', { class: 'go' }, 'Write it down'),
        nothing, tapsButton(L),
        h('button', { type: 'button', class: 'quiet', onclick: otherCard }, 'Something else happened')))),
    echoLine(L));
}
// Loans, bills and jars count by themselves. When one of those payments is typed by hand, this asks
// before it is written, so nothing counts twice. `line` remembers the note that is to be written anyway.
// Car insurance comes back, so that is asked too: `line.once` remembers that it doesn't.
function countedAsk(line, read, clear) {
  const el = h('div', { class: 'inset stack', role: 'status' }), b = (cls, text, f) => h('button', { type: 'button', class: cls, onclick: f }, text);
  const say = (text, ...buttons) => [h('p', null, text), h('div', { class: 'line' }, buttons)];
  const answer = (x, { note, amount, date, car }) => {
    const L = App.state(), d = L.debts.find((y) => y.id === x.id), jar = L.yearly.find((y) => y.id === x.id), then = (f) => () => { clear(); f(); }, nothing = then(() => toast('Nothing to write, then.'));
    const anyway = (text) => b('quiet', text, () => { line.asIs = note; el.look(); }), since = d && (d.seen || d.on); // what was paid before that day is in the balance already
    if (x.by === 'loan') return say(`The regular payments on ${called(d)} count by themselves, with your bills. Was this one of them?`, b('go', 'Yes, it’s counted', nothing), date >= since && b('alt', 'No, something extra', then(() => extraCard(d, amount))), anyway('Something else'));
    if (x.by === 'before') return say(`Your balance for ${called(d)} is from ${fullDay(since)}, so what you paid before that is in it already.`, b('go', 'Nothing to write', nothing), anyway('Write it anyway'));
    if (x.by === 'card') return say(C.carried(d) ? `This comes off ${called(d)}. Next you can say whether it was the minimum.` : 'Paying a card isn’t new spending when you wrote down what you bought with it.', b('go', `I paid ${called(d)}`, then(() => extraCard(d, amount, C.carried(d) ? undefined : 'written'))), anyway('Something else'));
    if (x.by === 'debt') return say(`You owe ${called(d)} ${cashText(C.owed(d, App.today))}. Does this come off it?`, b('go', 'Yes, take it off', then(() => extraCard(d, amount))), anyway('Something else'));
    if (x.by === 'bill' && x.was) { const more = amount > x.was; return say(`${x.name} is in your bills at ${cashText(x.was)}, so that much counts by itself. This is ${cashText(C.r2(Math.abs(amount - x.was)))} ${more ? 'more' : 'less'}.`,
      b('go', `It’s ${cashText(amount)} from now on`, then(() => change((X) => C.billIsNow(X, x.id, amount, date, App.today), `${x.name}: ${cashText(amount)} a month.`))),
      more ? b('alt', 'Only this once', then(() => change((X) => C.onceMore(X, x.id, amount, date), `${cashText(C.r2(amount - x.was))} written on top of the bill.`))) : b('alt', 'Only this once', nothing), anyway('Something else')); }
    if (x.by === 'bill') return say(`${x.name} is in your bills, so it’s counted already.`, b('go', 'Nothing to write', nothing), anyway('This is on top of it'));
    if (x.by === 'maybe') { const bill = L.bills.find((y) => y.id === x.id); return say(['You have a bill called ', h('span', { class: 'hand' }, x.name), ', ', cash(bill.amount), ' a month. Is that the one for the car?'], b('go', 'Yes, that’s the one', then(() => change((X) => C.forCar(X, x.id, true), `${x.name} shows under Car now. It counts by itself.`))), b('alt', 'No, another one', () => { change((X) => C.forCar(X, x.id, false)); el.look(); })); }
    if (x.kind === 'insurance') return say('Do you pay it every month? Then it belongs with your bills. Written there once, it counts by itself.', b('go', 'Yes, add it to my bills', then(() => billCard(null, { name: C.carBillName(L, 'insurance', note), amount, day: date < App.today ? Number(date.slice(8)) : null, car: 'insurance' }))),
      b('alt', 'I pay it once a year', () => { if (!amount) { toast('Write what it cost first.'); return; } then(() => yearlyInsurance({ date, amount, note, car: 'insurance' }, true))(); }), b('quiet', 'Just this once', () => { line.once = true; el.look(); }));
    if (x.by === 'jar') return say(`${x.name} has its own jar, with ${cashText(C.jar(L, jar, App.today.slice(0, 7)))} in it.`, b('go', 'Pay it from the jar', then(() => jarCard(jar, amount))), anyway('Something else'));
    if (x.kind === 'loan') return say('Write a loan down once, and its payments count by themselves, down to the last one.', b('go', 'Write the loan down', then(() => debtForm(null, 'loan'))), anyway('Just write this line'));
    if (x.kind === 'card') return say('Paying a card isn’t new spending if you write down what you buy with it. Write the card itself down once, and you see it shrink.', b('go', 'Write the card down', then(() => debtForm(null, 'card'))), anyway('Just write this line'));
    if (x.by === 'friend') { const y = C.openFriends(L).find((z) => z.id === x.id); return say(`Your part of ${y.note ? `“${y.note}”` : 'that'} counted on ${shortDay(y.date)} already. Is this you paying ${y.who || 'your friend'} back?`, b('go', 'Yes, that settles it', then(() => change((X) => C.squareUp(X, y.id, amount, App.today), 'Settled. It isn’t counted twice.'))), anyway('Something else')); }
    return say('A lease comes back every month, so it belongs with your bills. Written there once, it counts by itself.', b('go', 'Add it to my bills', then(() => billCard(null, { name: note.trim(), amount }))), anyway('Just write this line'));
  };
  el.look = () => { const now = read(), y = line.asIs === now.note ? null : C.counted(App.state(), now.note, now.amount, now.date, now.car), x = y && y.kind === 'insurance' && line.once ? null : y; el.hidden = !x; if (x) put(el, ...answer(x, now)); return !x; };
  // Asked again on the way to being written: bring it into view, it may be above what the thumb was on.
  el.show = () => { el.scrollIntoView({ block: 'center' }); el.querySelector('button').focus({ preventScroll: true }); };
  el.look();
  return el;
}
const quietDay = (d) => { App.fresh = d; change((L) => { if (!L.quiet.includes(d)) L.quiet.push(d); }, `${cap(day(d))}: nothing spent.`); };

// Who owes whom: "Raj owes you", "Raj and Priya owe you", "You owe Raj".
const owes = (x) => (x.way === 'out' ? `You owe ${x.who || 'a friend'}` : !x.who ? 'Friends owe you' : `${cap(x.who)} ${/ and |,|&/.test(x.who) ? 'owe' : 'owes'} you`);
// Where a line for an earlier day counts, when that isn't the money that is left now.
function placeText(L, { date, cat }) {
  const now = App.today.slice(0, 7), key = date.slice(0, 7), from = L.months[now].from, month = monthName(key, key.slice(0, 4) === now.slice(0, 4) ? { month: 'long' } : undefined);
  return key < now ? (cat === 'car' ? ` It is on the Car page, under ${month}. This month stays as it was.` : ` It is on the page of ${month}, so this month stays as it was.`) : date < from ? ` Your first page began on ${shortDay(from)}, so it doesn’t lower what’s left. It shows under Where it went, in the ledger.` : '';
}
function echoLine(L) {
  const e = App.echo;
  if (!e || !L.entries.some((x) => x.id === e.id)) return null;
  const c = C.catOf(e.cat), what = e.cat === 'car' ? C.carOf(L, e.car).name.toLowerCase() : e.note && h('span', { class: 'hand' }, e.note), open = e.cut && ` ${owes(e.cut)} ${cashText(e.cut.left)}.`;
  if (e.date !== App.today) return h('p', { class: 'echo' }, `Written for ${fullDay(e.date)}: `, cash(e.amount), what && [' for ', what], `.${placeText(L, e)}`, open);
  if (open) return h('p', { class: 'echo' }, 'Written: ', cash(e.amount), what && [' for ', what], '.', open);
  if (e.cat === 'car') return h('p', { class: 'echo' }, 'Written: ', cash(e.amount), ` for ${C.carOf(L, e.car).name.toLowerCase()}. The car this month: `, h('span', { class: 'mark' }, cash(C.carMonth(L, App.today.slice(0, 7)).total)), '.');
  const r = C.echo(L, e.cat, App.today);
  if (c.kind === 'need' || r.count < 2) return h('p', { class: 'echo' }, 'Written: ', cash(e.amount), e.note && [' for ', h('span', { class: 'hand' }, e.note)], '.');
  return h('p', { class: 'echo' }, `${c.name}, last 7 days: `, h('span', { class: 'mark' }, cash(r.total)), ` in ${r.count} goes. A year like this is `, cash(r.yearly), '.');
}

function entryRow(e) {
  const kind = e.cat === 'car' ? C.carOf(App.state(), e.car).name : C.catOf(e.cat).name, from = e.debt ? (/^Extra/.test(e.note) ? 'extra' : /^Minimum/.test(e.note) ? 'minimum' : 'regular payment') : e.src === 'savings' ? 'from savings' : e.src === 'jar' ? 'from its jar' : e.amount < 0 ? 'money back' : e.cat === 'car' && e.note && e.note !== kind ? `car, ${kind.toLowerCase()}` : e.cat === 'car' ? 'car' : kind;
  const by = e.card && App.state().debts.find((d) => d.id === e.card), whole = e.debt && e.whole;
  return h('li', null, h('button', { type: 'button', class: 'row', onclick: () => editEntry(e) }, h('span', null, h('span', { class: 'hand' }, e.note || kind), h('span', { class: 'tag' }, whole ? `${from}, ${cashText(e.whole)} in all` : by ? `${from}, on ${called(by)}` : from)), cash(e.amount)));
}
function linesPart(L) {
  const list = L.entries.filter((e) => e.date === App.today);
  if (!list.length) return L.quiet.includes(App.today) ? part('Today', h('p', null, 'Nothing spent today.')) : null;
  return part('Today', h('ul', { class: 'rows' }, list.slice().reverse().map(entryRow), list.length > 1 && row('Today', cash(C.sum(list, (e) => e.amount)), 'sum')));
}

function editEntry(e) {
  const L = App.state(), x = L.friends.find((y) => y.ref === e.id), remove = h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); change((X) => C.removeEntry(X, e.id), 'Line removed.'); } }, 'Remove this line');
  if (e.debt) return openCard(e.note, [h('p', null, cash(e.whole || e.amount), ' sent ', day(e.date), e.whole && `. ${cashText(C.r2(e.whole - e.amount))} of it was for things you had written down already, so only ${cashText(e.amount)} counts this month`, L.debts.some((d) => d.id === e.debt) ? '. Removing it puts it back on what you owe.' : '.'), h('div', { class: 'line' }, asExtra(e.id), remove)]);
  if (e.src) return openCard(e.note || 'A line', [h('p', null, cash(e.amount), e.src === 'savings' ? ' paid from savings ' : ' paid from its jar ', day(e.date), '. Removing it puts the money back.'), remove]);
  if (L.savings.some((y) => y.ref === e.id)) return openCard(e.note, [h('p', null, cash(e.amount), ' moved to savings ', day(e.date), '. Removing it puts it back in the month.'), remove]);
  const amount = moneyBox(Math.abs(e.amount), { 'aria-label': 'Amount', oninput: () => { split.look(); amountField.lastChild.textContent = ''; } }), amountField = field(x ? 'Your own part' : 'Amount', amount, ' ');
  const note = h('input', { type: 'text', value: e.note, maxlength: 80 }), on = dayBox(e.date, { onchange: () => more.at(on.input.value || e.date) });
  const more = carFields({ ...e, car: e.car || C.carKind(e.note) || 'other' }), cat = h('select', { onchange: () => { more.hidden = cat.value !== 'car'; } }, C.CATS.filter((c) => c.id !== 'debt').map((c) => h('option', { value: c.id, selected: c.id === e.cat }, c.name)));
  more.hidden = e.cat !== 'car';
  const card = paidWith(e.card || null, null), byMe = !x || x.way === 'back';
  const back = h('input', { type: 'checkbox', checked: e.amount < 0, onchange: () => { split.hidden = back.checked; } }), split = splitFields({ split: null }, () => C.parseAmount(amount.input.value));
  split.hidden = !!x || e.amount < 0;
  openCard('Change this line', form(() => {
    const n = amount.read(), date = on.read(), cut = split.hidden ? undefined : split.read();
    if (n === null || !date || cut === null) return;
    const about = cat.value === 'car' ? more.read(date, x && e.whole ? e.whole : n) : { car: undefined, km: undefined, litres: undefined };
    if (!about) return;
    if ((x && x.way === 'back' && n > e.whole) || !C.reshare(structuredClone(L), e.id, n, App.today)) { amount.input.classList.add('bad'); amountField.lastChild.textContent = x.way === 'back' ? `${cashText(C.r2(e.whole - x.paid))} at most: the whole bill was ${cashText(e.whole)}${x.paid ? `, and ${cashText(x.paid)} came back` : ''}.` : `You sent ${cashText(x.paid)} already, so it can’t be less.`; return; }
    closeCard();
    const next = { amount: back.checked ? -n : n, note: note.value.trim(), date, cat: cat.value, ...about };
    change((X) => {
      const line = X.entries.find((y) => y.id === e.id);
      if (x) { C.reshare(X, e.id, n, App.today); Object.assign(X.friends.find((y) => y.ref === e.id), { note: next.note, cat: next.cat, date }); }
      Object.assign(line, next);
      if (cut) C.share(X, line, cut);
      if (byMe && !line.noCash) C.onCard(X, e.id, cut && cut.way === 'out' ? null : card.card, App.today);
    }, 'Line changed.');
  }, amountField, x && h('p', { class: 'sub' }, x.way === 'back' ? `The whole bill was ${cashText(e.whole)}. ` : 'A friend paid it. ', x.done ? 'It is settled.' : `${owes(x)} ${cashText(C.r2(x.amount - x.paid))}.`),
    field('What it was for', note), field('Kind', cat), more, on, byMe && !e.noCash && card, split, !x && tickLine(back, 'This is money I got back'),
    h('div', { class: 'line' }, h('button', { class: 'go' }, 'Save the change'), remove)));
}

// ---------- the one thing to do next ----------
function nextPart(L, v) {
  const step = C.nextStep(L, App.today, App.store.mode === 'browser');
  const box = (title, text, ...buttons) => h('section', { class: 'part next', id: 'next' }, h('h2', null, title), h('p', null, text), buttons.length ? h('div', { class: 'line' }, buttons) : null);
  const go_ = (t, f) => h('button', { type: 'button', class: 'go', onclick: f }, t);
  const alt = (t, f) => h('button', { type: 'button', class: 'alt', onclick: f }, t);
  switch (step.id) {
    case 'open': return box(`Open ${monthName(v.key, { month: 'long' })}`, 'Four questions, about two minutes. The rest of the month follows from them.', go_('Open the page', openMonth));
    case 'payday': { const a = paydayAsk(L, step.cheque); return box(a.title, a.text, ...a.buttons); }
    case 'rise': { const x = step.rise; return box(riseTitle(x), riseFact(x), go_('What can I do?', () => riseCard(x)), alt('I’ve seen it', riseSeen(x))); }
    case 'renew': {
      const x = step.item, n = x.state === 'past' && moneyBox(x.amount, { 'aria-label': `What ${x.name} costs now` });
      if (n) return box(`What does ${x.name} cost now?`, `It renewed in ${monthOf(x.when)}. Before that it was ${cashText(x.amount)} a month.`, h('div', { style: 'flex:1 1 140px' }, n),
        go_('Write it', () => { const a = n.read(); if (a !== null) change((X) => { if (a !== x.amount) C.changeBill(X, x.id, { amount: a, from: App.today.slice(0, 7) }, App.today); C.renewed(X, x.id, App.today); }, a < x.amount ? `${cashText(C.r2((x.amount - a) * 12))} a year stays with you.` : 'Written. You get a nudge again before the next time.'); }), h('button', { type: 'button', class: 'quiet', onclick: renewMonths }, 'It is another month'));
      return box(`${x.name} renews in ${monthOf(x.when)}`, ['It costs ', cash(x.amount), `${yearlyOr(x)} now. Compare before it goes on by itself.`], go_('Show me how', () => renewCard(x)), alt('Remind me in two weeks', () => change((X) => C.renewLater(X, x.id, C.addDays(App.today, 14)), 'In two weeks, then.')));
    }
    case 'renewAsk': return box(`When ${step.list.length === 1 ? `does ${step.list[0].name} renew` : 'do these renew'}?`, `${step.list.map((b) => b.name).join(', ')}: people who compare often pay less, and the best moment for that is just before ${step.list.length === 1 ? 'it renews' : 'they renew'}. Write the month down once, and you get a nudge in time.`, go_('Write the months', renewMonths), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => { X.renewLater = C.addDays(App.today, 30); }, 'In a month, then.') }, 'Ask me in a month'));
    case 'want': {
      const w = step.want, n = C.daysOfMoney(w.price, v.usualDay);
      return box(['Still want the ', h('span', { class: 'hand' }, w.name), '?'], ['The wait is over. It costs ', cash(w.price), n ? `, or ${count(n, 'day')} of everyday money.` : '.'],
        go_('Let it go', () => change((X) => C.closeWant(X, w.id, 'kept', App.today), `Let go. ${cashText(w.price)} not spent.`)), alt('Buy it', () => buyCard(w)));
    }
    case 'freed': {
      const d = step.debt, next = d.pay && C.firstDebt(L, App.today), X = next && structuredClone(L), month = (x) => monthName(x.end.slice(0, 7));
      if (next) C.passOn(X, d.id, next.id, App.today);
      const [was, will] = next ? [L, X].map((y) => C.together(y, App.today).of[next.id]) : [], paint = (f, said) => () => { App.freshEye = d.id; change(f, `Both eyes. ${said}`); go('ledger', 'debts'); };
      const why = !d.pay ? '' : !next ? ' Your month is used to that payment, so keep it going, to yourself this time.' : ` Your month is used to that payment, and ${called(next)} is next.${will && will.end ? ` With it, that is gone by ${month(will)}${was && was.end ? ` instead of ${month(was)}` : ''}.` : ''}`;
      return h('section', { class: 'part next', id: 'next' }, h('div', { class: 'promise' }, daruma(false), h('div', null, h('h2', null, h('span', { class: 'hand' }, d.name), ' is paid off'), h('p', null, `Paint the second eye.${why}`))),
        h('div', { class: 'line' }, next && go_(`Paint it, and pay ${called(next)} with it`, paint((Y) => C.passOn(Y, d.id, next.id, App.today), `${cap(called(next))} gets that payment from now on. ${REAL}.`)),
          d.pay && (next ? alt : go_)('Paint it, and save the payment', paint((Y) => C.finishDebt(Y, d.id, true, App.today), `${cashText(C.r2(d.pay.amount + d.plus))} now goes to your savings each time instead.`)),
          (d.pay ? alt : go_)(d.pay ? 'Just paint it' : 'Paint it', paint((Y) => C.finishDebt(Y, d.id, false, App.today), 'Well done.'))));
    }
    case 'catchup': {
      const n = moneyBox(0, { 'aria-label': 'Everything that went out' });
      return box(`${step.days} blank days`, `It happens. Open your bank app and add up what went out since ${shortDay(step.from)}, apart from bills. One number is enough.`,
        h('div', { style: 'flex:1 1 140px' }, n), go_('Write one line', () => { const x = n.read(); if (x) change((X) => C.catchUp(X, x, App.today), 'Caught up.'); }), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => C.catchUp(X, 0, App.today), 'Starting fresh from today.') }, 'Start fresh'), tapsButton(L));
    }
    case 'yesterday': return box('Yesterday is blank', 'Do you remember what went out?', go_('Write it now', () => { App.draft = { ...blankDraft(), date: step.date }; App.refocus = true; draw(); }), alt('I spent nothing', () => quietDay(step.date)), tapsButton(L));
    case 'least': {
      const d = step.debt, x = step.last;
      return box(`Did you pay ${called(d)}?`, [`The minimum of the ${shortDay(x.date)} statement is ${x.about ? 'about ' : ''}`, cash(x.open), `, due about ${shortDay(x.due)}.${d.auto ? ' It leaves your account by itself, so this is only to write it down.' : ''}`],
        go_('I paid the minimum', () => extraCard(d)), alt('I paid another amount', () => extraCard(d, 0, undefined, null, 'own')), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => C.skipLeast(X, d.id, x.date), 'Not for this statement.') }, 'Don’t ask for this one'));
    }
    case 'statement': {
      const x = step.card, n = moneyBox(x.owed, { 'aria-label': `What is on the ${x.name}` });
      return box(`What is on ${called(x)} now?`, `Its statement closes on ${shortDay(x.statement)}, and the balance on it is usually the one that gets reported. Look in your bank’s app.`,
        h('div', { style: 'flex:1 1 140px' }, n), go_('Write it', () => { const a = n.read(true); if (a !== null) change((X) => C.cardBalance(X, x.id, a, App.today), `${x.name}: ${cashText(a)}.`); }), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => C.skipStatement(X, x.id, x.statement), 'Not this month.') }, 'Not this month'));
    }
    case 'under': {
      const x = step.card;
      return box(['Pay ', cash(x.pay), ` on ${called(x)} before ${shortDay(x.statement)}`], `It is at ${x.used}% of its limit. Under ${C.UNDER}% on the day it gets reported is the part of your score you can change fastest.`,
        go_('I paid it', () => extraCard(L.debts.find((d) => d.id === x.id), x.pay)), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => C.skipStatement(X, x.id, x.statement), 'Not this month.') }, 'Not this month'));
    }
    case 'service': {
      const x = step.item;
      return box(`${x.name}: due now`, dueText(x), go_(x.id === 'check' ? 'Show me what to look at' : 'It’s done', () => serviceCard(x)), alt('Ask me in two weeks', () => change((X) => C.serviceLater(X, x.id, App.today), 'In two weeks, then.')));
    }
    case 'score': {
      const n = scoreBox();
      return box('What is your credit score this month?', `It was ${step.last.score} on ${shortDay(step.last.date)}. Looking it up never lowers it.`,
        h('div', { style: 'flex:1 1 140px' }, n), go_('Write it', () => { const a = readScore(n); if (a !== null) change((X) => C.noteScore(X, a, step.last.bureau, App.today), `${a} written down.`); }), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => { X.credit.later = C.addDays(App.today, 7); }, 'Next week, then.') }, 'Next week'));
    }
    case 'copy': return box('Save a copy of your ledger', 'It lives only on this device. Send a copy to your email or Drive, so a lost phone doesn’t take it along.', go_('Save a copy', download), alt('Ask me next week', () => App.store.mutate((X) => { X.nextCopy = C.addDays(App.today, 7); })));
    case 'kaizen': return box(`One small step for ${monthName(v.key, { month: 'long' })}`, 'Not a resolution. Something small enough that you will still be doing it on the 30th.', go_('Choose a step', kaizenCard));
    case 'write': return box('Nothing written yet today', 'As it happens, or all at once this evening. Both work.');
    case 'craft': return box(['Time for ', h('span', { class: 'hand' }, L.craft.name)], 'Your craft is the part of this plan with no ceiling.', go_(`Did ${L.craft.goal} minutes`, () => practise(L.craft.goal)), alt('Did 20', () => practise(20)));
    default: { const p = !L.lean && C.nextPayday(L, App.today); return box('That’s everything for today', p ? `Next payday is ${day(p)}.` : 'Close the book and enjoy the evening.'); }
  }
}
const practise = (min) => { App.freshHabit = 'shokunin'; change((L) => { L.craft.log[App.today] = (L.craft.log[App.today] || 0) + min; }, `${min} minutes of practice.`); };

// What to do with a pay that is in. When the account would run short before the next one, it says how much can really go.
function paydayAsk(L, c) {
  const n = C.spare(L, c, App.today), b = (cls, text, f) => h('button', { type: 'button', class: cls, onclick: f }, text), moved = (x) => () => stampPay(c, c.came, x);
  const other = b('alt', 'Other amounts', () => paydayCard(c)), skip = b('quiet', 'Skip this one', moved(0)), came = `Your pay from ${day(c.on)} is in.`, plan = `The plan is ${cashText(c.move)} for savings`;
  if (n >= c.move) return { title: ['Payday: move ', cash(c.move), ' first'], text: `${c.extra ? `The cheque from ${day(c.on)} is this month’s extra one. You already live on the usual ones, so all of it can go.` : came} Move this part to your savings in your bank’s app, then tap here, and it is added to them.`, buttons: [b('go', 'I moved it', moved(c.move)), other, skip] };
  if (n > 0) return { title: ['Payday: move ', cash(n), ' this time'], text: `${came} ${plan}, but then your account runs short before the next pay. This much it can do without.`, buttons: [b('go', `I moved ${cashText(n)}`, moved(n)), other, skip] };
  return { title: 'Payday: leave it in this time', text: `${came} ${plan}, but your account needs all of it until the next pay.`, buttons: [b('go', 'Leave it in', moved(0)), other] };
}
// What moved to savings leaves the everyday account and is added to the savings account. The pay itself came in without this.
function stampPay(c, came, moved) {
  App.freshHabit = 'hachibu';
  change((L) => C.stampPayday(L, c.date, came, moved, App.today), moved ? `${cashText(moved)} went into your savings account.` : 'It stays in your account this time.');
}
function paydayCard(c) {
  const came = moneyBox(c.came), moved = moneyBox(c.move);
  came.input.addEventListener('input', () => { const n = C.parseAmount(came.input.value); if (n) moved.input.value = C.money(C.toMove(App.state().settings, n, c.extra)).digits; });
  openCard(`Payday, ${day(c.on)}`, form(() => {
    const a = came.read(), b = moved.read(true);
    if (a === null || b === null) return;
    closeCard();
    stampPay(c, a, b);
  }, field('How much came in', came, 'Overtime, sick days, a smaller January cheque: write what really landed.'), field('How much you moved', moved, 'Filled in from your plan. Change it if you moved something else, also to 0.'), h('button', { class: 'go' }, 'Stamp it')));
}

// ---------- the month as a stamp card ----------
function monthPart(L, v) {
  const lead = new Date(v.start + 'T00:00:00Z').getUTCDay();
  const cells = [];
  for (let i = 0; i < v.days; i++) {
    const d = C.addDays(v.start, i), mine = L.entries.some((e) => e.date === d), zero = L.quiet.includes(d);
    const future = d > App.today;
    cells.push(h('div', { class: (d === App.today ? 'today' : '') + (future ? 'future' : ''), style: i === 0 && lead ? `grid-column:${lead + 1}` : null },
      future ? null : h('button', { type: 'button', 'aria-label': `${when(d, { month: 'long', day: 'numeric' })}: ${mine ? 'written' : zero ? 'nothing spent' : 'blank'}`, onclick: () => dayCard(d) }, mine ? stamp('済', true, App.fresh === d) : zero ? stamp('0', true, App.fresh === d) : null),
      h('small', null, i + 1)));
  }
  App.fresh = null;
  return partAt('stamps', monthName(v.key), h('div', { class: 'month' }, ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => h('div', { class: 'dow', 'aria-hidden': 'true' }, d)), cells));
}
function dayCard(d) {
  const L = App.state(), list = L.entries.filter((e) => e.date === d);
  openCard(when(d, { weekday: 'long', month: 'long', day: 'numeric' }), [
    list.length ? h('ul', { class: 'rows' }, list.map(entryRow), row('Total', cash(C.sum(list, (e) => e.amount)), 'sum')) : h('p', null, L.quiet.includes(d) ? 'Nothing spent that day.' : 'Nothing written for this day.'),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); App.draft = { ...blankDraft(), date: d }; App.refocus = true; go('today'); } }, 'Add a line'),
      !list.length && !L.quiet.includes(d) && d >= L.started && h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); quietDay(d); } }, 'I spent nothing')),
  ]);
}

// ---------- the seven habits ----------
function habitText(x, L) {
  const k = L.months[App.today.slice(0, 7)].kaizen;
  switch (x.id) {
    case 'kakeibo': return `${x.n} of the last 7 days written`;
    case 'hachibu': return x.rest ? 'Resting while income is low' : x.of ? `${x.n} of ${count(x.of, 'payday')} moved this month` : 'No payday left this month';
    case 'kaizen': return !k ? 'No step chosen yet' : x.state === 'missed' ? 'Slipped. Next month is a new step.' : kaizenText(k);
    case 'mottainai': return x.n ? `${x.n} let go, repaired or sold this month` : 'Nothing let go, repaired or sold yet';
    case 'shoshin': return `${x.n} of ${x.of} ideas in your own words`;
    case 'gaman': return x.done ? 'Your letter is written' : 'Write your letter before the next fall';
    default: return L.craft.name ? `${x.n} of the last 7 days practised` : 'Name your craft';
  }
}
function habitsPart(L) {
  const list = C.habits(L, App.today);
  const fresh = App.freshHabit; App.freshHabit = null;
  return partAt('habits', `Seven habits, ${list.filter((x) => x.done).length} stamped`, h('ul', { class: 'habits' }, list.map((x) => {
    const m = HABITS.find((y) => y.id === x.id);
    return h('li', null, h('button', { type: 'button', onclick: () => habitCard(m) }, stamp(m.kanji, x.done, fresh === x.id), h('span', null, h('b', null, m.name), h('span', null, habitText(x, L)))));
  })));
}
function habitCard(m) {
  const page = { ledger: 'Ledger', wants: 'Wants', goals: 'Goals', craft: 'Craft' }[m.go];
  openCard(`${m.name}: ${m.rule[0].toLowerCase()}${m.rule.slice(1)}`, [h('p', null, m.why), page && h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); go(m.go, m.id); } }, `Go to ${page}`)]);
}

function seasonPart(L) {
  const n = C.seasonNotes(App.today, L.settings.province, L.home.on && !L.home.fhsa)[0];
  if (!n) return null;
  const to = { wants: ['Open Wants', () => go('wants')], goals: ['Open Goals', () => go('goals')], yearly: ['Open yearly costs', () => go('ledger', 'yearly')], bills: ['Open bills', () => go('ledger', 'bills')], moneyin: ['A refund came in', moneyInCard] }[n.go];
  return part('This time of year', h('p', null, n.text), h('button', { type: 'button', class: 'quiet', onclick: to[1] }, to[0]));
}
