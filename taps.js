// Payments with Apple Pay. An automation on the iPhone adds a line to a text file for every tap, and here they come in.
// The ledger never fetches them by itself. An app on the home screen can't open a file without being handed it, and a look
// at each one, and its kind, is what makes it feel like money.
'use strict';

const TAP_LINE = 'Dec 27, 2026 at 2:05 PM | $12.40 | Tim Hortons';
const TAP_STEPS = [
  ['Open the Shortcuts app, tap Automation, then +, and pick Wallet.', 'On iOS 27, tap Editor if it asks you to describe a shortcut, then Automation and Wallet. On iOS 17 and 18 it is called Transaction.'],
  ['Pick every card you pay with, and Run Immediately.', 'Then Next, and Create New Shortcut. On iOS 27, turn on the switch called Automation instead, and leave Categories and Merchants on Any.'],
  ['Add the action Text. Put Current Date, Amount and Merchant in it, with a | between them.', 'The | is under 123, then #+=. For the last two, insert Shortcut Input or Transaction, tap it, and choose which one. Take Amount, not Currency Amount, which drops the cents.'],
  ['Add the action Append to Text File, with hachibu.txt as the file path.', 'Leave Make New Line on.'],
  ['Tap the info button, then Privacy, and turn on Allow Running When Locked.', 'Without it, a payment you make from the lock screen can be left out.'],
  ['Pay for something in a store, then come back here and open the file.', 'The play button in Shortcuts is no test, because it has no payment to write down. If your iPhone asks, choose Always Allow.'],
];
// The tap alone misses what is paid online, and now and then one in a store. On iOS 27 a second shortcut can listen to
// what Wallet says about each payment. What both write down is in the file twice, and counts once.
const NOTICE_STEPS = [
  ['Make a second shortcut the same way, but pick Notification instead of Wallet. Tap App, and choose Wallet there.', 'Leave Add Filter alone. Automation has to be on, and Notify off. Keep your first shortcut as it is.'],
  ['Add the action Text. Put Current Date, Body and Subtitle in it, with a | between them.', 'For the last two, insert the blue Notification under the trigger, tap it, and choose which one. Body is the amount, and Subtitle is the shop.'],
  ['Add the action Append to Text File, with the same hachibu.txt.', 'Leave Make New Line on.'],
  ['Turn on Allow Running When Locked here too.', 'And in the Settings of your iPhone, under Notifications, let Wallet notify you.'],
];
const LEFT_OUT = [
  ['You didn’t tap your phone in a store.', 'It doesn’t see what you pay online, in an app or with the card itself.'],
  ['That card isn’t picked in the shortcut.', 'One you added to Wallet later isn’t picked by itself.'],
  ['Allow Running When Locked is off.', 'It is in the shortcut, under Edit, the info button and Privacy.'],
  ['Your bank told Wallet too late.', 'The shortcut waits a moment and then gives up. Only Apple can change that.'],
];
const ladder = (steps) => h('ol', { class: 'ladder' }, steps.map(([text, more]) => h('li', null, h('div', null, h('p', null, text), h('p', { class: 'sub small' }, more)))));
const missingPanel = () => panel('taps-missing', 'Is one missing?', h('p', null, 'It won’t come in later, so write it down by hand. If it does turn up, Hachibu sees that it is the same one.'),
  h('p', { class: 'sub' }, 'Your iPhone leaves one out when:'), h('ul', { class: 'rows' }, LEFT_OUT.map(([text, more]) => h('li', { style: 'display:block' }, h('p', null, text), h('p', { class: 'sub small' }, more)))),
  h('p', null, 'Type your bank balance once a week, on Today under Bank account. That shows what is still missing.'));
const tapPicker = () => filePicker('.txt,.csv,text/plain,text/csv', async (f) => {
  const text = f.size < 3e6 ? await f.text().catch(() => null) : '';
  if (!App.state()) return; // it can be locked by now
  if (text !== null) tapText(text);
  else openCard('The file didn’t open', [h('p', null, 'Your device didn’t hand it over. iCloud can still be busy with it, so wait a moment and try again.'), h('p', { class: 'sub' }, 'Or open it in the Files app, copy the lines and paste them here.'), h('button', { type: 'button', class: 'go', onclick: tapsCard }, 'Try again')], true);
});
// On the pages: straight to the file, and before the first time to the card that explains it. Only an iPhone has Apple Pay.
function tapsButton(L) {
  if (!L.taps.last) return /iPhone/.test(navigator.userAgent) && h('button', { type: 'button', class: 'alt', onclick: tapsCard }, 'Apple Pay');
  const file = tapPicker();
  return [h('button', { type: 'button', class: 'alt', onclick: () => file.click() }, 'Apple Pay'), file];
}

function tapsCard() {
  const L = App.state(), file = tapPicker(), lines = h('textarea', { rows: 4, placeholder: TAP_LINE, 'aria-label': 'The lines' });
  const steps = [ladder(TAP_STEPS),
    h('p', { class: 'sub small' }, 'It sees what you pay by tapping your phone in a store, not what you pay online or in an app. Nothing is sent to anyone: the file stays with you.')];
  const setup = panel('taps-steps', L.taps.last ? 'How it is set up' : 'Set it up, once', steps);
  setup.open = !L.taps.last;
  openCard('Payments with Apple Pay', [
    h('p', null, 'Your iPhone writes every tap into a file. Hachibu can’t open that file by itself, so you open it here, and ', L.taps.last ? 'what is new since last time' : 'your payments', ' will come up to check.'),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: () => file.click() }, 'Open the file'), file),
    h('p', { class: 'sub' }, 'It is called ', h('span', { class: 'hand' }, 'hachibu.txt'), ' and is in iCloud Drive, in the folder Shortcuts.'),
    h('div', { class: 'folds' }, setup, missingPanel(),
      panel('taps-second', 'Online payments too, on iOS 27', h('p', null, 'Wallet shows a notification for each payment, online too, if your bank takes part. A second shortcut can write those down as well.'), ladder(NOTICE_STEPS),
        h('p', { class: 'sub small' }, 'When both shortcuts write down the same payment, Hachibu counts it once.')),
      panel('taps-paste', 'Or paste the lines', lines, h('button', { type: 'button', class: 'alt', onclick: () => tapText(lines.value) }, 'Read them')))], true);
}

function tapText(text) {
  if (C.iso(new Date()) !== App.today) draw(); // the card can be open since yesterday, and today's payments aren't still to come
  const f = C.newTaps(App.state(), text, App.today);
  if (f.list.length) { tapList(f); return; }
  if (!f.bad.length && f.empty.length) {
    openCard('It has only the day', [h('p', null, 'The last line says: ', h('span', { class: 'hand' }, f.empty.at(-1).slice(0, 120)), '. The amount and the shop are missing.'), h('p', null, 'The play button in Shortcuts writes a line like that, because it has no payment to write down. Try it with a real one, in a store.'),
      h('p', { class: 'sub' }, 'Was it a real one? Open the shortcut and look at the Text: one blue word has to be Amount, and one Merchant.'), h('button', { type: 'button', class: 'go', onclick: tapsCard }, 'See the steps')], true);
    return;
  }
  if (!f.bad.length) { toast(/\d/.test(text) ? 'Nothing new since last time.' : 'There is no payment in it yet.'); return; }
  openCard('That can’t be read', [h('p', null, 'The first line says: ', h('span', { class: 'hand' }, f.bad[0].slice(0, 120))), h('p', null, 'It needs the day, the amount and the shop, like this: ', h('span', { class: 'hand' }, TAP_LINE)),
    h('p', { class: 'sub' }, 'In the shortcut, use Current Date the way it comes, without another format.'), h('button', { type: 'button', class: 'go', onclick: tapsCard }, 'See the steps')], true);
}

// Why a payment isn't ticked, or what it still needs.
function tapWhy(x) {
  if (x.again) return `The same as at ${x.again.time.replace(/\.$/, '')}.`; // p.m. brings its own dot
  if (x.back) return `It says ${x.said}, so this is money you got back. Write it down under Something else happened.`;
  if (x.off) return 'It says declined, so nothing was paid.';
  if (x.twin) return `You wrote this already: ${x.twin.note || C.catOf(x.twin.cat).name}, ${day(x.twin.date)}.`;
  if (x.known && x.known.was) return `${x.known.name} is in your bills at ${cashText(x.known.was)}, so that much counts by itself. This is ${cashText(C.r2(Math.abs(x.amount - x.known.was)))} ${x.amount > x.known.was ? 'more' : 'less'}.`;
  if (x.known) return { bill: `${x.known.name} is in your bills, so it counts by itself.`, loan: `The payments on ${x.known.name} count by themselves.`, jar: `${x.known.name} has its own jar. Pay it from there.` }[x.known.by] || `It looks like a payment to ${x.known.name}, so it isn’t new spending.`;
  return x.amount ? (x.near ? `Close to the one at ${x.near.time}, and just as much. Untick it if you paid once.` : null) : x.said ? `It says ${x.said}. Write what your card charged in dollars.` : 'Your iPhone left the amount out. Write it here.';
}
function tapList(f) {
  const kinds = (x) => h('select', { 'aria-label': 'What kind of spending', style: 'margin-top:8px', onchange: () => show() }, h('option', { value: '', selected: !x.cat }, 'Pick a kind'),
    C.CATS.filter((c) => !['car', 'debt', 'forgotten'].includes(c.id)).map((c) => h('option', { value: c.id, selected: c.id === x.cat }, c.name)), h('optgroup', { label: 'Car' }, C.carKinds(App.state()).map((k) => h('option', { value: `car:${k.id}`, selected: k.id === x.car }, k.name))));
  const all = f.list.map((x) => {
    const none = x.back || x.off, on = h('input', { type: 'checkbox', checked: !x.twin && !x.known && !x.again && !none, disabled: !!none, onchange: () => show() }), kind = kinds(x), sum = !x.amount && !none && moneyBox(0, { 'aria-label': 'What it cost', oninput: () => show() }), why = tapWhy(x), odd = !x.twin && x.known && x.known.was; // a bill that was another amount this time
    const bill = odd && h('select', { 'aria-label': `What changed for ${x.known.name}`, style: 'margin-top:8px' }, h('option', { value: '' }, 'Leave the bill as it is'), h('option', { value: 'on' }, `It is ${cashText(x.amount)} from now on`), x.amount > odd && h('option', { value: 'once' }, 'It was more just this once'));
    return { x, on, kind, sum, bill, el: h('li', { style: 'display:block' }, h('div', { class: 'pair', style: 'align-items:center' }, h('label', { class: 'tick' }, on, h('span', null, h('span', { class: 'hand' }, x.shop || 'No name'), h('span', { class: 'sub small', style: 'display:block' }, [shortDay(x.date), x.time].filter(Boolean).join(', ')))), sum ? h('span', { style: 'flex:none;width:118px' }, sum) : x.amount ? cash(x.amount) : h('span', null, x.said || '')),
      kind, why && h('p', { class: odd ? 'small' : 'sub small', style: 'margin-top:6px' }, odd ? h('span', { class: 'mark' }, why) : why), bill) };
  });
  const rows = all.filter((y) => !y.x.again), again = all.filter((y) => y.x.again), real = rows.filter((y) => !y.x.back && !y.x.off); // what there is to write down
  const card = paidWith(C.lastCard(App.state()), null);
  const oops = h('p', { class: 'oops', role: 'alert' }), write = h('button', { class: 'go' }), cost = (y) => y.x.amount || C.parseAmount(y.sum.input.value) || 0;
  const show = () => {
    const some = all.filter((y) => y.on.checked);
    oops.textContent = '';
    for (const y of all) { y.kind.hidden = !y.on.checked; y.kind.classList.remove('bad'); if (y.bill) y.bill.hidden = y.on.checked; }
    write.textContent = some.length ? `Write down ${count(some.length, 'payment')}, ${cashText(C.sum(some, cost))}` : !real.length ? 'Done' : real.length === 1 ? 'Leave it out' : 'Leave them all out';
  };
  show();
  const twice = again.length > 0 && panel('taps-again', `${count(again.length, 'line')} ${again.length === 1 ? 'is' : 'are'} the same payment again`, h('p', { class: 'sub small' }, 'Each payment counts once. Tick one here only if you paid twice.'), h('ul', { class: 'rows' }, again.map((y) => y.el)));
  if (twice) twice.open = !real.length;
  openCard(real.length ? `${count(real.length, 'payment')} with Apple Pay` : 'Nothing new to write down', form(() => {
    const some = all.filter((y) => y.on.checked), open = some.filter((y) => { const free = !cost(y), odd = !y.kind.value; if (y.sum) y.sum.input.classList.toggle('bad', free); y.kind.classList.toggle('bad', odd); return free || odd; });
    if (open.length) { oops.textContent = open.length === 1 ? 'One payment still needs its amount or kind. You can also untick it.' : `${open.length} payments still need their amount or kind. You can also untick them.`; if (open[0].x.again) twice.open = true; open[0].el.scrollIntoView({ block: 'center' }); return; }
    const bills = all.filter((y) => y.bill && !y.on.checked && y.bill.value), take = some.map((y) => { const [cat, car] = y.kind.value.split(':'); return { ...y.x, amount: cost(y), cat, car }; });
    closeCard();
    change((X) => { C.takeTaps(X, { ...f, take, card: card.card }, App.today); for (const { x, bill } of bills) if (bill.value === 'on') C.billIsNow(X, x.known.id, x.amount, x.date, App.today); else C.onceMore(X, x.known.id, x.amount, x.date); }, bills.length ? `${take.length ? `${count(take.length, 'payment')} written down, ${cashText(C.sum(take, (x) => x.amount))}. ` : ''}${bills.map((y) => (y.bill.value === 'on' ? `${y.x.known.name} is ${cashText(y.x.amount)} from now on.` : `${y.x.known.name}: ${cashText(C.r2(y.x.amount - y.x.known.was))} more this once.`)).join(' ')}` : take.length ? `${count(take.length, 'payment')} written down, ${cashText(C.sum(take, (x) => x.amount))}.` : !real.length ? 'Nothing new since last time.' : `Left out. ${real.length === 1 ? 'It' : 'They'} won’t come up again.`);
  }, real.length > 0 && h('p', { class: 'sub' }, 'Look at each one and check its kind. Next time the same shop gets the kind you pick now.'), real.length > 0 && card, rows.length > 0 && h('ul', { class: 'rows' }, rows.map((y) => y.el)),
  twice && h('div', { class: 'folds' }, twice),
  f.empty.length > 0 && h('p', { class: 'sub small' }, `${count(f.empty.length, 'line')} ${f.empty.length === 1 ? 'has' : 'have'} only a day, like the play button in Shortcuts writes: “${f.empty.at(-1).slice(0, 40)}”. Was it a real payment? Write it down by hand.`),
  f.bad.length > 0 && h('p', { class: 'sub small' }, `${count(f.bad.length, 'line')} can’t be read: “${f.bad[0].slice(0, 80)}”${f.bad.length > 1 ? ' and more' : ''}. Write ${f.bad.length === 1 ? 'it' : 'them'} down by hand.`), oops, write, h('div', { class: 'folds' }, missingPanel())), true);
}
