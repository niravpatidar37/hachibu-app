// Goals: the home, stopping work, the order money should go in, and the two investing habits.
'use strict';

App.pages.goals = () => {
  const L = App.state(), g = C.goals(L, App.today);
  return h('div', null, lead('Where this is going', 'Everything here is in today’s dollars, worked out from what you really set aside. It moves when you do.'),
    h('div', { class: 'two' },
      h('div', null, worthPart(L), L.home.on && homePart(L, g), freePart(L, g)),
      h('div', null, tryPart(), orderPart(L, g), learnPart(L), tipPart(L, g), gamanPart(L), !L.home.on && h('section', { class: 'part' }, h('button', { type: 'button', class: 'alt', onclick: () => change((X) => { X.home.on = true; }) }, 'Plan to buy a home')))));
};

const setHome = (o) => change((L) => Object.assign(L.home, o));
const setGoal = (o) => change((L) => Object.assign(L.goal, o));
// Drag to look, let go to keep.
function slider(label, value, min, max, step, text, keep) {
  const out = h('b', null, text(value));
  return h('label', { class: 'field' }, h('span', { class: 'pair' }, label, out),
    range({ id: 's-' + label.replace(/\W+/g, '-').toLowerCase(), min, max, step, value, oninput: (e) => { out.textContent = text(Number(e.target.value)); }, onchange: (e) => keep(Number(e.target.value)) }));
}

// ---------- a home ----------
function homePart(L, g) {
  const H = L.home;
  if (!H.gross) {
    const n = moneyBox(0);
    return partAt('home', `A home by ${g.homeAge}`, form(() => { const a = n.read(); if (a) setHome({ gross: a }); }, field('Your yearly salary before tax', n, 'Lenders look at this, not at your take-home pay.'), h('button', { class: 'go' }, 'Work it out')));
  }
  const bySalary = g.reach.limit === 'income';
  return partAt('home', `A home by ${g.homeAge}`,
    h('p', { class: 'sub' }, 'Within reach on your salary'), h('span', { class: 'figure' }, cash(g.reach.price)),
    h('p', null, `By ${g.homeYear} you would have `, cash(round(g.saved.total)), g.saved.refunds ? [' (', cash(round(g.saved.refunds)), ' of it tax refunds)'] : '', '. Keep ', cash(round(g.cushion)), ' for emergencies and ', cash(round(g.forHome)), ' goes to the home.'),
    h('p', null, h('span', { class: 'mark' }, bySalary ? 'Your salary is the limit, not your savings.' : 'Your savings are the limit, not your salary.'), ' ', bySalary ? 'Saving harder barely moves this number. A raise, a second income or less debt does.' : 'Every extra dollar set aside raises this number.'),
    debtLine(g), scoreNeeded(g), !H.fhsa && fhsaBox(),
    h('div', { class: 'grid2', style: 'margin-top:20px' }, priceForm(H, g),
      slider('Partner’s yearly salary', H.partner, 0, 200000, 5000, (x) => (x ? cashText(x) : 'none'), (x) => setHome({ partner: x }))),
    H.price > 0 && priceVerdict(H, g),
    h('h3', { style: 'margin:22px 0 4px' }, `Owning ${H.price ? 'that one' : 'it'}, at ${H.rate}%`),
    rows(row('Down payment', cash(round(g.down))), row('Closing costs, about 3%', cash(g.closing)), g.cost.premium > 0 && row('Mortgage insurance, added to the loan', cash(g.cost.premium)),
      row('Mortgage payment', cash(round(g.cost.payment))), row('Property tax, heat and repairs', cash(round(g.own - g.cost.payment))), row('A month, all in', cash(round(g.own)), 'sum')),
    budgetLine(H, g),
    h('div', { class: 'folds' },
      panel('home-how', 'Change the assumptions',
        slider('Buy at age', g.homeAge, Math.ceil(g.age), 60, 1, String, (x) => setHome({ age: x })), slider('Mortgage rate', H.rate, 2, 9, 0.1, (x) => x.toFixed(1) + '%', (x) => setHome({ rate: x })),
        slider('Years to pay it off', H.years, 15, 30, 5, String, (x) => setHome({ years: x })), slider('Growth on savings, after inflation', H.growth, 0, 6, 0.5, (x) => x + '%', (x) => setHome({ growth: x })),
        H.fhsa && slider('Already put in the FHSA', H.fhsaUsed, 0, C.HOME.fhsaLife, 500, cashText, (x) => setHome({ fhsaUsed: x })),
        salaryField(H),
        h('p', { class: 'sub small' }, 'Lenders test you at two points above the real rate, and housing may take up to 39% of gross pay. Tax refunds are counted at 30%. Property tax is taken as 1% of the price and repairs as another 1%; both vary by city and home.'),
        h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => { X.home.on = false; }, 'Home plan hidden.') }, 'I’m not planning to buy')),
      newBuildPanel(L, g)));
}

// Less than 20% down means an insured mortgage, and that one needs a score.
function scoreNeeded(g) {
  const to = (text) => h('button', { type: 'button', class: 'quiet', style: 'padding-block:0;min-height:0', onclick: () => go('ledger', 'credit') }, text);
  if (g.down >= g.price * 0.2) return null;
  if (!g.credit) return h('p', { class: 'sub' }, `With less than 20% down, a lender also wants a credit score of at least ${C.INSURED}. `, to('Write yours'));
  return g.credit.short ? h('p', null, h('span', { class: 'mark' }, `Your credit score is ${count(g.credit.short, 'point')} short of the ${C.INSURED} this mortgage needs.`), ' ', to('See what lifts it')) : null;
}
// A lender counts what you still owe on the day you ask.
function debtLine(g) {
  if (g.drag > 0) return h('p', null, 'What you still owe then takes ', h('span', { class: 'mark' }, cash(round(g.drag))), ' off the price a lender would agree to.');
  return g.gone.length ? h('p', { class: 'sub' }, `By then ${g.gone.map(called).join(' and ')} will be paid off, so no lender counts ${g.gone.length > 1 ? 'them' : 'it'}.`) : null;
}
function fhsaBox() {
  const left = C.daysBetween(App.today, App.today.slice(0, 4) + '-12-31') + 1, soon = left <= 45, room = cashText(C.HOME.fhsaYear);
  return h('div', { class: 'inset stack' }, h('h3', null, soon ? `Open an FHSA in the next ${count(left, 'day')}` : 'Open an FHSA'),
    h('p', null, 'Money put in comes off your taxable income, and comes out tax-free for a first home. ', soon ? `Room starts the year you open it: open one by December 31, even empty, and ${room} of this year’s room carries into next year.` : `Room is ${room} a year from the year you open it, ${cashText(C.HOME.fhsaLife)} in all.`),
    h('p', { class: 'sub small' }, 'For residents of Canada who have not lived in a home they or their partner owned, this year or in the four before.'),
    h('button', { type: 'button', class: 'go', onclick: () => change((X) => { X.home.fhsa = true; }, 'FHSA counted in the plan.') }, 'I have one'));
}
function priceForm(H, g) {
  const target = moneyBox(H.price, { placeholder: C.money(g.reach.price).digits });
  return form(() => { const a = target.read(true); if (a !== null) setHome({ price: a }); }, field('A price you have in mind', target), h('div', { class: 'line', style: 'margin-top:10px' }, h('button', { class: 'alt' }, 'Try this price'), H.price > 0 && h('button', { type: 'button', class: 'quiet', onclick: () => setHome({ price: 0 }) }, 'Back to what fits')));
}
function priceVerdict(H, g) {
  const over = H.price - g.reach.price, need = C.homeMonthly({ ...g.q, price: H.price, downPct: C.minDown(H.price) / H.price * 100 });
  return h('p', { style: 'margin-top:14px' }, over > 0 ? h('span', { class: 'mark' }, `That is ${cashText(over)} above what fits.`) : 'That fits.', ' ',
    need > g.aside ? ['The smallest down payment and closing costs need ', cash(need), ' a month until then. You are at ', cash(round(g.aside)), '.'] : ['The smallest down payment, ', cash(round(C.minDown(H.price))), ', is covered at today’s pace.']);
}
// What the lender allows and what the month can carry are two different questions.
function budgetLine(H, g) {
  const more = g.extra > 0 ? `${cashText(g.extra)} more a month than you pay now` : 'no more a month than you pay now';
  return h('p', null, H.partner > 0 ? `Split by salary, your part is ${cashText(g.mine)}, ${more}. ` : `That is ${more}. `,
    g.after >= 0 ? ['After moving in you could still set aside ', cash(g.after), ' a month.'] : [h('span', { class: 'mark' }, `Your month is ${cashText(-g.after)} short of that`), ', even with nothing set aside.', g.price <= g.reach.price && ' A lender would still say yes.']);
}
function salaryField(H) {
  const b = moneyBox(H.gross, { onchange: () => { const a = b.read(); if (a) setHome({ gross: a }); } });
  return field('Yearly salary before tax', b);
}
function newBuildPanel(L, g) {
  const on = L.settings.province === 'ON', back = C.newHomeRebate(g.price, '2030-12-31', L.settings.province);
  return panel('home-new', 'If it is newly built',
    h('p', null, 'First-time buyers get back the 5% GST on a new home, up to $50,000.', on && ' Ontario gives back its 8% too, up to $80,000.', ' The agreement has to be signed before 2031 and the home finished before 2036.'),
    back > 0 && h('p', null, `On a ${cashText(g.price)} home that is `, h('span', { class: 'mark' }, cash(back)), '. ', g.homeYear > 2030 && `Your plan says ${g.homeYear}, which is too late to sign. Signing with a builder by the end of 2030 and moving in when it is finished would still count.`),
    on && App.today <= '2027-03-31' && h('p', null, 'Owned a home before? If you sign with a builder in Ontario by March 31, 2027, a temporary rebate can give you much the same.'),
    h('p', { class: 'sub small' }, 'You need to be a citizen or permanent resident, and the first to live there. Builders often quote a price with the rebate already taken off, so ask.'));
}

// ---------- stopping work ----------
function freePart(L, g) {
  const G = L.goal, f = g.free, late = f.age === null || f.age > G.free;
  const live = late ? C.livingFor(g.plan, G.free) : null;
  return partAt('free', `Stop working by ${G.free}`,
    h('p', { class: 'sub' }, 'At today’s pace, work becomes optional at'), h('span', { class: 'figure' }, f.age === null ? 'not yet' : `age ${Math.floor(f.age)}`),
    h('p', null, !late ? h('span', { class: 'mark' }, `${count(Math.floor(G.free - f.age), 'year')} to spare.`) : live ? ['To make it ', String(G.free), ', live on ', h('span', { class: 'mark' }, cash(live)), ` a month instead of ${cashText(round(g.living))}, or let every raise go to savings.`] : 'Not on this income alone. Raises that never reach your lifestyle are what change it.'),
    pathChart(f, G.free), freedLine(L, g),
    h('p', { class: 'sub small' }, `Enough is ${cashText(f.target)}. It pays for today’s life, drawing ${g.plan.draw}% a year, on top of CPP and OAS from 65.${L.home.on ? ' Buying the home is counted, and so is not paying rent afterwards. What the home is worth is not.' : ''}`),
    h('div', { class: 'grid2', style: 'margin-top:16px' }, slider('Stop working by', G.free, Math.max(35, Math.ceil(g.age) + 1), 70, 1, String, (x) => setGoal({ free: x })), slider('Yearly raises, all saved', G.raise, 0, 5, 0.5, (x) => (x ? x + '%' : 'none'), (x) => setGoal({ raise: x })),
      slider('Growth after inflation', G.real, 1, 7, 0.5, (x) => x + '%', (x) => setGoal({ real: x })), slider('Part-time pay after that', G.later, 0, 4000, 100, (x) => (x ? cashText(x) + ' a month' : 'none'), (x) => setGoal({ later: x })), slider('CPP and OAS from 65', G.pension, 0, 2500, 50, (x) => (x ? cashText(x) + ' a month' : 'none'), (x) => setGoal({ pension: x })),
      h('p', { class: 'sub small' }, 'New CPP pensions at 65 average $858 a month. Full OAS is about $765, after 40 adult years in Canada; ten years earns a quarter of it. Came later, or stopping early? Lower it.')),
    h('div', { class: 'folds' }, panel('free-life', `Life on the way${G.events.length ? ` (${G.events.length})` : ''}`, h('p', { class: 'sub' }, 'A wedding, a child, a year of studies. Add it and see what it does to the date.'),
      G.events.length > 0 && h('ul', { class: 'rows' }, G.events.map((e, i) => h('li', null, h('span', null, h('span', { class: 'hand' }, e.name), h('span', { class: 'tag' }, `at ${e.age}${e.once ? `, ${cashText(e.once)} once` : ''}${e.monthly ? `, ${cashText(e.monthly)} a month for ${e.years} years` : ''}`)), h('button', { type: 'button', class: 'quiet', onclick: () => change((X) => X.goal.events.splice(i, 1), `${e.name} removed.`) }, 'Remove')))),
      h('button', { type: 'button', class: 'alt', onclick: () => eventCard(g) }, 'Add something'))));
}
// What the loans take now can be saved once they are paid. It makes a big difference for later, so it says when it counts.
function freedLine(L, g) {
  const tap = (text, keep) => h('button', { type: 'button', class: 'quiet', style: 'padding-block:0;min-height:0', onclick: () => setGoal({ keep }) }, text);
  if (g.freed) return h('p', null, `The loans are paid in ${monthName(g.freed.end.slice(0, 7))}. From then on their `, cash(round(g.freed.n)), ' a month goes to savings, here and for the home. ', tap('Don’t count that', false));
  return !L.goal.keep && C.openDebts(L, App.today).some((d) => d.pay) ? h('p', { class: 'sub' }, 'What the loans take now isn’t counted as savings for later. ', tap('Count it once they are paid', true)) : null;
}
function eventCard(g) {
  const name = h('input', { type: 'text', maxlength: 30 }), at = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, value: Math.ceil(g.age) + 2 }), once = moneyBox(0, { placeholder: '0' }), monthly = moneyBox(0, { placeholder: '0' }), years = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, value: 1 });
  openCard('Life on the way', [h('div', { class: 'chips' }, [['Wedding', 1], ['Child', 18], ['Studies', 2], ['Car', 5], ['Helping parents', 10], ['Move', 1]].map(([x, y]) => h('button', { type: 'button', class: 'chip', onclick: () => { name.value = x; years.value = y; once.input.focus(); } }, x))), form(() => {
    const a = Number(at.value), b = once.read(true), c = monthly.read(true), y = Number(years.value);
    name.classList.toggle('bad', !name.value.trim()); at.classList.toggle('bad', !(a >= g.age));
    if (!name.value.trim() || !(a >= g.age) || b === null || c === null || !(b || c)) return;
    closeCard();
    change((L) => L.goal.events.push({ name: name.value.trim(), age: a, once: b, monthly: c, years: y || 1 }), `${name.value.trim()} added to the plan.`);
  }, h('div', { class: 'grid2' }, field('What', name), field('At what age', at), field('Paid once', once), field('Every month', monthly), field('For how many years', years)), h('button', { class: 'go' }, 'Add it'))]);
}
function pathChart(f, goal) {
  const pts = f.path.filter((p) => p.age <= Math.max(goal, f.age || 75) + 1.01), W = 560, H = 210, L_ = 8, B = 178;
  if (pts.length < 2) return null;
  const x0 = pts[0].age, x1 = pts.at(-1).age, top = Math.max(f.target, ...pts.map((p) => p.value)) * 1.08;
  const X = (a) => L_ + (a - x0) / (x1 - x0) * (W - 2 * L_), Y = (n) => B - Math.max(0, n) / top * (B - 14);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.age).toFixed(1)} ${Y(p.value).toFixed(1)}`).join(' ');
  return s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', style: 'margin-block:18px 6px', 'aria-label': `Savings from age ${Math.floor(x0)} to ${Math.floor(x1)}, against the ${cashText(f.target)} needed.` },
    s('path', { d: `${line} L${X(x1)} ${B} L${X(x0)} ${B} Z`, fill: 'var(--need)', opacity: 0.22 }), s('path', { d: line, fill: 'none', stroke: 'var(--need)', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('line', { x1: L_, x2: W - L_, y1: Y(f.target), y2: Y(f.target), stroke: 'var(--ink-2)', 'stroke-dasharray': '3 6', 'stroke-width': 1.5 }), s('text', { x: L_, y: Y(f.target) - 7 }, `enough: ${cashText(f.target)}`),
    s('line', { x1: L_, x2: W - L_, y1: B, y2: B, stroke: 'var(--rule-2)' }), s('text', { x: L_, y: B + 20 }, `now, ${Math.floor(x0)}`), (f.age === null || x1 - f.age > (x1 - x0) * 0.16) && s('text', { x: W - L_, y: B + 20, 'text-anchor': 'end' }, `age ${Math.floor(x1)}`),
    f.age !== null && f.age > x0 && [s('circle', { cx: X(Math.min(f.age, x1)), cy: Y(f.target), r: 7, fill: 'var(--stamp)' }), s('text', { class: 'hand', x: Math.min(W - 14, Math.max(40, X(f.age))), y: B + 22, 'text-anchor': 'middle' }, String(Math.floor(f.age)))]);
}

// ---------- the order money goes in ----------
function orderPart(L, g) {
  const e = C.emergency(g.cashNow, g.living), open = C.openDebts(L, App.today).sort((a, b) => b.rate - a.rate), dear = open.filter((d) => d.rate >= C.DEAR), match = L.goal.match;
  const step = (done, title, ...body) => h('li', { class: done ? 'done' : '' }, h('div', null, h('h3', null, title), body));
  return partAt('order', 'Where the next dollar goes', h('ol', { class: 'ladder' },
    step(match, 'Free money from work', h('p', { class: 'sub' }, match ? 'You take the whole match, or your work has none.' : 'If your employer matches what you put in an RRSP or pension, put in enough to get all of it. Nothing else pays that much on day one.'),
      h('button', { type: 'button', class: match ? 'quiet' : 'alt', onclick: () => setGoal({ match: !match }) }, match ? 'That changed' : 'I get all of it, or there is none')),
    step(e.months >= 1, 'One month of living, in cash', h('p', { class: 'sub' }, e.months >= 1 ? 'Enough that a bad week doesn’t end up on a card.' : ['You have ', cash(round(g.cashNow)), ' of ', cash(round(g.living)), '. It keeps a bad week from ending up on a card.'])),
    step(!dear.length, 'Clear expensive debt', dear.length ? h('p', null, h('span', { class: 'hand' }, dear[0].name), ` first, at ${dear[0].rate}%. What you owe costs about `, cash(round(C.debtCost(L, App.today))), ' a year.') : h('p', { class: 'sub' }, open.length ? `Nothing you owe costs ${C.DEAR}% or more, so the regular payments are enough.` : 'Nothing written here. A card balance or a car loan would go here.'),
      h('div', { class: 'line' }, open.map((d) => h('button', { type: 'button', class: 'alt', onclick: () => loanCard(d) }, `${d.name} ${cashText(C.owed(d, App.today))}`)), h('button', { type: 'button', class: 'quiet', onclick: () => debtForm(null) }, 'Add a debt'))),
    step(e.pct >= 100, 'Three months of living, in cash', h('div', { class: 'bar' }, h('i', { style: `width:${e.pct}%` })), h('p', { class: 'sub' }, cash(round(Math.min(e.have, e.target))), ' of ', cash(round(e.target)), '. A savings account you can reach any day, not an investment.')),
    L.home.on ? step(L.home.fhsa && L.home.fhsaUsed >= C.HOME.fhsaLife, 'FHSA, for the home', h('p', { class: 'sub' }, `${cashText(C.HOME.fhsaYear)} a year, ${cashText(C.HOME.fhsaLife)} in all. After that, up to $60,000 can come out of an RRSP for a first home and be paid back over 15 years.`)) : null,
    step(false, 'TFSA, for everything after', h('p', { class: 'sub' }, 'Growth and withdrawals are tax-free. Room adds up only from the year you were 18 and a resident of Canada, so if you moved here later, count from that year. Going over costs 1% a month.'), h('p', null, 'Invested today: ', cash(L.invest.value)), h('div', { class: 'line' }, h('button', { type: 'button', class: 'alt', onclick: () => investCard(g) }, 'I invested some'), h('button', { type: 'button', class: 'quiet', onclick: worthCard }, 'Update what it’s worth')))));
}
function investCard(g) { const n = moneyBox(0); openCard('I invested some', form(() => { const a = n.read(); if (a === null) return; n.input.classList.toggle('bad', a > g.cashNow); if (a > g.cashNow) return; closeCard(); change((L) => C.investMoney(L, a, App.today), `${cashText(a)} invested.`); }, field('How much', n, `From your ${cashText(g.cashNow)} in cash savings.`), h('button', { class: 'go' }, 'Write it down'))); }
function worthCard() { const n = moneyBox(App.state().invest.value); openCard('What it’s worth today', form(() => { const a = n.read(true); if (a === null) return; closeCard(); change((L) => { L.invest.value = a; }, 'Updated.'); }, field('All investments together', n, 'Once every few months is plenty. More often only feeds worry.'), h('button', { class: 'go' }, 'Save'))); }

// ---------- shoshin ----------
const LEARN = {
  inflation: ['Inflation', 'Prices creep up, so the same dollar buys less. Canada’s rate was 2.4% in November 2026. At that pace, $100 in 15 years buys what $70 buys today.', 'Why can’t savings just sit in chequing?'],
  mutual: ['Mutual fund and its fee', 'Many people’s money in one pot, invested by a manager. The yearly fee is the MER. On $10,000, 2% is $200 a year and 0.2% is $20, whether the fund does well or not.', 'What would you look at before buying one?'],
  index: ['Index fund', 'A fund that copies a whole market instead of picking winners, so it costs little. It rises when the market rises and falls when it falls.', 'What do you own when you own one?'],
  auto: ['Automatic contributions', 'The same amount on the same day, whatever the price. When prices drop, it buys more. The video calls this an SIP; banks here say pre-authorized contribution.', 'Why does a fixed day beat waiting for a good moment?'],
  accounts: ['TFSA, FHSA, RRSP', 'These are not investments but wrappers around them. TFSA: growth is tax-free. FHSA: tax break now, tax-free for a first home. RRSP: tax break now, taxed when you take it out.', 'Which one comes first for you, and why?'],
};
function learnPart(L) {
  const n = C.TOPICS.filter((t) => L.invest.notes[t]).length;
  return partAt('shoshin', `Understand it first (${n} of 5)`, h('p', { class: 'sub' }, 'Read one, then explain it in your own words. If you can’t yet, you have found what to learn next.'), h('div', { class: 'folds' }, C.TOPICS.map((t) => {
    const [title, text, ask] = LEARN[t], drafts = App.words || (App.words = {});
    const a = h('textarea', { rows: 2, 'aria-label': ask, placeholder: ask, oninput: () => { drafts[t] = a.value; } }, drafts[t] ?? L.invest.notes[t] ?? '');
    return panel('learn-' + t, [title, L.invest.notes[t] ? h('span', { class: 'tag' }, 'explained') : null], h('p', null, text), a, h('button', { type: 'button', class: 'alt', onclick: () => { const x = a.value.trim(); if (x.split(/\s+/).length < 5) { toast('A full sentence, in your own words.'); return; } App.freshHabit = 'shoshin'; change((X) => { X.invest.notes[t] = x; }, 'Explained.'); } }, 'Save my words'));
  })));
}
function tipPart(L, g) {
  const last = L.invest.tips.at(-1);
  return part('Someone gave you a tip?', h('p', { class: 'sub' }, last ? ['Last one: ', h('span', { class: 'hand' }, last.name), last.ok ? ', passed.' : ', did not pass.'] : 'Three questions before any money moves.'), h('button', { type: 'button', class: 'alt', style: 'margin-top:12px', onclick: () => tipCard(g) }, 'Ask the three questions'));
}
function tipCard(g) {
  const name = h('input', { type: 'text', maxlength: 50, placeholder: 'A stock, a coin, a friend’s fund' }), n = moneyBox(0), why = h('textarea', { rows: 3 }), after = h('span', null, 'this money falls by 20%');
  let calm = null, time = null;
  const spare = C.emergency(g.have, g.living).spare, out = h('div', { class: 'stack', 'aria-live': 'polite' });
  n.input.addEventListener('input', () => { const a = C.parseAmount(n.input.value); after.textContent = a ? `${cashText(a)} becomes ${cashText(C.r2(a * 0.8))}` : 'this money falls by 20%'; });
  const SAY = { explain: 'You haven’t explained it yet. If it takes someone else to explain it, it isn’t yours to buy.', fall: 'A 20% fall would shake you out. Use an amount whose fall you could shrug at.', soon: 'Money you need within five years belongs in savings. A fall may not recover in time.', emergency: 'This would eat into your three months of emergency money.' };
  openCard('Three questions', [form(() => {
    const a = n.read(); if (a === null || calm === null || !time) { put(out, h('p', { class: 'oops' }, 'Answer all three, and write the amount.')); return; }
    const r = C.tipCheck({ amount: a, why: why.value, calm, when: time }, spare);
    put(out, ...(r.ok ? [h('p', null, h('span', { class: 'mark' }, 'It passes.'), ' You can explain it, survive a fall, and wait. Start small anyway.')] : [h('p', null, h('b', null, 'Not yet.')), ...r.reasons.map((x) => h('p', null, SAY[x]))]));
    App.store.mutate((L) => L.invest.tips.push({ date: App.today, name: name.value.trim() || 'A tip', amount: a, why: why.value.trim(), ok: r.ok }));
  }, h('div', { class: 'grid2' }, field('What is it?', name), field('How much?', n)), field('1. What do I actually understand about it?', why), h('div', { class: 'field' }, h('span', null, '2. What if ', after, '?'), choices([[true, 'I’d leave it alone'], [false, 'I’d want out']], null, (x) => { calm = x; }, 'If it falls')),
    h('div', { class: 'field' }, h('span', null, '3. When will I need this money?'), choices([['soon', 'Within 5 years'], ['late', 'Later than that']], null, (x) => { time = x; }, 'When')), h('button', { class: 'go' }, 'Check it'), out)]);
}

// ---------- gaman ----------
function gamanPart(L) {
  const x = L.invest.letter;
  return partAt('gaman', 'When the market falls', x ? h('blockquote', { class: 'hand', style: 'margin:0;white-space:pre-line;line-height:1.7' }, x.text) : h('p', { class: 'sub' }, 'Write yourself a letter while you are calm. The app will read it back to you when you are not.'), h('div', { class: 'line', style: 'margin-top:14px' }, h('button', { type: 'button', class: x ? 'quiet' : 'go', onclick: letterCard }, x ? 'Rewrite it' : 'Write the letter'), x && h('button', { type: 'button', class: 'go', onclick: fallCard }, 'It’s falling now')),
    L.invest.falls.length > 0 && h('p', { class: 'sub', style: 'margin-top:10px' }, `You sat still ${count(L.invest.falls.filter((f) => !f.changed).length, 'time')}.`));
}
function letterCard() { const x = App.state().invest.letter, a = h('textarea', { rows: 5, placeholder: 'I am not investing for next month. I am investing for…' }, x ? x.text : ''); openCard('A letter to yourself', form(() => { if (!a.value.trim()) return; closeCard(); App.freshHabit = 'gaman'; change((L) => { L.invest.letter = { text: a.value.trim(), date: App.today }; }, 'Letter kept.'); }, field('Why are you investing, and for how long?', a), h('button', { class: 'go' }, 'Keep it'))); }
function fallCard() {
  const L = App.state(), paid = moneyBox(L.invest.value), now = moneyBox(0), out = h('div', { class: 'stack', 'aria-live': 'polite' });
  const done = (changed, text) => { closeCard(); const f = C.fallSize(C.parseAmount(paid.input.value) || 0, C.parseAmount(now.input.value) || 0); App.freshHabit = 'gaman'; change((X) => X.invest.falls.push({ date: App.today, ...f, changed }), text); };
  openCard('It’s falling', [form(() => { const a = paid.read(), b = now.read(); if (a === null || b === null) return; const f = C.fallSize(a, b); put(out, h('p', null, f.lost ? ['Down ', cash(f.lost), `, or ${f.pct}%. Falls like this come every few years. It is a loss only if you sell.`] : 'It isn’t below what you put in.'), h('p', { class: 'hand', style: 'white-space:pre-line;line-height:1.7' }, L.invest.letter.text), h('h2', null, 'Has your goal changed?'), h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: () => done(false, 'Then there is nothing to do today.') }, 'No, same goal'), h('button', { type: 'button', class: 'alt', onclick: () => done(true, 'Write down what changed, and decide in a week.') }, 'Yes, it has'))); }, h('div', { class: 'grid2' }, field('What you put in', paid), field('What it shows now', now)), h('button', { class: 'go' }, 'Look at it calmly')), out]);
}
