// Payments with Apple Pay. An automation on the iPhone adds a line to a text file for every tap, and here they come in.
// The ledger never fetches them by itself: a look at each one, and its kind, is what makes it feel like money.
'use strict';

const TAP_LINE = 'Dec 27, 2026 at 2:05 PM | $12.40 | Tim Hortons';
const TAP_STEPS = [
  ['Open the Shortcuts app, tap Automation, then +, and pick Wallet.', 'On iOS 17 and 18 it is called Transaction.'],
  ['Pick your cards, and Run Immediately.', 'Then Next, and New Blank Automation. On iOS 27, turn on the switch called Automation instead.'],
  ['Add the action Text. Put Current Date, Amount and Merchant in it, with a | between them.', 'For the last two, insert Shortcut Input or Transaction, tap it, and choose which one.'],
  ['Add the action Append to Text File, with hachibu.txt as the file path.', 'Leave Make New Line on.'],
  ['Pay for something, then come back here and open the file.', 'It is in iCloud Drive, in the folder Shortcuts.'],
];
const tapPicker = () => filePicker('.txt,.csv,text/plain,text/csv', async (f) => {
  const text = f.size < 3e6 ? await f.text().catch(() => '') : '';
  if (App.state()) tapText(text); // it can be locked by now
});

function tapsCard() {
  const L = App.state(), file = tapPicker(), lines = h('textarea', { rows: 4, placeholder: TAP_LINE, 'aria-label': 'The lines' });
  const steps = [h('ol', { class: 'ladder' }, TAP_STEPS.map(([text, more]) => h('li', null, h('div', null, h('p', null, text), h('p', { class: 'sub small' }, more))))),
    h('p', { class: 'sub small' }, 'No file after a payment? Open the shortcut, tap Edit, the info button and Privacy, and turn on Allow Running When Locked.'),
    h('p', { class: 'sub small' }, 'It sees what you pay by tapping your phone in a store, not what you pay online or in an app. Nothing is sent to anyone: the file stays with you.')];
  openCard('Payments with Apple Pay', [
    h('p', null, L.taps.last ? 'Open the file your iPhone writes in. Only what is new since last time comes up.' : 'Your iPhone can write down every tap by itself. You set that up once. From then on you open the file here now and then, and the payments are filled in.'),
    !L.taps.last && steps, h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: () => file.click() }, 'Open the file'), file),
    h('div', { class: 'folds' }, L.taps.last && panel('taps-steps', 'How it is set up', steps), panel('taps-paste', 'Or paste the lines', lines, h('button', { type: 'button', class: 'alt', onclick: () => tapText(lines.value) }, 'Read them')))], true);
}

function tapText(text) {
  const f = C.newTaps(App.state(), text, App.today);
  if (f.list.length) { tapList(f); return; }
  if (!f.bad.length) { toast(/\d/.test(text) ? 'Nothing new since last time.' : 'There is no payment in it yet.'); return; }
  openCard('That can’t be read', [h('p', null, 'The first line says: ', h('span', { class: 'hand' }, f.bad[0].slice(0, 120))), h('p', null, 'It needs the day, the amount and the shop, like this: ', h('span', { class: 'hand' }, TAP_LINE)),
    h('p', { class: 'sub' }, 'In the shortcut, use Current Date the way it comes, without another format.'), h('button', { type: 'button', class: 'go', onclick: tapsCard }, 'See the steps')], true);
}

// Why a payment isn't ticked, or what it still needs.
function tapWhy(x) {
  if (x.twin) return `You wrote this already: ${x.twin.note || C.catOf(x.twin.cat).name}, ${day(x.twin.date)}.`;
  if (x.known && x.known.was) return `${x.known.name} is in your bills at ${cashText(x.known.was)}, so that much counts by itself. This is ${cashText(C.r2(Math.abs(x.amount - x.known.was)))} ${x.amount > x.known.was ? 'more' : 'less'}.`;
  if (x.known) return { bill: `${x.known.name} is in your bills, so it counts by itself.`, loan: `The payments on ${x.known.name} count by themselves.`, jar: `${x.known.name} has its own jar. Pay it from there.` }[x.known.by] || `It looks like a payment to ${x.known.name}, so it isn’t new spending.`;
  return x.amount ? null : x.said ? `It says ${x.said}. Write what your card charged in dollars.` : 'Your iPhone left the amount out. Write it here.';
}
function tapList(f) {
  const kinds = (x) => h('select', { 'aria-label': 'What kind of spending', style: 'margin-top:8px', onchange: () => show() }, h('option', { value: '', selected: !x.cat }, 'Pick a kind'),
    C.CATS.filter((c) => !['car', 'debt', 'forgotten'].includes(c.id)).map((c) => h('option', { value: c.id, selected: c.id === x.cat }, c.name)), h('optgroup', { label: 'Car' }, C.carKinds(App.state()).map((k) => h('option', { value: `car:${k.id}`, selected: k.id === x.car }, k.name))));
  const all = f.list.map((x) => {
    const on = h('input', { type: 'checkbox', checked: !x.twin && !x.known, onchange: () => show() }), kind = kinds(x), sum = !x.amount && moneyBox(0, { 'aria-label': 'What it cost', oninput: () => show() }), why = tapWhy(x), odd = !x.twin && x.known && x.known.was; // a bill that was another amount this time
    const bill = odd && h('select', { 'aria-label': `What changed for ${x.known.name}`, style: 'margin-top:8px' }, h('option', { value: '' }, 'Leave the bill as it is'), h('option', { value: 'on' }, `It is ${cashText(x.amount)} from now on`), x.amount > odd && h('option', { value: 'once' }, 'It was more just this once'));
    return { x, on, kind, sum, bill, el: h('li', { style: 'display:block' }, h('div', { class: 'pair', style: 'align-items:center' }, h('label', { class: 'tick' }, on, h('span', null, h('span', { class: 'hand' }, x.shop || 'No name'), h('span', { class: 'sub small', style: 'display:block' }, [shortDay(x.date), x.time].filter(Boolean).join(', ')))), sum ? h('span', { style: 'flex:none;width:118px' }, sum) : cash(x.amount)),
      kind, why && h('p', { class: odd ? 'small' : 'sub small', style: 'margin-top:6px' }, odd ? h('span', { class: 'mark' }, why) : why), bill) };
  });
  const oops = h('p', { class: 'oops', role: 'alert' }), write = h('button', { class: 'go' }), cost = (y) => y.x.amount || C.parseAmount(y.sum.input.value) || 0;
  const show = () => {
    const some = all.filter((y) => y.on.checked);
    oops.textContent = '';
    for (const y of all) { y.kind.hidden = !y.on.checked; y.kind.classList.remove('bad'); if (y.bill) y.bill.hidden = y.on.checked; }
    write.textContent = some.length ? `Write down ${count(some.length, 'payment')}, ${cashText(C.sum(some, cost))}` : 'Leave them all out';
  };
  show();
  openCard(`${count(all.length, 'payment')} with Apple Pay`, form(() => {
    const some = all.filter((y) => y.on.checked), open = some.filter((y) => { const free = !cost(y), odd = !y.kind.value; if (y.sum) y.sum.input.classList.toggle('bad', free); y.kind.classList.toggle('bad', odd); return free || odd; });
    if (open.length) { oops.textContent = open.length === 1 ? 'One payment still needs its amount or kind. You can also untick it.' : `${open.length} payments still need their amount or kind. You can also untick them.`; open[0].el.scrollIntoView({ block: 'center' }); return; }
    const bills = all.filter((y) => y.bill && !y.on.checked && y.bill.value), take = some.map((y) => { const [cat, car] = y.kind.value.split(':'); return { ...y.x, amount: cost(y), cat, car }; });
    closeCard();
    change((X) => { C.takeTaps(X, { ...f, take }); for (const { x, bill } of bills) if (bill.value === 'on') C.billIsNow(X, x.known.id, x.amount, x.date, App.today); else C.onceMore(X, x.known.id, x.amount, x.date); }, bills.length ? `${take.length ? `${count(take.length, 'payment')} written down, ${cashText(C.sum(take, (x) => x.amount))}. ` : ''}${bills.map((y) => (y.bill.value === 'on' ? `${y.x.known.name} is ${cashText(y.x.amount)} from now on.` : `${y.x.known.name}: ${cashText(C.r2(y.x.amount - y.x.known.was))} more this once.`)).join(' ')}` : take.length ? `${count(take.length, 'payment')} written down, ${cashText(C.sum(take, (x) => x.amount))}.` : 'Left out. They won’t come up again.');
  }, h('p', { class: 'sub' }, 'Look at each one and check its kind. Next time the same shop gets the kind you pick now.'), h('ul', { class: 'rows' }, all.map((y) => y.el)),
  f.bad.length > 0 && h('p', { class: 'sub small' }, `${count(f.bad.length, 'line')} can’t be read: “${f.bad[0].slice(0, 80)}”${f.bad.length > 1 ? ' and more' : ''}. Write ${f.bad.length === 1 ? 'it' : 'them'} down by hand.`), oops, write), true);
}
