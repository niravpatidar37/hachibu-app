// Hachibu money rules. No screens and no saving in here, only arithmetic,
// so every rule can be tested with plain numbers. The ones that split or round money come from
// rules.js, where they are proven.
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./rules.js') : Rules);
  if (node) module.exports = api;
  else root.Core = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rules) {
  'use strict';

  // ---------- numbers ----------
  const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const sum = (list, pick) => r2(list.reduce((t, x) => t + (pick ? pick(x) : x), 0));
  const amount = (x) => x.amount;
  const cents = (n) => Math.round(n * 100);

  function money(n) {
    const v = r2(Math.abs(n));
    const cents = Number.isInteger(v) ? 0 : 2;
    const digits = v.toLocaleString('en-CA', { minimumFractionDigits: cents, maximumFractionDigits: cents });
    return { sign: n < 0 && v !== 0 ? '−' : '', symbol: '$', digits };
  }

  // "1,500", "$ 250.50" and "12,50" all mean what the writer meant. Null for anything else.
  function parseAmount(raw) {
    let s = String(raw == null ? '' : raw).replace(/[$\s]/g, '');
    if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    s = s.replace(/,/g, '');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const n = r2(Number(s));
    return n > 0 && n < 1e8 ? n : null;
  }

  // Combined GST/HST and provincial rate. Source: CRA "GST/HST calculator (and rates)", read December 2026.
  const PROVINCES = [
    { id: 'AB', name: 'Alberta', tax: 5 }, { id: 'BC', name: 'British Columbia', tax: 12 },
    { id: 'MB', name: 'Manitoba', tax: 12 }, { id: 'NB', name: 'New Brunswick', tax: 15 },
    { id: 'NL', name: 'Newfoundland and Labrador', tax: 15 }, { id: 'NS', name: 'Nova Scotia', tax: 14 },
    { id: 'NT', name: 'Northwest Territories', tax: 5 }, { id: 'NU', name: 'Nunavut', tax: 5 },
    { id: 'ON', name: 'Ontario', tax: 13 }, { id: 'PE', name: 'Prince Edward Island', tax: 15 },
    { id: 'QC', name: 'Quebec', tax: 14.975 }, { id: 'SK', name: 'Saskatchewan', tax: 11 },
    { id: 'YT', name: 'Yukon', tax: 5 },
  ];
  const taxOf = (province) => (PROVINCES.find((p) => p.id === province) || { tax: 0 }).tax;
  const withTax = (tag, province) => Rules.withTax(cents(tag), Math.round(taxOf(province) * 1000)) / 100;

  // ---------- days and months ----------
  // Dates are 'YYYY-MM-DD' strings; arithmetic goes through UTC so clock changes can't shift a day.
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const fromUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
  const DAY = 86400000;
  const addDays = (s, n) => fromUtc(utc(s) + n * DAY);
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY);

  function shiftPeriod(key, n) {
    const [y, m] = key.split('-').map(Number);
    const start = fromUtc(Date.UTC(y, m - 1 + n, 1));
    const end = fromUtc(Date.UTC(y, m + n, 0));
    return { key: start.slice(0, 7), start, end, days: daysBetween(start, end) + 1 };
  }
  const periodOf = (day) => shiftPeriod(day.slice(0, 7), 0);
  const within = (from, to) => (x) => x.date >= from && x.date <= to;

  // ---------- paydays ----------
  // Two cheques is a usual month for pay every two weeks; twice a year a month holds three.
  const USUAL = { week: 4, '2weeks': 2, twice: 2, month: 1 };
  const usualCheques = (pay) => USUAL[pay.every] || 1;

  function paydaysIn(pay, p) {
    if (pay.every === 'week' || pay.every === '2weeks') {
      const step = pay.every === 'week' ? 7 : 14;
      const out = [];
      let d = addDays(p.start, ((daysBetween(p.start, pay.date) % step) + step) % step);
      for (; d <= p.end; d = addDays(d, step)) out.push(d);
      return out;
    }
    const days = (pay.days || [1]).map((d) => `${p.key}-${pad(Math.min(d, p.days))}`);
    return [...new Set(days)].sort();
  }

  // ---------- hara hachi bu: 80 / 20 ----------
  // livingBase is the monthly pay you settled your lifestyle on. Of a usual cheque, 20% moves
  // first. Anything above the usual cheque (overtime, a raise) moves whole, and so does the
  // extra cheque of a three-payday month, because you already live on two.
  function toMove(s, came, isExtra) {
    if (isExtra) return came;
    return Rules.moveFirst(cents(came), cents(s.livingBase), usualCheques(s.pay), s.savePct, cents(s.extra || 0)) / 100;
  }

  // ---------- the ledger ----------
  const CATS = [
    { id: 'groceries', name: 'Groceries', kind: 'need' },
    { id: 'transport', name: 'Transport', kind: 'need' },
    { id: 'home', name: 'Home', kind: 'need' },
    { id: 'health', name: 'Health', kind: 'need' },
    { id: 'family', name: 'Family', kind: 'need' },
    { id: 'learning', name: 'Learning', kind: 'need' },
    { id: 'unexpected', name: 'Unexpected', kind: 'need' },
    { id: 'debt', name: 'Extra on a debt', kind: 'need' },
    { id: 'delivery', name: 'Food delivery', kind: 'want' },
    { id: 'eatout', name: 'Eating out', kind: 'want' },
    { id: 'shopping', name: 'Shopping', kind: 'want' },
    { id: 'fun', name: 'Fun', kind: 'want' },
    { id: 'forgotten', name: 'Not written down', kind: 'want' },
  ];
  const catOf = (id) => CATS.find((c) => c.id === id) || CATS.find((c) => c.id === 'unexpected');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function newLedger() {
    return {
      v: 1, started: null,
      settings: { province: 'ON', pay: { every: '2weeks', amount: 0, date: null, days: [15, 31] }, livingBase: 0, savePct: 20, extra: 0, opening: 0, theme: 'auto', tint: 'blue', lockAfter: 2, open: false },
      bills: [], yearly: [], debts: [], months: {}, entries: [], quiet: [], skipTo: null, nextCopy: null,
      savings: [], extraIn: [], wants: [], sell: [], lean: null, leanPast: [],
      invest: { value: 0, notes: {}, tips: [], letter: null, falls: [] },
      craft: { name: '', goal: 60, log: {} },
      goal: { age: null, on: null, match: false, free: 65, real: 5, draw: 3.5, later: 0, raise: 0, pension: 1500, events: [] },
      home: { on: true, age: 35, price: 0, gross: 0, partner: 0, rate: 4.8, years: 30, growth: 1, fhsa: false, fhsaUsed: 0 },
    };
  }

  // The current month always mirrors today's settings and bills. Once the next month
  // starts, the old page is never touched again, so history stays as it was lived.
  function ensureMonth(L, today) {
    const p = periodOf(today);
    const s = L.settings;
    const m = L.months[p.key] || (L.months[p.key] = { opened: null, kaizen: null, stamps: {} });
    const from = L.started && L.started > p.start ? L.started : p.start;
    for (const d of L.debts) tidy(d, today);
    const partial = from > p.start;
    const n = usualCheques(s.pay);
    const away = (d) => [...L.leanPast, ...(L.lean ? [L.lean] : [])].some((x) => d >= x.since && (!x.until || d < x.until));
    const all = [...new Set([...paydaysIn(s.pay, p).filter((d) => !away(d)), ...Object.keys(m.stamps)])].sort();
    m.from = from;
    m.cheques = all.map((date, i) => ({ date, extra: !partial && i >= n })).filter((c) => c.date >= from).map((c) => {
      const stamp = m.stamps[c.date];
      const came = stamp ? stamp.came : s.pay.amount;
      return { ...c, came, move: toMove(s, came, c.extra), stamped: !!stamp, moved: stamp ? stamp.moved : 0 };
    });
    m.lean = !!L.lean;
    m.bills = [...L.bills.map((b) => ({ ...b })), ...L.yearly.map((y) => ({ id: 'y:' + y.id, name: y.name, kind: 'yearly', amount: m.lean ? 0 : yearlyShare(L, y, p.key) })).filter((b) => b.amount > 0),
      ...L.debts.map((d) => ({ id: 'd:' + d.id, name: d.name, kind: 'loan', amount: loanBill(d, p) })).filter((b) => b.amount > 0)];
    if (m.lean) {
      m.income = r2(sum(m.cheques, (c) => c.came) + (L.lean.since <= p.start ? L.lean.monthly : 0));
      m.setAside = sum(m.cheques, (c) => c.moved);
      m.limit = L.lean.budget;
      return p;
    }
    // A short first page has no full month of pay behind it, so its limit comes from a usual month.
    m.income = partial ? s.livingBase : sum(m.cheques, (c) => c.came);
    m.setAside = partial ? n * toMove(s, s.livingBase / n, false) : sum(m.cheques, (c) => c.move);
    m.limit = r2(m.income - m.setAside);
    return p;
  }

  function byCategory(entries) {
    const out = new Map();
    for (const e of entries) {
      const c = catOf(e.cat);
      const row = out.get(c.id) || { id: c.id, name: c.name, kind: c.kind, total: 0, count: 0 };
      row.total = r2(row.total + e.amount);
      if (e.amount > 0) row.count++; // money back lowers the total but is not another purchase
      out.set(c.id, row);
    }
    return [...out.values()].sort((a, b) => b.total - a.total);
  }

  const perDay = (left, days) => Rules.dayShare(Math.max(0, cents(left)), days) / 100;
  const BLANK = { income: 0, limit: 0, setAside: 0, bills: [], cheques: [], stamps: {}, opened: null, kaizen: null };
  function monthView(L, key, today) {
    const p = shiftPeriod(key, 0);
    const m = L.months[key] || { ...BLANK, from: p.start };
    const partial = m.from > p.start;
    const entries = L.entries.filter(within(m.from, p.end));
    const everyday = entries.filter((e) => !e.src); // paid from a jar or from savings: not this month's money
    const byCat = byCategory(everyday);
    const kept = sum(L.extraIn.filter(within(m.from, p.end)), (x) => x.amount - x.aside);
    const bills = sum(m.bills, amount);
    const daily = r2(m.limit - bills);
    const pot = r2((partial ? Math.floor(daily * (daysBetween(m.from, p.end) + 1) / p.days) : daily) + kept);
    const needs = sum(byCat.filter((c) => c.kind === 'need'), (c) => c.total);
    const wants = sum(byCat.filter((c) => c.kind === 'want'), (c) => c.total);
    const spent = r2(needs + wants);
    const left = r2(pot - spent);
    const live = today >= p.start && today <= p.end;
    const daysLeft = live ? daysBetween(today, p.end) + 1 : 0;
    const spentToday = live ? sum(everyday.filter((e) => e.date === today), amount) : 0;
    const share = live ? perDay(left + spentToday, daysLeft) : 0;
    const status = pot <= 0 ? 'bills' : left < 0 ? 'over' : spentToday > share ? 'tight' : 'ok';
    return {
      ...p, from: m.from, partial, lean: !!m.lean, opened: m.opened, kaizen: m.kaizen, cheques: m.cheques, kept,
      income: m.income, limit: m.limit, setAside: m.setAside, moved: sum(m.cheques, (c) => c.moved),
      entries, byCat, bills, pot, needs, wants, spent, left, live, daysLeft, spentToday, share, status,
      usualDay: perDay(daily, p.days),
      todayLeft: left < 0 || pot <= 0 ? 0 : r2(share - spentToday),
      tomorrow: daysLeft > 1 ? perDay(left, daysLeft - 1) : 0,
    };
  }

  // One order feels small. Seven days of them, written down, doesn't.
  function echo(L, cat, today) {
    const hits = L.entries.filter(within(addDays(today, -6), today)).filter((e) => e.cat === cat && !e.src);
    const total = sum(hits, amount);
    return { total, count: hits.filter((e) => e.amount > 0).length, yearly: r2(total * 52) };
  }

  function leaks(L, key) {
    const v = monthView(L, key, '');
    const items = v.byCat.filter((c) => c.kind === 'want').map((c) => ({ id: c.id, name: c.name, total: c.total, count: c.count }));
    const idle = ((L.months[key] || BLANK).bills).filter((b) => b.kind === 'sub' && b.used === false);
    if (idle.length) items.push({ id: 'unused', name: 'Unused subscriptions', total: sum(idle, amount), count: idle.length });
    items.sort((a, b) => b.total - a.total);
    return { items, total: sum(items, (i) => i.total) };
  }

  // Most specific first: "metro pass" is transit, plain "Metro" is the grocery store,
  // "uber eats" is a delivery, plain "uber" is a ride.
  const WORDS = [
    ['delivery', 'uber eats|ubereats|doordash|door dash|skipthedishes|skip the dishes|skip dishes|instacart meal|fantuan|takeout|takeaway|ordered in'],
    ['transport', 'metro pass|metro ticket|bus pass|go train|go bus|gas station'],
    ['home', 'phone bill|cell bill|water bill|gas bill|enbridge|rent|hydro|electricity|internet|wifi|rogers|bell|telus|fido|koodo|freedom mobile|public mobile|insurance|laundry|cleaning|detergent'],
    ['groceries', 'grocery|groceries|no frills|nofrills|freshco|food basics|loblaws|superstore|sobeys|metro|costco|walmart|farm boy|longos|instacart|save on foods|safeway|maxi|provigo|iga|t&t|indian store|vegetables|veggies|fruit|fruits|milk|bread|eggs|rice|atta|dal|paneer'],
    ['transport', 'uber|lyft|taxi|cab|presto|ttc|stm|opus|translink|compass card|oc transpo|via rail|bus|train|petro canada|petro-canada|petrocan|esso|shell|gas|parking|407|toll|oil change|carwash|car wash'],
    ['health', 'shoppers drug mart|shoppers|rexall|pharmacy|prescription|medicine|doctor|dentist|physio|clinic|massage|gym|goodlife|fit4less|glasses'],
    ['learning', 'book|books|course|udemy|coursera|tuition|exam|kindle|workshop|class|indigo'],
    ['unexpected', 'wedding|repair|repairs|fix|fine|ticket|plumber|mechanic|emergency|vet|tow'],
    ['family', 'sent money|send money|sent home|remitly|western union|wise transfer|gift|mom|dad|kids|school|daycare|diapers|toy|toys|birthday'],
    ['fun', 'movie|movies|cineplex|netflix|crave|disney|spotify|game|games|steam|riot|valorant|concert|trip|hotel|airbnb|party|lcbo|beer store'],
    ['shopping', 'amazon|canadian tire|dollarama|winners|homesense|marshalls|best buy|ikea|sport chek|shein|temu|uniqlo|h&m|zara|clothes|shirt|shoes|boots|jacket|jeans|dress|gadget|headphones|phone|sale'],
    ['eatout', 'tims|timmies|tim hortons|starbucks|second cup|coffee|tea|chai|cafe|mcdonalds|a&w|harveys|popeyes|kfc|wendys|burger|pizza|shawarma|sushi|restaurant|breakfast|brunch|lunch|dinner|snack|snacks|samosa|bubble tea|bar|pub'],
  ].map(([cat, words]) => [cat, new RegExp(`(^|[^a-z0-9])(${words})(?![a-z0-9])`)]);
  const plain = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();

  function guessCat(note, L) {
    const n = plain(note);
    if (!n) return null;
    for (let i = L.entries.length - 1; i >= 0; i--) if (!L.entries[i].debt && plain(L.entries[i].note) === n) return L.entries[i].cat;
    const hit = WORDS.find(([, re]) => re.test(n));
    return hit ? hit[0] : null;
  }

  // ---------- paydays, moved first ----------
  function stampPayday(L, date, came, moved, today) {
    const key = date.slice(0, 7);
    const m = L.months[key] || (L.months[key] = { opened: null, kaizen: null, stamps: {} });
    m.stamps[date] = { came, moved, on: today };
    L.savings = L.savings.filter((s) => s.ref !== date);
    if (moved > 0) L.savings.push({ id: uid(), date: today, amount: moved, kind: 'payday', ref: date });
    const c = (m.cheques || []).find((x) => x.date === date);
    if (!c) return;
    Object.assign(c, { came, moved, move: toMove(L.settings, came, c.extra), stamped: true });
    if (m.from > shiftPeriod(key, 0).start) return;
    m.income = sum(m.cheques, (x) => x.came);
    m.setAside = sum(m.cheques, (x) => x.move);
    m.limit = r2(m.income - m.setAside);
  }

  function duePaydays(L, today) {
    if (L.lean) return [];
    const cur = periodOf(today).key;
    return [shiftPeriod(cur, -1).key, cur]
      .flatMap((k) => (L.months[k] || {}).cheques || [])
      .filter((c) => !c.stamped && c.date <= today);
  }
  function nextPayday(L, today) {
    const cur = periodOf(today);
    return [cur, shiftPeriod(cur.key, 1)].flatMap((p) => paydaysIn(L.settings.pay, p)).find((d) => d > today) || null;
  }

  const addSaving = (L, date, n, kind, note) => L.savings.push({ id: uid(), date, amount: n, kind, note: note || '' });
  const savings = (L) => r2((L.settings.opening || 0) + sum(L.savings, (s) => (s.kind === 'out' || s.kind === 'invest' ? -s.amount : s.amount)));

  // ---------- kaizen: one small step a month ----------
  // About 1.5% of a month's pay, rounded to a number you'd say out loud.
  function niceStep(monthly) {
    const want = monthly * 0.015;
    const steps = [5, 10, 20, 50, 100, 200, 500];
    return steps.reduce((best, s) => (Math.abs(s - want) < Math.abs(best - want) ? s : best));
  }

  function kaizenIdeas(L, today) {
    const ideas = [];
    const tracked = L.started ? Math.min(31, daysBetween(L.started, today) + 1) : 0;
    if (tracked >= 7) {
      const recent = byCategory(L.entries.filter((e) => !e.src).filter(within(addDays(today, -30), today)));
      for (const c of recent.filter((x) => x.kind === 'want' && x.id !== 'forgotten')) {
        const was = Math.round(c.count * 31 / tracked);
        if (c.count >= 3 && was >= 4) ideas.push({ type: 'fewer', cat: c.id, name: c.name, was, allow: was - 2, saves: r2(2 * c.total / c.count) });
      }
      ideas.splice(2);
    }
    for (const b of L.bills) if (b.kind === 'sub' && b.used === false) ideas.push({ type: 'cancel', bill: b.id, name: b.name, saves: b.amount });
    const d = firstDebt(L, today); // only the dearest debt: a little more on a cheap loan while a card is open costs money
    if (d && d.pay) {
      const add = niceStep(d.pay.amount * 10 / 3), to = r2(d.plus + add), now = forecast(d, today, d.plus), then = forecast(d, today, to);
      if (now.end && then.payments < now.payments) ideas.push({ type: 'loan', debt: d.id, name: d.name, add, to, saves: r2(now.interest - then.interest), fewer: now.payments - then.payments });
    }
    const add = niceStep(L.settings.livingBase);
    ideas.push({ type: 'more', add, saves: add });
    return ideas;
  }

  function chooseKaizen(L, idea, today) {
    const m = L.months[periodOf(today).key];
    const s = L.settings;
    const old = m.kaizen, loan = old && old.type === 'loan' && L.debts.find((d) => d.id === old.debt);
    if (old && old.type === 'more') s.extra = Math.max(0, r2(s.extra - old.add));
    if (loan) changeDebt(L, loan.id, { plus: Math.max(0, r2(loan.plus - old.add)) }, today);
    m.kaizen = idea ? { ...idea, chosen: today } : null;
    if (idea && idea.type === 'more') s.extra = r2(s.extra + idea.add);
    if (idea && idea.type === 'loan') changeDebt(L, idea.debt, { plus: idea.to }, today);
    ensureMonth(L, today);
  }

  function kaizenStatus(L, key, today) {
    const m = L.months[key];
    const k = m && m.kaizen;
    if (!k) return null;
    const p = shiftPeriod(key, 0);
    const ended = today > p.end;
    if (k.type === 'fewer') {
      const used = L.entries.filter(within(m.from, p.end)).filter((e) => e.cat === k.cat && e.amount > 0 && !e.src).length;
      return { state: used > k.allow ? 'missed' : ended ? 'kept' : 'going', used, allow: k.allow };
    }
    const loan = k.type === 'loan' && L.debts.find((d) => d.id === k.debt);
    const met = k.type === 'cancel' ? !L.bills.some((b) => b.id === k.bill)
      : loan ? loan.plus >= k.to && (ended || loanLines(L, addDays(k.chosen, 1), today).some((x) => x.debt === loan.id && !x.extra))
      : k.type === 'more' ? m.cheques.length > 0 && m.cheques.every((c) => c.stamped && c.moved >= c.move)
        : !!k.done;
    return { state: met ? 'kept' : ended ? 'missed' : 'going' };
  }

  // ---------- mottainai: repair, wait, or let go before buying ----------
  function wantAdvice({ state, price, fixCost, usualDay }) {
    if (state === 'fixable' && fixCost <= price / 2) return { path: 'fix', wait: 30, saves: r2(price - fixCost) };
    if (state === 'works') return { path: 'keep', wait: 30, saves: price };
    return { path: 'wait', wait: price <= usualDay ? 1 : 7, saves: price };
  }
  const daysOfMoney = (price, usualDay) => (usualDay > 0 ? Math.ceil(price / usualDay) : null);

  function addWant(L, w, today) {
    const id = uid();
    L.wants.push({ id, name: w.name, price: w.price, state: w.state, fixCost: w.fixCost || 0, added: today, until: addDays(today, w.wait), status: 'waiting', saved: 0 });
    return id;
  }
  function closeWant(L, id, how, today, paid) {
    const w = L.wants.find((x) => x.id === id);
    if (!w || w.status !== 'waiting') return;
    const put = (n, cat, note) => L.entries.push({ id: uid(), date: today, amount: n, cat, note });
    if (how === 'fixed' && w.fixCost > 0) put(w.fixCost, 'unexpected', `Repair: ${w.name}`);
    if (how === 'bought') put(paid || w.price, 'shopping', w.name);
    Object.assign(w, { status: how, closed: today, saved: how === 'bought' ? 0 : r2(w.price - (how === 'fixed' ? w.fixCost : 0)) });
  }
  const notSpent = (L) => sum(L.wants, (w) => w.saved || 0);
  const dueWants = (L, today) => L.wants.filter((w) => w.status === 'waiting' && w.until <= today);

  // ---------- shoshin: understand it first ----------
  const TOPICS = ['inflation', 'mutual', 'index', 'auto', 'accounts'];

  function emergency(have, living) {
    const target = r2(living * 3);
    return {
      target, have,
      pct: target ? Math.min(100, Math.floor(have / target * 100)) : 0,
      spare: Math.max(0, r2(have - target)),
      months: living ? Math.round(have / living * 10) / 10 : 0,
    };
  }

  function tipCheck({ amount: n, why, calm, when }, spare) {
    const reasons = [];
    if (String(why || '').trim().split(/\s+/).filter(Boolean).length < 8) reasons.push('explain');
    if (!calm) reasons.push('fall');
    if (when !== 'late') reasons.push('soon');
    if (n > spare) reasons.push('emergency');
    return { ok: reasons.length === 0, after: r2(n * 0.8), reasons };
  }

  // ---------- gaman: sit still ----------
  function fallSize(putIn, now) {
    const lost = Math.max(0, r2(putIn - now));
    return { lost, pct: putIn > 0 ? Math.round(lost / putIn * 100) : 0 };
  }

  // The same amount on the 1st of every month. "7% a year" means 7% after twelve months of
  // compounding, so the monthly rate is the twelfth root, not 7 / 12.
  function project(monthly, years, rate) {
    const n = years * 12;
    const i = Math.pow(1 + rate / 100, 1 / 12) - 1;
    const total = i === 0 ? monthly * n : monthly * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
    return { paidIn: Math.round(monthly * n), total: Math.round(total) };
  }

  // ---------- shokunin: get better at the craft, keep the old lifestyle ----------
  function craftStats(log, today) {
    const did = (d) => (log[d] || 0) > 0;
    let streak = 0;
    for (let d = did(today) ? today : addDays(today, -1); did(d); d = addDays(d, -1)) streak++;
    let days7 = 0;
    for (let i = 0; i < 7; i++) if (did(addDays(today, -i))) days7++;
    return { total: Object.values(log).reduce((a, b) => a + b, 0), today: log[today] || 0, streak, days7 };
  }

  function raisePlan(L, cheque, sharePct) {
    const s = L.settings;
    const n = usualCheques(s.pay);
    const month = (set, c) => { const aside = n * toMove(set, c, false); return { aside, limit: r2(n * c - aside) }; };
    const before = month(s, s.pay.amount);
    const livingBase = r2(s.livingBase + Math.max(0, cheque - s.pay.amount) * n * sharePct / 100);
    const after = month({ ...s, livingBase }, cheque);
    return { livingBase, limit: after.limit, setAside: after.aside, more: r2(after.aside - before.aside), lifestyle: r2(after.limit - before.limit) };
  }

  // ---------- costs that come once a year ----------
  // Winter tires, gifts, insurance: a little every month until the month they are due. What each
  // month put in the jar is read from that month's page, so skipped months simply raise the rest.
  const monthsTo = (from, to) => { const [a, b] = from.split('-').map(Number), [c, d] = to.split('-').map(Number); return (c - a) * 12 + d - b; };
  function jarBefore(L, y, key) {
    return r2(y.carry + sum(Object.keys(L.months).filter((k) => k >= y.since && k < key), (k) => ((L.months[k].bills || []).find((b) => b.id === 'y:' + y.id) || { amount: 0 }).amount));
  }
  function yearlyShare(L, y, key) {
    if (y.paid && y.paid.key === key) return y.paid.share;
    if (key < y.since) return 0;
    return Rules.jarShare(cents(y.amount), cents(jarBefore(L, y, key)), Math.max(1, monthsTo(key, y.due) + 1)) / 100;
  }
  const jar = (L, y, key) => jarBefore(L, y, shiftPeriod(key, 1).key);

  function addYearly(L, y, today) {
    L.yearly.push({ id: uid(), name: y.name, amount: y.amount, due: y.due, every: y.every || 12, since: periodOf(today).key, carry: 0, paid: null });
  }
  function payYearly(L, id, paid, today) {
    const y = L.yearly.find((x) => x.id === id);
    const key = ensureMonth(L, today).key;
    const inJar = jar(L, y, key);
    const undo = { due: y.due, since: y.since, carry: y.carry, paid: y.paid, entries: [] };
    const put = (n, extra) => { const e = { id: uid(), date: today, amount: n, cat: 'unexpected', note: y.name, ...extra }; L.entries.push(e); undo.entries.push(e.id); };
    if (Math.min(paid, inJar) > 0) put(Math.min(paid, inJar), { src: 'jar' });
    if (paid > inJar) put(r2(paid - inJar), {});
    y.paid = { key, share: yearlyShare(L, y, key) };
    y.carry = Math.max(0, r2(inJar - paid));
    y.since = shiftPeriod(key, 1).key;
    do y.due = shiftPeriod(y.due, y.every).key; while (y.due <= key);
    y.undo = undo;
    ensureMonth(L, today);
  }

  // ---------- money that is not a paycheque ----------
  // The part set aside goes to savings. The part kept is added to this month, and only this month.
  function moneyIn(L, { kind, amount: n, aside, note }, today) {
    const id = uid();
    L.extraIn.push({ id, date: today, kind, amount: n, aside, note: note || '' });
    if (aside > 0) L.savings.push({ id: uid(), date: today, amount: aside, kind: 'extra', note: kind, ref: id });
  }

  // An emergency is what the savings are for, so it does not have to wreck the month too.
  function fromSavings(L, { amount: n, note, cat }, today) {
    const id = uid();
    L.entries.push({ id, date: today, amount: n, note, cat, src: 'savings' });
    L.savings.push({ id: uid(), date: today, amount: n, kind: 'out', note, ref: id });
  }
  function removeEntry(L, id) {
    const y = L.yearly.find((x) => x.undo && x.undo.entries.includes(id));
    const gone = y ? y.undo.entries : [id];
    if (y) Object.assign(y, y.undo, { undo: null, entries: undefined });
    L.entries = L.entries.filter((e) => !gone.includes(e.id));
    L.savings = L.savings.filter((s) => s.ref !== id);
    unsend(L, id);
  }

  // ---------- a layoff, a leave, an illness ----------
  function startLean(L, { reason, monthly, budget }, today) {
    L.lean = { since: today, reason, monthly, budget };
    ensureMonth(L, today);
  }
  function endLean(L, today) {
    if (L.lean) L.leanPast.push({ ...L.lean, until: today });
    L.lean = null;
    ensureMonth(L, today);
  }
  function runway(L) {
    const gap = L.lean.budget - L.lean.monthly;
    return gap <= 0 ? Infinity : Math.floor(savings(L) / gap);
  }

  // ---------- forgotten days ----------
  function blankDays(L, today) {
    let n = 0;
    for (let d = addDays(today, -1); d >= L.started && !(L.skipTo && d <= L.skipTo) && !isWritten(L, d); d = addDays(d, -1)) n++;
    return n;
  }
  function catchUp(L, n, today) {
    const days = blankDays(L, today);
    const y = addDays(today, -1);
    if (n) L.entries.push({ id: uid(), date: y, amount: n, cat: 'forgotten', note: `${days} days I didn’t write down` });
    L.skipTo = y;
  }

  // ---------- loans and debts ----------
  // A loan with a regular payment runs by itself. What is owed on any day is worked out from the last
  // balance you wrote down, the payments since then and anything extra you sent, so there is nothing
  // to tick off, and taking an extra payment back simply undoes it. A debt without regular payments,
  // like a card, stays at the balance you wrote, less what you sent.
  const LONGEST = 40; // years to look ahead before saying a loan never ends at this pace
  const PER_YEAR = { week: 52, '2weeks': 26, twice: 24, month: 12 };
  const rateOf = (d) => (d.pay ? Math.round(d.rate * 1000) : 0);
  const blankDebt = (today, balance) => ({ on: today, from: today, since: today, start: balance, pay: null, plus: 0, extra: [], log: [], done: null });
  const tidy = (d, today) => { for (const [k, v] of Object.entries(blankDebt(today, d.balance))) if (d[k] === undefined) d[k] = v; };
  function* payDates(pay, after) {
    const first = after.slice(0, 7);
    for (let i = 0; i <= LONGEST * 12; i++) for (const d of paydaysIn(pay, shiftPeriod(first, i))) if (d > after) yield d;
  }

  // Interest runs from the day `on`, and regular payments count after the day `from`.
  // Every payment from the last written balance up to and including `until`. `left` is owed that day,
  // `last` is the day of the last payment, and `extra` on a line is the id of a payment you added.
  function follow(d, until) {
    const lines = [], sent = d.extra.filter((x) => x.date <= until).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let left = cents(d.balance), last = d.on;
    const pay = (date, n, extra) => {
      const cost = Rules.interest(left, rateOf(d), Math.max(0, daysBetween(last, date))), after = Rules.leftAfter(left + cost, n);
      lines.push({ date, paid: (left + cost - after) / 100, interest: cost / 100, left: after / 100, extra });
      left = after; last = date;
    };
    const send = (before) => { while (left && sent.length && (!before || sent[0].date < before)) { const x = sent.shift(); pay(x.date, cents(x.amount), x.id); } };
    if (d.pay) for (const date of payDates(d.pay, d.from)) {
      if (!left || date > until) break;
      send(date);
      if (left) pay(date, cents(d.pay.amount) + cents(d.plus), null);
    }
    send(null);
    return { left: left / 100, last, lines };
  }
  const owed = (d, today) => follow(d, today).left;
  // What it takes to be rid of it today: the balance and the interest since the last payment.
  function payoffToday(d, today) {
    const now = follow(d, today);
    return (cents(now.left) + Rules.interest(cents(now.left), rateOf(d), Math.max(0, daysBetween(now.last, today)))) / 100;
  }
  const openDebts = (L, today) => L.debts.filter((d) => owed(d, today) > 0);
  const firstDebt = (L, today) => openDebts(L, today).reduce((top, d) => (!top || d.rate > top.rate ? d : top), null);
  const debtCost = (L, today) => sum(openDebts(L, today), (d) => owed(d, today) * d.rate / 100);

  // Where a loan goes from here if `more` is added to every regular payment. `end` is null when the
  // payments don't even cover the interest. `saved` and `fewer` compare it with adding nothing.
  function forecast(d, today, more = 0) {
    const now = follow(d, today), start = cents(now.left);
    if (!d.pay || !start) return null;
    const run = (n) => {
      const dates = [], gaps = [];
      let left = start, last = now.last, cost = 0;
      for (const date of payDates(d.pay, today)) {
        const some = Rules.interest(left, rateOf(d), daysBetween(last, date));
        dates.push(date); gaps.push(daysBetween(last, date));
        cost += some; left = Rules.leftAfter(left + some, n); last = date;
        if (!left) return { dates, gaps, cost };
      }
      return null;
    };
    const pay = cents(d.pay.amount), plain = run(pay), better = more ? run(pay + cents(more)) : plain;
    return {
      next: payDates(d.pay, today).next().value, end: better && better.dates.at(-1), interest: better ? better.cost / 100 : null, payments: better && better.dates.length,
      saved: plain ? Rules.interestSaved(start, start, rateOf(d), pay, cents(more), plain.gaps) / 100 : null,
      fewer: plain ? Rules.paymentsSaved(start, start, rateOf(d), pay, cents(more), plain.gaps) : null,
    };
  }
  // The next regular payment, split into what comes off the loan and what is only the price of borrowing.
  function nextLoanPayment(d, today) {
    const f = forecast(d, today, d.plus);
    return f && follow(d, f.next).lines.at(-1);
  }

  // A month's payments. The ones before the loan was written down are taken as paid in full.
  function loanBill(d, p) {
    if (!d.pay) return 0;
    const regular = [...d.log, ...follow(d, p.end).lines].filter((x) => !x.extra).filter(within(p.start, p.end));
    return r2(sum(regular, (x) => x.paid) + paydaysIn(d.pay, p).filter((x) => x <= d.since).length * d.pay.amount);
  }
  // What went out to loans in a stretch of days. Extras paid from the month are lines in the ledger already.
  function loanLines(L, from, to) {
    const written = new Set(L.entries.map((e) => e.id));
    return L.debts.flatMap((d) => [...d.log, ...follow(d, to).lines].filter(within(from, to)).filter((x) => !written.has(x.extra)).map((x) => ({ ...x, debt: d.id, name: d.name })));
  }
  const loanMonthly = (d) => (d.pay ? r2(d.pay.amount * PER_YEAR[d.pay.every] / 12) : 0);

  // Before anything about a loan changes, what happened so far moves to its history.
  function settle(d, today) {
    const now = follow(d, today);
    d.log.push(...now.lines);
    Object.assign(d, { balance: now.left, on: now.last, from: today, extra: [] });
  }
  // `bill` is the one in the list of bills that was this loan's payment, so it isn't counted twice.
  function addDebt(L, { name, balance, rate, pay, bill }, today) {
    const id = uid();
    L.debts.push({ ...blankDebt(today, balance), id, name, balance, rate, pay: pay || null });
    if (bill) L.bills = L.bills.filter((b) => b.id !== bill);
    return id;
  }
  function changeDebt(L, id, { name, balance, rate, pay, plus, bill }, today) {
    const d = L.debts.find((x) => x.id === id);
    settle(d, today);
    // A balance you copy from the lender counts from today, and replaces whatever was worked out here.
    if (balance !== undefined && balance !== d.balance) { Object.assign(d, { balance, on: today, start: Math.max(d.start, balance) }); for (const x of d.log) x.fixed = true; }
    for (const [k, v] of Object.entries({ name, rate, pay, plus })) if (v !== undefined) d[k] = v;
    if (d.balance > 0) d.done = null;
    if (bill) L.bills = L.bills.filter((b) => b.id !== bill);
  }
  // Something extra, from this month's money or out of savings. Never more than what is owed.
  function payExtra(L, id, n, from, today) {
    const d = L.debts.find((x) => x.id === id), paid = Math.min(n, payoffToday(d, today)), ref = uid(), note = `Extra on ${d.name}`;
    if (!(paid > 0)) return 0;
    d.extra.push({ id: ref, date: today, amount: paid });
    if (from === 'savings') L.savings.push({ id: uid(), date: today, amount: paid, kind: 'out', note, ref });
    else L.entries.push({ id: ref, date: today, amount: paid, cat: 'debt', note, debt: id });
    return paid;
  }
  // Paid off. The payment can go on, now to savings: a usual month sets that much more aside.
  function finishDebt(L, id, keep, today) {
    const d = L.debts.find((x) => x.id === id);
    d.done = today;
    if (keep && d.pay) L.settings.extra = r2(L.settings.extra + (d.pay.amount + d.plus) * USUAL[d.pay.every]);
  }
  // Takes an extra payment back out of its loan, also when it has already moved to the history.
  function unsend(L, ref) {
    for (const d of L.debts) {
      const old = d.log.find((x) => x.extra === ref);
      if (old) d.log = d.log.filter((x) => x !== old);
      if (old && !old.fixed) d.balance = r2(d.balance + old.paid - old.interest); // a balance from the lender stays as it is
      d.extra = d.extra.filter((x) => x.id !== ref);
      if (d.done && owed(d, d.done) > 0) d.done = null;
    }
  }
  function investMoney(L, n, today) {
    addSaving(L, today, n, 'invest', 'Invested');
    L.invest.value = r2(L.invest.value + n);
  }

  // ---------- when work becomes optional ----------
  // Everything is in today's dollars: `real` is growth after inflation, `draw` the share of the
  // money you can spend each year without running out. `pension` is CPP plus OAS from 65.
  // Costs with an end (a mortgage, a child) need a pot that covers what is left of them; costs
  // without one (`years: null`) change what every later year costs. `wait` is money kept safe for
  // a home: until that age it grows like a savings account.
  const LAST_AGE = 90, PENSION_AGE = 65;
  function freedom(f) {
    const monthly = (real) => Math.pow(1 + real / 100, 1 / 12);
    const later = monthly(f.real), wait = f.wait || { until: 0, real: 0 }, waiting = monthly(wait.real), pension = f.pension || 0;
    const costs = f.events.filter((e) => e.monthly);
    const running = (a) => sum(costs.filter((e) => a >= e.age && (e.years === null || a < e.age + e.years)), (e) => e.monthly);
    const enough = (a) => {
      const forever = sum(costs.filter((e) => e.years === null && (a >= e.age || e.monthly > 0)), (e) => e.monthly);
      const ending = sum(costs.filter((e) => e.years !== null), (e) => e.monthly * 12 * Math.max(0, Math.min(e.years, e.age + e.years - a)));
      const ahead = sum(f.events.filter((e) => e.once && e.age > a), (e) => e.once);
      return Math.max(0, f.living + forever - f.later - pension) * 12 / (f.draw / 100) + pension * 12 * Math.max(0, PENSION_AGE - a) + ending + ahead;
    };
    const path = [{ age: f.age, value: Math.round(f.have) }];
    const done = (a) => ({ target: Math.round(enough(a)), age: Math.round(a * 10) / 10, path });
    if (f.have >= enough(f.age) - 1) return done(f.age);
    let bal = f.have;
    for (let m = 0; m < (LAST_AGE - f.age) * 12; m++) {
      const a = f.age + m / 12, next = f.age + (m + 1) / 12;
      const once = sum(f.events.filter((e) => e.once && Math.round(Math.max(0, e.age - f.age) * 12) === m), (e) => e.once);
      const income = f.income * Math.pow(1 + f.raise / 100, Math.floor(m / 12));
      bal = (bal + income - f.living - running(a)) * (a < wait.until ? waiting : later) - once;
      if ((m + 1) % 12 === 0) path.push({ age: next, value: Math.round(bal) });
      if (bal >= enough(next)) return done(next);
    }
    return { target: Math.round(enough(PENSION_AGE)), age: null, path };
  }
  function search(ok, lo, hi) { // the boundary between numbers that work and numbers that don't, to the dollar
    if (!ok(lo)) return null;
    if (ok(hi)) return hi;
    while (Math.abs(hi - lo) > 1) { const mid = Math.round((lo + hi) / 2); if (ok(mid)) lo = mid; else hi = mid; }
    return lo;
  }
  const freeBy = (f, age) => { const a = freedom(f).age; return a !== null && a <= age; };
  const livingFor = (f, age) => search((n) => freeBy({ ...f, living: n }, age), 0, Math.floor(f.income));
  const ageOn = (goal, today) => goal.age + daysBetween(goal.on, today) / 365.25;

  // ---------- a first home in Canada ----------
  // Rules as published in December 2026: down payment (FCAC), insurance premiums and the 39% / 44%
  // limits (CMHC), the stress test (OSFI), FHSA limits and the first-time buyer rebates (CRA).
  const HOME = { closing: 0.03, propertyTax: 0.01, repairs: 0.01, heat: 125, gds: 0.39, tds: 0.44, fhsaYear: 8000, fhsaLife: 40000 };

  const minDown = (price) => (price >= 1500000 ? price * 0.2 : Math.min(price, 500000) * 0.05 + Math.max(0, price - 500000) * 0.1);
  const insurance = (price, down, years) => Rules.premium(Math.round(price), Math.max(0, Math.min(Math.round(price), Math.floor(down))), years);
  // Canadian fixed mortgages compound twice a year, not monthly.
  const monthRate = (rate) => Math.pow(1 + rate / 200, 1 / 6) - 1;
  function mortgagePayment(loan, rate, years) {
    const i = monthRate(rate), n = years * 12;
    return i === 0 ? loan / n : loan * i / (1 - Math.pow(1 + i, -n));
  }
  const stressRate = (rate) => Math.max(rate + 2, 5.25);

  function homeCosts({ price, down, rate, years }) {
    const premium = insurance(price, down, years);
    const loan = price - down + premium;
    return { loan, premium, payment: mortgagePayment(loan, rate, years), taxMonthly: price * HOME.propertyTax / 12, heat: HOME.heat };
  }
  // The most expensive home that passes both tests: enough saved, and enough salary at the stress-test rate.
  function homeReach({ gross, savings: have, rate, years, debts, partner }) {
    const pay = (gross + partner) / 12;
    const downAt = (p) => have - Math.round(p * HOME.closing);
    const saved = (p) => downAt(p) >= minDown(p);
    const earned = (p) => {
      const c = homeCosts({ price: p, down: Math.min(p, downAt(p)), rate, years });
      const housing = mortgagePayment(c.loan, stressRate(rate), years) + c.taxMonthly + c.heat;
      return housing <= pay * HOME.gds && housing + debts <= pay * HOME.tds;
    };
    let lo = 0, hi = 3000;
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (saved(mid * 1000) && earned(mid * 1000)) lo = mid; else hi = mid - 1; }
    const price = lo * 1000;
    return { price, down: downAt(price), closing: Math.round(price * HOME.closing), limit: saved(price + 1000) ? 'income' : 'savings' };
  }

  // FHSA money comes off taxable income, so each year's contribution brings a refund the next spring.
  function homeSavings({ have, monthly, months, growth, fhsa, marginal, fhsaUsed }) {
    const g = Math.pow(1 + growth / 100, 1 / 12);
    let total = have, refunds = 0, year = 0, life = fhsaUsed;
    for (let m = 1; m <= months; m++) {
      total = total * g + monthly;
      const into = fhsa ? Math.max(0, Math.min(monthly, HOME.fhsaYear - year, HOME.fhsaLife - life)) : 0;
      year += into; life += into;
      if (m % 12 === 0 || m === months) { const back = year * marginal / 100; refunds += back; total += back; year = 0; }
    }
    return { saved: r2(have + monthly * months), refunds: r2(refunds), total: r2(total) };
  }
  function homeMonthly(q) {
    const need = q.price * (q.downPct / 100 + HOME.closing);
    return search((n) => homeSavings({ ...q, monthly: n }).total >= need, Math.ceil(need), 0);
  }
  // Newly built homes only, first-time buyers only, agreement signed before 2031. The federal rebate
  // is the 5% GST; Ontario's follows the same rules for its 8%. Both fade out from $1M to $1.5M.
  function newHomeRebate(price, signed, province) {
    if (signed >= '2031-01-01' || price >= 1500000) return 0;
    const rate = province === 'ON' ? 0.13 : 0.05;
    return Math.round(rate * (price <= 1000000 ? price : 1000000 * (1500000 - price) / 500000));
  }

  // ---------- the Canadian year ----------
  // Limits come from the CRA's published table; years it has not announced are never guessed.
  const TFSA = { 2025: 7000, 2026: 7000, 2027: 7500 };
  const SEASONS = [
    { id: 'fhsa', from: '12-01', to: '12-31', go: 'goals', firstHome: true, text: (y) => `Open an FHSA by December 31, even an empty one, and ${y}’s $8,000 of room is yours to use next year. Money put in cuts your tax, and comes out tax-free for a first home.` },
    { id: 'boxing', from: '12-24', to: '01-02', go: 'wants', text: () => 'Boxing Week. A sale price is still money going out, so put it on the Wants list first.' },
    { id: 'room', from: '01-03', to: '01-31', go: 'goals', text: (y) => `${TFSA[y] ? `$${TFSA[y].toLocaleString('en-CA')} of new TFSA room opened on January 1.` : 'New TFSA room opened on January 1. Look up this year’s limit on canada.ca.'} Count your room from your own records: the CRA site is a year behind until spring.` },
    { id: 'rrsp', from: '02-01', to: '03-01', go: 'goals', text: () => 'RRSP money put in by about March 1 still counts for last year’s taxes.' },
    { id: 'taxes', from: '03-02', to: '04-30', go: 'moneyin', text: () => 'File your taxes by April 30, even if you earned nothing: benefits are worked out from the return. You already live without the refund, so set it aside whole.' },
    { id: 'summer', from: '05-15', to: '08-15', go: 'yearly', text: () => 'Summer is short and expensive. If there is a trip coming, give it a jar.' },
    { id: 'school', from: '08-16', to: '09-15', go: 'wants', text: () => 'Back-to-school deals are for things you need. For the rest, there is the Wants list.' },
    { id: 'heating', from: '10-01', to: '10-31', go: 'bills', text: () => 'Heating season. Raise the hydro or gas bill to its winter size now, so your daily number stays true.' },
    { id: 'tires', from: '11-01', to: '11-19', go: 'yearly', text: (y, prov) => (prov === 'QC' ? 'Quebec requires winter tires from December 1 to March 15. Is there a jar for them?' : 'Winter tires, boots, a coat. Is there a jar for them?') },
    { id: 'blackfriday', from: '11-20', to: '12-01', go: 'wants', text: () => 'Black Friday. Anything you did not want last week goes on the Wants list, not in the cart.' },
    { id: 'gifts', from: '12-02', to: '12-23', go: 'yearly', text: () => 'Decide the total for gifts before you buy the first one.' },
  ];
  function seasonNotes(today, province, wantsFhsa) {
    const md = today.slice(5);
    return SEASONS.filter((s) => wantsFhsa || !s.firstHome).filter((s) => (s.from <= s.to ? md >= s.from && md <= s.to : md >= s.from || md <= s.to))
      .map((s) => ({ id: s.id, go: s.go, text: s.text(Number(today.slice(0, 4)), province) }));
  }

  // What the next twelve months of paydays set aside if every one is stamped.
  function yearAside(L, today) {
    const s = L.settings, n = usualCheques(s.pay), key = periodOf(today).key;
    let total = 0;
    for (let i = 1; i <= 12; i++) paydaysIn(s.pay, shiftPeriod(key, i)).forEach((d, at) => { total += toMove(s, s.pay.amount, at >= n); });
    return total;
  }

  // ---------- the goals, read together from one ledger ----------
  const MARGINAL = 30; // about what the FHSA gives back per $100 on a middle income
  function goals(L, today) {
    const S = L.settings, H = L.home, G = L.goal, n = usualCheques(S.pay);
    const cashNow = savings(L), have = r2(cashNow + L.invest.value), age = ageOn(G, today);
    const living = r2(S.livingBase - n * toMove(S, S.livingBase / n, false)), aside = r2(yearAside(L, today) / 12);
    const rent = sum(L.bills.filter((b) => /rent/i.test(b.name)), amount);

    const homeAge = Math.max(H.age, Math.ceil(age)), homeYear = Number(G.on.slice(0, 4)) + homeAge - G.age, months = Math.max(1, Math.round((homeAge - age) * 12));
    const q = { have, months, growth: H.growth, fhsa: H.fhsa, marginal: MARGINAL, fhsaUsed: H.fhsaUsed };
    const saved = homeSavings({ ...q, monthly: aside }), cushion = r2(living * 3), forHome = Math.max(0, saved.total - cushion);
    const buyDay = shiftPeriod(today.slice(0, 7), months).start, open = openDebts(L, today), gone = open.filter((d) => { const f = forecast(d, today, d.plus); return f && f.end && f.end < buyDay; });
    const debts = sum(open.filter((d) => !gone.includes(d)), (d) => loanMonthly(d) || Math.max(owed(d, today) * 0.03, 10)); // lenders count a loan's payment, and 3% of a card's balance
    const q2 = { gross: H.gross, savings: forHome, rate: H.rate, years: H.years, partner: H.partner }, reach = homeReach({ ...q2, debts }), drag = debts ? homeReach({ ...q2, debts: 0 }).price - reach.price : 0;
    const price = H.price || reach.price, closing = Math.round(price * HOME.closing);
    const down = Math.min(price, Math.max(minDown(price), forHome - closing));
    const cost = homeCosts({ price, down, rate: H.rate, years: H.years });
    const own = cost.payment + cost.taxMonthly + cost.heat + price * HOME.repairs / 12;
    const share = H.gross ? H.gross / (H.gross + H.partner) : 1, mine = Math.round(own * share);
    const extra = mine - Math.round(rent), after = Math.round(aside) - extra;

    const buying = H.on && price > 0, start = Math.max(homeAge, age), payment = Math.round(cost.payment * share);
    const events = [...G.events, ...(buying ? [
      { name: 'FHSA refunds', age, once: 0, monthly: -saved.refunds / months, years: months / 12 },
      { name: 'Mortgage', age: start, once: down + closing, monthly: payment, years: H.years },
      { name: 'Upkeep instead of rent', age: start, once: 0, monthly: mine - payment - rent, years: null },
    ] : [])];
    const plan = {
      age, have, living, income: r2(living + aside), real: G.real, draw: G.free >= 60 ? 4 : 3.5, later: G.later, raise: G.raise,
      pension: G.pension, wait: buying ? { until: start, real: H.growth } : null, events,
    };
    return { age, have, cashNow, living, aside, rent, homeAge, homeYear, months, q, saved, cushion, forHome, reach, debts, drag, gone, price, closing, down, cost, own, share, mine, extra, after, plan, free: freedom(plan) };
  }

  // ---------- the seven stamps ----------
  const isWritten = (L, day) => L.quiet.includes(day) || L.entries.some((e) => e.date === day);

  function habits(L, today) {
    const p = periodOf(today);
    const m = L.months[p.key];
    const inMonth = within(p.start, p.end);
    let days = 0;
    for (let i = 0; i < 7; i++) if (isWritten(L, addDays(today, -i))) days++;
    const due = m.cheques.filter((c) => c.date <= today || c.stamped);
    const k = kaizenStatus(L, p.key, today);
    const reused = L.wants.filter((w) => (w.status === 'kept' || w.status === 'fixed') && w.closed >= p.start && w.closed <= p.end).length
      + L.savings.filter((s) => s.kind === 'sold').filter(inMonth).length;
    const learned = TOPICS.filter((t) => L.invest.notes[t]).length;
    const craft = craftStats(L.craft.log, today);
    return [
      { id: 'kakeibo', done: days >= 5, n: days, of: 7 },
      { id: 'hachibu', done: due.length > 0 && due.every((c) => c.stamped && c.moved >= c.move), n: due.filter((c) => c.moved > 0).length, of: m.cheques.length, rest: !!L.lean },
      { id: 'kaizen', done: !!k && k.state === 'kept', state: k ? k.state : null },
      { id: 'mottainai', done: reused > 0, n: reused },
      { id: 'shoshin', done: learned === TOPICS.length, n: learned, of: TOPICS.length },
      { id: 'gaman', done: !!L.invest.letter },
      { id: 'shokunin', done: craft.days7 >= 5, n: craft.days7, of: 7 },
    ];
  }

  // The laptop keeps daily copies by itself. A phone has only the one ledger, so it asks.
  const copyDue = (L, today) => today >= (L.nextCopy || addDays(L.started, 14));

  // One thing at a time, the most urgent first.
  function nextStep(L, today, phone) {
    const m = L.months[periodOf(today).key];
    if (!m || !m.opened) return { id: 'open' };
    const pay = duePaydays(L, today)[0];
    if (pay) return { id: 'payday', cheque: pay };
    const want = dueWants(L, today)[0];
    if (want) return { id: 'want', want };
    const debt = L.debts.find((d) => !d.done && !owed(d, today));
    if (debt) return { id: 'freed', debt };
    const blank = blankDays(L, today);
    if (blank >= 3) return { id: 'catchup', days: blank, from: addDays(today, -blank) };
    if (blank) return { id: 'yesterday', date: addDays(today, -1) };
    if (phone && copyDue(L, today)) return { id: 'copy' };
    if (!m.kaizen) return { id: 'kaizen' };
    if (!isWritten(L, today)) return { id: 'write' };
    if (L.craft.name && !L.craft.log[today]) return { id: 'craft' };
    return { id: 'done' };
  }

  return {
    r2, sum, money, parseAmount, PROVINCES, taxOf, withTax,
    iso, addDays, daysBetween, periodOf, shiftPeriod, usualCheques, paydaysIn, toMove,
    CATS, catOf, uid, newLedger, ensureMonth, monthView, echo, leaks, guessCat,
    stampPayday, duePaydays, nextPayday, addSaving, savings, niceStep, kaizenIdeas, chooseKaizen, kaizenStatus,
    wantAdvice, daysOfMoney, addWant, closeWant, notSpent, dueWants,
    jar, addYearly, payYearly, moneyIn, fromSavings, removeEntry, startLean, endLean, runway, blankDays, catchUp,
    owed, payoffToday, openDebts, firstDebt, debtCost, forecast, nextLoanPayment, loanLines, loanMonthly, addDebt, changeDebt, payExtra, finishDebt, investMoney, HOME, minDown, insurance, mortgagePayment, stressRate, homeCosts, homeReach, homeSavings, homeMonthly, newHomeRebate, freedom, livingFor, ageOn, goals, seasonNotes,
    TOPICS, emergency, tipCheck, fallSize, project, craftStats, raisePlan, yearAside, isWritten, habits, copyDue, nextStep,
  };
});
