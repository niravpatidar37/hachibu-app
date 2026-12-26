// The car on its own: what it costs, what it needs next, and what it drinks.
'use strict';

const whole = (n) => n.toLocaleString('en-CA');
const kmText = (n) => `${whole(n)} km`;
const cents = (dollars) => Math.round(dollars * 1000) / 10;

function carPage(L) {
  const v = C.carView(L, App.today), old = C.oldCarLines(L);
  return [lead('Car', 'Gas, oil changes, brakes and the rest, apart from everything else. And what it needs next.'),
    h('div', { class: 'two' }, h('div', null, old.length > 0 && movePart(old), costPart(L, v), monthsPart(v)), h('div', null, servicePart(L), fuelPart(L)))];
}
const movePart = (old) => part(`${count(old.length, 'older line')} ${old.length === 1 ? 'belongs' : 'belong'} here`, h('p', null, `${old.slice(0, 3).map((e) => e.note).join(', ')}${old.length > 3 ? ' and more' : ''}: written before the car had its own place. Moving them changes no totals.`),
  h('button', { type: 'button', class: 'go', style: 'margin-top:12px', onclick: () => change((L) => C.moveToCar(L), 'Moved to the car.') }, 'Move them here'));

// ---------- what comes back ----------
// Paid once a year: `write` puts the line down too, and the jar is for the next time.
function yearlyInsurance(line, write) {
  const X = structuredClone(App.state());
  C.yearlyCar(X, line, App.today);
  const y = X.yearly.at(-1), share = C.yearlyShare(X, y, App.today.slice(0, 7));
  change((L) => { if (write) L.entries.push({ id: C.uid(), cat: 'car', once: true, ...line, note: line.note.trim() || 'Insurance' }); C.yearlyCar(L, line, App.today); }, `${write ? `${cashText(line.amount)} written. ` : ''}A jar puts ${cashText(share)} a month aside for ${monthName(y.due)}.`);
}
// The insurance that was written as a one-time cost, or a bill that may be for the car. `bills`: only what belongs there.
function carAskPart(L, bills) {
  const x = C.carAsk(L), b = (cls, text, f) => h('button', { type: 'button', class: cls, onclick: f }, text), box = (text, ...buttons) => h('div', { class: 'inset stack', style: 'margin:14px 0' }, h('p', null, text), h('div', { class: 'line' }, buttons));
  if (!x || (bills && x.by === 'bill' && !x.line)) return null;
  if (x.by === 'bill' && x.line) return box([h('span', { class: 'hand' }, C.carBillName(L, 'insurance', x.line.note)), ', ', cash(x.line.amount), ` on ${shortDay(x.line.date)}, is written as a one-time cost. You also have a bill called `, h('span', { class: 'hand' }, x.bill.name), ', ', cash(x.bill.amount), ' a month. Is it the same one?'],
    b('go', 'Yes, the same', () => change((X) => C.sameCover(X, x.bill.id, x.line.id, App.today), `${x.bill.name} is for the car, and counts once.`)), b('alt', 'No, another one', () => change((X) => C.forCar(X, x.bill.id, false))));
  if (x.by === 'bill') return box(['Is your bill ', h('span', { class: 'hand' }, x.bill.name), ', ', cash(x.bill.amount), ' a month, for the car? Then it shows here too.'], b('go', 'Yes', () => change((X) => C.forCar(X, x.bill.id, true), `${x.bill.name} shows under Car now.`)), b('alt', 'No', () => change((X) => C.forCar(X, x.bill.id, false))));
  const e = x.line, name = C.carBillName(L, 'insurance', e.note);
  return box([h('span', { class: 'hand' }, name), ', ', cash(e.amount), ` on ${shortDay(e.date)}, is written as a one-time cost. Do you pay it every month?`], b('go', 'Yes, make it a bill', () => billCard(null, { name, amount: e.amount, day: Number(e.date.slice(8)), car: 'insurance', line: e })),
    b('alt', 'I pay it once a year', () => yearlyInsurance(e)), b('quiet', 'Just this once', () => change((X) => C.justOnce(X), 'It stays a one-time cost.')));
}

// ---------- what it costs ----------
function costPart(L, v) {
  const add = h('button', { type: 'button', class: 'go', onclick: () => carCard() }, 'Write a car cost');
  if (!v.months.some((m) => m.total)) return partAt('car', 'What it costs', h('p', null, 'Write a tank of gas, an oil change or a repair, and each kind gets its own line here. The car loan joins from your debts, and the insurance from your bills.'), carAskPart(L), h('div', { class: 'line', style: 'margin-top:14px' }, add));
  const long = v.months.slice(-12), year = (App.carSpan || (v.now.total ? 'month' : 'year')) === 'year' && long.length > 1, began = L.started.slice(0, 7), months = year ? long : [v.now], all = C.carTotals(L, months), top = Math.max(1, ...all.map((x) => x.total));
  const fact = (value, name) => h('div', null, h('b', null, value), h('small', null, name)), itself = ['loan', 'insurance'].filter((k) => months.some((m) => m.groups[k])); // these write themselves
  return partAt('car', 'What it costs',
    long.length > 1 && choices([['month', monthName(v.now.key, { month: 'long' })], ['year', long.length < 12 ? `Since ${monthName(long[0].key, { month: 'long' })}` : 'Last 12 months']], year ? 'year' : 'month', (x) => { App.carSpan = x; draw(); }, 'Which months'),
    h('span', { class: 'figure', style: 'margin-top:12px' }, cash(C.sum(months, (m) => m.total))),
    carAskPart(L),
    h('ul', { class: 'rows' }, all.map((x) => h('li', null, h('button', { type: 'button', class: 'row kind', onclick: () => kindCard(x) }, h('span', { class: 'pair' }, h('span', null, x.name, goes(x) > 0 && h('span', { class: 'tag' }, count(goes(x), 'time'))), cash(x.total)), h('span', { class: 'bar' }, h('i', { class: FIXED.includes(x.id) ? 'fixed' : null, style: `width:${Math.max(1, x.total / top * 100)}%` })))))),
    year && long[0].key < began && itself.length > 0 && h('p', { class: 'sub small', style: 'margin-top:12px' }, `The ${itself.join(' and the ')} ${itself.length > 1 ? 'count' : 'counts'} from ${monthName(began, { month: 'long' })} on. The months before that only have what you wrote yourself.`),
    v.usual !== null ? h('div', { class: 'facts' }, fact(cashText(round(v.usual)), 'a usual month'), v.share !== null && fact(`${v.share}%`, 'of your pay'), v.perKm && fact(`${cents(v.perKm)}¢`, 'a kilometre, all in')) : h('p', { class: 'sub small', style: 'margin-top:12px' }, 'After the first full month you also see what a usual month costs.'),
    h('div', { class: 'line', style: 'margin-top:16px' }, add));
}
const FIXED = ['loan', 'insurance'];
const goes = (x) => x.lines.filter((e) => e.amount > 0).length; // written by hand, so not the bills
function kindCard(x) {
  const own = C.sum(x.lines, (e) => e.amount), bills = C.r2(x.total - own);
  openCard(x.name, [h('p', null, cash(x.total), ' in all.'),
    x.lines.length > 0 && h('ul', { class: 'rows' }, x.lines.map((e) => h('li', null, h('button', { type: 'button', class: 'row', onclick: () => editEntry(e) }, h('span', null, h('span', { class: 'hand' }, e.note || x.name), h('span', { class: 'tag' }, [shortDay(e.date), e.km && kmText(e.km), e.litres && `${e.litres} L`].filter(Boolean).join(', '))), cash(e.amount))))),
    bills > 0 && h('p', { class: 'sub' }, cash(bills), x.id === 'loan' ? ' from the payments on the loan.' : ' from your bills.'),
    bills > 0 && h('button', { type: 'button', class: 'alt', onclick: () => { closeCard(); go('ledger', x.id === 'loan' ? 'debts' : 'bills'); } }, x.id === 'loan' ? 'Go to the loan' : 'Go to the bills')], true);
}
function monthsPart(v) {
  const last = v.months.slice(-6), top = Math.max(1, ...last.map((m) => m.total)), high = (n) => `height:${round(n / top * 96)}px`, key = (c, text) => h('span', null, h('i', { class: 'key', style: `background:var(--${c})` }), text);
  if (last.length < 2) return null;
  return part('Month by month', h('div', { class: 'steps two-tone' }, last.map((m) => { const fixed = m.groups.loan + m.groups.insurance; return h('div', null, cashText(round(m.total)), h('i', { style: high(m.total - fixed) }), h('i', { class: 'fixed', style: high(fixed) }), monthName(m.key, { month: 'short' })); })),
    h('p', { class: 'line sub small', style: 'gap:4px 18px;margin-top:10px' }, key('need', 'Gas, service and the rest'), key('print', 'Loan and insurance')));
}

// ---------- writing a cost ----------
// What a line about the car can also say: its kind, the odometer and the litres. `e` is a line or a
// half-typed draft, and `known` hides the kinds when they are clear already.
const CLASH = {
  number: () => 'Check the odometer.',
  lower: (x) => `The odometer showed ${kmText(x.km)} on ${fullDay(x.date)}, so it can’t be lower after that.`,
  higher: (x) => `The odometer showed ${kmText(x.km)} on ${fullDay(x.date)}, so it can’t be higher before that.`,
  far: (x) => `That is more than 1,500 km a day since ${fullDay(x.date)}, when the odometer showed ${kmText(x.km)}.`,
};
function carFields(e, known, keep = () => {}) {
  const L = App.state(), oops = h('p', { class: 'oops', role: 'alert' });
  const km = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 11, value: e.kmText ?? (e.km ? whole(e.km) : ''), oninput: () => keep({ kmText: km.value }) });
  const litres = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: 8, value: e.litresText ?? (e.litres || ''), oninput: () => keep({ litresText: litres.value }) });
  const kmField = field('Odometer in km, if you know it', km), litresField = field('Litres, from the receipt', litres);
  const kinds = choices(C.carKinds(L).map((k) => [k.id, k.name]), e.car, (k) => { keep({ car: k }); show(); }, 'What it was');
  const show = () => { oops.textContent = ''; litresField.hidden = kinds.value !== 'gas'; kmField.hidden = !kinds.value || !['gas', 'service'].includes(C.carOf(L, kinds.value).group); };
  kinds.hidden = !!known;
  show();
  const el = h('div', { class: 'stack' }, kinds, h('div', { class: 'grid2' }, litresField, kmField), oops);
  el.pick = (k) => { kinds.set(k); show(); };
  el.kinds = kinds;
  el.at = (date) => { const o = C.odometer(L, date); km.placeholder = o ? `last time ${whole(o.km)}` : ''; }; // the reading before that day
  el.at(e.date || App.today);
  el.read = (date, paid) => {
    const typed = (f, box, read) => { const text = f.hidden ? '' : box.value.trim(); return text ? { n: read(text) } : null; };
    const k = typed(kmField, km, C.parseKm), l = typed(litresField, litres, C.parseLitres), clash = k && C.kmClash(L, date, k.n, e.id), odd = !!l && (l.n === null || !C.litresFit(l.n, paid));
    km.classList.toggle('bad', !!clash); litres.classList.toggle('bad', odd);
    oops.textContent = !kinds.value ? 'Pick what kind of car cost it was.' : clash ? `${CLASH[clash.why](clash.at)} Leave it empty if you don’t know it.` : odd ? 'Check the litres, or leave them empty: with that amount, a litre would cost too much or the tank would be too big.' : '';
    return oops.textContent ? null : { car: kinds.value, km: k ? k.n : undefined, litres: l ? l.n : undefined };
  };
  return el;
}

// One form for every car cost, of today or of any day before. From the service book the kind is known, and
// the cost may stay empty: then only the day and the odometer are kept. `was` is the bill written just
// before this one, for whoever has a pile of old ones to go through.
function carForm(kind, known, was) {
  const L = App.state(), name = (id) => C.carOf(L, id).name;
  let told = false; // the kind was picked by hand, so the note no longer changes it
  const n = moneyBox(0, { oninput: () => ask.look() }), note = h('input', { type: 'text', maxlength: 80, placeholder: 'Esso, Mr. Lube, the garage', value: was ? was.note : '', oninput: () => { const k = C.carKind(note.value); if (k && !known && !told) { more.pick(k); show(); } ask.look(); } });
  const on = dayBox(was ? was.date : App.today, { onchange: () => { more.at(date.value || App.today); show(); ask.look(); } }), date = on.input;
  const more = carFields({ car: kind, date: date.value }, known), nField = field(known ? 'What it cost' : 'How much', n, known && 'Leave it empty if it cost nothing, or if you wrote it down already.'), noteField = field('Where, or what', note);
  const from = choices([['month', 'From this month'], ['savings', 'From savings']], 'month', null, 'Where the money comes from'), another = h('button', { type: 'button', class: 'alt', onclick: () => write(true) }, 'Write it, and add another'), asked = {};
  const loan = h('p', { class: 'sub small' }, 'The payments on the loan are in already.');
  const show = () => { another.hidden = !!known || !(date.value < App.today); loan.hidden = !!known || !(C.carMonth(L, (date.value || App.today).slice(0, 7)).groups.loan > 0); from.hidden = date.value !== App.today || !more.kinds.value || C.carOf(L, more.kinds.value).group !== 'service'; };
  const ask = countedAsk(asked, () => ({ note: note.value, amount: C.parseAmount(n.input.value), date: date.value || App.today, car: more.kinds.value }), closeCard);
  more.kinds.addEventListener('click', () => { told = true; show(); ask.look(); }); show();
  function write(again) {
    const a = n.read(!!known), ok = on.read(), x = more.read(date.value || App.today, a || 0);
    if (a === null || !ok || !x) return;
    if (!ask.look()) { ask.show(); return; }
    const line = { amount: a, note: note.value.trim() || name(x.car), cat: 'car', ...x, ...(asked.once ? { once: true } : {}) }, saved = from.value === 'savings' && !from.hidden;
    const said = a ? `${name(x.car)}: ${cashText(a)}${saved ? ' from savings' : ''}${ok < App.today ? ` for ${fullDay(ok)}` : ''}.` : `${name(x.car)} written in the service book.`;
    closeCard(); showSpan(ok);
    change((X) => { if (!a) C.serviceDone(X, x.car, { date: ok, km: x.km }); else if (saved) C.fromSavings(X, line, App.today); else X.entries.push({ id: C.uid(), date: ok, ...line }); }, !again && said);
    if (again) carCard(x.car, { date: ok, note: note.value.trim(), said });
  }
  return form(() => write(false), was && h('div', { class: 'kept', role: 'status' }, stamp('済', true), h('p', null, h('b', null, 'Saved. '), was.said, ' Now the next one.')), h('div', { class: 'grid2' }, nField, on), more, noteField, ask, from, h('div', { class: 'line' }, h('button', { class: 'go' }, 'Write it down'), another), loan);
}
// A cost from an earlier month is out of sight while the page shows only this one.
function showSpan(date) { if (date.slice(0, 7) < App.today.slice(0, 7)) App.carSpan = 'year'; }
const carCard = (kind, was) => openCard('A car cost', carForm(kind || 'gas', false, was));

// ---------- the service book ----------
const ABOUT = {
  oil: 'Clean oil is the cheapest thing you can do for an engine. The owner’s manual has the exact interval for your car.',
  brakes: 'Have the pads measured before they grind. Pads alone cost far less than pads and rotors.',
  tires: 'Swap to winter tires when it stays under 7 degrees, and back in spring. Rotate them at the same visit so they wear evenly.',
};
const LOOK = ['Tires: pressure and tread', 'Oil level', 'Coolant and washer fluid', 'Lights and signals', 'Wipers', 'Brakes: no grinding, no soft pedal'];
function servicePart(L) {
  const o = C.odometer(L, App.today), book = C.serviceBook(L, App.today), off = C.serviceOff(L);
  return partAt('service', 'The service book',
    h('div', { class: 'pair', style: 'align-items:center' }, h('p', { class: 'sub' }, o ? ['Odometer: ', h('span', { class: 'hand' }, kmText(o.km)), ` on ${shortDay(o.date)}`, o.perDay && o.now > o.km ? `, about ${kmText(Math.round(o.now / 100) * 100)} now.` : '.'] : 'With the odometer written once, this counts kilometres too.'), h('button', { type: 'button', class: 'alt', onclick: kmCard }, o ? 'Update' : 'Write it')),
    h('ul', { class: 'debts book' }, book.map((x) => h('li', null, h('button', { type: 'button', onclick: () => serviceCard(x) }, h('span', null, h('span', { class: 'pair' }, h('b', null, x.name), stateTag(x)), h('span', { class: 'sub small' }, dueText(x))))))),
    h('div', { class: 'line', style: 'margin-top:12px' }, h('button', { type: 'button', class: 'alt', onclick: ownCard }, 'Add something else'), off.map((x) => h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => C.setEvery(X, x.id, undefined), `${x.name} is back.`) }, `Bring back: ${x.name}`))),
    h('p', { class: 'sub small', style: 'margin-top:12px' }, 'Oil is CAA’s usual interval, tires are Transport Canada’s. Brakes: at least once a year says CAA, or every 20,000 km say most garages. Your owner’s manual wins, so change them to match it.'));
}
const stateTag = (x) => ({ due: h('span', { class: 'mark small' }, 'due now'), soon: h('span', { class: 'mark small' }, 'soon'), ok: h('span', { class: 'sub small' }, 'fine'), unknown: h('span', { class: 'sub small' }, 'not written yet') }[x.state]);
const everyText = (e) => [e.months && (e.months === 12 ? 'every year' : e.months === 1 ? 'every month' : `every ${e.months} months`), e.km && `${e.months ? 'or ' : 'every '}${kmText(e.km)}`].filter(Boolean).join(' ');
function dueText(x) {
  if (!x.last) return `Usually ${everyText(x.every)}. When was the last time?`;
  const last = `Last on ${when(x.last.date, { month: 'short', day: 'numeric', year: 'numeric' })}${x.last.km ? ` at ${kmText(x.last.km)}` : ''}. `, far = x.kmLeft === null ? '' : x.kmLeft > 0 ? `, in about ${kmText(Math.round(x.kmLeft / 100) * 100)}` : `, ${kmText(-x.kmLeft)} over`;
  return last + (x.state === 'due' ? `It was due${x.by ? ` on ${fullDay(x.by)}` : ''}${x.kmLeft !== null && x.kmLeft <= 0 ? far : ''}.` : x.by ? `Next by ${fullDay(x.by)}${far}.` : `Next${far.slice(1)}.`);
}
function serviceCard(x) {
  const months = h('input', { type: 'text', inputmode: 'numeric', maxlength: 3, value: x.every.months || '' }), km = h('input', { type: 'text', inputmode: 'numeric', maxlength: 9, value: x.every.km ? whole(x.every.km) : '' });
  openCard(x.name, [x.id === 'check' ? checkList() : h('p', null, ABOUT[x.id] || `You added this one: ${everyText(x.every)}.`), h('p', { class: 'sub' }, dueText(x)),
    x.id === 'check' ? h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); change((L) => C.serviceDone(L, 'check', { date: App.today }), 'Checked. See you next month.'); } }, 'All looked at') : h('div', { class: 'inset' }, h('h3', { style: 'margin-bottom:14px' }, 'It was done'), carForm(x.id, true)),
    h('div', { class: 'folds' }, panel('every', 'How often', form(() => {
      const m = months.value.trim() ? C.parseKm(months.value) : null, k = km.value.trim() ? C.parseKm(km.value) : null, bad = (el, n) => { const no = (el.value.trim() !== '' && n === null) || (!m && !k); el.classList.toggle('bad', no); return no; };
      if (bad(months, m) | bad(km, k)) return;
      closeCard();
      change((L) => C.setEvery(L, x.id, { months: m, km: k }), `${x.name}: ${everyText({ months: m, km: k })}.`);
    }, h('div', { class: 'grid2' }, field('Every how many months', months), field('Or every how many km', km)), h('p', { class: 'sub small' }, 'Whichever comes first. Leave one empty if it doesn’t apply.'),
    h('div', { class: 'line' }, h('button', { class: 'go' }, 'Save'), h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => C.setEvery(L, x.id, null), `${x.name} is out of the book.`); } }, 'Leave it out')))))], true);
}
// In Japan a driver is expected to look the car over regularly. It is the cheapest repair there is.
const checkList = () => [h('div', { class: 'promise' }, stamp('点検', true), h('p', null, 'In Japan looking the car over regularly, ', h('b', null, 'nichijo tenken'), ', is part of owning one. Two minutes a month finds the small thing before it is a big bill.')), h('ul', { class: 'plain' }, LOOK.map((x) => h('li', null, x)))];
function kmCard() {
  const L = App.state(), o = C.odometer(L, App.today), box = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 11 }), oops = h('p', { class: 'oops', role: 'alert' });
  openCard('The odometer today', form(() => {
    const n = C.parseKm(box.value), ok = n !== null && C.kmFits(L, App.today, n);
    box.classList.toggle('bad', !ok);
    oops.textContent = ok ? '' : o && n !== null && n < o.km ? `It showed ${kmText(o.km)} on ${shortDay(o.date)}, so it can’t be lower now.` : 'Check the number on the dashboard.';
    if (!ok) return;
    closeCard(); change((X) => C.noteKm(X, n, App.today), `${kmText(n)} written down.`);
  }, field('Kilometres', box, o && `Last time it was ${kmText(o.km)}, on ${shortDay(o.date)}.`), oops, h('button', { class: 'go' }, 'Write it down')));
}
function ownCard() {
  const name = h('input', { type: 'text', maxlength: 30, placeholder: 'Rust spray' }), months = h('input', { type: 'text', inputmode: 'numeric', maxlength: 3, value: 12 }), km = h('input', { type: 'text', inputmode: 'numeric', maxlength: 9 });
  openCard('Something else to keep up', [h('div', { class: 'chips' }, [['Rust spray', 12, ''], ['Cabin filter', 12, '20,000'], ['Battery test', 12, ''], ['Coolant', 36, '60,000'], ['Alignment', 12, '']].map(([x, m, k]) => h('button', { type: 'button', class: 'chip', onclick: () => { name.value = x; months.value = m; km.value = k; } }, x))), form(() => {
    const m = months.value.trim() ? C.parseKm(months.value) : null, k = km.value.trim() ? C.parseKm(km.value) : null, bad = [[name, !name.value.trim()], [months, !m && !k], [km, km.value.trim() !== '' && k === null]];
    bad.forEach(([el, no]) => el.classList.toggle('bad', no));
    if (bad.some(([, no]) => no)) return;
    closeCard(); change((L) => { C.addService(L, { name: name.value.trim(), months: m, km: k }); }, `${name.value.trim()} is in the book.`);
  }, field('What', name), h('div', { class: 'grid2' }, field('Every how many months', months), field('Or every how many km', km)), h('p', { class: 'sub small' }, 'Take the numbers from your owner’s manual.'), h('button', { class: 'go' }, 'Add it'))]);
}

// ---------- what it drinks ----------
function fuelPart(L) {
  const f = C.fuel(L);
  return partAt('fuel', 'What it drinks', f ? [h('span', { class: 'figure' }, f.per100, h('i', null, ' L per 100 km')), h('p', null, 'Gas costs you ', h('span', { class: 'mark' }, `${count(cents(f.perKm), 'cent')} a kilometre`), `. The last tank was ${count(cents(f.price), 'cent')} a litre.`), h('p', { class: 'sub small' }, `From ${count(f.fills, 'fill-up')} over ${kmText(f.km)}. Fill it right up each time, or this number is off. In winter a car uses more, often 12 to 28% in town. A jump at any other time is worth a look, and tire pressure is the first thing to check.`)]
    : h('p', { class: 'sub' }, 'When you write gas, add the odometer and the litres from the receipt. After two full tanks in a row you see what the car really uses.'));
}
