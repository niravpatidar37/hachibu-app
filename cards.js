// The less ordinary days: money that isn't a paycheque, returns, emergencies, lost income.
// And the once-a-month page: the four kakeibo questions, and one kaizen step.
'use strict';

function otherCard() {
  const L = App.state();
  const item = cardRow, loan = C.openDebts(L, App.today).filter((d) => !C.carried(d)).sort((a, b) => b.rate - a.rate)[0];
  openCard('What happened?', h('ul', { class: 'rows' },
    item('Money came in', 'Tax refund, benefit, bonus, gift, side work', () => moneyInCard()),
    item('I paid with Apple Pay', 'Your iPhone writes every tap down, and here you bring them in', tapsCard),
    item('I shared a bill with friends', 'Who paid, your part, and who still owes whom', friendsCard),
    item('I got money back', 'A return, a refund', returnCard),
    item('I moved money to or from savings', 'From one of your accounts to the other', overCard),
    item('I cancelled a subscription', 'Or a bill changed or ended', () => { closeCard(); go('ledger', 'bills'); }),
    L.debts.filter((d) => C.carried(d) && C.owed(d, App.today) > 0).map((d) => item(`I paid ${called(d)}`, 'The minimum, another amount, or something extra', () => extraCard(d))),
    loan && item('I sent something extra to a loan', 'On top of the regular payment', () => extraCard(loan)),
    item('Something for the car', 'Gas, an oil change, brakes, tires, a repair', () => carCard()),
    item('An emergency', 'Pay it from savings, so the month survives', emergencyCard),
    L.lean ? item('I’m earning again', 'Bring back paydays and the plan', leanCard) : item('I lost income, or I’m on leave', 'Layoff, parental leave, illness, studies', leanCard),
    item('I got a raise or a new job', 'See what it does first. It starts on the payday you pick', () => tryCard('raise')),
    item('My paydays changed', 'Other days, or a smaller pay', () => openSettings()),
    item('A cost that comes once a year', 'Winter tires, gifts, a flight home', () => yearlyCard())));
}

// Every part of the app and where it lives, so nothing has to be searched for.
const WHERE = [
  ['Every day', [['What is left for today', () => go('today')], ['Write down what you spent, today or earlier', () => go('today', 'write')], ['Payments with Apple Pay', () => tapsCard()], ['Shared with friends', friendsCard], ['The next thing to do', () => go('today', 'next')], ['Money in, a refund, an emergency, lost income', otherCard], ['The month as a stamp card', () => go('today', 'stamps')], ['The seven habits', () => go('today', 'habits')]]],
  ['The month', [['Four questions', openMonth], ['Where it went', () => go('ledger', 'where')], ['What rose and what fell', () => go('ledger', 'back')], ['In the bank, and if it lasts', () => go('ledger', 'bank')], ['Type my bank balance', () => bankCard()], ['Move money to or from savings', () => overCard()], ['Bills: add, change, cancel', () => go('ledger', 'bills')], ['When bills renew', () => renewMonths()], ['Costs that come once a year', () => go('ledger', 'yearly')], ['One small step', () => go('ledger', 'kaizen')]]],
  ['Debt', [['What you owe', () => go('ledger', 'debts')], ['What each payment does', () => go('ledger', 'each')], ['Change or remove a debt', () => go('ledger', 'each')], ['Every payment to the last one', () => go('ledger', 'years')], ['Four Japanese ways to be done sooner', () => go('ledger', 'sooner')], ['Before you send extra', () => go('ledger', 'rules')]]],
  ['Credit score', [['Where it stands', () => go('ledger', 'credit')], ['The plan to lift it', () => go('ledger', 'plan')], ['Your cards, interest and minimum', () => go('ledger', 'cards')], ['What else can help', () => go('ledger', 'also')]]],
  ['Car', [['Gas, oil, brakes: each on its own', () => go('ledger', 'car')], ['What it needs next', () => go('ledger', 'service')], ['How much gas it uses', () => go('ledger', 'fuel')], ['Write a car cost', () => carCard()]]],
  ['Before you buy', [['Repair it, wait, or let it go', () => go('wants')], ['What you didn’t spend', () => go('wants', 'kept')], ['Sell what you don’t use', () => go('wants', 'sold')]]],
  ['Goals', [['What you own minus what you owe', () => go('goals', 'worth')], ['Try a raise, a rent or a car first', () => go('goals', 'try')], ['A first home', () => go('goals', 'home')], ['Stop working', () => go('goals', 'free')], ['Where the next dollar goes', () => go('goals', 'order')], ['Understand it before you invest', () => go('goals', 'shoshin')], ['When markets fall', () => go('goals', 'gaman')], ['Your craft, and a raise', () => go('craft')]]],
  ['Your ledger', [['Pay, raise, percent to save', () => openSettings()], ['Colours and dark mode', () => openSettings('Colours')], ['Passcode', () => openSettings('Passcode')], ['Save or restore a copy', () => openSettings('Your data')], ['How new versions arrive', () => openSettings('New versions')], ['What Hachibu means', nameCard]]],
];
function whereCard() {
  openCard('Where is everything?', WHERE.map(([title, list]) => h('div', null, h('h2', { style: 'margin-bottom:8px' }, title), h('div', { class: 'chips' }, list.map(([text, f]) => h('button', { type: 'button', class: 'chip', onclick: () => { closeCard(); f(); } }, text))))), true);
}

const KINDS = [['tax', 'Tax refund', 1], ['benefit', 'Benefit', 0.2], ['bonus', 'Bonus', 1], ['gift', 'Gift', 1], ['side', 'Side work', 1], ['other', 'Something else', 0.2]];
function moneyInCard(gap) { // `gap`: money the bank showed already, `n` of it `on` a day
  let kind = gap ? 'other' : 'tax';
  const n = moneyBox(gap ? gap.n : 0), aside = moneyBox(0), hint = h('small');
  const say = { tax: 'You already live without it, so all of it can go to savings.', benefit: 'The Groceries and Essentials Benefit, child benefit, Trillium. Use most of it for what it is meant for.', bonus: 'Your life already runs on your pay. A bonus can go straight past it.', gift: 'Keep a little to enjoy if you like.', side: 'No tax is taken off side work. Keep about a quarter of it untouched for April.', other: 'Set a share aside before the rest gets spent.' };
  const fill = () => { const v = C.parseAmount(n.input.value); if (v) aside.input.value = C.money(round(v * KINDS.find((k) => k[0] === kind)[2])).digits; hint.textContent = say[kind]; };
  n.input.addEventListener('input', fill); fill();
  const asideField = field('How much to set aside', aside); asideField.append(hint);
  openCard('Money came in', form(() => {
    const a = n.read(), b = aside.read(true);
    if (a === null || b === null || b > a) { aside.input.classList.toggle('bad', b > a); return; }
    closeCard();
    change((L) => { const id = C.moneyIn(L, { kind, amount: a, aside: b }, gap ? gap.on : App.today); if (gap) C.inBalance(L, id); }, b === a ? `${cashText(b)} set aside.` : `${cashText(b)} set aside, ${cashText(a - b)} added to this month.`);
    const on = b > 0 && C.sendOn(App.state(), b, App.today);
    if (on) extraCard(on.debt, on.amount, 'savings', `It is in your savings now. At ${on.debt.rate}% interest, it does more on ${called(on.debt)}.`, 'extra');
  }, choices(KINDS, kind, (v) => { kind = v; fill(); }, 'What it was'), field('How much', n), asideField, h('button', { class: 'go' }, 'Write it down')));
}

function returnCard() {
  const open = C.openFriends(App.state()).filter((x) => x.way === 'back'), n = moneyBox(0), note = h('input', { type: 'text', maxlength: 80, placeholder: 'Jacket, a deposit' }), card = paidWith(null, null, 'Where it went back to', 'Bank or cash');
  openCard('I got money back', [open.length > 0 && h('div', null, h('p', { class: 'sub' }, 'From friends for a shared bill? Then tap it here.'), friendRows(open)), form(() => {
    const a = n.read();
    if (a === null) return;
    closeCard();
    const id = C.uid();
    change((L) => { L.entries.push({ id, date: App.today, amount: -a, note: note.value.trim() || 'Money back', cat: C.guessCat(note.value, L) || 'shopping' }); if (card.card) C.onCard(L, id, card.card, App.today); }, `${cashText(a)} back in this month.`);
  }, field('How much', n), field('What for', note), card, h('button', { class: 'go' }, 'Write it down'))]);
}

// ---------- shared with friends ----------
const friendRows = (list) => h('ul', { class: 'rows' }, list.map((x) => cardRow(owes(x), `${x.note || C.catOf(x.cat).name}, ${day(x.date)}`, () => friendCard(x), cash(x.left))));
function friendsCard() {
  const open = C.openFriends(App.state()), begin = (way) => () => { closeCard(); App.draft = { ...blankDraft(), cat: 'eatout', picked: true, split: way && blankSplit(way) }; App.refocus = true; go('today', 'write'); };
  openCard('Shared with friends', [open.length > 0 && friendRows(open), h('h2', null, open.length ? 'Another one' : 'Who paid?'), h('p', { class: 'sub' }, 'Only your own part is your spending, tax and tip included.'), h('ul', { class: 'rows' },
    cardRow('I paid for everyone', 'Write the whole bill and your part. The rest waits here until it comes back.', begin('back')),
    cardRow('A friend paid', 'Write your part now. When you send the money, tap it here, and it counts only once.', begin('out')),
    cardRow('Everyone paid their own', 'Write what you paid. That’s all.', begin(null)))], true);
}
function friendCard(x) {
  const line = App.state().entries.find((e) => e.id === x.ref), n = moneyBox(x.left), back = x.way === 'back', b = (cls, text, f) => h('button', { type: 'button', class: cls, onclick: f }, text);
  openCard(owes(x), [h('p', null, cash(x.left), x.note ? [' for ', h('span', { class: 'hand' }, x.note)] : '', `, ${day(x.date)}. `, x.paid > 0 && `${cashText(x.paid)} is settled already. `, back ? 'It isn’t part of your spending.' : 'Your part counted that day, so sending it doesn’t count again.'),
    form(() => {
      const a = n.read(), rest = a === null ? 0 : C.r2(x.left - a);
      if (a === null) return;
      closeCard();
      change((L) => C.squareUp(L, x.id, a, App.today), rest > 0 ? `${cashText(rest)} is still open.` : rest < 0 ? `Settled. The ${cashText(-rest)} on top ${back ? 'makes your part smaller' : 'counts as your spending'}.` : 'Settled.');
    }, field(back ? 'What came in' : 'What you sent', n), h('div', { class: 'line' }, h('button', { class: 'go' }, back ? 'It came in' : 'I sent it'),
      b('alt', back ? 'It isn’t coming back' : 'They treated me', () => { closeCard(); change((L) => C.letGo(L, x.id, App.today), back ? `${cashText(x.left)} counts as your spending now.` : 'Nice. It no longer counts as your spending.'); }))),
    line ? b('quiet', 'Change or remove the line', () => editEntry(line)) : b('quiet', 'Remove it', () => { closeCard(); change((L) => { L.friends = L.friends.filter((y) => y.id !== x.id); }, 'Removed.'); })], true);
}

function emergencyCard() {
  const have = C.savings(App.state());
  const n = moneyBox(0), note = h('input', { type: 'text', maxlength: 80, placeholder: 'Brakes, a root canal, a flight home' });
  openCard('An emergency', [h('p', null, 'This is what the savings are for. You have ', cash(have), ' in cash savings.'), form(() => {
    const a = n.read();
    if (a === null) return;
    closeCard();
    const kind = C.carKind(note.value);
    change((L) => C.fromSavings(L, { amount: a, note: note.value.trim() || 'Emergency', ...(kind ? { cat: 'car', car: kind } : { cat: 'unexpected' }) }, App.today), `${cashText(a)} paid from savings.`);
  }, field('How much', n), field('What for', note), h('button', { class: 'go' }, 'Pay it from savings'))]);
}

function leanCard() {
  const L = App.state();
  if (L.lean) {
    const months = C.runway(L);
    return openCard('Lean months', [
      h('p', null, months === Infinity ? 'What comes in covers the smaller budget, so savings are not being used.' : ['At this pace your savings last about ', h('span', { class: 'mark' }, h('b', null, count(months, 'month'))), '.']),
      h('p', { class: 'sub' }, `Living on ${cashText(L.lean.budget)} a month with ${cashText(L.lean.monthly)} coming in, since ${shortDay(L.lean.since)}. Paydays and the set-aside are resting.`),
      h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); change((X) => C.endLean(X, App.today), 'Welcome back. The plan is on again.'); } }, 'I’m earning again'), h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); openSettings(); } }, 'My new pay is different')),
    ]);
  }
  const v = C.monthView(L, App.today.slice(0, 7), App.today);
  let reason = 'layoff';
  const monthly = moneyBox(0, { placeholder: '0' }), budget = moneyBox(round(Math.max(v.bills + (v.limit - v.bills) * 0.7, 0)));
  const out = h('p');
  const show = () => {
    const a = C.parseAmount(monthly.input.value) || 0, b = C.parseAmount(budget.input.value) || 0;
    const gap = b - a, months = gap > 0 ? Math.floor(C.savings(L) / gap) : Infinity;
    put(out, months === Infinity ? 'That covers the month without touching savings.' : ['Your savings would last about ', h('span', { class: 'mark' }, h('b', null, count(months, 'month'))), '.']);
  };
  for (const x of [monthly, budget]) x.input.addEventListener('input', show);
  show();
  openCard('Lost income, or on leave', [h('p', null, 'The plan rests until you are earning again: no paydays to stamp, nothing to set aside, a smaller month to live on.'), form(() => {
    const a = monthly.read(true), b = budget.read();
    if (a === null || b === null) return;
    closeCard();
    change((X) => C.startLean(X, { reason, monthly: a, budget: b }, App.today), 'Lean months started.');
  }, choices([['layoff', 'Layoff'], ['leave', 'Parental leave'], ['sick', 'Illness'], ['studies', 'Studies']], reason, (x) => { reason = x; }, 'What happened'),
    field('What will come in each month', monthly, 'EI pays up to 55% of insurable pay, at most $749 a week for claims that start from December 27, 2026. Apply right away, even before your record of employment arrives.'),
    field('What you can live on each month', budget, `Bills are ${cashText(v.bills)} of it.`), out, h('button', { class: 'go' }, 'Start lean months'))]);
}

// ---------- the monthly page: four questions ----------
function openMonth() {
  const L = App.state(), v = C.monthView(L, App.today.slice(0, 7), App.today), S = L.settings;
  const last = C.shiftPeriod(v.key, -1).key;
  const old = L.months[last] && C.monthView(L, last, App.today);
  const kept = L.months[last] && L.months[last].kaizen && C.kaizenStatus(L, last, App.today);
  const bills = L.bills.map((b) => ({ b, box: moneyBox(b.amount, { 'aria-label': b.name, oninput: () => show() }) }));
  const out = h('p'), pctOut = h('b', null, S.savePct + '%');
  const slide = range({ min: 5, max: 70, value: S.savePct, 'aria-label': 'Percent set aside', oninput: () => { pctOut.textContent = slide.value + '%'; show(); } });
  const trial = () => { const X = structuredClone(L); X.settings.savePct = Number(slide.value); X.bills.forEach((b, i) => { b.amount = C.parseAmount(bills[i].box.input.value) || 0; }); C.ensureMonth(X, App.today); return C.monthView(X, v.key, App.today); };
  const show = () => { const t = trial(); put(out, 'Set aside ', cash(t.setAside), ', live on ', cash(t.limit), '. After bills that is ', t.pot > 0 ? h('span', { class: 'mark' }, cash(t.usualDay), ' a day') : h('span', { class: 'mark' }, 'nothing left for the days'), '.'); };
  show();
  openCard(monthName(v.key), [
    old && h('p', { class: 'sub' }, `${monthName(last, { month: 'long' })}: ${cashText(old.moved)} set aside, ${old.left >= 0 ? cashText(old.left) + ' to spare' : cashText(-old.left) + ' past the line'}.${kept ? (kept.state === 'kept' ? ' You kept your small step.' : ' The small step slipped, and that is fine.') : ''}`), backText(L, last),
    form(() => {
      const t = bills.map((x) => x.box.read(true));
      if (t.includes(null)) return;
      closeCard();
      change((X) => { X.settings.savePct = Number(slide.value); X.bills.forEach((b, i) => { b.amount = t[i]; }); X.bills = X.bills.filter((b) => b.amount > 0 || b.next); X.months[v.key].opened = App.today; });
      kaizenCard();
    }, h('h2', null, 'How much money is coming in?'), h('p', null, L.lean ? 'Lean month: no paydays.' : v.cheques.length ? [`${count(v.cheques.length, 'payday')}: ${v.cheques.map((c) => shortDay(c.date)).join(', ')}. In all `, cash(v.income), '.', v.cheques.some((c) => c.extra) && ' One is an extra, so all of it can be set aside.'] : 'No payday this month.'),
      h('h2', null, 'How much do I want to save?'), h('div', { class: 'line', style: 'flex-wrap:nowrap' }, slide, pctOut),
      h('h2', null, 'How much am I going to spend?'), bills.length ? h('div', { class: 'grid2' }, bills.map((x) => field(x.b.name, x.box))) : null, out,
      h('h2', null, 'How can I make this better?'), h('p', { class: 'sub' }, 'Last question on the next card.'), h('button', { class: 'go' }, 'Next'))]);
}

// ---------- kaizen ----------
function kaizenText(k) {
  if (k.type === 'fewer') return `${k.name}: ${k.allow} times at most, down from ${k.was}`;
  if (k.type === 'cancel') return `Cancel ${k.name}`;
  if (k.type === 'loan') return `${k.name}: ${cashText(k.add)} more with every payment`;
  if (k.type === 'more') return `Set aside ${cashText(k.add)} more a month`;
  return k.text;
}
function kaizenCard() {
  const L = App.state(), ideas = C.kaizenIdeas(L, App.today);
  const pick = (i) => { closeCard(); App.freshHabit = 'kaizen'; change((X) => C.chooseKaizen(X, i, App.today), 'Step chosen.'); };
  const own = h('input', { type: 'text', maxlength: 80, placeholder: 'Lunch from home on Tuesdays' });
  openCard('One small step', [
    h('p', null, ideas.length > 1 ? 'These come from what you wrote down.' : 'After a week or two of writing, ideas from your own spending will show up here.'),
    h('ul', { class: 'rows' }, ideas.map((i) => h('li', null, h('button', { type: 'button', class: 'row', onclick: () => pick(i) }, h('span', null, h('b', null, kaizenText(i)), h('br'), h('span', { class: 'sub small' }, i.type === 'more' ? 'Starts with the next payday' : i.type === 'loan' ? `Gone ${count(i.fewer, 'payment')} sooner, with ${cashText(i.saves)} less interest` : `Keeps about ${cashText(i.saves)} a month`)), h('span', { class: 'sub' }, 'Choose'))))),
    form(() => { if (own.value.trim()) pick({ type: 'own', text: own.value.trim() }); else own.classList.add('bad'); }, field('Or your own', own), h('button', { class: 'alt' }, 'Choose mine')),
  ]);
}
