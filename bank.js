// The everyday account: what the bank shows, what is in it by now, and whether it lasts until the next pay.
'use strict';

function bankPart(L) {
  const b = C.bankNow(L, App.today), x = b && C.bankAhead(L, App.today), old = b && b.now === null;
  const savings = h('ul', { class: 'rows', style: 'margin-top:12px' }, h('li', null, h('button', { type: 'button', class: 'row', onclick: () => bankCard() }, h('span', null, 'Savings account', CHANGE()), cash(C.savings(L)))));
  if (!b || old) return partAt('bank', 'In the bank', h('p', { class: 'sub' }, old ? `The balance from ${fullDay(b.on)} no longer says much: the ledger stayed closed for a whole month since.` : 'Copy what your account shows, once. From there it goes along with what you write, your pay and your bills, and you see if it lasts until the next payday.'),
    savings, h('div', { class: 'line', style: 'margin-top:14px' }, h('button', { type: 'button', class: 'go', onclick: () => bankCard() }, old ? 'Type my balance' : 'Add my balance')));
  const on = b.on === App.today ? 'today' : `on ${shortDay(b.on)}`, card = L.debts.filter((d) => L.bank.at(-1).cards[d.id] > 0).map(called), pay = C.duePaydays(L, App.today).find((c) => c.date > b.on || (c.date === b.on && L.bank.at(-1).wait.includes('pay')));
  return partAt('bank', 'In the bank', h('span', { class: 'figure' }, cash(b.now)),
    h('p', { class: 'sub' }, b.moves.length ? `You typed ${cashText(b.said)} ${on}. The rest follows from what is written here.` : `Typed ${on}. From here it goes along with what you write.`, C.daysBetween(b.on, App.today) > 21 && ' That is a while ago, so have a look at the bank again.'),
    gapPart(b),
    b.cards > 0 && h('p', null, cash(b.cards), ` of it goes to ${card.join(' and ') || 'a card'}, for what you bought with it.`),
    pay && h('p', null, `Your pay from ${day(pay.date)} joins once you stamp it. `, h('button', { type: 'button', class: 'quiet', onclick: () => go('today', 'next') }, 'Go to it')),
    x && lastsPart(L, x),
    L.lean && h('p', { class: 'sub' }, 'What comes in during lean months isn’t counted here, so type the balance again when it lands.'),
    savings, h('div', { class: 'line', style: 'margin-top:14px' }, h('button', { type: 'button', class: 'alt', onclick: () => bankCard() }, 'Update the balance')));
}

// ---------- does it last? ----------
function lastsPart(L, x) {
  const at = (d) => (d === App.today ? 'today' : `around ${shortDay(d)}`), last = C.periodOf(App.today).end, short = Math.ceil(-x.low.amount), have = C.savings(L);
  const pace = `about ${cashText(round(x.day))} a day${x.low.date > last && round(x.day) !== round(x.nextDay) ? ` until ${shortDay(last)} and ${cashText(round(x.nextDay))} after that` : ''}`;
  const said = (e) => (e.kind === 'card' ? 'when it is paid' : e.kind === 'yearly' ? `in ${inMonth(e.date.slice(0, 7))}` : e.date === App.today ? 'today' : shortDay(e.date));
  return [x.out ? h('p', null, h('span', { class: 'mark' }, `It runs short ${at(x.out)}.`), ` ${x.low.date === App.today ? 'About' : `By ${shortDay(x.low.date)} about`} ${cashText(short)} is missing, with ${pace} for everyday things. Spend less until then, ask to pay a bill after payday, or ${have >= short ? `cover it from your savings of ${cashText(round(have))}` : 'move something over in time'}.`)
    : h('p', null, x.events.some((e) => e.kind === 'pay' && e.date === App.today) ? 'With that pay in it, its lowest point is about ' : 'Its lowest point is about ', h('span', { class: 'mark' }, cash(round(x.low.amount))), `, ${at(x.low.date)}. That is with ${pace} for everyday things.`),
  h('div', { style: 'margin:14px 0' }, panel('ahead', `In and out until ${shortDay(x.to)}`, h('ul', { class: 'rows' }, row('In it now', cash(x.now)),
    x.events.map((e) => row([h('span', { class: 'hand' }, e.name), h('span', { class: 'tag' }, said(e))], e.amount > 0 ? h('span', null, '+', cash(e.amount)) : cash(e.amount))),
    row(['Everyday things', h('span', { class: 'tag' }, count(C.daysBetween(App.today, x.to) + 1, 'day'))], cash(-x.spend)), row(`On ${shortDay(x.to)}, about`, cash(round(x.end)), 'sum')))),
  x.missing > 0 && h('p', { class: 'sub small' }, `${x.missing === 1 ? 'One bill has' : `${x.missing} bills have`} no day yet, so ${x.missing === 1 ? 'it counts' : 'they count'} on the 1st. `, h('button', { type: 'button', class: 'quiet', onclick: daysCard }, x.missing === 1 ? 'Set the day' : 'Set the days'))];
}

// ---------- typing what the bank shows ----------
function bankCard() {
  const L = App.state(), b = C.bankNow(L, App.today), oops = h('p', { class: 'oops', role: 'alert' });
  const n = moneyBox(0, { oninput: () => { oops.textContent = ''; } }), below = h('input', { type: 'checkbox' }), saved = moneyBox(Math.max(0, C.savings(L)), { placeholder: '0' }), was = saved.input.value;
  const cards = L.debts.filter((d) => d.limit && d.full).map((d) => ({ d, had: C.owed(d, App.today), box: moneyBox(C.owed(d, App.today), { placeholder: '0' }) }));
  const today = C.bankToday(L, App.today).map((x) => ({ x, box: h('input', { type: 'checkbox', checked: true }) }));
  const save = () => {
    const a = C.parseBalance(n.input.value), moved = saved.input.value !== was, only = moved && !n.input.value.trim(), kept = saved.read(true), owe = cards.map((c) => c.box.read(true));
    n.input.classList.toggle('bad', a === null && !only);
    if (a === null && !only) { oops.textContent = 'Type what the everyday account shows. Zero is fine too.'; n.input.focus(); return; }
    if (kept === null || owe.includes(null)) return;
    const write = (X) => {
      cards.forEach((c, i) => { if (owe[i] !== c.had) C.cardBalance(X, c.d.id, owe[i], App.today); });
      if (moved) C.readSavings(X, kept);
      return only ? null : C.readBank(X, below.checked ? -Math.abs(a) : a, App.today, today.filter((y) => !y.box.checked).map((y) => y.x.key));
    };
    const off = write(structuredClone(L));
    closeCard();
    change(write, only ? 'Savings corrected.' : off === null ? 'Written. It goes along from here.' : Math.abs(off) < 1 ? 'It matches what you wrote down. Nothing is missing.' : 'Written.');
    go('ledger', 'bank');
  };
  openCard('What your bank shows', form(save, h('p', { class: 'sub' }, 'Write down what you spent today first. What you write after this comes off the balance.'),
    field('Everyday account', n, b && b.now !== null ? `By what is written here it should be about ${cashText(b.now)}.` : 'Where your pay comes in and your bills go out.'), tickLine(below, 'It is overdrawn, so below zero'),
    today.length > 0 && h('div', null, h('p', { class: 'sub' }, 'Does it show this already?'), today.map(({ x, box }) => tickLine(box, `${x.name}, ${cashText(Math.abs(x.amount))}, ${x.amount > 0 ? 'in' : 'out'} today`))),
    cards.map(({ d, box }) => field(`On ${called(d)} right now`, box, 'You pay it in full, so that much of the balance is spoken for.')),
    field('Savings account', saved, 'Each payday you stamp adds to it. Correct it here when the bank shows something else.'), oops,
    h('div', { class: 'line' }, h('button', { class: 'go' }, 'Save'), b && h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((X) => { X.bank = []; }, 'The balance is gone. Your lines stay.'); } }, 'Remove the balance'))));
}

// ---------- when the bank says something else ----------
function gapPart(b) {
  if (b.off === null || b.ok || Math.abs(b.off) < 1) return null;
  const n = cashText(Math.abs(b.off)), less = b.off < 0;
  return h('div', { class: 'inset stack', style: 'margin:14px 0', role: 'status' },
    h('p', null, h('b', null, less ? `${n} less than what you wrote adds up to. ` : `${n} more than what you wrote adds up to. `), less ? 'Something isn’t written down, or you took out cash.' : 'Something went on a card, money came in, or savings you stamped are still in it.',
      less && b.paid > 0 && ` You also paid ${cashText(b.paid)} on a card for things you wrote earlier. If you bought them before the last balance, that is it, and nothing is missing.`),
    h('div', { class: 'line' }, less ? h('button', { type: 'button', class: 'go', onclick: () => gapCard(b) }, 'Write what it was') : h('button', { type: 'button', class: 'alt', onclick: () => moneyInCard({ on: b.on, n: b.off }) }, 'Money came in'),
      h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => { X.bank.at(-1).ok = true; }) }, 'Leave it')));
}
function gapCard(b) {
  const most = -b.off, n = moneyBox(most), said = h('small', { class: 'oops', role: 'alert' }), kind = h('select', { onchange: () => { kind.told = true; } }, C.CATS.filter((c) => c.id !== 'debt').map((c) => h('option', { value: c.id, selected: c.id === 'forgotten' }, c.name)));
  const note = h('input', { type: 'text', maxlength: 80, placeholder: 'Haircut, coffee, parking', oninput: () => { const g = C.guessCat(note.value, App.state()); if (!kind.told) kind.value = g || 'forgotten'; } }), box = field('How much', n);
  box.append(said);
  openCard('What was it?', form(() => {
    const a = n.read(), over = a > most;
    n.input.classList.toggle('bad', a === null || over);
    said.textContent = over ? `Only ${cashText(most)} is missing.` : '';
    if (a === null || over) return;
    closeCard();
    change((X) => C.writeGap(X, App.today, { amount: a, cat: kind.value, note: note.value.trim() || 'The bank had less', ...(kind.value === 'car' ? { car: C.carKind(note.value) || 'other' } : {}) }), a < most ? `Written. ${cashText(C.r2(most - a))} is still open.` : 'Written. Now it matches.');
  }, box, field('What for, if you remember', note), field('Kind', kind), h('p', { class: 'sub small' }, `It is written for ${day(b.on)}, the day of the balance, and the balance stays what the bank said. If you know the real day, write it on Today with that date instead: that closes the gap too.`), h('button', { class: 'go' }, 'Write it down')));
}

// ---------- the day each bill goes out ----------
const dayPick = (on) => h('select', null, h('option', { value: '' }, 'Not sure'), DAYS.map((d) => h('option', { value: d, selected: d === on }, nth(d))));
function daysCard() {
  const list = App.state().bills.filter((b) => b.amount > 0).map((b) => ({ b, box: dayPick(b.day) }));
  openCard('When do they go out?', [h('p', { class: 'sub' }, 'The day of the month the money leaves your account. Your last statement has them all.'), form(() => {
    closeCard();
    change((X) => { for (const { b, box } of list) X.bills.find((y) => y.id === b.id).day = Number(box.value) || null; }, 'Days written down.');
    go('ledger', 'bank');
  }, h('div', { class: 'grid2' }, list.map(({ b, box }) => field(b.name, box))), h('button', { class: 'go' }, 'Save'))], true);
}
