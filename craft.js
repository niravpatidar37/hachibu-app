// Shokunin: an hour a day at one thing, and a raise that never reaches the lifestyle.
'use strict';

App.pages.craft = () => {
  const L = App.state();
  return h('div', null, lead('Your craft', 'Saving has a floor: you can only cut so far. Skill has no ceiling. Pick one thing and stay with it.'),
    h('div', { class: 'two' }, h('div', null, L.craft.name ? practicePart(L) : namePart(L)), h('div', null, raisePart(L))));
};

const spell = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
function namePart(L) {
  const name = h('input', { type: 'text', id: 'craft', maxlength: 50, value: L.craft.name, placeholder: 'Financial analysis, welding, React' });
  const goal = choices([[20, '20 minutes'], [30, '30 minutes'], [60, 'An hour']], L.craft.goal, null, 'Each day');
  return part('What would make you worth more in two years?', form(() => { if (!name.value.trim()) { name.classList.add('bad'); return; } change((X) => Object.assign(X.craft, { name: name.value.trim(), goal: goal.value })); }, field('The skill', name), h('div', { class: 'field' }, h('span', null, 'Each day'), goal), h('button', { class: 'go' }, 'Start')));
}
function practicePart(L) {
  const c = C.craftStats(L.craft.log, App.today), days = Array.from({ length: 35 }, (_, i) => C.addDays(App.today, i - 34)), fresh = App.freshHabit === 'shokunin';
  App.freshHabit = null;
  return part(null, h('p', { class: 'hand', style: 'font-size:1.5rem' }, L.craft.name), h('span', { class: 'figure' }, spell(c.total)), h('p', { class: 'sub' }, c.streak > 1 ? `${c.streak} days in a row.` : 'in all, so far.'),
    h('div', { class: 'line', style: 'margin-block:14px 20px' }, h('button', { type: 'button', class: 'go', onclick: () => practise(L.craft.goal) }, `Did ${L.craft.goal} minutes`), h('button', { type: 'button', class: 'alt', onclick: () => practise(15) }, '15 more'), h('button', { type: 'button', class: 'quiet', onclick: () => openCard('Change the craft', namePart(L).querySelector('form')) }, 'Change it')),
    h('div', { class: 'month', role: 'img', 'aria-label': `Practised on ${days.filter((d) => L.craft.log[d]).length} of the last 35 days` }, days.map((d) => h('div', { class: d === App.today ? 'today' : '', style: 'display:grid;place-items:center' }, h('small', null, Number(d.slice(8))), L.craft.log[d] ? stamp('済', true, fresh && d === App.today) : null))));
}

function raisePart(L) {
  const S = L.settings, n = moneyBox(0, { placeholder: C.money(round(S.pay.amount * 1.1)).digits }), out = h('div', { class: 'stack', 'aria-live': 'polite' });
  let share = 0;
  const pick = choices([[0, 'None of it'], [10, 'A tenth'], [25, 'A quarter'], [50, 'Half']], 0, (x) => { share = x; show(); }, 'How much of the raise goes into your life');
  const show = () => {
    const a = C.parseAmount(n.input.value);
    if (!a) { put(out); return; }
    if (a <= S.pay.amount) { put(out, h('p', { class: 'sub' }, `That is not above today’s ${cashText(S.pay.amount)}.`)); return; }
    const r = C.raisePlan(L, a, share);
    put(out, h('p', null, 'You would live on ', cash(round(r.limit)), r.lifestyle ? [' a month, ', cash(round(r.lifestyle)), ' more than now,'] : ' a month, same as now,', ' and set aside ', h('span', { class: 'mark' }, cash(round(r.more)), ' more'), ' every month. In ten years that alone is ', cash(C.project(r.more, 10, 5).total), ' at 5% a year.'),
      h('button', { type: 'button', class: 'go', onclick: () => change((X) => { X.settings.livingBase = r.livingBase; X.settings.pay.amount = a; }, 'The raise is working for you now.') }, 'My cheque is this now'));
  };
  n.input.addEventListener('input', show);
  return part('Got a raise?', h('p', { class: 'sub' }, 'The easiest saving there is: money you never got used to.'), h('div', { class: 'stack', style: 'margin-top:14px' }, field('New paycheque, after tax', n, `Today it is ${cashText(S.pay.amount)}.`), h('div', { class: 'field' }, h('span', null, 'How much of it goes into your life?'), pick), out));
}
