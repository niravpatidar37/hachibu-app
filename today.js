// Today: how much is left, write it down, and the one thing to do next.
'use strict';

App.pages.today = () => {
  const L = App.state();
  const v = C.monthView(L, App.today.slice(0, 7), App.today);
  return h('div', { class: 'two home' },
    h('div', null, nowPart(L, v), writePart(L, v), linesPart(L), habitsPart(L)),
    h('div', null, nextPart(L, v), monthPart(L, v), seasonPart(L)));
};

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
        v.partial && h('p', { class: 'sub small' }, `A short first page: you started on ${shortDay(v.from)}.`),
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
const blankDraft = () => ({ amount: '', note: '', cat: null, picked: false, date: App.today });
function writePart(L) {
  const d = App.draft || (App.draft = blankDraft());
  const oops = h('p', { class: 'oops', role: 'alert' });
  const boxes = digitBoxes(d.amount, (x) => { d.amount = x; oops.textContent = ''; }, 'How much, in dollars');
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Kind of spending' });
  const paint = () => { for (const b of chips.children) b.setAttribute('aria-pressed', String(b.value === d.cat)); };
  for (const c of C.CATS.filter((x) => x.id !== 'forgotten' && x.id !== 'debt')) chips.append(h('button', { type: 'button', class: 'chip', value: c.id, onclick: () => { d.cat = c.id; d.picked = true; oops.textContent = ''; paint(); } }, c.name));
  const note = h('input', { type: 'text', id: 'note', maxlength: 80, autocomplete: 'off', placeholder: 'What was it for?', 'aria-label': 'What was it for?', value: d.note, oninput: () => {
    d.note = note.value;
    if (!d.picked) { d.cat = C.guessCat(d.note, App.state()); paint(); }
  } });
  paint();
  const submit = () => {
    const n = C.parseAmount(d.amount);
    if (n === null) { oops.textContent = 'Write the amount first.'; boxes.input.focus(); return; }
    if (!d.cat) { oops.textContent = 'Pick what kind of spending it was.'; return; }
    const e = { id: C.uid(), date: d.date, amount: n, note: d.note.trim(), cat: d.cat };
    App.draft = blankDraft();
    App.echo = e;
    App.refocus = window.matchMedia('(min-width: 821px)').matches;
    if (!App.refocus) document.activeElement?.blur(); // on a phone, put the keyboard away so the new number can be seen
    change((X) => X.entries.push(e));
  };
  const nothing = d.date === App.today && !C.isWritten(L, App.today);
  return part(d.date === App.today ? 'Write it down' : `Write it down for ${day(d.date)}`,
    form(submit, h('div', { class: 'stack' },
      h('div', { class: 'line', style: 'gap:14px 24px' }, boxes, h('div', { style: 'flex:1 1 200px' }, note)),
      chips, oops,
      h('div', { class: 'line' }, h('button', { class: 'go' }, 'Write it down'),
        nothing && h('button', { type: 'button', class: 'alt', onclick: () => quietDay(App.today) }, 'I spent nothing today'),
        d.date !== App.today && h('button', { type: 'button', class: 'alt', onclick: () => { App.draft = blankDraft(); draw(); } }, 'Back to today'),
        h('button', { type: 'button', class: 'quiet', onclick: otherCard }, 'Something else happened')))),
    echoLine(L));
}
const quietDay = (d) => { App.fresh = d; change((L) => { if (!L.quiet.includes(d)) L.quiet.push(d); }, `${cap(day(d))}: nothing spent.`); };

function echoLine(L) {
  const e = App.echo;
  if (!e || !L.entries.some((x) => x.id === e.id)) return null;
  const c = C.catOf(e.cat);
  const r = C.echo(L, e.cat, App.today);
  if (c.kind === 'need' || r.count < 2) return h('p', { class: 'echo' }, 'Written: ', cash(e.amount), e.note && [' for ', h('span', { class: 'hand' }, e.note)], '.');
  return h('p', { class: 'echo' }, `${c.name}, last 7 days: `, h('span', { class: 'mark' }, cash(r.total)), ` in ${r.count} goes. A year like this is `, cash(r.yearly), '.');
}

function entryRow(e) {
  const from = e.src === 'savings' ? 'from savings' : e.src === 'jar' ? 'from its jar' : e.amount < 0 ? 'money back' : C.catOf(e.cat).name;
  return h('li', null, h('button', { type: 'button', class: 'row', onclick: () => editEntry(e) }, h('span', null, h('span', { class: 'hand' }, e.note || C.catOf(e.cat).name), h('span', { class: 'tag' }, from)), cash(e.amount)));
}
function linesPart(L) {
  const list = L.entries.filter((e) => e.date === App.today);
  if (!list.length) return L.quiet.includes(App.today) ? part('Today', h('p', null, 'Nothing spent today.')) : null;
  return part('Today', h('ul', { class: 'rows' }, list.slice().reverse().map(entryRow), list.length > 1 && row('Today', cash(C.sum(list, (e) => e.amount)), 'sum')));
}

function editEntry(e) {
  const amount = moneyBox(Math.abs(e.amount), { 'aria-label': 'Amount' });
  const note = h('input', { type: 'text', value: e.note, maxlength: 80 });
  const date = h('input', { type: 'date', value: e.date, max: App.today });
  const cat = h('select', null, C.CATS.filter((c) => c.id !== 'debt').map((c) => h('option', { value: c.id, selected: c.id === e.cat }, c.name)));
  const back = h('input', { type: 'checkbox', checked: e.amount < 0 });
  const remove = h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); change((L) => C.removeEntry(L, e.id), 'Line removed.'); } }, 'Remove this line');
  if (e.debt) return openCard(e.note, [h('p', null, cash(e.amount), ' sent ', day(e.date), '. Removing it puts it back on the loan.'), remove]);
  if (e.src) return openCard(e.note || 'A line', [h('p', null, cash(e.amount), e.src === 'savings' ? ' paid from savings ' : ' paid from its jar ', day(e.date), '. Removing it puts the money back.'), remove]);
  openCard('Change this line', form(() => {
    const n = amount.read();
    if (n === null || !date.value || date.value > App.today) return;
    closeCard();
    change((L) => Object.assign(L.entries.find((x) => x.id === e.id), { amount: back.checked ? -n : n, note: note.value.trim(), date: date.value, cat: cat.value }), 'Line changed.');
  }, field('Amount', amount), field('What it was for', note), field('Kind', cat), field('Date', date),
    h('label', { class: 'tick' }, back, 'This is money I got back'),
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
    case 'payday': {
      const c = step.cheque;
      const stampIt = (came, moved) => { App.freshHabit = 'hachibu'; change((X) => C.stampPayday(X, c.date, came, moved, App.today), moved ? `${cashText(moved)} set aside.` : 'Skipped this payday.'); };
      return box(['Payday: move ', cash(c.move), ' first'], c.extra ? `The cheque from ${day(c.date)} is this month’s extra one. You already live on the usual ones, so all of it can go.` : `The cheque from ${day(c.date)}. Send it to a separate account in your bank app, then stamp it here.`,
        go_('I moved it', () => stampIt(c.came, c.move)), alt('Other amounts', () => paydayCard(c)), h('button', { type: 'button', class: 'quiet', onclick: () => stampIt(c.came, 0) }, 'Skip this one'));
    }
    case 'want': {
      const w = step.want, n = C.daysOfMoney(w.price, v.usualDay);
      return box(['Still want the ', h('span', { class: 'hand' }, w.name), '?'], ['The wait is over. It costs ', cash(w.price), n ? `, or ${count(n, 'day')} of everyday money.` : '.'],
        go_('Let it go', () => change((X) => C.closeWant(X, w.id, 'kept', App.today), `Let go. ${cashText(w.price)} not spent.`)), alt('Buy it', () => buyCard(w)));
    }
    case 'freed': {
      const d = step.debt, end = (keep) => () => { App.freshEye = d.id; change((X) => C.finishDebt(X, d.id, keep, App.today), keep ? `Both eyes. ${cashText(d.pay.amount + d.plus)} now goes to your savings each time instead.` : 'Both eyes. Well done.'); go('ledger', 'debts'); };
      return h('section', { class: 'part next', id: 'next' }, h('div', { class: 'promise' }, daruma(false), h('div', null, h('h2', null, h('span', { class: 'hand' }, d.name), ' is paid off'), h('p', null, d.pay ? 'Paint the second eye. Your month is used to that payment, so keep it going, to yourself this time.' : 'Paint the second eye.'))),
        h('div', { class: 'line' }, d.pay && go_('Paint it, and save the payment', end(true)), (d.pay ? alt : go_)(d.pay ? 'Just paint it' : 'Paint it', end(false))));
    }
    case 'catchup': {
      const n = moneyBox(0, { 'aria-label': 'Everything that went out' });
      return box(`${step.days} blank days`, `It happens. Open your bank app and add up what went out since ${shortDay(step.from)}, apart from bills. One number is enough.`,
        h('div', { style: 'flex:1 1 140px' }, n), go_('Write one line', () => { const x = n.read(); if (x) change((X) => C.catchUp(X, x, App.today), 'Caught up.'); }), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => C.catchUp(X, 0, App.today), 'Starting fresh from today.') }, 'Start fresh'));
    }
    case 'yesterday': return box('Yesterday is blank', 'Do you remember what went out?', go_('Write it now', () => { App.draft = { ...blankDraft(), date: step.date }; App.refocus = true; draw(); }), alt('I spent nothing', () => quietDay(step.date)));
    case 'copy': return box('Save a copy of your ledger', 'It lives only on this device. Send a copy to your email or Drive, so a lost phone doesn’t take it along.', go_('Save a copy', download), alt('Ask me next week', () => App.store.mutate((X) => { X.nextCopy = C.addDays(App.today, 7); })));
    case 'kaizen': return box(`One small step for ${monthName(v.key, { month: 'long' })}`, 'Not a resolution. Something small enough that you will still be doing it on the 30th.', go_('Choose a step', kaizenCard));
    case 'write': return box('Nothing written yet today', 'As it happens, or all at once this evening. Both work.');
    case 'craft': return box(['Time for ', h('span', { class: 'hand' }, L.craft.name)], 'Your craft is the part of this plan with no ceiling.', go_(`Did ${L.craft.goal} minutes`, () => practise(L.craft.goal)), alt('Did 20', () => practise(20)));
    default: { const p = !L.lean && C.nextPayday(L, App.today); return box('That’s everything for today', p ? `Next payday is ${day(p)}.` : 'Close the book and enjoy the evening.'); }
  }
}
const practise = (min) => { App.freshHabit = 'shokunin'; change((L) => { L.craft.log[App.today] = (L.craft.log[App.today] || 0) + min; }, `${min} minutes of practice.`); };

function paydayCard(c) {
  const came = moneyBox(c.came), moved = moneyBox(c.move);
  came.input.addEventListener('input', () => { const n = C.parseAmount(came.input.value); if (n) moved.input.value = C.money(C.toMove(App.state().settings, n, c.extra)).digits; });
  openCard(`Payday, ${day(c.date)}`, form(() => {
    const a = came.read(), b = moved.read(true);
    if (a === null || b === null) return;
    closeCard(); App.freshHabit = 'hachibu';
    change((L) => C.stampPayday(L, c.date, a, b, App.today), `${cashText(b)} set aside.`);
  }, field('How much came in', came, 'Overtime, sick days, a smaller January cheque: write what really landed.'), field('How much you moved', moved, 'Filled in from your plan. Change it if you moved something else.'), h('button', { class: 'go' }, 'Stamp it')));
}

// ---------- the month as a stamp card ----------
function monthPart(L, v) {
  const lead = new Date(v.start + 'T00:00:00Z').getUTCDay();
  const cells = [];
  for (let i = 0; i < v.days; i++) {
    const d = C.addDays(v.start, i), mine = L.entries.some((e) => e.date === d), zero = L.quiet.includes(d);
    const future = d > App.today || d < L.started;
    cells.push(h('div', { class: (d === App.today ? 'today' : '') + (future ? 'future' : ''), style: i === 0 && lead ? `grid-column:${lead + 1}` : null },
      future ? null : h('button', { type: 'button', 'aria-label': `${when(d, { month: 'long', day: 'numeric' })}: ${mine ? 'written' : zero ? 'nothing spent' : 'blank'}`, onclick: () => dayCard(d) }, mine ? stamp('済', true, App.fresh === d) : zero ? stamp('0', true, App.fresh === d) : null),
      h('small', null, i + 1)));
  }
  App.fresh = null;
  return part(monthName(v.key), h('div', { class: 'month' }, ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => h('div', { class: 'dow', 'aria-hidden': 'true' }, d)), cells));
}
function dayCard(d) {
  const L = App.state(), list = L.entries.filter((e) => e.date === d);
  openCard(when(d, { weekday: 'long', month: 'long', day: 'numeric' }), [
    list.length ? h('ul', { class: 'rows' }, list.map(entryRow), row('Total', cash(C.sum(list, (e) => e.amount)), 'sum')) : h('p', null, L.quiet.includes(d) ? 'Nothing spent that day.' : 'Nothing written for this day.'),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); App.draft = { ...blankDraft(), date: d }; App.refocus = true; go('today'); } }, 'Add a line'),
      !list.length && !L.quiet.includes(d) && h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); quietDay(d); } }, 'I spent nothing')),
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
