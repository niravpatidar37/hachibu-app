// Prices that climb: a bill that went up, and a nudge to compare before insurance, a phone or internet renews.
// The rules named here were read in December 2026: rent at ontario.ca, phone and internet contracts at crtc.gc.ca (the
// Wireless Code and the Internet Code) and ccts-cprst.ca, car insurance at fsrao.ca.
'use strict';

const monthOf = (key) => monthName(key, key.slice(0, 4) === App.today.slice(0, 4) ? { month: 'long' } : undefined); // the year only when it isn’t this one
const riseTitle = (x) => (x.coming ? `${x.name} goes up by ${cashText(x.more)} in ${monthOf(x.since)}` : `${x.name} went up by ${cashText(x.more)}`);
const riseFact = (x) => [x.coming ? 'It is ' : 'It was ', cash(x.was), x.coming ? ' now and will be ' : ' and is ', cash(x.now), x.coming ? '' : ` since ${monthOf(x.since)}`, '. In a year that is ', h('span', { class: 'mark' }, cash(x.year)), ' more.'];
const rentText = (r, key) => (r.over ? `That is above the ${r.pct}% a landlord in Ontario may add in ${key.slice(0, 4)} without approval, so ${cashText(r.most)} at most. A home that was first lived in after November 15, 2018 has no such limit.` : `That is within the ${r.pct}% a landlord in Ontario may add in ${key.slice(0, 4)}.`);
// The regulator's own tool, only for car insurance in Ontario.
const ranger = (x) => x.car && App.state().settings.province === 'ON' && 'The Rate Ranger of the regulator, FSRA, shows what drivers like you near you pay: regulatorrateranger.fsrao.ca. If yours is in the middle or high range, it pays to look around.';
function riseAdvice(x) {
  if (x.kind === 'rent') return x.rent ? [rentText(x.rent, x.since), 'It takes 90 days of notice on the official form, and at least 12 months since the last increase. If something isn’t right, the Landlord and Tenant Board can decide on it, up to a year after you first paid it.'] : ['Every province has its own rules for how often rent can go up and by how much. Look up yours before you agree.'];
  if (x.kind === 'phone' || x.kind === 'internet') return [x.kind === 'phone' ? 'While a contract runs, its price can’t go up without your yes. Once it is over it can, and then it is time to compare.' : 'While a contract with a big internet company runs, its price can’t go up without your yes. Once it is over it can, with 60 days of notice, and then it is time to compare.', 'Ask what new customers pay, and say what another company offers. When a company doesn’t keep to the contract, the CCTS helps for free, at ccts-cprst.ca.'];
  if (x.kind === 'insurance') return ['Prices differ a lot between insurers, so get at least three quotes for the same cover. Then ask your own company if it can match the best one.', ranger(x), 'Leaving before the policy ends can cost a penalty, so let a new one start on the day this one ends. And keep paying until then: a policy that is cancelled for not paying can make the next one dearer.'].filter(Boolean);
  if (x.kind === 'sub') return ['Is it worth that to you every month? If not, cancel it with the company, and then here.'];
  if (x.kind === 'power') return [`${x.winter ? 'That is usual in the cold months. ' : ''}Look on the bill at how much you used${x.winter ? ' a year ago' : ''}. If that is the same, it is the rate that went up.`];
  return ['Ask what changed, and if there is a cheaper way to get the same.'];
}
const riseSeen = (x) => () => { closeCard(); change((L) => C.riseSeen(L, x.id, App.today), 'Seen. It counts with the new amount.'); };
function riseCard(x) {
  const b = App.state().bills.find((y) => y.id === x.id), tap = (cls, text, f) => h('button', { type: 'button', class: cls, onclick: f }, text);
  openCard(riseTitle(x), [h('p', null, riseFact(x)), riseAdvice(x).map((t) => h('p', null, t)), h('div', { class: 'line' }, tap('go', 'I’ve seen it', riseSeen(x)), x.kind === 'sub' && tap('alt', 'I cancelled it', () => endCard(b)), tap('alt', x.coming ? 'Change it' : 'The amount is different', () => billCard(b)))], true);
}

// ---------- before it renews ----------
const COMPARE = {
  insurance: ['Get at least three quotes for the same cover. A broker can ask several companies at once, and some sell only directly.', 'Ask each one what it takes off when you have your home and your car with them.', 'Call your own company with the best quote and ask if it can match that.', 'If you switch, let the new policy start on the day the old one ends. Then there is no penalty and no day without cover.'],
  phone: ['Look up how much data you really use. It is in your company’s app.', 'Compare plans for a phone you already have, also from the cheaper brands of the big companies.', 'Call, and ask for what new customers pay.', 'If you switch, keep your number: the new company moves it over. Don’t cancel the old plan first, or the number is gone.'],
  internet: ['Look at your bill for the date a discount ends.', 'Compare what other companies offer at your address, the small ones too. Many use the same lines.', 'Call, and ask for what new customers pay.', 'If you switch, let the new one start before the old one stops, and send the old modem back.'],
};
const yearlyOr = (x) => (x.jar ? ' a year' : ' a month');
function renewCard(x) {
  const until = C.shiftPeriod(x.when, 1).start, tap = (cls, text, f) => h('button', { type: 'button', class: cls, onclick: () => { closeCard(); f(); } }, text);
  openCard(`${x.name} renews in ${monthOf(x.when)}`, [h('p', null, 'It costs ', cash(x.amount), yearlyOr(x), ' now. Compare before it goes on by itself.'), h('ol', { class: 'ladder' }, (COMPARE[x.kind] || COMPARE.internet).map((t, i) => (x.car && i === 1 ? 'Ask each one about discounts: winter tires, few kilometres, home and car together. In Ontario every insurer has one for winter tires.' : t)).map((t) => h('li', null, h('div', null, h('p', null, t))))), ranger(x) && h('p', null, ranger(x)),
    h('div', { class: 'line' }, tap('go', 'I have compared', () => change((L) => C.renewLater(L, x.id, until), x.jar ? 'Good. Its jar asks what it cost.' : `Good. In ${monthOf(until.slice(0, 7))} you get asked what it costs then.`)), tap('alt', 'Remind me in two weeks', () => change((L) => C.renewLater(L, x.id, C.addDays(App.today, 14)), 'In two weeks, then.')), !x.jar && tap('quiet', 'It is another month', () => renewMonths()))], true);
}
// A month to pick, or that it isn't known, or that it never renews. Older months stay in the list when one was picked.
function monthPick(value) {
  const now = App.today.slice(0, 7), keys = Array.from({ length: 25 }, (_, i) => C.shiftPeriod(now, i).key), all = value && !keys.includes(value) ? [value, ...keys] : keys;
  const el = h('select', null, h('option', { value: '', selected: value === undefined }, 'I don’t know yet'), h('option', { value: 'no', selected: value === false }, 'It doesn’t renew'), all.map((k) => h('option', { value: k, selected: k === value }, monthName(k))));
  el.read = () => (el.value === 'no' ? false : el.value || undefined);
  return el;
}
function renewMonths() {
  const list = App.state().bills.filter((b) => b.amount > 0 && (C.comparable(b) || b.renews)).map((b) => ({ b, box: monthPick(b.renews) }));
  openCard('When do they renew?', [h('p', { class: 'sub' }, 'The month a policy, a contract or a discount ends. It is on the papers or in the company’s app. You get a nudge to compare: 45 days ahead for insurance, 30 days for a phone or internet.'), form(() => {
    closeCard();
    change((L) => { for (const { b, box } of list) if (box.read() !== b.renews) C.setRenew(L, b.id, box.read()); if (C.renewAsk(L).length) L.renewLater = C.addDays(App.today, 30); }, 'Written down.');
  }, h('div', { class: 'grid2' }, list.map(({ b, box }) => field(b.name, box))), h('button', { class: 'go' }, 'Save'))], true);
}
