// The everyday account: what the bank shows, what is in it by now, and whether it lasts until the next pay.
'use strict';

function bankPart(L) {
  const b = C.bankNow(L, App.today), x = b && C.bankAhead(L, App.today), old = b && b.now === null, have = C.savings(L), tap = (cls, text, f) => h('button', { type: 'button', class: cls, onclick: f }, text);
  const savings = h('ul', { class: 'rows', style: 'margin-top:12px' }, h('li', null, h('button', { type: 'button', class: 'row', onclick: () => bankCard() },
    h('span', null, 'Savings account', CHANGE(), x && x.savings !== have && h('span', { class: 'sub small', style: 'display:block' }, `${cashText(x.savings)} by ${shortDay(x.to)}, with what goes into it`)), cash(have))));
  if (!b || old) return partAt('bank', 'In the bank', h('p', { class: 'sub' }, old ? `The balance from ${fullDay(b.on)} no longer says much: nothing was written here for a whole month since, so what you spent is missing. Pay and bills start again from the balance you type now.` : 'Copy what your account shows, once. From there your pay goes in on payday, rent and other bills come off on their days, and what you write comes off right away.'),
    savings, h('div', { class: 'line', style: 'margin-top:14px' }, tap('go', old ? 'Type my balance' : 'Add my balance', () => bankCard())));
  const on = b.on === App.today ? 'today' : `on ${shortDay(b.on)}`, card = L.debts.filter((d) => L.bank.at(-1).cards[d.id] > 0).map(called), pay = C.duePaydays(L, App.today)[0], ask = pay && pay.move > 0 && paydayAsk(L, pay);
  return partAt('bank', 'In the bank', h('span', { class: 'figure' }, cash(b.now)),
    h('p', { class: 'sub' }, b.moves.length ? `You typed ${cashText(b.said)} ${on}. Pay, bills and what you wrote since then are in it.` : `Typed ${on}. Pay goes in on payday and bills come off on their days, by themselves. What you write comes off right away${L.debts.some((d) => d.limit) ? ', unless you paid it with a card' : ''}.`, C.daysBetween(b.on, App.today) > 21 && ' That is a while ago, so have a look at the bank again.'),
    ask && h('div', { class: 'inset stack', style: 'margin:14px 0' }, h('p', null, h('b', null, ask.title), '. ', ask.text), h('div', { class: 'line' }, ask.buttons)),
    gapPart(b),
    b.cards > 0 && h('p', null, cash(b.cards), ` of it goes to ${card.join(' and ') || 'a card'}, for what you bought with it.`),
    x && lastsPart(L, x),
    b.moves.length > 0 && h('div', { style: 'margin:14px 0' }, panel('since', `In and out since ${shortDay(b.on)}`, h('ul', { class: 'rows' }, row(['Typed', h('span', { class: 'tag' }, shortDay(b.on))], cash(b.said)),
      b.moves.map((e) => flow(e, e.date === App.today ? 'today' : shortDay(e.date), e.kind === 'saved' && 'added to your savings account')), row('In it now', cash(b.now), 'sum')))),
    L.lean && h('p', { class: 'sub' }, 'What comes in during lean months isn’t counted here, so type the balance again when it lands.'),
    savings, h('div', { class: 'line', style: 'margin-top:14px' }, tap('alt', 'Update the balance', () => bankCard()), tap('alt', 'Move money', overCard)));
}
// One line of a statement: what went in or out, and what is left after it.
const flow = (e, tag, more) => h('li', null, h('span', null, h('span', { class: 'hand' }, e.name), tag && h('span', { class: 'tag' }, tag), more && h('span', { class: 'sub small', style: 'display:block' }, more)),
  h('span', { style: 'flex:none;text-align:end' }, e.amount > 0 && '+', cash(e.amount), h('span', { style: 'display:block' }, h('span', { class: e.left < 0 ? 'mark small' : 'sub small' }, `= ${cashText(e.left)}`))));

// ---------- does it last? ----------
function lastsPart(L, x) {
  const at = (d) => (d === App.today ? 'today' : `around ${shortDay(d)}`), last = C.periodOf(App.today).end, short = Math.ceil(-x.low.amount), have = C.savings(L), s = x.lasts;
  const pace = `about ${cashText(round(x.day))} a day${x.low.date > last && round(x.day) !== round(x.nextDay) ? ` until ${shortDay(last)} and ${cashText(round(x.nextDay))} after that` : ''}`;
  const tag = (e) => (e.kind === 'card' ? 'when it is paid' : e.kind === 'yearly' ? `in ${inMonth(e.date.slice(0, 7))}` : e.kind === 'spend' ? null : e.date === App.today ? 'today' : shortDay(e.date));
  const more = (e) => (e.kind === 'spend' ? `A guess: about ${cashText(round(-e.amount / e.days))} a day for ${count(e.days, 'day')}, to ${shortDay(e.date)}` : e.kind !== 'saved' ? null : !e.amount ? `The plan is ${cashText(e.plan)}, but the account needs it until the next pay`
    : `Savings account: ${cashText(e.saved)}${-e.amount < e.plan ? `. The plan is ${cashText(e.plan)}, but the account needs the rest` : ''}`);
  const until = s && (s.until ? `your pay on ${shortDay(s.until)}` : shortDay(x.to)), enough = s && Math.floor(s.day);
  return [s ? h('p', null, h('span', { class: 'mark' }, `It runs short ${at(x.out)}.`), ` ${x.low.date === App.today ? 'About' : `By ${shortDay(x.low.date)} about`} ${cashText(short)} is missing${x.hold > 0 ? `, even when the ${cashText(x.hold)} for savings stays in it` : ''}. That counts on ${pace} for food, gas, shopping and so on. `,
      enough > 0 ? h('b', null, `${s.from > App.today ? `From ${shortDay(s.from)}, about` : 'About'} ${cashText(enough)} a day would last until ${until}.`) : `The bills alone take more than there is before ${until}.`,
      ` You can also ask to pay a bill after payday, or ${have >= short ? `cover it from your savings of ${cashText(round(have))}` : 'move something over in time'}.`)
    : h('p', null, 'Its lowest point is about ', h('span', { class: 'mark' }, cash(round(x.low.amount))), `, ${at(x.low.date)}. That counts on ${pace} for food, gas, shopping and so on${x.hold > 0 ? `, and with ${cashText(x.hold)} of the money for savings left in it` : ''}.`),
  h('div', { style: 'margin:14px 0' }, panel('ahead', `In and out until ${shortDay(x.to)}`, h('ul', { class: 'rows' }, row('In it now', cash(x.now)),
    x.steps.map((e) => flow(e, tag(e), more(e))), row(`On ${shortDay(x.to)}, about`, cash(round(x.end)), 'sum')))),
  x.missing > 0 && h('p', { class: 'sub small' }, `${x.missing === 1 ? 'One bill has' : `${x.missing} bills have`} no day yet, so ${x.missing === 1 ? 'it counts' : 'they count'} on the 1st. `, h('button', { type: 'button', class: 'quiet', onclick: daysCard }, x.missing === 1 ? 'Set the day' : 'Set the days'))];
}

// ---------- from the one account to the other ----------
function overCard() {
  const have = C.savings(App.state()), due = C.duePaydays(App.state(), App.today)[0], n = moneyBox(due ? due.move : 0), said = h('small', { class: 'oops', role: 'alert' }), box = field('How much', n);
  const mine = h('input', { type: 'checkbox', checked: true }), fromPay = due && due.move > 0 && tickLine(mine, `It is the part of my pay from ${day(due.on)} that goes to savings`);
  let way = 'into';
  box.append(said);
  openCard('Move money between your accounts', form(() => {
    const a = n.read(), over = way === 'out' && a > have;
    n.input.classList.toggle('bad', a === null || over);
    said.textContent = over ? `There is ${cashText(have)} in your savings.` : '';
    if (a === null || over) return;
    closeCard();
    if (way === 'into' && fromPay && mine.checked) stampPay(due, due.came, a);
    else change((X) => C.moveOver(X, way === 'into' ? a : -a, App.today), way === 'into' ? `${cashText(a)} went into your savings account.` : `${cashText(a)} went back to your everyday account.`);
  }, h('p', { class: 'sub' }, 'Move it in your bank’s app, then write it here. It leaves one account and arrives in the other. It isn’t spending, so what is left for today stays the same.'),
  have > 0 && choices([['into', 'Into savings'], ['out', 'Out of savings']], way, (v) => { way = v; said.textContent = ''; if (fromPay) fromPay.hidden = v === 'out'; }, 'Which way'), box, fromPay, h('button', { class: 'go' }, 'I moved it')));
}

// ---------- typing what the bank shows ----------
function bankCard() {
  const L = App.state(), b = C.bankNow(L, App.today), oops = h('p', { class: 'oops', role: 'alert' });
  const n = moneyBox(0, { oninput: () => { oops.textContent = ''; } }), below = h('input', { type: 'checkbox' }), saved = moneyBox(Math.max(0, C.savings(L)), { placeholder: '0' }), was = saved.input.value;
  const cards = L.debts.filter((d) => d.limit && d.full).map((d) => ({ d, had: C.owed(d, App.today), box: moneyBox(C.owed(d, App.today), { placeholder: '0' }) }));
  const asks = C.bankToday(L, App.today).map((x) => ({ x, box: h('input', { type: 'checkbox', checked: x.in }) })), keys = (early, on) => asks.filter((y) => y.x.early === early && y.box.checked === on).map((y) => y.x.key);
  const save = () => {
    const a = C.parseBalance(n.input.value), moved = saved.input.value !== was, only = moved && !n.input.value.trim(), kept = saved.read(true), owe = cards.map((c) => c.box.read(true));
    n.input.classList.toggle('bad', a === null && !only);
    if (a === null && !only) { oops.textContent = 'Type what the everyday account shows. Zero is fine too.'; n.input.focus(); return; }
    if (kept === null || owe.includes(null)) return;
    const write = (X) => {
      cards.forEach((c, i) => { if (owe[i] !== c.had) C.cardBalance(X, c.d.id, owe[i], App.today); });
      if (only) return C.readSavings(X, kept);
      const missed = C.readBank(X, below.checked ? -Math.abs(a) : a, App.today, keys(false, false), keys(true, true), moved ? kept : undefined);
      X.bank.at(-1).at = new Date().toTimeString().slice(0, 5); // Apple Pay says when a payment was, so it is known whether this had it already
      return missed;
    };
    const X = structuredClone(L), off = write(X), over = !only && X.savings.length > L.savings.length && X.savings.at(-1);
    closeCard();
    change(write, only ? 'Savings corrected.' : over ? `${cashText(over.amount)} went ${over.kind === 'moved' ? 'into' : 'out of'} your savings account. Nothing is missing.` : off === null ? 'Written. It goes along from here.' : Math.abs(off) < 1 ? 'It matches what you wrote down. Nothing is missing.' : 'Written.');
    go('ledger', 'bank');
  };
  openCard('What your bank shows', form(save, h('p', { class: 'sub' }, 'Write down what you spent today first. What you write after this comes off the balance.'),
    field('Everyday account', n, b && b.now !== null ? `By what is written here it should be about ${cashText(b.now)}.` : 'Where your pay comes in and your bills go out.'), tickLine(below, 'It is overdrawn, so below zero'),
    asks.length > 0 && h('div', null, h('p', { class: 'sub' }, 'Does it show this already?'), asks.map(({ x, box }) => tickLine(box, `${x.name}, ${cashText(Math.abs(x.amount))}, ${x.on === App.today ? `${x.amount > 0 ? 'in' : 'out'} today` : `due ${day(x.on)}`}`))),
    cards.map(({ d, box }) => field(`On ${called(d)} right now`, box, 'You pay it in full, so that much of the balance is spoken for.')),
    field('Savings account', saved, 'What you move on payday is added by itself. Correct it here when the bank shows something else.'), oops,
    h('div', { class: 'line' }, h('button', { class: 'go' }, 'Save'), b && h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((X) => { X.bank = []; }, 'The balance is gone. Your lines stay.'); } }, 'Remove the balance'))));
}

// ---------- when the bank says something else ----------
function gapPart(b) {
  if (b.off === null || b.ok || Math.abs(b.off) < 1) return null;
  const n = cashText(Math.abs(b.off)), less = b.off < 0, over = Math.abs(b.over) >= 1;
  return h('div', { class: 'inset stack', style: 'margin:14px 0', role: 'status' },
    h('p', null, h('b', null, less ? `${n} less than what you wrote adds up to. ` : `${n} more than what you wrote adds up to. `), less ? `Something isn’t written down${App.state().taps.last ? ', maybe a payment with Apple Pay you didn’t bring in yet' : ''}, or you took out cash.` : 'Something went on a card, money came in, or a bill or a move to savings hasn’t gone through yet.',
      over && ` Your savings account ${less ? 'gained' : 'lost'} ${cashText(Math.abs(b.over))} since then.`,
      less && b.paid > 0 && ` You also paid ${cashText(b.paid)} on a card for things you wrote earlier. If you bought them before the last balance, that is it, and nothing is missing.`),
    h('div', { class: 'line' }, over && h('button', { type: 'button', class: 'go', onclick: () => change((X) => C.wentOver(X, App.today), `${cashText(Math.abs(b.over))} went ${less ? 'into' : 'out of'} your savings account.`) }, less ? 'It went to savings' : 'It came from savings'),
      less ? h('button', { type: 'button', class: over ? 'alt' : 'go', onclick: () => gapCard(b) }, 'Write what it was') : h('button', { type: 'button', class: 'alt', onclick: () => moneyInCard({ on: b.on, n: b.off }) }, 'Money came in'),
      less && C.gapBills(App.state()).length > 0 && h('button', { type: 'button', class: 'alt', onclick: gapBillsCard }, 'A bill went up'),
      less && App.state().taps.last && h('button', { type: 'button', class: 'alt', onclick: tapsCard }, 'Bring in Apple Pay'),
      h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => { X.bank.at(-1).ok = true; }) }, 'Leave it')));
}
// A bill that costs more than it says here is the quiet kind of gap, so the ones that went out in between are named.
function gapBillsCard() {
  const L = App.state();
  openCard('Which bill went up?', [h('p', { class: 'sub' }, 'These went out since the last balance. Your bank’s app shows what each one really was.'), h('ul', { class: 'rows' }, C.gapBills(L).map((x) => cardRow(x.name, `${cashText(L.bills.find((b) => b.id === x.id).amount)} until now`, () => { closeCard(); change((X) => C.billWasMore(X, x.id, App.today), `${x.name} is ${cashText(x.now)} now, and the balance matches.`); }, h('span', null, cash(x.now), h('span', { class: 'tag' }, 'now')))))], true);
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
