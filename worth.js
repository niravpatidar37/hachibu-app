// What you own minus what you owe: one number that also moves when the bank account looks stuck.
'use strict';

const plusMinus = (n) => h('span', { style: 'white-space:nowrap' }, n > 0 && '+', cash(round(n)));
const sinceDay = (d) => (d >= C.addDays(App.today, -300) ? shortDay(d) : fullDay(d));
function worthPart(L) {
  const v = C.worthView(L, App.today), x = C.worthAhead(L, App.today, v.total), total = (list) => C.sum(list, (y) => y.n), thing = (id) => L.things.find((y) => 't:' + y.id === id);
  const why = (y) => (y.id === 'bank' ? 'up and down between paydays' : y.id.startsWith('d:') ? (y.n > 0 ? 'that much less owed' : 'that much more owed') : y.id.startsWith('t:') && y.n < 0 && thing(y.id).car ? 'cars lose value' : null);
  const line = (y) => (thing(y.id) ? h('li', null, h('button', { type: 'button', class: 'row', onclick: () => thingCard(thing(y.id)) }, h('span', null, h('span', { class: 'hand' }, y.name), CHANGE()), cash(round(y.n)))) : row(y.name, cash(round(y.n))));
  return partAt('worth', 'What you own minus what you owe', h('span', { class: 'figure' }, cash(round(v.total))), movedText(v), worthChart(v.points),
    v.since && v.since.parts.length > 0 && h('h3', { style: 'margin-top:16px' }, `What changed since ${sinceDay(v.since.date)}`), v.since && v.since.parts.length > 0 && h('ul', { class: 'rows' }, v.since.parts.map((y) => h('li', null, h('span', null, y.name, why(y) && h('span', { class: 'sub small', style: 'display:block' }, why(y))), plusMinus(y.n)))),
    h('div', { class: 'folds' }, panel('worth-in', ['What is in it', h('span', { class: 'tag' }, `${cashText(round(total(v.own)))} minus ${cashText(round(total(v.owe)))}`)],
      v.own.length > 0 && [h('h3', null, 'You own'), h('ul', { class: 'rows' }, v.own.map(line))], v.owe.length > 0 && [h('h3', null, 'You owe'), h('ul', { class: 'rows' }, v.owe.map(line))],
      L.things.some((y) => y.car) && h('p', { class: 'sub small' }, `A car counts ${C.CAR_LOSS * 100}% lower every year. Canadian Black Book says 8 to 15% after the first one.`))),
    x && h('p', { style: 'margin-top:14px' }, 'Keep to your plan and it is about ', h('span', { class: 'mark' }, cash(x.year.value)), ` by ${monthName(x.year.date.slice(0, 7))}`, x.over && x.over > x.year.date.slice(0, 7) ? `, and above zero from ${monthName(x.over)}.` : x.over ? `. It passes zero in ${monthName(x.over)}.` : '.'),
    !v.bank && h('p', { class: 'sub' }, 'Your everyday account isn’t in it yet. ', h('button', { type: 'button', class: 'quiet', style: 'padding-block:0;min-height:0', onclick: () => bankCard() }, 'Add its balance')),
    C.hasCar(L) && !L.things.some((y) => y.car) && h('p', null, L.debts.some((d) => C.isCar(d) && C.owed(d, App.today) > 0) ? 'Your car loan is counted, but the car isn’t yet. ' : 'Your car isn’t in it yet. ', h('button', { type: 'button', class: 'quiet', style: 'padding-block:0;min-height:0', onclick: () => thingCard(null, { name: 'Car', car: true }) }, 'Add what it is worth')),
    h('button', { type: 'button', class: 'alt', style: 'margin-top:14px', onclick: () => thingCard() }, 'Add something you own'));
}
function movedText(v) {
  if (!v.since) return h('p', null, 'From tomorrow on you see how it moves. A loan payment leaves your account, but part of it stays yours: you owe that much less.');
  const n = round(v.since.change), when_ = `since ${sinceDay(v.since.date)}`;
  return [h('p', null, n ? [n > 0 ? 'Up ' : 'Down ', n > 0 ? h('span', { class: 'mark' }, cash(n)) : cash(-n), ` ${when_}.`] : `The same as on ${sinceDay(v.since.date)}.`, v.start && round(v.start.change) !== 0 && ` ${v.start.change > 0 ? 'Up' : 'Down'} ${cashText(Math.abs(round(v.start.change)))} since you began on ${sinceDay(v.start.date)}.`)];
}
// Month by month, once there is something to see. Zero is drawn when the line comes near it.
function worthChart(points) {
  if (points.length < 3 || C.daysBetween(points[0].date, App.today) < 40) return null;
  const W = 560, H = 190, B = 150, T = 26, values = points.map((p) => p.value), reach = Math.max(...values) - Math.min(...values) || 1, near = Math.min(...values) <= 0 && Math.max(...values) >= -reach * 0.6, all = near ? [...values, 0] : values, low = Math.min(...all), high = Math.max(...all), days = C.daysBetween(points[0].date, App.today);
  const X = (d) => 8 + C.daysBetween(points[0].date, d) / days * (W - 16), Y = (n) => B - (n - low) / (high - low || 1) * (B - T), last = points.at(-1), line = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)} ${Y(p.value).toFixed(1)}`).join(' ');
  return s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', style: 'margin-block:14px 6px', 'aria-label': `From ${cashText(round(points[0].value))} on ${fullDay(points[0].date)} to ${cashText(round(last.value))} today.` },
    s('path', { d: `${line} L${X(App.today)} ${B} L8 ${B} Z`, fill: 'var(--need)', opacity: 0.16 }), near && s('line', { x1: 8, x2: W - 8, y1: Y(0), y2: Y(0), stroke: 'var(--ink-2)', 'stroke-dasharray': '3 6', 'stroke-width': 1.5 }),
    s('path', { d: line, fill: 'none', stroke: 'var(--need)', 'stroke-width': 3.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), s('line', { x1: 8, x2: W - 8, y1: B, y2: B, stroke: 'var(--rule-2)' }),
    s('circle', { cx: X(App.today), cy: Y(last.value), r: 6.5, fill: 'var(--stamp)' }), s('text', { x: 8, y: B + 24 }, monthName(points[0].date.slice(0, 7), { month: 'short', year: 'numeric' })), s('text', { x: W - 8, y: B + 24, 'text-anchor': 'end' }, 'today'));
}
// `start` fills in a new one. What it is worth is counted from the day it is typed.
function thingCard(x, start = {}) {
  const car = h('input', { type: 'checkbox', checked: x ? x.car : !!start.car, onchange: () => { car.told = true; } }), name = h('input', { type: 'text', maxlength: 40, value: x ? x.name : start.name || '', oninput: () => { if (!car.told) car.checked = C.isCar({ name: name.value }); } });
  const was = x ? round(C.thingNow(x, App.today)) : 0, n = moneyBox(was);
  openCard(x ? x.name : 'Something you own', form(() => {
    const a = n.read(), text = name.value.trim();
    name.classList.toggle('bad', !text);
    if (a === null || !text) return;
    closeCard();
    change((L) => { if (x) C.changeThing(L, x.id, { name: text, car: car.checked, ...(a !== was ? { value: a } : {}) }, App.today); else C.addThing(L, { name: text, value: a, car: car.checked }, App.today); }, x ? 'Changed.' : `${text} counts now.`);
  }, field('What it is', name), field('What you could sell it for today', n, 'Look at what the same one goes for online. Only big things are worth writing down: a car, a home, gold.'), tickLine(car, `It is a car, so it counts ${C.CAR_LOSS * 100}% lower every year`),
  h('div', { class: 'line' }, h('button', { class: 'go' }, 'Save'), x && h('button', { type: 'button', class: 'quiet', onclick: () => { closeCard(); change((L) => C.dropThing(L, x.id), `${x.name} no longer counts.`); } }, 'I don’t have it any more'))));
}
