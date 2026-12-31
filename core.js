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

  // A balance can also be nothing, or less than that.
  function parseBalance(raw) {
    const s = String(raw == null ? '' : raw).replace(/[$\s]/g, '').replace(/[\u2212\u2013]/g, '-'), below = /^-.|.-$|^\(.+\)$/.test(s);
    const n = s.replace(/^-|-$|^\(|\)$/g, ''), v = /^0+([.,]0*)?$/.test(n) ? 0 : parseAmount(n);
    return below && v ? -v : v;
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

  // ---------- days the banks move money ----------
  // Direct deposits and automatic payments only move while the banks' payment system is open: Monday to Friday,
  // except on these holidays. One that falls on a weekend moves to the next weekday.
  // Source: payments.ca, "System closure schedule" of 2026 and 2027, read December 2026.
  const weekday = (d) => new Date(utc(d)).getUTCDay(), weekend = (d) => weekday(d) % 6 === 0;
  function goodFriday(y) { // two days before Easter, by the church's own sum
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    return addDays(`${y}-${pad(Math.floor(n / 31))}-${pad(n % 31 + 1)}`, -2);
  }
  const holidays = {};
  function bankHolidays(year) {
    if (holidays[year]) return holidays[year];
    const monday = (md) => { const d = `${year}-${md}`; return addDays(d, (8 - weekday(d)) % 7); }; // the first one from that day on
    const out = new Set([goodFriday(Number(year)), monday('05-18'), monday('09-01'), monday('10-08')]); // Victoria Day, Labour Day, Thanksgiving
    for (const md of ['01-01', '07-01', '09-30', '11-11', '12-25', '12-26']) { let d = `${year}-${md}`; while (weekend(d) || out.has(d)) d = addDays(d, 1); out.add(d); }
    return (holidays[year] = out);
  }
  const bankOpen = (d) => !weekend(d) && !bankHolidays(d.slice(0, 4)).has(d);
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
  // The day a pay is really there. When the banks are closed on payday, it comes on the last open day before.
  // Somebody who is paid every week or two on a weekend picked that day themself, so there it stays.
  function payLands(pay, date) {
    if (weekend(date) && (pay.every === 'week' || pay.every === '2weeks')) return date;
    while (!bankOpen(date)) date = addDays(date, -1);
    return date;
  }

  // ---------- hara hachi bu: 80 / 20 ----------
  // livingBase is the monthly pay you settled your lifestyle on. Of a usual cheque, 20% moves
  // first. Anything above the usual cheque (overtime, a raise) moves whole, and so does the
  // extra cheque of a three-payday month, because you already live on two.
  // `extra` is what a usual month moves on top of that. Below nothing, that much goes to a loan instead.
  function toMove(s, came, isExtra) {
    if (isExtra) return came;
    const n = usualCheques(s.pay), extra = s.extra || 0, all = Rules.moveFirst(cents(came), cents(s.livingBase), n, s.savePct, cents(Math.max(0, extra))) / 100;
    return extra < 0 ? Math.max(0, all + Math.round(extra / n)) : all;
  }
  // The plan of a payday. A raise starts on one: `next` waits for that day, and `was` is how it was before the last one,
  // because the earlier pays of that month keep their amount.
  function planOn(s, date) {
    const { next, was, ...pay } = s.pay, x = next && date >= next.from ? { ...next, extra: r2((s.extra || 0) - (next.plus ? next.plus.month : 0)) } : was && date < was.from ? was : null;
    return x ? { ...s, livingBase: x.livingBase, extra: x.extra, pay: { ...pay, amount: x.amount } } : s;
  }

  // ---------- the ledger ----------
  const CATS = [
    { id: 'groceries', name: 'Groceries', kind: 'need' },
    { id: 'car', name: 'Car', kind: 'need' },
    { id: 'transport', name: 'Transit', kind: 'need' },
    { id: 'home', name: 'Home', kind: 'need' },
    { id: 'health', name: 'Health', kind: 'need' },
    { id: 'personal', name: 'Personal care', kind: 'need' },
    { id: 'family', name: 'Family', kind: 'need' },
    { id: 'learning', name: 'Learning', kind: 'need' },
    { id: 'unexpected', name: 'Unexpected', kind: 'need' },
    { id: 'debt', name: 'Paid on debts', kind: 'need' },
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
      bills: [], ended: [], yearly: [], debts: [], months: {}, entries: [], friends: [], bank: [], taps: { last: null }, quiet: [], skipTo: null, nextCopy: null,
      savings: [], extraIn: [], wants: [], sell: [], lean: null, leanPast: [], things: [], worth: [], renewLater: null,
      invest: { value: 0, notes: {}, tips: [], letter: null, falls: [] },
      craft: { name: '', goal: 60, log: {} },
      goal: { age: null, on: null, match: false, free: 65, real: 5, draw: 3.5, later: 0, raise: 0, pension: 1500, keep: true, events: [] },
      home: { on: true, age: 35, price: 0, gross: 0, partner: 0, rate: 4.8, years: 30, growth: 1, fhsa: false, fhsaUsed: 0 },
      car: { since: null, every: {}, last: {}, readings: [], own: [], later: {} },
      credit: { scores: [], late: null, noCard: false, reports: { equifax: null, transunion: null }, later: null },
    };
  }

  // The first month there is something to see in: the one the ledger began in, or that of an older line.
  const firstMonth = (L) => L.entries.reduce((d, e) => (e.date < d ? e.date : d), L.started).slice(0, 7);
  // What a month pays: the bills there are, and the ones that have ended but still went out in it.
  const billsOf = (L, key) => [...L.bills.filter((b) => b.amount > 0), ...L.ended.filter((b) => b.last >= key)];

  // The current month always mirrors today's settings and bills. Once the next month
  // starts, the old page is never touched again, so history stays as it was lived.
  function ensureMonth(L, today) {
    const p = periodOf(today);
    const s = L.settings;
    const m = L.months[p.key] || (L.months[p.key] = { opened: null, kaizen: null, stamps: {} });
    const from = L.started && L.started > p.start ? L.started : p.start;
    for (const d of L.debts) { nameOld(L, d); tidy(d, today); }
    for (const b of L.bills) if (b.next && b.next.from <= p.key) startAmount(L, b, b.next); // a new amount that was waiting for its month
    if (s.pay.next && s.pay.next.from <= today) startRaise(L, today);
    if (s.pay.was && s.pay.was.from < shiftPeriod(p.key, -1).start) delete s.pay.was; // last month's pays can still be stamped
    const partial = from > p.start;
    const n = usualCheques(s.pay);
    const away = (d) => [...L.leanPast, ...(L.lean ? [L.lean] : [])].some((x) => d >= x.since && (!x.until || d < x.until));
    const all = [...new Set([...paydaysIn(s.pay, p).filter((d) => !away(d)), ...Object.keys(m.stamps)])].sort();
    m.from = from;
    m.cheques = all.map((date, i) => ({ date, extra: !partial && i >= n })).filter((c) => c.date >= from).map((c) => {
      const stamp = m.stamps[c.date], plan = planOn(s, c.date);
      const came = stamp ? stamp.came : plan.pay.amount;
      return { ...c, came, move: toMove(plan, came, c.extra), stamped: !!stamp, moved: stamp ? stamp.moved : 0 };
    });
    m.lean = !!L.lean;
    m.bills = [...billsOf(L, p.key).map(({ next, ...b }) => ({ ...b })), ...L.yearly.map((y) => ({ id: 'y:' + y.id, name: y.name, kind: 'yearly', amount: m.lean ? 0 : yearlyShare(L, y, p.key) })).filter((b) => b.amount > 0),
      ...L.debts.map((d) => ({ id: 'd:' + d.id, name: d.name, kind: 'loan', amount: loanBill(d, p) })).filter((b) => b.amount > 0)];
    if (m.lean) {
      m.income = r2(sum(m.cheques, (c) => c.came) + (L.lean.since <= p.start ? L.lean.monthly : 0));
      m.setAside = sum(m.cheques, (c) => c.moved);
      m.limit = L.lean.budget;
    } else { // a short first page has no full month of pay behind it, so its limit comes from a usual month
      const usual = planOn(s, from).livingBase;
      m.income = partial ? usual : sum(m.cheques, (c) => c.came);
      m.setAside = partial ? n * toMove(planOn(s, from), usual / n, false) : sum(m.cheques, (c) => c.move);
      m.limit = r2(m.income - m.setAside);
    }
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
    const entries = L.entries.filter(within(m.from, p.end)), ours = (list) => list.filter((e) => !e.src); // paid from a jar or from savings: not this month's money
    // A short first page only has money for its own days. What was spent before shows where the month went.
    const early = partial ? L.entries.filter((e) => e.date >= p.start && e.date < m.from) : [];
    const everyday = ours(entries), byCat = byCategory(everyday), where = early.length ? byCategory(ours([...early, ...entries])) : byCat;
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
      entries, early, byCat, where, bills, pot, needs, wants, spent, left, live, daysLeft, spentToday, share, status,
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
    const items = v.where.filter((c) => c.kind === 'want').map((c) => ({ id: c.id, name: c.name, total: c.total, count: c.count }));
    const idle = ((L.months[key] || BLANK).bills).filter((b) => b.kind === 'sub' && b.used === false);
    if (idle.length) items.push({ id: 'unused', name: 'Unused subscriptions', total: sum(idle, amount), count: idle.length });
    items.sort((a, b) => b.total - a.total);
    return { items, total: sum(items, (i) => i.total) };
  }

  const wholeWords = (words) => new RegExp(`(^|[^a-z0-9])(${words})(?![a-z0-9])`);
  // Most specific first: "metro pass" is transit, plain "Metro" is the grocery store, "uber eats" is a
  // delivery, plain "uber" is a ride.
  const WORDS = [
    ['delivery', 'uber eats|ubereats|doordash|door dash|skipthedishes|skip the dishes|skip dishes|instacart meal|fantuan|takeout|takeaway|ordered in'],
    ['transport', 'metro pass|metro ticket|bus pass|go train|go bus'],
    ['car', 'gas station|costco gas|car insurance|auto insurance|car wash|carwash|car battery|car repair|car service|car maintenance|car charging|ev charging|charging station|supercharger|driver.?s licen[cs]e'],
    ['home', 'phone bill|cell bill|water bill|gas bills?|enbridge|enbridge gas|natural gas|atco|atco gas|fortis|fortisbc|rent|hydro|electricity|internet|wifi|rogers|bell|telus|fido|koodo|freedom mobile|public mobile|insurance|laundry|cleaning|detergent'],
    ['groceries', 'grocery|groceries|no frills|nofrills|freshco|food basics|loblaws|superstore|sobeys|metro|costco|walmart|farm boy|longos|instacart|save on foods|safeway|maxi|provigo|iga|t&t|indian store|vegetables|veggies|fruit|fruits|milk|bread|eggs|rice|atta|dal|paneer'],
    ['transport', 'uber|lyft|taxi|cab|presto|ttc|stm|opus|translink|compass card|oc transpo|via rail|bus|train'],
    ['car', 'petro canada|petro-canada|petrocan|esso|shell|ultramar|mobil|chevron|sunoco|gas|gasoline|petrol|fuel|fill[ -]?up|diesel|parking|407|toll|tolls|oil change|mr lube|jiffy lube|brake|brakes|rotors|tire|tires|alignment|mechanic|tow|towing|muffler|transmission|windshield|tune.?up|detailing|licence plate|license plate|icbc|saaq|caa|car'],
    ['personal', 'personal care|self.?care|hair ?cuts?|hair|barbers?|barber ?shop|hairdressers?|salon|beard trim|nails|manicure|pedicure|spa|waxing|threading|eyebrows?|lashes|shampoo|skin ?care|make-?up|cosmetics|sephora|perfume|cologne|razors?|razor blades|shaving|deodorant|toothpaste|toothbrush|lotion|sunscreen|great clips|first choice haircutters|topcuts|supercuts|tommy guns|chatters'],
    ['health', 'shoppers drug mart|shoppers|rexall|pharmacy|prescription|medicine|doctor|dentist|physio|clinic|massage|gym|goodlife|fit4less|glasses'],
    ['learning', 'book|books|course|udemy|coursera|tuition|exam|kindle|workshop|class|indigo'],
    ['unexpected', 'wedding|repair|repairs|fix|fine|ticket|plumber|emergency|vet'],
    ['family', 'sent money|send money|sent home|remitly|western union|wise transfer|gift|mom|dad|kids|school|daycare|diapers|toy|toys|birthday'],
    ['fun', 'movie|movies|cineplex|netflix|crave|disney|spotify|game|games|steam|riot|valorant|concert|trip|hotel|airbnb|party|lcbo|beer store'],
    ['shopping', 'amazon|dollarama|winners|homesense|marshalls|best buy|ikea|sport chek|shein|temu|uniqlo|h&m|zara|clothes|shirt|shoes|boots|jacket|jeans|dress|gadget|headphones|phone|sale'],
    ['eatout', 'tims|timmies|tim hortons|starbucks|second cup|coffee|tea|chai|cafe|mcdonalds|a&w|harveys|popeyes|kfc|wendys|burger|pizza|shawarma|sushi|restaurant|breakfast|brunch|lunch|dinner|snack|snacks|samosa|bubble tea|bar|pub'],
  ].map(([cat, words]) => [cat, wholeWords(words)]);
  const plain = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();

  // A gas bill heats the home, unless the ledger knows a car and no such bill: then it is for the tank.
  const GAS_BILL = wholeWords('gas bills?'), HEATS = wholeWords('gas|enbridge|atco|fortis|fortisbc|heating');
  const hasCar = (L) => L.debts.some(isCar) || L.bills.some((b) => isCar(b) || covers(b)) || L.entries.some((e) => e.cat === 'car');
  const onlyTheCar = (L) => hasCar(L) && !L.bills.some((b) => HEATS.test(plain(b.name)));

  function guessCat(note, L) {
    const n = plain(note);
    if (!n) return null;
    const last = L.entries.findLast((e) => !e.debt && plain(e.note) === n && !beforeCar(e));
    if (last) return last.cat;
    if (n.includes('canadian tire')) return carKind(n) ? 'car' : 'shopping'; // they sell everything
    if (GAS_BILL.test(n) && onlyTheCar(L)) return 'car';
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
    Object.assign(c, { came, moved, move: toMove(planOn(L.settings, date), came, c.extra), stamped: true });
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
      .map((c) => ({ ...c, on: payLands(L.settings.pay, c.date) }))
      .filter((c) => !c.stamped && c.on <= today);
  }
  function nextPayday(L, today) {
    const cur = periodOf(today);
    return [cur, shiftPeriod(cur.key, 1)].flatMap((p) => paydaysIn(L.settings.pay, p)).map((d) => payLands(L.settings.pay, d)).find((d) => d > today) || null;
  }

  const addSaving = (L, date, n, kind, note) => L.savings.push({ id: uid(), date, amount: n, kind, note: note || '' });
  const savings = (L) => r2((L.settings.opening || 0) + sum(L.savings, (s) => (s.kind === 'out' || s.kind === 'invest' || s.kind === 'back' ? -s.amount : s.amount)));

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
      const recent = byCategory(L.entries.filter((e) => !e.src).filter(within([addDays(today, -30), L.started].sort()[1], today)));
      for (const c of recent.filter((x) => x.kind === 'want' && x.id !== 'forgotten')) {
        const was = Math.round(c.count * 31 / tracked);
        if (c.count >= 3 && was >= 4) ideas.push({ type: 'fewer', cat: c.id, name: c.name, was, allow: was - 2, saves: r2(2 * c.total / c.count) });
      }
      ideas.splice(2);
    }
    for (const b of L.bills) if (b.kind === 'sub' && b.used === false) ideas.push({ type: 'cancel', bill: b.id, name: b.name, saves: b.amount });
    const d = firstDebt(L, today); // only the dearest debt: a little more on a cheap loan while a card is open costs money
    if (d && d.pay) {
      const add = niceStep(d.pay.amount * 10 / 3), to = r2(d.plus + add), now = together(L, today), then = together(L, today, { [d.id]: to }), a = now.of[d.id], b = then.of[d.id];
      if (a.end && b.payments < a.payments) ideas.push({ type: 'loan', debt: d.id, name: d.name, add, to, saves: r2(now.interest - then.interest), fewer: a.payments - b.payments });
    }
    const add = niceStep(L.settings.livingBase);
    ideas.push({ type: 'more', add, saves: add });
    return ideas;
  }

  function chooseKaizen(L, idea, today) {
    const m = L.months[periodOf(today).key];
    const s = L.settings;
    const old = m.kaizen, loan = old && old.type === 'loan' && L.debts.find((d) => d.id === old.debt);
    if (old && old.type === 'more') s.extra = r2(s.extra - old.add);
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

  // Another pay from the payday `from` on. `sharePct` of what it adds goes into your life and the rest to savings.
  // With less pay you live on less, but only as far as you have to.
  function raisePlan(L, cheque, sharePct, from) {
    const { next, ...pay } = L.settings.pay, now = { ...L.settings, pay }, s = from ? planOn(now, addDays(from, -1)) : now;
    const n = usualCheques(pay), more = cheque - s.pay.amount;
    const month = (set, c) => { const aside = n * toMove(set, c, false); return { aside, limit: r2(n * c - aside) }; };
    const livingBase = more < 0 ? Math.min(s.livingBase, r2(cheque * n)) : r2(s.livingBase + more * n * sharePct / 100);
    const before = month(s, s.pay.amount), after = month({ ...s, livingBase }, cheque);
    return { livingBase, limit: after.limit, setAside: after.aside, more: r2(after.aside - before.aside), lifestyle: r2(after.limit - before.limit) };
  }
  // `gross` is the new salary for a whole year, which lenders look at. `plus` is an extra on a loan that starts with it, and
  // `month` what that takes out of the savings. There is one raise at a time: a second one that is put in for the same
  // month was a better try at the first.
  function planRaise(L, { amount: n, from, livingBase, gross, plus }, today) {
    L.settings.pay.next = { from, amount: n, livingBase, ...(gross ? { gross } : {}), ...(plus ? { plus } : {}) };
    ensureMonth(L, today);
  }
  function startRaise(L, today) {
    const s = L.settings, { next, was } = s.pay, again = was && next.from.slice(0, 7) <= was.from.slice(0, 7), before = again ? was : { amount: s.pay.amount, livingBase: s.livingBase, extra: s.extra || 0 };
    const plus = next.plus, d = plus && L.debts.find((x) => x.id === plus.id && x.pay && owed(x, today) > 0); // when that loan is gone by now, its part goes to savings
    s.pay.was = { amount: before.amount, livingBase: before.livingBase, extra: before.extra, from: next.from };
    s.pay.amount = next.amount;
    s.livingBase = next.livingBase;
    if (next.gross) L.home.gross = next.gross;
    delete s.pay.next;
    if (!d) return;
    changeDebt(L, d.id, { plus: r2(d.plus + plus.n) }, today);
    s.extra = r2((s.extra || 0) - plus.month);
  }
  // What a raise adds goes into your life for `share` percent. The rest goes to savings, or to the loan `to`. When that is
  // paid off, "save the payment" brings all of it to savings.
  function useRaise(L, { amount: n, from, share, gross, to }, today) {
    const x = raisePlan(L, n, share, from), d = to && L.debts.find((y) => y.id === to && y.pay), more = d && x.more > 0 ? Math.floor(x.more * 12 / PER_YEAR[d.pay.every]) : 0;
    planRaise(L, { amount: n, from, livingBase: x.livingBase, gross, ...(more ? { plus: { id: to, n: more, month: aMonth([[more, d.pay.every]]) } } : {}) }, today);
  }
  function dropRaise(L, today) {
    delete L.settings.pay.next;
    ensureMonth(L, today);
  }
  // The next `n` paydays, today's too.
  function comingPaydays(pay, today, n) {
    const out = [];
    for (let p = periodOf(today); out.length < n; p = shiftPeriod(p.key, 1)) out.push(...paydaysIn(pay, p).filter((d) => d >= today));
    return out.slice(0, n);
  }
  // The plan as the settings have it. A raise that waits stays, unless there are other paydays now.
  // Living costs follow the pay, unless you `keep` them where they are or the pay didn't change.
  function changePlan(L, { pay, keep, savePct, province }, today) {
    const s = L.settings, { next, was } = s.pay, usual = r2(pay.amount * usualCheques(pay)), livingBase = pay.every === s.pay.every && pay.amount === s.pay.amount || (keep && usual > s.livingBase) ? s.livingBase : usual, same = String(comingPaydays(pay, today, 5)) === String(comingPaydays(s.pay, today, 5));
    const stay = { ...(same && was ? { was } : {}), ...(same && next ? { next: { ...next, livingBase: r2(next.livingBase + livingBase - s.livingBase) } } : {}) };
    Object.assign(s, { pay: { ...pay, ...stay }, livingBase, savePct, province });
    ensureMonth(L, today);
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
    L.yearly.push({ id: uid(), name: y.name, amount: y.amount, due: y.due, every: y.every || 12, since: periodOf(today).key, carry: 0, paid: null, ...(y.car ? { car: y.car } : {}) });
  }
  function changeYearly(L, id, { name, amount: n, due }, today) {
    Object.assign(L.yearly.find((x) => x.id === id), { name, amount: n, due });
    ensureMonth(L, today);
  }
  // A jar nobody needs any more. This month's part goes back to the month by itself. What was put in
  // before is real money, so it moves to the savings: that amount is the answer.
  function dropYearly(L, id, today) {
    const y = L.yearly.find((x) => x.id === id), have = jarBefore(L, y, periodOf(today).key);
    L.yearly = L.yearly.filter((x) => x !== y);
    if (have > 0) addSaving(L, today, have, 'extra', y.name);
    ensureMonth(L, today);
    return have;
  }
  function payYearly(L, id, paid, today) {
    const y = L.yearly.find((x) => x.id === id);
    const key = ensureMonth(L, today).key;
    const inJar = jar(L, y, key);
    const undo = { due: y.due, since: y.since, carry: y.carry, paid: y.paid, entries: [] };
    const kind = y.car || carKind(y.name), cat = kind ? { cat: 'car', car: kind } : { cat: 'unexpected' };
    const put = (n, extra) => { const e = { id: uid(), date: today, amount: n, ...cat, note: y.name, ...extra }; L.entries.push(e); undo.entries.push(e.id); };
    if (Math.min(paid, inJar) > 0) put(Math.min(paid, inJar), { src: 'jar' });
    if (paid > inJar) put(r2(paid - inJar), {});
    y.paid = { key, share: yearlyShare(L, y, key) };
    y.carry = Math.max(0, r2(inJar - paid));
    y.since = shiftPeriod(key, 1).key;
    do y.due = shiftPeriod(y.due, y.every).key; while (y.due <= key);
    y.undo = undo;
    ensureMonth(L, today);
  }

  // ---------- bills that change or stop ----------
  // `from` is the first month of a new amount. If that is still to come, the amount waits until then.
  // `less` is what it takes off the percent for savings, from that same month on.
  function changeBill(L, id, { amount: n, from, less, ...over }, today) {
    const later = from > periodOf(today).key;
    let b = L.bills.find((x) => x.id === id);
    if (!b) L.bills.push((b = { id: uid(), amount: 0 }));
    Object.assign(b, over);
    if (n !== undefined) { delete b.next; if (later) b.next = { from, amount: n, ...(less ? { less } : {}) }; else startAmount(L, b, { amount: n, less }); }
    ensureMonth(L, today);
  }
  function startAmount(L, b, { amount: n, less }) {
    b.amount = n;
    delete b.next;
    if (less) L.settings.savePct = Math.min(70, Math.max(5, L.settings.savePct - less));
  }
  // `last` is the last month it takes money: until then it is still counted, after that it is only remembered.
  function endBill(L, id, last, today) {
    const { next, ...b } = L.bills.find((x) => x.id === id);
    L.bills = L.bills.filter((x) => x.id !== id);
    L.ended.push({ ...b, last, on: today });
    ensureMonth(L, today);
  }
  function bringBack(L, id, today) {
    const { last, on, ...b } = L.ended.find((x) => x.id === id);
    L.ended = L.ended.filter((x) => x.id !== id);
    L.bills.push(b);
    ensureMonth(L, today);
  }

  // ---------- money that is not a paycheque ----------
  // The part set aside goes to savings. The part kept is added to this month, and only this month.
  function moneyIn(L, { kind, amount: n, aside, note }, today) {
    const id = uid();
    L.extraIn.push({ id, date: today, kind, amount: n, aside, note: note || '' });
    if (aside > 0) L.savings.push({ id: uid(), date: today, amount: aside, kind: 'extra', note: kind, ref: id });
    return id;
  }
  // Out of this month and into the savings. One line, and taking it back undoes both sides.
  function moveAside(L, n, note, today) {
    const id = uid();
    L.entries.push({ id, date: today, amount: n, cat: 'unexpected', note: 'Moved to savings' });
    L.savings.push({ id: uid(), date: today, amount: n, kind: 'extra', note, ref: id });
  }
  // Between your own two accounts: `n` into the savings, or out of them when it is less than nothing. That is neither
  // spending nor income, so the month stays as it is.
  function moveOver(L, n, today) {
    const id = uid();
    L.savings.push({ id, date: today, amount: Math.abs(n), kind: n > 0 ? 'moved' : 'back', note: '' });
    return id;
  }
  // The savings as the bank shows them: interest came in, or something was moved that nobody wrote down.
  function readSavings(L, n) {
    const off = r2(n - savings(L));
    L.settings.opening = r2((L.settings.opening || 0) + off);
    return off;
  }

  // An emergency is what the savings are for, so it does not have to wreck the month too.
  function fromSavings(L, { amount: n, ...line }, today) {
    const id = uid();
    L.entries.push({ id, date: today, amount: n, ...line, src: 'savings' });
    L.savings.push({ id: uid(), date: today, amount: n, kind: 'out', note: line.note, ref: id });
  }
  function removeEntry(L, id) {
    const y = L.yearly.find((x) => x.undo && x.undo.entries.includes(id));
    const gone = y ? y.undo.entries : [id];
    if (y) Object.assign(y, y.undo, { undo: null, entries: undefined });
    L.entries = L.entries.filter((e) => !gone.includes(e.id));
    L.savings = L.savings.filter((s) => s.ref !== id);
    L.friends = L.friends.filter((x) => x.ref !== id);
    unsend(L, id);
  }

  // ---------- shared with friends ----------
  // Only your own part of a shared bill is spending. What is on its way back to you (`back`) and what you
  // still owe a friend who paid (`out`) wait in `friends`. Settling that moves money, so it counts nowhere.
  // `line` can be new, or one that is in the ledger already. When you paid, it is the whole bill.
  const evenPart = (n, people) => Math.round(cents(n) / people) / 100;
  function share(L, line, { way, mine, who }) {
    const at = L.entries.findIndex((e) => e.id === line.id), e = { ...line, amount: mine };
    if (way === 'back') e.whole = line.amount;
    L.entries.splice(at < 0 ? L.entries.length : at, at < 0 ? 0 : 1, ...(mine > 0 ? [e] : []));
    L.friends.push({ id: uid(), ref: line.id, way, who, note: line.note, cat: line.cat, date: line.date, ...(line.card && way === 'back' ? { card: line.card } : {}), amount: way === 'back' ? r2(line.amount - mine) : mine, paid: 0, done: null });
  }
  const openFriends = (L) => L.friends.filter((x) => !x.done).map((x) => ({ ...x, left: r2(x.amount - x.paid) }));
  // A line for the part that ends up different from what was agreed. More from friends lowers what it cost you.
  // It moves no money of its own (`noCash`): that is in what was paid, or left on the day of the bill.
  function difference(L, x, n, why, today) {
    L.entries.push({ id: uid(), date: today, amount: x.way === 'back' ? -n : n, note: [x.note, why].filter(Boolean).join(', '), cat: x.cat, noCash: true, ...(x.cat === 'car' ? { car: 'other' } : {}) });
  }
  function squareUp(L, id, n, today) {
    const x = L.friends.find((y) => y.id === id), over = r2(x.paid + n - x.amount);
    x.paid = r2(x.paid + n);
    (x.log = x.log || []).push({ id: uid(), date: today, amount: n });
    if (over >= 0) x.done = today;
    if (over > 0) difference(L, x, over, 'rounded up', today);
  }
  // Money that isn't coming after all is your spending now. A part a friend waves away no longer is.
  function letGo(L, id, today) {
    const x = L.friends.find((y) => y.id === id);
    difference(L, x, r2(x.paid - x.amount), x.way === 'back' ? 'not paid back' : 'a treat', today);
    x.done = today;
  }
  // Your part of a shared line changes, and with it what is open. False when more than that was paid already.
  function reshare(L, id, mine, today) {
    const e = L.entries.find((y) => y.id === id), x = L.friends.find((y) => y.ref === id);
    if (!x || mine === e.amount) return true;
    const rest = x.way === 'back' ? r2(e.whole - mine) : mine;
    if (rest < x.paid) return false;
    Object.assign(x, { amount: rest, done: rest === x.paid ? x.done || today : null });
    return true;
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
  // to tick off, and taking an extra payment back simply undoes it. A debt without regular payments
  // stays at the balance you wrote, less what you sent. A card that isn't paid in full gets its interest
  // on the day its statement closes, see `followCard`.
  const LONGEST = 40; // years to look ahead before saying a loan never ends at this pace
  const PER_YEAR = { week: 52, '2weeks': 26, twice: 24, month: 12 };
  const rateOf = (d) => (d.pay ? Math.round(d.rate * 1000) : 0);
  const blankDebt = (today, balance) => ({ on: today, from: today, since: today, start: balance, pay: null, plus: 0, extra: [], log: [], done: null, wait: 0, runs: null, least: null, named: true });
  // A payment on a card was called an extra in older versions. It is a payment, unless the card has a fixed one besides.
  function nameOld(L, d) {
    if (d.named) return;
    const ids = new Set([...(d.extra || []).map((x) => x.id), ...(d.log || []).map((x) => x.extra)]);
    if (!d.pay) for (const x of [...L.entries, ...L.savings]) if (ids.has(x.ref || x.id) && /^Extra on /.test(x.note)) x.note = x.note.replace(/^Extra on /, 'Payment on ');
    d.named = true;
  }
  const tidy = (d, today) => { for (const [k, v] of Object.entries(blankDebt(today, d.balance))) if (d[k] === undefined) d[k] = v; };
  // `pay.date` is the next payment as it was typed, so nothing goes out between `after` and that day.
  function* payDates(pay, after) {
    const first = after.slice(0, 7);
    for (let i = 0; i <= LONGEST * 12; i++) for (const d of paydaysIn(pay, shiftPeriod(first, i))) if (d > after && !(d < pay.date)) yield d;
  }
  // The payments of a month from before the loan was written down. They are taken as paid, unless the first one was still to come.
  const paidBefore = (d, p) => (d.pay && !(d.pay.date && addDays(d.pay.date, d.pay.every === 'week' ? -7 : -14) > d.since) ? paydaysIn(d.pay, p).filter((x) => x <= d.since) : []);

  // A card with money left on it. Banks count its interest by the day and add it on the day the statement closes, so
  // a payment comes off the balance at once, the way the bank shows it. `wait` is the interest (in cents) that is
  // counted but not added yet, up to the day `runs`. A balance that was typed says nothing about that interest, so it
  // counts from the statement before. Without a statement day the end of the month stands in for it.
  const carried = (d) => !!d.limit && !d.pay && !d.full;
  const closeOn = (d, key) => { const p = shiftPeriod(key, 0); return `${p.key}-${pad(Math.min(d.statement || 31, p.days))}`; };
  // The last statement on or before a day, or the one `n` months from it.
  function closes(d, date, n = 0) {
    const key = date.slice(0, 7), here = closeOn(d, key) > date ? n - 1 : n;
    return closeOn(d, shiftPeriod(key, here).key);
  }
  const said = (x) => ({ ...(x.least ? { least: true } : {}), ...(x.more ? { more: true } : {}), ...(x.cover ? { cover: x.cover } : {}) }); // the minimum, or something extra. `cover`: see payExtra
  // Something bought with the card, or less than nothing when a shop gave it back.
  const buy = (x, left) => { const after = Math.max(0, left + cents(x.amount)); return { date: x.date, paid: 0, interest: 0, left: after / 100, extra: x.id, bought: (after - left) / 100 }; };
  const cardRate = (d) => Math.round(d.rate * 1000);
  function followCard(d, until, sent) {
    const lines = [];
    let left = cents(d.balance), wait = d.wait || 0, last = d.runs || closes(d, d.on), next = closes(d, d.on, 1);
    const grow = (date) => { if (date > last) { wait += Rules.interest(left, cardRate(d), daysBetween(last, date)); last = date; } };
    while (left || sent.length) {
      if (sent.length && sent[0].date <= next) {
        const x = sent.shift();
        grow(x.date);
        if (x.buy) { lines.push(buy(x, left)); left = cents(lines.at(-1).left); continue; }
        const after = Rules.leftAfter(left, cents(x.amount));
        lines.push({ date: x.date, paid: (left - after) / 100, interest: 0, left: after / 100, extra: x.id, ...said(x) });
        left = after;
        if (!left) wait = 0; // paid off as the bank shows it. A last bit of interest can still come, and the form says so
      } else if (next <= until) {
        grow(next);
        left += wait;
        if (wait) lines.push({ date: next, paid: 0, interest: wait / 100, left: left / 100, extra: null, posted: true });
        wait = 0; next = closes(d, next, 1);
      } else break;
    }
    return { left: left / 100, last, lines, wait };
  }

  // Interest runs from the day `on`, and regular payments count after the day `from`.
  // Every payment from the last written balance up to and including `until`. `left` is owed that day,
  // `last` is the day of the last payment, and `extra` on a line is the id of a payment you added.
  function follow(d, until) {
    const lines = [], sent = d.extra.filter((x) => x.date <= until).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    if (carried(d)) return followCard(d, until, sent);
    let left = cents(d.balance), last = d.on, held = d.held || 0, open = cents(d.open || 0); // `held` is interest up to the last purchase, in cents, that goes with the next payment.
    // `open` was bought with this card and isn't paid yet
    const pay = (date, n, extra) => {
      const cost = held + Rules.interest(left, rateOf(d), Math.max(0, daysBetween(last, date))), after = Rules.leftAfter(left + cost, n);
      held = 0;
      lines.push({ date, paid: (left + cost - after) / 100, interest: cost / 100, left: after / 100, extra });
      if (!extra && open) { const part = Math.min(open, left + cost - after); lines.at(-1).cover = part / 100; open -= part; } // it counted when it was bought
      left = after; last = date;
    };
    const send = (before) => { while (sent.length && (!before || sent[0].date < before)) {
      const x = sent.shift();
      if (x.buy) {
        const line = buy(x, left);
        held += Rules.interest(left, rateOf(d), Math.max(0, daysBetween(last, x.date)));
        lines.push(line);
        open = Math.max(0, open + cents(line.bought));
        left = cents(line.left); if (x.date > last) last = x.date;
      } else if (left) { pay(x.date, cents(x.amount), x.id); Object.assign(lines.at(-1), said(x)); open = Math.max(0, open - cents(x.cover || 0)); }
    } };
    if (d.pay) for (const date of payDates(d.pay, d.from)) {
      if ((!left && !sent.length) || date > until) break;
      send(date);
      if (left) pay(date, cents(d.pay.amount) + cents(d.plus), null);
    }
    send(null);
    return { left: left / 100, last, lines, held, open: open / 100 };
  }
  const owed = (d, today) => follow(d, today).left;
  // What it takes to be rid of it today: the balance and the interest since the last payment.
  function payoffToday(d, today) {
    const now = follow(d, today);
    if (carried(d)) return now.left;
    return (cents(now.left) + now.held + Rules.interest(cents(now.left), rateOf(d), Math.max(0, daysBetween(now.last, today)))) / 100;
  }
  // A card paid in full every month is not a debt. It only matters for the credit score.
  const openDebts = (L, today) => L.debts.filter((d) => !d.full && owed(d, today) > 0);
  const firstDebt = (L, today) => openDebts(L, today).reduce((top, d) => (!top || d.rate > top.rate ? d : top), null);
  // The debt where the same extra dollar saves clearly more than it does on `d`, if there is one.
  const dearer = (L, d, today) => { const top = firstDebt(L, today); return top && top.rate - d.rate >= 1 ? top : null; };
  const debtCost = (L, today) => sum(openDebts(L, today), (d) => owed(d, today) * d.rate / 100);

  // What a usual month leaves to live on, once the savings have moved.
  const livingOf = (L) => { const s = L.settings, n = usualCheques(s.pay), pay = s.extra < 0 ? Math.max(s.pay.amount, s.livingBase / n) : s.livingBase / n; return r2(n * (pay - toMove(s, pay, false))); }; // a raise that goes to a loan is lived on too, for as long as that lasts
  const DEAR = 7; // percent a year: above this, clearing a debt beats what savings and shares can be expected to bring
  // Of `n` that has just come into savings, how much does more on a debt. A month of living stays where it is.
  function sendOn(L, n, today) {
    const debt = firstDebt(L, today);
    if (!debt || debt.rate < DEAR) return null;
    const amount = r2(Math.min(n, savings(L) - livingOf(L), payoffToday(debt, today)));
    return amount > 0 ? { debt, amount } : null;
  }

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
  // An extra on one loan next to the regular payment alone. Always against the regular payment, so an extra
  // that was saved long ago still shows what it changes. With several loans the interest and the last day
  // (`all`) are those of all of them: a loan that ends sooner starts helping the next one sooner.
  function extraView(L, d, today, more = d.plus) {
    const [a, b] = [0, more].map((n) => together(L, today, { [d.id]: n })), ids = Object.keys(a.of);
    if (!a.of[d.id]) return null;
    const side = (p, n) => ({ pay: r2(d.pay.amount + n), end: p.of[d.id].end, payments: p.of[d.id].payments, interest: p.interest, all: p.last });
    const before = side(a, 0), after = side(b, more), several = ids.length > 1, own = !several && a.end && forecast(d, today, more); // one loan: straight from the proven rules
    const like = ids.every((id) => !a.of[id].end === !b.of[id].end); // the same ones end, so the two sums can be compared
    return { several, before, after, fewer: own ? own.fewer : null, saved: own ? own.saved : like && a.last ? r2(a.interest - b.interest) : null };
  }
  // Where the same extra does more: the dearest debt, and how much interest that saves in all. `saves` is null
  // while nobody can say, because that debt has no regular payment yet or something never ends.
  function betterThere(L, d, today, n) {
    const debt = dearer(L, d, today);
    if (!debt || !debt.pay) return debt && { debt, saves: null };
    const here = together(L, today, { [d.id]: n }), there = together(L, today, { [d.id]: 0, [debt.id]: r2(debt.plus + sameMoney(n, d, debt)) });
    if (!here.end || !there.end) return { debt, saves: null };
    return here.interest - there.interest >= 1 ? { debt, saves: r2(here.interest - there.interest) } : null;
  }
  // The next regular payment, split into what comes off the loan and what is only the price of borrowing.
  function nextLoanPayment(d, today) {
    return d.pay && owed(d, today) > 0 ? follow(d, payDates(d.pay, today).next().value).lines.at(-1) : null;
  }

  // All loans together, with the same money a month until everything is gone: when one is paid off, its
  // payment goes on to the next, the dearest first. With a single loan this is simply its own schedule.
  // `more` tries another extra per payment ({ id: dollars }). In `of`, per loan: every line, its last day,
  // and `joins`: which loan's payment comes to help it, and from when. No last day means it never gets there.
  // The lines of such a loan go on at least to `until`.
  function together(L, today, more = {}, until = today) {
    const all = openDebts(L, today).filter((d) => d.pay).map((d) => {
      const now = follow(d, today), days = payDates(d.pay, today);
      return { id: d.id, left: cents(now.left), rate: rateOf(d), last: now.last, money: cents(d.pay.amount) + cents(more[d.id] === undefined ? d.plus : more[d.id]), days, next: days.next().value, lines: [], end: null, joins: null };
    });
    const dearest = () => all.filter((x) => x.left).sort((a, b) => b.rate - a.rate || a.left - b.left)[0];
    // When all that is left grew in a year, by more than an odd payment day could make up for, it only ever grows.
    const spare = 2 * sum(all, (x) => x.money), lefts = () => all.map((x) => x.left);
    let year = addDays(today, 366), then = lefts();
    while (dearest()) {
      const from = all.filter((x) => x.next).reduce((a, b) => (!a || b.next < a.next ? b : a), null);
      if (!from) break; // further than anyone looks ahead
      const date = from.next;
      if (date > year) {
        if (date > until && all.every((x, i) => !then[i] || x.left > then[i] + spare)) break;
        year = addDays(date, 366); then = lefts();
      }
      for (let n = from.money, to = from.left ? from : dearest(); to && n; to = dearest()) {
        const cost = Rules.interest(to.left, to.rate, daysBetween(to.last, date)), after = Rules.leftAfter(to.left + cost, n), paid = to.left + cost - after;
        to.lines.push({ date, paid: paid / 100, interest: cost / 100, left: after / 100, extra: null });
        if (to !== from && !to.joins) to.joins = { id: from.id, date };
        Object.assign(to, { left: after, last: date, end: after ? null : date }); n -= paid;
      }
      from.next = from.days.next().value;
    }
    const of = Object.fromEntries(all.map((x) => [x.id, { end: x.end, joins: x.joins, lines: x.lines, payments: x.end ? x.lines.length : null, interest: x.end ? sum(x.lines, (l) => l.interest) : null }]));
    const ended = all.filter((x) => x.end), last = ended.map((x) => x.end).sort().at(-1) || null;
    return { of, last, end: ended.length === all.length ? last : null, interest: last && sum(ended, (x) => of[x.id].interest) }; // the interest of the ones that end
  }

  // A month's payments. The ones before the loan was written down are taken as paid in full.
  function loanBill(d, p) {
    const regular = [...d.log, ...follow(d, p.end).lines].filter((x) => !x.extra).filter(within(p.start, p.end));
    return r2(sum(regular, (x) => x.paid - (x.cover || 0)) + paidBefore(d, p).length * (d.pay ? d.pay.amount : 0));
  }
  // What went out to loans in a stretch of days. Extras paid from the month are lines in the ledger already.
  function loanLines(L, from, to) {
    const written = new Set(L.entries.map((e) => e.id));
    return L.debts.flatMap((d) => [...d.log, ...follow(d, to).lines].filter(within(from, to)).filter((x) => !x.posted && x.bought === undefined && !written.has(x.extra)).map((x) => ({ ...x, debt: d.id, name: d.name })));
  }
  // What payments come to in a month, on average. Counted in cents, so that half a cent goes up.
  const aMonth = (pays) => Math.round(pays.reduce((t, [n, every]) => t + cents(n) * PER_YEAR[every], 0) / 12) / 100;
  const loanMonthly = (d) => (d.pay ? aMonth([[d.pay.amount, d.pay.every]]) : 0);

  // Before anything about a loan changes, what happened so far moves to its history.
  function settle(d, today) {
    const now = follow(d, today);
    d.log.push(...now.lines);
    if (d.limit) d.held = now.held || 0;
    if (d.limit) d.open = now.open !== undefined ? now.open : r2(now.lines.reduce((n, x) => Math.max(0, n + (x.bought || 0) - (x.cover || 0)), d.open || 0));
    Object.assign(d, { balance: now.left, from: today, extra: [] }, now.lines.length ? { on: now.last, runs: now.last, wait: now.wait || 0 } : {});
  }
  // `bill` is the one in the list of bills that was this loan's payment, so it isn't counted twice.
  // `borrowed` is what the loan was at the very start, so the progress shown is the real one.
  // Only a card or a line of credit has a `limit`. `statement` is the day of the month its balance is reported.
  function addDebt(L, { name, balance, rate, pay, bill, borrowed, limit, statement, full, auto, car, least }, today) {
    const id = uid();
    L.debts.push({ ...blankDebt(today, balance), start: Math.max(balance, borrowed || 0), id, name, balance, rate, pay: pay || null, limit: limit || null, statement: statement || null, full: !!full, auto: !!auto, car, least: least || null, seen: today });
    takeBill(L, L.debts.at(-1), bill);
    return id;
  }
  // Its payment was in the list of bills: it leaves that list, and the debt remembers it.
  function takeBill(L, d, bill) {
    const b = bill && L.bills.find((x) => x.id === bill);
    if (b) { d.wasBill = b; L.bills = L.bills.filter((x) => x !== b); }
  }
  // An extra that a raise pays comes out of the savings. When it gets smaller or stops, that part goes back to them.
  function giveBack(L, d, plus = 0) {
    const s = L.settings, less = d.pay ? aMonth([[Math.max(0, d.plus - plus), d.pay.every]]) : 0;
    if (s.extra < 0) s.extra = r2(Math.min(0, s.extra + less));
  }
  function setPlus(L, id, n, today) {
    giveBack(L, L.debts.find((x) => x.id === id), n);
    changeDebt(L, id, { plus: n }, today);
  }
  // A debt that leaves the ledger. One that was a mistake gives back the bill it took the place of.
  function dropDebt(L, id, mistake, today) {
    const d = L.debts.find((x) => x.id === id);
    if (!d.done) giveBack(L, d);
    L.debts = L.debts.filter((x) => x !== d);
    if (mistake && d.wasBill) L.bills.push(d.wasBill);
    ensureMonth(L, today);
  }
  function changeDebt(L, id, { name, balance, rate, pay, plus, bill, borrowed, limit, statement, full, auto, car, least }, today) {
    const d = L.debts.find((x) => x.id === id);
    settle(d, today);
    if ((full !== undefined && !!full !== !!d.full) || (limit && !d.limit)) Object.assign(d, { on: d.pay ? d.on : today, runs: null, wait: 0 }); // it starts or stops being a card with interest today
    if (d.done && d.limit && balance > 0) Object.assign(d, { pay: null, plus: 0 }); // a card in use again: the old payment ended with the old debt
    // A balance you copy from the lender counts from today, and replaces whatever was worked out here.
    if (balance !== undefined && balance !== d.balance) { Object.assign(d, { balance, on: today, start: Math.max(d.start, balance), runs: null, wait: 0, held: 0 }); for (const x of d.log) x.fixed = true; }
    else if (balance !== undefined && pay && !d.pay) d.on = today; // no payments until now, so what you confirm is what you owe today
    if (balance !== undefined) d.seen = today;
    for (const [k, v] of Object.entries({ name, rate, pay, plus, limit, statement, full, auto, car, least })) if (v !== undefined) d[k] = v;
    if (!d.pay) d.plus = 0;
    if (borrowed) d.start = Math.max(borrowed, d.balance);
    if (d.balance > 0) d.done = null;
    takeBill(L, d, bill);
  }
  // An extra per payment on one debt, sent to another: the same money a month, in whole dollars.
  const sameMoney = (n, d, to) => Math.max(1, Math.floor(cents(n) * PER_YEAR[d.pay.every] / PER_YEAR[to.pay.every] / 100));
  function moveExtra(L, id, to, n, today) {
    const [d, top] = [id, to].map((x) => L.debts.find((y) => y.id === x)), more = sameMoney(n, d, top);
    changeDebt(L, id, { plus: 0 }, today);
    changeDebt(L, to, { plus: r2(top.plus + more) }, today);
  }
  // Something extra, from this month's money or out of savings. Never more than what is owed. On a card
  // it may also cover what is already written down as spent ('written'), so it is not counted twice.
  // What was bought with the card and written down has counted as spending, so a payment covers that first (`cover`):
  // it leaves the bank, and not the month. Only the rest of it is this month's money.
  // `as` says what it was: the 'least' a card asks for, or something 'extra'. Next to a fixed payment it is always extra,
  // and without one it is a normal payment unless you say otherwise.
  function payExtra(L, id, n, from, today, as) {
    const d = L.debts.find((x) => x.id === id), paid = Math.min(n, payoffToday(d, today)), ref = uid(), least = as === true || as === 'least', more = as === 'extra' || (!least && !!d.pay), note = paidNote(d, least, more);
    if (!(paid > 0)) return 0;
    const cover = from === 'savings' ? 0 : Math.min(paid, boughtOpen(L, id, today)), rest = r2(paid - cover);
    d.extra.push({ id: ref, date: today, amount: paid, ...said({ least, more, cover }) });
    if (from === 'savings') L.savings.push({ id: uid(), date: today, amount: paid, kind: 'out', note, ref });
    else if (from !== 'written' && rest > 0) L.entries.push({ id: ref, date: today, amount: rest, ...(cover ? { whole: paid } : {}), cat: 'debt', note, debt: id });
    return paid;
  }
  // What was bought with a card, by its lines, and not paid yet.
  function boughtOpen(L, id, today) {
    const d = L.debts.find((x) => x.id === id), lines = new Set(L.entries.map((e) => e.id));
    const all = [...L.entries.filter((e) => e.card === id).map((e) => e.whole || e.amount), ...L.friends.filter((x) => x.card === id && !lines.has(x.ref)).map((x) => x.amount)];
    return r2(Math.max(0, sum(all, (n) => n) - sum([...d.log, ...follow(d, today).lines], (x) => x.cover || 0)));
  }
  // Says which card a line was paid with, or none (null). What was bought before the day of the card's balance is in that
  // balance already, so it only gets its name. Called again after a line has changed.
  function onCard(L, ref, id, today) {
    const e = L.entries.find((x) => x.id === ref), f = L.friends.find((x) => x.ref === ref), line = e || f;
    if (!line || (f && f.way === 'out')) return;
    const amount = e ? e.whole || e.amount : f.amount, was = line.card || null, had = L.debts.flatMap((d) => [...d.extra, ...d.log]).find((x) => (x.buy ? x.id : x.extra) === ref);
    for (const x of [e, f]) if (x) { if (id) x.card = id; else delete x.card; }
    if (was === (id || null) && had && (had.fixed || (had.date === line.date && r2(had.buy ? had.amount : had.bought) === amount))) return; // a balance you typed since then has it
    unsend(L, ref);
    const d = id && L.debts.find((x) => x.id === id);
    if (!d || line.date < (d.seen || d.on)) return;
    if (d.done) { settle(d, today); Object.assign(d, { done: null, pay: null, plus: 0, on: today, runs: null, wait: 0 }); } // in use again: the old payment ended with the old debt
    d.extra.push({ id: ref, date: line.date, amount, buy: true });
  }
  // The card the last line was paid with. Most people pay with the same one, so the next line starts there.
  const lastCard = (L) => { const e = L.entries.findLast((x) => x.cat !== 'debt' && x.cat !== 'forgotten' && !x.src && !x.noCash && x.amount > 0); return e && e.card && L.debts.some((d) => d.id === e.card && d.limit) ? e.card : null; };
  const paidNote = (d, least, more) => `${more ? 'Extra' : least ? 'Minimum payment' : 'Payment'} on ${d.name}`;
  // A payment that was written as the one and was the other.
  function markExtra(L, ref, more) {
    for (const d of L.debts) for (const x of [...d.extra.filter((y) => y.id === ref), ...d.log.filter((y) => y.extra === ref)]) {
      delete x.least; delete x.more;
      if (more) x.more = true;
      for (const y of [...L.entries, ...L.savings]) if ((y.ref || y.id) === ref) y.note = paidNote(d, false, more);
    }
  }
  // Paid off. The payment can go on, now to savings: a usual month sets that much more aside.
  function finishDebt(L, id, keep, today) {
    const d = L.debts.find((x) => x.id === id);
    d.done = today;
    if (keep && d.pay) L.settings.extra = r2(L.settings.extra + (d.pay.amount + d.plus) * USUAL[d.pay.every]);
    else giveBack(L, d);
  }
  // Or it goes on to the next debt, `to`. One without a regular payment takes over the whole schedule.
  function passOn(L, id, to, today) {
    const [d, next] = [id, to].map((x) => L.debts.find((y) => y.id === x)), freed = r2(d.pay.amount + d.plus);
    d.done = today;
    changeDebt(L, to, next.pay ? { plus: r2(next.plus + sameMoney(freed, d, next)) } : { balance: owed(next, today), pay: { ...d.pay, amount: freed } }, today);
  }
  // Takes an extra payment back out of its loan, also when it has already moved to the history.
  function unsend(L, ref) {
    for (const d of L.debts) {
      const old = d.log.find((x) => x.extra === ref);
      if (old) d.log = d.log.filter((x) => x !== old);
      if (old && d.open !== undefined) d.open = r2(Math.max(0, d.open - (old.bought || 0) + (old.cover || 0)));
      if (old && !old.fixed) d.balance = r2(Math.max(0, old.bought !== undefined ? d.balance - old.bought : d.balance + old.paid - old.interest)); // a balance from the lender stays as it is
      d.extra = d.extra.filter((x) => x.id !== ref);
      if (d.done && owed(d, d.done) > 0) d.done = null;
    }
  }
  // ---------- seeing debts clearly ----------
  // What was owed at the end of any day, also in the past and before the loan was changed.
  function balanceOn(d, date) {
    if (date >= d.on) return follow(d, date).left;
    const line = d.log.filter((x) => x.date <= date).at(-1), first = d.log[0];
    return line ? line.left : first ? r2(first.left + first.paid - first.interest - (first.bought || 0)) : d.balance;
  }
  // Every payment still to come, to the last one, the ones that join from another loan included. Empty when
  // there is no end at this pace.
  function schedule(L, d, today) {
    const x = together(L, today).of[d.id];
    return x && x.end ? x.lines : [];
  }
  const byYear = (lines) => [...new Set(lines.map((x) => x.date.slice(0, 4)))].map((year) => { const own = lines.filter((x) => x.date.startsWith(year)); return { year, paid: sum(own, (x) => x.paid), interest: sum(own, (x) => x.interest), left: own.at(-1).left }; });
  function paidSoFar(d, today) {
    const lines = [...d.log, ...follow(d, today).lines].filter((x) => x.date <= today);
    return { paid: sum(lines, (x) => x.paid), interest: sum(lines, (x) => x.interest), payments: lines.filter((x) => !x.extra && !x.posted).length };
  }
  // All debts in one look, the dearest first. `end` is the day the last one is gone, and `stuck` are
  // the ones that never get there: no payments, or payments that don't cover the interest. With
  // some of those, `rest` is the day the others are gone.
  function debtsView(L, today) {
    const list = openDebts(L, today).sort((a, b) => b.rate - a.rate), p = together(L, today), stuck = list.filter((d) => !p.of[d.id] || !p.of[d.id].end);
    const total = sum(list, (d) => owed(d, today)), borrowed = sum(list, (d) => Math.max(d.start, owed(d, today))), paid = r2(borrowed - total);
    return {
      list, stuck, total, borrowed, paid, pct: borrowed ? Math.floor(paid / borrowed * 100) : 0, monthly: aMonth(list.filter((d) => d.pay).map((d) => [d.pay.amount + d.plus, d.pay.every])),
      interest: p.interest || 0, end: stuck.length ? null : p.end, rest: stuck.length ? p.last : null,
    };
  }
  // The line from the first day written down to nothing, month by month. `more` tries another extra
  // per payment ({ id: dollars }): it bends what is to come and leaves the past alone. It goes on to `until`
  // if that is later, so that two lines can be drawn next to each other.
  function debtPath(L, today, more = {}, until = today) {
    const all = L.debts.filter((d) => !d.full);
    if (!all.length) return [];
    const far = addMonths(today, 24), p = together(L, today, more, far > until ? far : until), from = all.map((d) => d.since).sort()[0], end = p.last || far, to = end > until ? end : until, days = [from, today, to];
    for (let m = periodOf(from); m.end < to; m = shiftPeriod(m.key, 1)) days.push(m.end);
    const left = (d, date) => { if (date <= today) return balanceOn(d, date); const x = p.of[d.id] && p.of[d.id].lines.filter((l) => l.date <= date).at(-1); return x ? x.left : owed(d, today); };
    return [...new Set(days)].sort().map((date) => ({ date, left: sum(all.filter((d) => d.since <= date), (d) => left(d, date)) }));
  }
  // The smallest whole-dollar extra per payment that has it gone by a day. 0 if it gets there by
  // itself, null if there is no payment before then.
  function plusToEndBy(L, d, today, by) {
    const ok = (n) => { const x = together(L, today, { [d.id]: n }).of[d.id]; return !!x && !!x.end && x.end <= by; };
    return search(ok, Math.ceil(owed(d, today) * 1.1) + 1, 0);
  }
  // ---------- the credit score ----------
  // Use less than 30% of a limit (FCAC). The names of the bands are Equifax Canada's, the 600 an insured
  // mortgage needs is CMHC's. Lenders report about once a month, usually the balance on the statement.
  const UNDER = 30, INSURED = 600, ASK_BEFORE = 4; // percent, points, days before the statement
  const BANDS = [{ from: 760, name: 'Excellent' }, { from: 725, name: 'Very good' }, { from: 660, name: 'Good' }, { from: 560, name: 'Fair' }, { from: 300, name: 'Poor' }];
  const scoreFits = (n) => Number.isInteger(n) && n >= 300 && n <= 900;
  const scoreBand = (n) => BANDS.find((b) => n >= b.from);
  function noteScore(L, n, bureau, today) {
    L.credit.scores = [...L.credit.scores.filter((s) => s.date !== today || s.bureau !== bureau), { id: uid(), date: today, score: n, bureau }].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    L.credit.later = null;
  }
  const reportChecked = (L, bureau, today) => { L.credit.reports[bureau] = today; };
  const statementDay = (d, today) => (d.statement ? payDates({ every: 'month', days: [d.statement] }, addDays(today, -1)).next().value : null);
  const usedOf = (owing, limit) => (limit > 0 ? Math.floor(cents(owing) * 100 / cents(limit)) : null); // rounded down: 30 always means over the line
  function cardView(d, today) {
    const now = owed(d, today);
    return { id: d.id, name: d.name, owed: now, limit: d.limit, used: usedOf(now, d.limit), pay: Rules.payUnder(cents(now), cents(d.limit), UNDER) / 100, statement: statementDay(d, today), seen: d.seen || d.on, full: d.full, auto: d.auto };
  }
  // ---------- a card's statement ----------
  // The two ways FCAC describes: a flat amount plus the interest ("$10 plus", the big banks outside Quebec), or a
  // share of the balance with $10 as the least. In Quebec that share is 5%. `d.least` is the share, or null for $10 plus.
  const LEAST = 10, DUE = 21; // dollars; days after the statement, the shortest the Bank Act allows
  const leastOf = (d, balance, interest) => r2(Math.min(balance, d.least ? Math.max(LEAST, balance * d.least / 100) : LEAST + interest));
  const cardLines = (d, today) => [...d.log, ...follow(d, today).lines].filter((x) => x.date <= today);
  // The last statement and the next one. `about`: that one was before its balance was written down here, so it is worked
  // out from the balance now. `open` is what is still to pay of the minimum.
  function cardDue(d, today) {
    const lines = cardLines(d, today), now = follow(d, today), date = closes(d, today), before = closes(d, date, -1), next = closes(d, today, 1);
    const cycle = lines.filter((x) => x.date > before && x.date <= date), known = sum(cycle, (x) => x.interest), sent = lines.filter((x) => x.paid > 0 && x.date >= date);
    const balance = r2(balanceOn(d, date) + sum(sent.filter((x) => x.date === date), (x) => x.paid)), interest = known || Rules.interest(cents(balance), cardRate(d), daysBetween(before, date)) / 100;
    const least = leastOf(d, balance, interest), paid = sum(sent, (x) => x.paid), end = follow(d, next), added = sum(end.lines.filter((x) => x.date > date), (x) => x.interest);
    return {
      wait: carried(d) ? (now.wait + (now.left ? Rules.interest(cents(now.left), cardRate(d), Math.max(0, daysBetween(now.last, today))) : 0)) / 100 : 0,
      last: { date, balance, interest, least, about: d.since > date || !known, due: addDays(date, DUE), paid, open: sent.some((x) => x.least) ? 0 : r2(Math.max(0, Math.min(now.left, least - paid))) },
      next: { date: next, interest: added, balance: end.left, least: leastOf(d, end.left, added) },
    };
  }
  // How long a card takes with only the minimum each month, or with the same `monthly` amount, when nothing new is
  // bought with it. Null when it never ends.
  function cardPace(d, today, monthly = 0) {
    let left = cents(owed(d, today)), cost = 0, at = closes(d, today), months = 0;
    for (; left && months < 1200; months++) {
      const next = closes(d, at, 1), some = Rules.interest(left, cardRate(d), daysBetween(at, next)), all = left + some;
      const n = monthly ? cents(monthly) : cents(leastOf(d, all / 100, some / 100));
      if (n <= some) return null;
      cost += some; left = Rules.leftAfter(all, n); at = next;
    }
    return left ? null : { months, interest: cost / 100 };
  }
  // From a week before the day a minimum is due until two days after it: then the next statement is close, and that
  // comes first. A statement from before the card was written down isn't asked about once its day has passed.
  function leastStep(L, today) {
    for (const d of L.debts.filter((x) => carried(x) && owed(x, today) > 0)) {
      const { last } = cardDue(d, today);
      if (last.open > 0 && d.leastSkip !== last.date && today >= addDays(last.due, -7) && today <= addDays(last.due, last.about ? 0 : 2)) return { id: 'least', debt: d, last };
    }
    return null;
  }
  const skipLeast = (L, id, date) => { L.debts.find((d) => d.id === id).leastSkip = date; };
  // The balance you read in the bank's app.
  const cardBalance = (L, id, n, today) => changeDebt(L, id, { balance: n }, today);
  const skipStatement = (L, id, date) => { L.debts.find((d) => d.id === id).skip = date; };

  // Cards written down as a plain debt: older versions didn't ask for a limit.
  const CARD_NAME = wholeWords('visa(?! (?:application|fee|fees|costs))|master ?card|amex|american express|card|line of credit');
  const bareCards = (L) => (L.credit.noCard ? [] : L.debts.filter((d) => !d.done && !d.limit && CARD_NAME.test(plain(d.name))));

  // What helps the score, in the order it helps soonest. 'keep' is never finished: it is how you go on.
  function creditPlan(L, today, cards, bare) {
    const own = L.debts.filter((d) => !d.done || d.limit), byHand = own.filter((d) => (d.pay || d.limit) && !d.auto), over = cards.filter((x) => x.pay > 0);
    const old = Object.keys(L.credit.reports).filter((b) => !L.credit.reports[b] || addMonths(L.credit.reports[b], 12) <= today);
    return [
      { id: 'late', state: L.credit.late === null ? 'ask' : L.credit.late ? 'do' : 'done' },
      { id: 'auto', state: !own.length ? 'ask' : byHand.length ? 'do' : 'done', left: byHand },
      { id: 'cards', state: over.length ? 'do' : bare.length || (!cards.length && !L.credit.noCard) ? 'ask' : 'done', left: over },
      { id: 'report', state: old.length ? 'do' : 'done', left: old },
      { id: 'quiet', state: 'keep' }, { id: 'history', state: 'keep' },
    ];
  }
  function creditView(L, today) {
    const cards = L.debts.filter((d) => d.limit).map((d) => cardView(d, today)), owing = sum(cards, (x) => x.owed), limit = sum(cards, (x) => x.limit), bare = bareCards(L), plan = creditPlan(L, today, cards, bare);
    const last = L.credit.scores.at(-1), lines = last ? L.credit.scores.filter((s) => s.bureau === last.bureau) : [], up = last && BANDS.filter((b) => b.from > last.score).at(-1);
    return {
      cards, bare, owed: owing, limit, used: cards.length ? usedOf(owing, limit) : null, pay: sum(cards, (x) => x.pay), plan, now: plan.find((x) => x.state === 'do' || x.state === 'ask') || null,
      score: last ? { last: last.score, date: last.date, bureau: last.bureau, lines, change: lines.length > 1 ? last.score - lines[0].score : null, band: scoreBand(last.score).name, next: up ? { name: up.name, points: up.from - last.score } : null } : null,
    };
  }
  // The days before a statement are when paying a card counts most: first its balance, then what to pay.
  function statementStep(L, today) {
    for (const d of L.debts.filter((x) => x.limit && x.statement)) {
      const card = cardView(d, today);
      if (d.skip === card.statement || daysBetween(today, card.statement) > ASK_BEFORE) continue;
      if (card.seen < addDays(card.statement, -ASK_BEFORE)) return { id: 'statement', card };
      if (card.pay > 0) return { id: 'under', card };
    }
    return null;
  }
  const scoreDue = (L, today) => { const s = L.credit.scores.at(-1); return !!s && addDays(s.date, 30) <= today && !(L.credit.later && L.credit.later > today); };

  function investMoney(L, n, today) {
    addSaving(L, today, n, 'invest', 'Invested');
    L.invest.value = r2(L.invest.value + n);
  }

  // ---------- the car ----------
  // Its costs are ordinary lines with the category 'car'. `car` says what kind of cost it was, and a
  // line may carry the odometer (`km`) and, for gas, the litres. Loan and insurance come from the
  // month's bills, so nothing has to be written twice.
  const CAR = [
    { id: 'gas', name: 'Gas', group: 'gas' }, { id: 'oil', name: 'Oil change', group: 'service' }, { id: 'brakes', name: 'Brakes', group: 'service' },
    { id: 'tires', name: 'Tires', group: 'service' }, { id: 'repair', name: 'Repair', group: 'service' }, { id: 'wash', name: 'Car wash', group: 'other' },
    { id: 'parking', name: 'Parking', group: 'other' }, { id: 'tolls', name: 'Tolls', group: 'other' }, { id: 'insurance', name: 'Insurance', group: 'insurance' },
    { id: 'plates', name: 'Licence and plates', group: 'other' }, { id: 'other', name: 'Something else', group: 'other' },
  ];
  const CAR_WORDS = [
    ['oil', 'oil change|engine oil|motor oil|mr lube|jiffy lube'], ['brakes', 'brake|brakes|rotor|rotors'], ['wash', 'car wash|carwash|detailing'],
    ['insurance', 'car insurance|auto insurance|icbc'], ['plates', 'licence plate|license plate|licence plates|driver.?s licen[cs]e|saaq'], ['other', 'car charging|ev charging|charging station|supercharger|caa'], ['parking', 'parking|parkade'], ['tolls', '407|toll|tolls'],
    ['gas', 'gas|gasoline|petrol|fuel|fill[ -]?up|diesel|petro canada|petro-canada|petrocan|esso|shell|ultramar|mobil|chevron|sunoco'], ['tires', 'tire|tires|alignment'], ['repair', 'mechanic|car repair|car battery|car service|car maintenance|tune.?up|tow|towing|muffler|transmission|windshield'],
  ].map(([kind, words]) => [kind, wholeWords(words)]);
  function carKind(note) {
    const n = plain(note).replace(/canadian tire|enbridge( gas)?|natural gas|atco( gas)?|fortis(bc)?( gas)?/g, ''); // a shop, and heating
    const hit = CAR_WORDS.find(([, re]) => re.test(n));
    return hit ? hit[0] : null;
  }
  const CAR_NAME = wholeWords('car|auto|vehicle|truck|honda|toyota|mazda|hyundai|kia|ford|chevrolet|chevy|nissan|subaru|volkswagen|vw|tesla|bmw|audi|mercedes|lexus|jeep|dodge|gmc|acura');
  const isCar = (x) => (x.car === undefined || x.car === null ? CAR_NAME.test(plain(x.name)) : !!x.car);
  const carKinds = (L) => [...CAR.slice(0, 5), ...L.car.own.map((x) => ({ id: x.id, name: x.name, group: 'service' })), ...CAR.slice(5)];
  const carOf = (L, id) => carKinds(L).find((k) => k.id === id) || CAR.at(-1);

  function carMonth(L, key) {
    const p = shiftPeriod(key, 0), groups = { loan: 0, insurance: 0, gas: 0, service: 0, other: 0 }, kinds = {};
    const add = (id, n) => { const k = kinds[id] || (kinds[id] = { total: 0, count: 0 }), g = id === 'loan' ? id : carOf(L, id).group; k.total = r2(k.total + n); k.count += n > 0 ? 1 : 0; groups[g] = r2(groups[g] + n); };
    for (const b of (L.months[key] || BLANK).bills) {
      if (b.kind === 'yearly') continue; // a jar filling up is not a cost yet: it counts when the bill is paid
      const debt = b.kind === 'loan' && L.debts.find((d) => 'd:' + d.id === b.id);
      if (isCar(debt || b) || covers(b)) add(b.kind === 'loan' || /payment|loan|lease|financ/i.test(b.name) ? 'loan' : covers(b) ? 'insurance' : typeof b.car === 'string' ? b.car : 'other', b.amount);
    }
    const entries = L.entries.filter((e) => e.cat === 'car').filter(within(p.start, p.end));
    for (const e of entries) add(carOf(L, e.car).id, e.amount);
    return { key, groups, kinds, total: sum(Object.values(groups)), entries };
  }
  // Every kind on its own over some months: gas, oil changes, brakes, the loan. The biggest first.
  function carTotals(L, months) {
    const ids = [...new Set(months.flatMap((m) => Object.keys(m.kinds)))], of = (id, what) => sum(months, (m) => (m.kinds[id] ? m.kinds[id][what] : 0));
    return ids.map((id) => ({
      id, name: id === 'loan' ? 'Loan payments' : carOf(L, id).name, total: of(id, 'total'), count: of(id, 'count'),
      lines: months.flatMap((m) => m.entries).filter((e) => carOf(L, e.car).id === id).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    })).sort((a, b) => b.total - a.total);
  }
  // The car over time: this month and up to twelve before it. Before the ledger began they count from the
  // first line about the car, so a month without any shows as a gap. A usual month is the average of the
  // full ones: not the short first page, not the month that is still running, and none from before the
  // ledger, which only have what was typed. `share` is its part of your take-home pay, in percent.
  function carView(L, today) {
    const now = periodOf(today).key, began = L.started.slice(0, 7), written = L.entries.filter((e) => e.cat === 'car').map((e) => e.date.slice(0, 7)).sort();
    const months = Array.from({ length: 13 }, (_, i) => shiftPeriod(now, i - 12).key).filter((k) => k === now || (k < began ? k >= written[0] : L.months[k] || written.includes(k))).map((k) => carMonth(L, k));
    const full = months.filter((m) => m.key < now && L.months[m.key] && L.months[m.key].from === shiftPeriod(m.key, 0).start), pay = L.settings.pay.amount * PER_YEAR[L.settings.pay.every] / 12;
    const usual = full.length ? Math.round(full.reduce((t, m) => t + cents(m.total), 0) / full.length) / 100 : null;
    const o = odometer(L, today), perKm = usual && o && o.perDay ? Math.round(usual / (o.perDay * 365.25 / 12) * 100) / 100 : null;
    return { now: months.at(-1), months, usual, share: usual !== null && pay ? Math.round(usual / pay * 100) : null, perKm };
  }

  // ---------- car costs that come back ----------
  // Insurance comes back, so it belongs with the bills, where it counts by itself on its day. A bill says that it is for the
  // car by its name, or by `car`, the kind of cost it is. One that only says insurance could be for the car, so that is asked.
  const OTHER_COVER = wholeWords('tenants?|renters?|home|house|condo|contents|life|health|dental|travel|trip|pet|dog|cat|phone|device|disability|critical|illness|mortgage|title|business|liability');
  const covers = (b) => b.car === 'insurance' || ((b.car === undefined || b.car === null) && (carKind(b.name) === 'insurance' || (isCar(b) && /insur/i.test(b.name))));
  const mayCover = (b) => (b.car === undefined || b.car === null) && !covers(b) && /insur/i.test(b.name) && !OTHER_COVER.test(plain(b.name));
  const coverLines = (L) => L.entries.filter((e) => e.cat === 'car' && e.car === 'insurance' && e.amount > 0 && !e.once && !e.src && !L.friends.some((x) => x.ref === e.id));
  // What the ledger can't know by itself: whether that bill is for the car, or whether insurance that was written as a
  // one-time cost comes back.
  function carAsk(L) {
    if (L.bills.some(covers)) return null;
    const bill = hasCar(L) && L.bills.find(mayCover), line = coverLines(L).sort(byDate).at(-1);
    if (bill) return { by: 'bill', bill, ...(line ? { line } : {}) };
    return line && !L.yearly.some((y) => covers(y) || mayCover(y)) ? { by: 'line', line } : null;
  }
  // The line and the bill are the same insurance. The bill counts this month by itself, so a line of this month goes.
  function sameCover(L, id, line, today) {
    forCar(L, id, true);
    justOnce(L);
    if (L.entries.find((e) => e.id === line).date.slice(0, 7) === periodOf(today).key) removeEntry(L, line);
  }
  const justOnce = (L) => { for (const e of coverLines(L)) e.once = true; };
  function forCar(L, id, yes) {
    for (const b of [...L.bills, ...Object.values(L.months).flatMap((m) => m.bills || [])]) if (b.id === id) b.car = yes ? 'insurance' : false;
  }
  // "Car insurance, Belair": with its kind in the name, so it is found again.
  function carBillName(L, kind, note) {
    const own = kind === 'insurance' ? 'Car insurance' : carOf(L, kind).name, said = String(note || '').trim();
    return (!said || plain(said) === plain(carOf(L, kind).name) ? own : carKind(said) === kind || (kind === 'insurance' && /insur/i.test(said)) ? said : `${own}, ${said}`).slice(0, 40);
  }
  // A line that turns out to come back every month. The bill counts it from its first month on, so a line of this month
  // makes way for it. If the bank's balance was typed that same day without the line, the bill isn't in it either.
  function lineToBill(L, id, bill, today) {
    const e = L.entries.find((x) => x.id === id), p = periodOf(today);
    changeBill(L, null, bill, today);
    justOnce(L);
    if (bill.from > p.key || e.date.slice(0, 7) !== p.key) return;
    const b = L.bills.at(-1), on = billDay(b, p);
    for (const x of L.bank) if (x.date === on && e.date === on && !x.has.includes(id)) x.wait = [...(x.wait || []), `${b.id}@${on}`];
    removeEntry(L, id);
    ensureMonth(L, today);
  }
  // Paid once a year: that line stays, and a jar fills up until it is due again.
  function yearlyCar(L, { date, amount: n, note, car }, today) {
    let due = shiftPeriod(date.slice(0, 7), 12).key;
    while (due < periodOf(today).key) due = shiftPeriod(due, 12).key;
    addYearly(L, { name: carBillName(L, car, note), amount: n, due, car }, today);
    justOnce(L);
    ensureMonth(L, today);
  }

  // ---------- bills that go up, and contracts that renew ----------
  const PRICES = [
    ['rent', wholeWords('rent|rental')], ['internet', wholeWords('internet|wi-?fi|fibe|fibre|fiber|teksavvy|oxio|ebox|cogeco|videotron|shaw')], ['phone', wholeWords('phone|cell|mobile|wireless|sim|fido|koodo|freedom|chatr|fizz|virgin|rogers|bell|telus')],
    ['power', wholeWords('hydro|electricity|power|gas|heating|heat|enbridge|water|alectra|atco|fortis|fortisbc|epcor|enmax')],
  ];
  function priceKind(b) {
    if (covers(b) || /insur/i.test(b.name)) return 'insurance';
    const hit = PRICES.find(([, re]) => re.test(plain(b.name)));
    return hit ? hit[0] : b.kind === 'sub' ? 'sub' : null;
  }
  // The most rent can go up by in a year without the board's approval, for most homes in Ontario that were lived in before
  // November 16, 2018. Source: ontario.ca, "Residential rent increases", read December 2026. Other years are never guessed.
  const RENT = { 2026: 2.1, 2027: 1.9 };
  function rentRule(L, was, now, key) {
    const pct = L.settings.province === 'ON' && RENT[key.slice(0, 4)], most = pct && r2(was * (1 + pct / 100));
    return pct ? { pct, most, over: now > most } : null;
  }
  // A bill that costs more than on one of the last two pages, or will soon. `fine` is the amount that was seen, and until
  // when: after that month, going up again is news.
  function billRises(L, today) {
    const now = periodOf(today).key, keys = [-2, -1].map((n) => shiftPeriod(now, n).key);
    return L.bills.filter((b) => b.amount > 0).map((b) => {
      const old = keys.map((key) => ({ key, amount: ((L.months[key] || BLANK).bills.find((x) => x.id === b.id) || {}).amount || 0 })).filter((x) => x.amount), low = old.find((x) => x.amount < b.amount), kind = priceKind(b);
      const x = b.next && b.next.amount > b.amount ? { was: b.amount, now: b.next.amount, since: b.next.from, coming: true } : low ? { was: low.amount, now: b.amount, since: [...old, { key: now, amount: b.amount }].find((y) => y.key > low.key && y.amount > low.amount).key, coming: false } : null;
      if (!x || x.now - x.was < 0.5 || (b.fine && x.now <= b.fine.now && x.since <= b.fine.on)) return null;
      const more = r2(x.now - x.was);
      return { id: b.id, name: b.name, kind, car: covers(b), ...x, more, year: r2(more * 12), winter: kind === 'power' && ['11', '12', '01', '02', '03'].includes(x.since.slice(5)), rent: kind === 'rent' ? rentRule(L, x.was, x.now, x.since) : null };
    }).filter(Boolean).sort((a, b) => b.more - a.more);
  }
  const riseSeen = (L, id, today) => { const b = L.bills.find((x) => x.id === id), now = periodOf(today).key; b.fine = b.next && b.next.from > now ? { on: b.next.from, now: Math.max(b.amount, b.next.amount) } : { on: now, now: b.amount }; };
  // When the bank had less than expected, one of the bills that went out in between can cost more now.
  function gapBills(L) {
    const [a, b] = [L.bank.at(-2), L.bank.at(-1)], off = b ? bankOff(L, a, b) : null;
    if (off === null || off > -0.5) return [];
    return bankMoves(L, a, b).filter((x) => x.bill && -off <= -x.amount * 0.35 && L.bills.some((y) => y.id === x.bill)).map((x) => ({ id: x.bill, name: x.name, date: x.date, now: r2(-x.amount - off) })).sort((x, y) => x.now - y.now);
  }
  // From this month on it costs what was missing more. If it went out in an earlier month, that page is closed, so the
  // difference of then becomes a line.
  function billWasMore(L, id, today) {
    const x = gapBills(L).find((y) => y.id === id), b = L.bills.find((y) => y.id === id), key = periodOf(today).key;
    if (x.date.slice(0, 7) !== key) writeGap(L, today, { note: `${b.name} cost more`, ...(covers(b) ? { cat: 'car', car: 'insurance' } : { cat: guessCat(b.name, L) || 'home' }) });
    changeBill(L, id, { amount: x.now, from: key }, today);
  }

  // Insurance, a phone and internet are cheaper for people who compare, and the moment for that is before they renew. `renews` on
  // a bill is that month, or false when it doesn't. A yearly cost has its month already. Renewal papers of car insurance
  // come about 30 days before (FSRA), so the nudge is a little earlier.
  const AHEAD = { insurance: 45, phone: 30, internet: 30 };
  const renewing = (L, id) => (id.startsWith('y:') ? L.yearly.find((y) => 'y:' + y.id === id) : L.bills.find((b) => b.id === id));
  function renewals(L, today) {
    const jars = L.yearly.filter((y) => priceKind(y) === 'insurance').map((y) => ({ id: 'y:' + y.id, name: y.name, amount: y.amount, when: y.due, kind: 'insurance', car: covers(y), jar: true, quiet: y.quiet }));
    const bills = L.bills.filter((b) => b.renews && b.amount > 0).map((b) => ({ id: b.id, name: b.name, amount: b.amount, when: b.renews, kind: priceKind(b), car: covers(b), jar: false, quiet: b.quiet }));
    const state = (x) => { const p = shiftPeriod(x.when, 0); return today > p.end ? (x.jar ? null : 'past') : today >= addDays(p.start, -(AHEAD[x.kind] || 30)) ? 'soon' : null; };
    return [...bills, ...jars].filter((x) => !(x.quiet > today)).map(({ quiet, ...x }) => ({ ...x, state: state(x) })).filter((x) => x.state).sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
  }
  const comparable = (b) => !!AHEAD[priceKind(b)];
  const renewAsk = (L) => L.bills.filter((b) => b.amount > 0 && comparable(b) && b.renews === undefined);
  // Paid more than usual just this once, a late fee for one. The bill stays, and only what is on top becomes a line.
  function onceMore(L, id, n, date) {
    const b = L.bills.find((x) => x.id === id), kind = covers(b) ? { cat: 'car', car: 'insurance', once: true } : { cat: guessCat(b.name, L) || 'home' };
    L.entries.push({ id: uid(), date, amount: r2(n - b.amount), note: `${b.name}, more this once`, ...(kind.cat === 'car' && !kind.car ? { cat: 'home' } : kind) });
  }
  // Seen on the day `date`: it costs `n` from now on. In a month that is over, only what was on top is still missing.
  function billIsNow(L, id, n, date, today) {
    const key = periodOf(today).key;
    if (date.slice(0, 7) < key && n > L.bills.find((x) => x.id === id).amount) onceMore(L, id, n, date);
    changeBill(L, id, { amount: n, from: key }, today);
  }
  const setRenew = (L, id, when) => { const b = L.bills.find((x) => x.id === id); b.renews = when; delete b.quiet; };
  const renewLater = (L, id, until) => { renewing(L, id).quiet = until; };
  function renewed(L, id, today) { // a year on, or as many as it takes
    const b = renewing(L, id);
    do b.renews = shiftPeriod(b.renews, 12).key; while (b.renews <= periodOf(today).key);
    delete b.quiet;
  }

  // ---------- the odometer and the service book ----------
  const reading = (text, re) => { const m = re.exec(String(text).trim()); return m && Number(m[1].replace(',', '.')) > 0 ? Number(m[1].replace(',', '.')) : null; };
  const parseKm = (text) => reading(String(text).replace(/(\d)[ ,\u00a0\u202f](?=\d{3})/g, '$1'), /^(\d+)(?:\.\d+)?\s*(?:km)?$/i);
  const parseLitres = (text) => reading(text, /^(\d+(?:[.,]\d+)?)\s*(?:l|litres?|liters?)?$/i);
  // A litre has never cost more than $4 here, so a higher price is a slip in the litres. A low one can
  // be points or a gift card, and 150 L is more than the tank of a big pickup.
  const litresFit = (litres, paid) => litres <= 150 && paid <= 4 * litres;
  const readings = (L) => [...L.car.readings, ...L.entries.filter((e) => e.cat === 'car' && e.km), ...Object.values(L.car.last).filter((x) => x.km)]
    .map((x) => ({ id: x.id, date: x.date, km: x.km })).sort((a, b) => (a.date === b.date ? a.km - b.km : a.date < b.date ? -1 : 1));
  // The last reading, and where the odometer is about now. The pace is measured over half a year at
  // most, and never over less than two weeks.
  function odometer(L, today) {
    const all = readings(L).filter((x) => x.date <= today), last = all.at(-1);
    if (!last) return null;
    const first = all.find((x) => x.date >= addDays(last.date, -183)), days = daysBetween(first.date, last.date), perDay = days >= 14 && last.km > first.km ? (last.km - first.km) / days : null;
    return { km: last.km, date: last.date, perDay, now: Math.round(last.km + (perDay || 0) * daysBetween(last.date, today)) };
  }
  const noteKm = (L, km, today) => { L.car.readings.push({ id: uid(), date: today, km }); };
  // Between the readings before and after it, and no more than 1,500 km a day: anything else is a slip of
  // the finger. Null when it fits, or what is wrong and the reading that is in the way.
  function kmClash(L, date, km, but) {
    const all = readings(L).filter((x) => x.id !== but || !but), before = all.filter((x) => x.date < date).at(-1), after = all.find((x) => x.date > date);
    if (!(km > 0 && km < 2e6)) return { why: 'number' };
    if (before && km < before.km) return { why: 'lower', at: before };
    if (after && km > after.km) return { why: 'higher', at: after };
    return before && km - before.km > 1500 * daysBetween(before.date, date) ? { why: 'far', at: before } : null;
  }
  const kmFits = (L, date, km, but) => !kmClash(L, date, km, but);

  // Usual intervals: CAA (oil, brakes once a year), garages (brakes every 20,000 km), Transport Canada (tires, and the monthly look). The owner's
  // manual wins, so each one can be changed; null leaves it out. Read in December 2026.
  const SERVICE = [
    { id: 'check', name: 'Two-minute check', every: { months: 1, km: null } }, { id: 'oil', name: 'Oil change', every: { months: 6, km: 8000 } },
    { id: 'brakes', name: 'Brakes', every: { months: 12, km: 20000 } }, { id: 'tires', name: 'Tires', every: { months: 6, km: 10000 } },
  ];
  const SOON = 21; // days
  const addMonths = (date, n) => { const p = shiftPeriod(date.slice(0, 7), n); return `${p.key}-${pad(Math.min(Number(date.slice(8)), p.days))}`; };
  const setEvery = (L, id, every) => { L.car.every[id] = every; };
  const serviceDone = (L, id, { date, km }) => { L.car.last[id] = { date, km: km || null }; delete L.car.later[id]; };
  function addService(L, { name, months, km }) {
    const id = uid();
    L.car.own.push({ id, name });
    setEvery(L, id, { months, km });
    return id;
  }
  const serviceOff = (L) => [...SERVICE, ...L.car.own].filter((s) => L.car.every[s.id] === null).map(({ id, name }) => ({ id, name }));
  // When each thing was last done, and the day it is due again: its date, or the day its kilometres
  // run out at your pace, whichever comes first.
  function serviceBook(L, today) {
    const o = odometer(L, today), rank = { due: 0, soon: 1, ok: 2, unknown: 3 };
    return [...SERVICE, ...L.car.own].map((s) => ({ ...s, every: L.car.every[s.id] === undefined ? s.every : L.car.every[s.id] })).filter((s) => s.every).map((s) => {
      const done = [...L.entries.filter((e) => e.cat === 'car' && e.car === s.id && e.amount > 0), ...(L.car.last[s.id] ? [L.car.last[s.id]] : [])].filter((x) => x.date <= today);
      const last = done.reduce((a, b) => (!a || b.date >= a.date ? b : a), null);
      if (!last) return { ...s, last: null, by: null, kmLeft: null, cost: null, state: 'unknown' };
      const days = [], km = s.every.km && last.km ? last.km + s.every.km : null;
      if (s.every.months) days.push(addMonths(last.date, s.every.months));
      if (km && o && o.perDay) days.push(addDays(o.date, Math.round((km - o.km) / o.perDay)));
      const by = days.sort()[0] || null, kmLeft = km && o ? km - o.now : null;
      const state = (by && by <= today) || (kmLeft !== null && kmLeft <= 0) ? 'due' : by && daysBetween(today, by) <= SOON ? 'soon' : 'ok';
      return { ...s, last: { date: last.date, km: last.km || null }, by, kmLeft, cost: last.amount || null, state };
    }).sort((a, b) => rank[a.state] - rank[b.state] || ((a.by || '') < (b.by || '') ? -1 : (a.by || '') > (b.by || '') ? 1 : 0));
  }

  const serviceLater = (L, id, today) => { L.car.later[id] = addDays(today, 14); };
  const serviceDue = (L, today) => serviceBook(L, today).find((s) => s.state === 'due' && !(L.car.later[s.id] > today));

  // Litres per 100 km since the oldest fill-up of an unbroken row. The first tank only marks where the
  // count starts: what was burnt is what went in after it.
  function fuel(L) {
    const all = L.entries.filter((e) => e.cat === 'car' && e.car === 'gas' && e.amount > 0).sort((a, b) => (a.date === b.date ? (a.km || 0) - (b.km || 0) : a.date < b.date ? -1 : 1));
    const row = all.slice(all.findLastIndex((e) => !e.km || !e.litres) + 1), km = row.length > 1 ? row.at(-1).km - row[0].km : 0;
    if (km <= 0) return null;
    const after = row.slice(1), tank = (e) => e.whole || e.amount, to = (n, digits) => Math.round(n * 10 ** digits) / 10 ** digits;
    return { per100: to(after.reduce((n, e) => n + e.litres, 0) / km * 100, 1), perKm: to(sum(after, tank) / km, 4), price: to(tank(row.at(-1)) / row.at(-1).litres, 3), fills: row.length, km };
  }

  // ---------- counted already ----------
  // Loans, bills and jars count by themselves, and paying a card is not new spending. When one of those
  // payments is typed by hand, this says who has it already: a loan, a card, a debt, a bill or a jar.
  // 'new' is one that has no place yet. A name has to fit, and for a bill or a jar the amount too.
  const PAID = wholeWords('payments?|pay|paid|paying|bill|back|instal?lment'), FILLER = ['payment', 'payments', 'pay', 'paid', 'paying', 'bill', 'back', 'off', 'the', 'my', 'to', 'for', 'and', 'of'];
  const A_LOAN = wholeWords('(?:car|auto|vehicle|truck) (?:payments?|financ(?:e|ing))|loan'), A_CARD = wholeWords('(?:credit )?card (?:payment|bill)|(?:pay|paid|paying) (?:off )?(?:the |my )?(?:credit )?card|line of credit'), A_LEASE = wholeWords('lease');
  const SENT = wholeWords('e-?transfer(?:red)?|interac|sent');
  const bare = (s) => plain(s).split(/[^a-z0-9]+/).filter((w) => w && !FILLER.includes(w)), holds = (all, some) => some.length > 0 && some.every((w) => all.includes(w));
  // The page of the line's own month decides: without one, nothing counted by itself then. And what was paid
  // on a card or a debt 'before' its balance was written down is in that balance already.
  function counted(L, note, paid, date, car) {
    const cover = car === 'insurance' || carKind(note) === 'insurance', known = L.bills.some(covers), maybe = cover && !known && L.bills.find(mayCover);
    if (maybe && L.months[date.slice(0, 7)]) return { by: 'maybe', id: maybe.id, name: maybe.name };
    return claims(L, note, paid, date, cover) || (car && car !== 'gas' ? claims(L, carOf(L, car).name, paid, date, cover) : null) // a bill called gas heats the home
      || (cover && !known && !maybe && !L.yearly.some((y) => covers(y) || mayCover(y)) ? { by: 'new', kind: 'insurance' } : null);
  }
  function claims(L, note, paid, date, cover) {
    const n = plain(note), words = bare(note), loan = A_LOAN.test(n), key = date.slice(0, 7), page = L.months[key], last = !Object.keys(L.months).some((k) => k > key);
    if (!words.length) return null;
    const friend = openFriends(L).find((x) => x.way === 'out' && x.date <= date && x.left === paid && (SENT.test(n) || holds(words, bare(x.who)))), back = friend ? { by: 'friend', id: friend.id, name: friend.who } : null;
    if (!page) return back;
    const found = (by, x) => (by === 'loan' && !x.limit && !last && !page.bills.some((b) => b.id === 'd:' + x.id) ? null : { by: (by === 'card' || by === 'debt') && date < (x.seen || x.on) ? 'before' : by, id: x.id, name: x.name, ...(by === 'bill' && Math.abs(paid - x.amount) >= 0.5 ? { was: x.amount } : {}) });
    const open = L.debts.filter((d) => d.limit || owed(d, date) > 0), kind = (d) => (d.pay && owed(d, date) > 0 ? 'loan' : d.limit ? 'card' : 'debt');
    const named = open.find((d) => holds(words, bare(d.name)) && (PAID.test(n) || holds(bare(d.name), words)));
    if (named) return found(kind(named), named);
    if (back) return back;
    const fits = (x, most = 1.35) => { const own = bare(x.name), a = holds(words, own), b = holds(own, words); return !!paid && (a || b) && paid <= x.amount * (a && b ? most : 1.35) && ((a && b) || paid >= x.amount * 0.65); }; // a bill by its own name can have gone up a lot
    const bill = (last ? billsOf(L, key) : page.bills.filter((b) => b.kind !== 'loan' && b.kind !== 'yearly')).find((b) => A_LOAN.test(plain(b.name)) === loan && (!cover || covers(b)) && fits(b, 3));
    if (bill) return found('bill', bill);
    const ours = CAR_NAME.test(n), other = words.some((w) => w !== 'loan' && !/^financ/.test(w));
    if (loan && (ours || !other)) {
      const far = (d) => Math.abs(d.pay.amount + d.plus - (paid || 0)), loans = open.filter((d) => d.pay && (!ours || isCar(d))).sort((a, b) => far(a) - far(b));
      if (loans.length) return found('loan', loans[0]);
    }
    const card = A_CARD.test(n), cards = open.filter((d) => d.limit), jar = L.yearly.find((y) => (!cover || covers(y) || mayCover(y)) && fits(y));
    if (card && cards.length) return found(kind(cards[0]), cards[0]);
    if (jar) return found('jar', jar);
    return loan || card || A_LEASE.test(n) ? { by: 'new', kind: loan ? 'loan' : card ? 'card' : 'bill' } : null;
  }

  // Gas and repairs written before the car had its own place.
  const beforeCar = (e) => (e.cat === 'transport' || e.cat === 'unexpected') && !!carKind(e.note);
  const oldCarLines = (L) => L.entries.filter(beforeCar);
  const moveToCar = (L) => { for (const e of oldCarLines(L)) Object.assign(e, { cat: 'car', car: carKind(e.note) }); };

  // ---------- in the bank ----------
  // The everyday account. Now and then the bank says what is in it, and from there it goes along with what
  // the ledger knows: pay on payday, bills and loans on their days, and every line. What is dated before the day
  // of the balance was in it already. On the day itself `has` is what was written by then.
  // `cards` is what was on the cards that are paid in full. That money is spoken for, because what you buy
  // with a card counts when you write it, not when the card is paid.
  const billDay = (b, p) => `${p.key}-${pad(Math.min(b.day || 1, p.days))}`; // one without a day counts on the 1st, to be on the safe side
  const goesOut = (b) => b.kind !== 'loan' && b.kind !== 'yearly', byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const closedIn = (L, from, to) => { for (let p = periodOf(from); p.start <= to; p = shiftPeriod(p.key, 1)) if (!L.months[p.key]?.bills) return true; return false; };

  // The pays of a month: as its page has them, or by the plan when it has no page yet. `on` is the day they are there,
  // which for a payday on the 1st can be in the month before.
  function paysOf(L, p) {
    const m = L.months[p.key], { pay } = L.settings;
    const all = m && m.cheques ? [...Object.entries(m.stamps).map(([date, x]) => ({ date, came: x.came, stamped: true })), ...m.cheques.filter((c) => !c.stamped)]
      : L.lean ? [] : paydaysIn(pay, p).map((date) => { const s = planOn(L.settings, date); return { date, came: s.pay.amount, move: toMove(s, s.pay.amount, false) }; });
    return all.map((c) => ({ ...c, on: payLands(pay, c.date) }));
  }
  const CLOSED_AT_MOST = 6; // days in a row, with room to spare
  // Whether something that goes by itself was in the balance `x`, or has happened by the day `x` when nothing was typed.
  // `date` is when it is due, `on` when it is there. A balance can say otherwise: `wait` names what was due but hadn't
  // gone yet, `has` a pay that was there before its day. The first version named only what it was, and meant that day.
  function inIt(x, key, date, on) {
    const id = `${key}@${date}`, wait = x.wait || [];
    return (x.has || []).includes(id) || (on <= x.date && !wait.includes(id) && !(wait.includes(key) && (on === x.date || date === x.date)));
  }

  // Everything that went in or out after the balance `a` and up to `b`: the next one, or just a day.
  function bankMoves(L, a, b) {
    const out = [], lines = new Set(L.entries.map((e) => e.id)), shared = new Map(L.friends.map((x) => [x.ref, x]));
    const between = (date, after, by) => (date > a.date || (date === a.date && after)) && (date < b.date || (date === b.date && by));
    const typed = (x) => between(x.date, !a.has.includes(x.id), !b.has || b.has.includes(x.id)), itself = (key, date, on = date) => inIt(b, key, date, on) && !inIt(a, key, date, on);
    const byCard = (y) => !!y.card && a.cards[y.card] === undefined; // it left the card, and the bank only when that is paid
    const add = (date, kind, name, n, bill) => { if (n) out.push({ date, kind, name, amount: r2(n), ...(bill ? { bill } : {}) }); };
    for (const e of L.entries) {
      const x = shared.get(e.id);
      if (typed(e) && e.src !== 'savings' && !e.noCash && !byCard(e) && !(x && x.way === 'out') && !(e.debt && a.cards[e.debt] !== undefined)) add(e.date, 'line', e.note || catOf(e.cat).name, -(e.whole || e.amount));
    }
    for (const x of L.friends) {
      if (x.way === 'back' && !lines.has(x.ref) && !byCard(x) && typed({ id: x.ref, date: x.date })) add(x.date, 'line', x.note || 'For friends', -x.amount); // all of it was for them
      for (const y of x.log || []) if (typed(y)) add(y.date, 'friend', x.who || 'A friend', x.way === 'back' ? y.amount : -y.amount);
    }
    for (const x of L.extraIn) if (typed(x)) add(x.date, 'in', x.note || 'Money in', x.amount);
    for (const x of L.savings) if (['payday', 'extra', 'moved'].includes(x.kind) && !lines.has(x.ref) && typed(x)) add(x.date, 'saved', 'To savings', -x.amount); else if (x.kind === 'back' && typed(x)) add(x.date, 'back', 'From savings', x.amount);
    for (let p = periodOf(addDays(a.date, -CLOSED_AT_MOST)), end = addDays(b.date, CLOSED_AT_MOST); p.start <= end; p = shiftPeriod(p.key, 1)) {
      const m = L.months[p.key];
      for (const c of paysOf(L, p)) if (itself('pay', c.date, c.on)) add(c.on, 'pay', 'Pay', c.came); // stamped or not: a stamp only puts the amount right
      if (!m) continue;
      for (const x of m.bills.filter(goesOut)) if (itself(x.id, billDay(x, p))) add(billDay(x, p), 'bill', x.name, -x.amount, x.id);
      for (const d of L.debts) if (a.cards[d.id] === undefined && m.bills.some((x) => x.id === 'd:' + d.id)) for (const date of paidBefore(d, p)) if (itself(d.id, date)) add(date, 'loan', d.name, -d.pay.amount);
    }
    for (const x of loanLines(L, addDays(a.date, -CLOSED_AT_MOST), b.date)) if (!x.extra && a.cards[x.debt] === undefined && itself(x.debt, x.date)) add(x.date, 'loan', x.name, -x.paid);
    for (const x of loanLines(L, a.date, b.date)) if (x.extra && x.cover && a.cards[x.debt] === undefined && typed({ id: x.extra, date: x.date })) add(x.date, 'line', `Payment on ${x.name}`, -x.cover);
    return out.sort((x, y) => byDate(x, y) || (y.kind === 'pay') - (x.kind === 'pay')); // on payday the pay comes first
  }

  // The bills of a month and what became of each: 'out' of the bank balance, 'in' the balance that was typed, still
  // 'coming', or just 'gone' while no balance is known. Only from the day the page began.
  function billLines(L, key, today) {
    const m = L.months[key], p = shiftPeriod(key, 0);
    if (!m || !m.bills) return [];
    const b = bankNow(L, today), moved = b && b.now !== null ? b.moves : [], known = b && b.now !== null;
    return m.bills.filter(goesOut).filter((x) => x.amount > 0).map((x) => {
      const date = billDay(x, p), out = moved.find((e) => e.bill === x.id && e.date === date);
      return { id: x.id, name: x.name, amount: x.amount, date, day: !!x.day, left: out ? out.left : null, state: out ? 'out' : date > today ? 'coming' : known && date <= b.on ? 'in' : 'gone' };
    }).filter((x) => x.date >= L.started).sort(byDate);
  }

  // What the lines missed between two balances: less than nothing when money went out that nobody wrote
  // down. A card that is new in the second one says nothing about the time before it.
  function bankOff(L, a, b) {
    if (!a || closedIn(L, a.date, b.date)) return null;
    const both = Object.keys(a.cards), onCards = (x) => sum(both, (id) => x.cards[id] || 0);
    return r2(b.amount - onCards(b) - (a.amount - onCards(a) + sum(bankMoves(L, a, b), amount))) || 0; // never "-0"
  }
  // `now` is null after a month in which nothing was written: too much happened that it doesn't know. `moves` is
  // everything since, with what was `left` after each.
  // `paid` went to a card for things written earlier, so it can be what is missing. `over` can be, too: the savings
  // were typed with this balance, and changed the other way (less than nothing when it came out of them).
  function bankNow(L, today) {
    const [a, b] = [L.bank.at(-2), L.bank.at(-1)];
    if (!b) return null;
    let left = b.amount;
    const lost = closedIn(L, b.date, today), moves = lost ? [] : bankMoves(L, b, { date: today }).map((x) => ({ ...x, left: (left = r2(left + x.amount)) }));
    const paid = a ? sum(loanLines(L, a.date, b.date).filter((x) => x.extra && a.cards[x.debt] === undefined && !L.savings.some((s) => s.ref === x.extra)), (x) => r2(x.paid - (x.cover || 0))) : 0;
    const off = bankOff(L, a, b), up = b.up || 0, over = off * up < 0 ? Math.sign(up) * Math.min(Math.abs(off), Math.abs(up)) : 0;
    return { said: b.amount, on: b.date, cards: sum(Object.values(b.cards), (n) => n), moves, now: lost ? null : left, off, paid, over, ok: !!b.ok };
  }
  // The balance the bank shows today, and the savings when they were typed with it. Returns what the lines missed since
  // the one before, if there is one. When the savings gained exactly that, it went over, and nothing is missing.
  function readBank(L, n, today, wait = [], early = [], saved) {
    const up = saved === undefined ? 0 : readSavings(L, saved);
    while (L.bank.length && L.bank.at(-1).date >= today) L.bank.pop(); // typed again on the same day: the last one counts
    const known = L.bank.length ? L.bank.at(-1).has.filter((id) => id.includes('@') && id.split('@')[1] >= today) : []; // an early pay that was in the balance before is in this one too
    const has = [...L.entries, ...L.savings, ...L.extraIn, ...L.friends.flatMap((x) => [{ id: x.ref, date: x.date }, ...(x.log || [])]), ...L.debts.flatMap((d) => [...d.extra, ...d.log.filter((x) => x.cover).map((x) => ({ id: x.extra, date: x.date }))])].filter((x) => x.date === today).map((x) => x.id);
    L.bank.push({ date: today, amount: n, cards: Object.fromEntries(L.debts.filter((d) => d.limit && d.full).map((d) => [d.id, owed(d, today)])), has: [...has, ...early, ...known], wait, up });
    const b = bankNow(L, today);
    if (b.over && r2(b.off + up) === 0) wentOver(L, today);
    return bankNow(L, today).off;
  }
  // What the savings gained or lost was not a mistake in them: it went over from the one account to the other.
  function wentOver(L, today) {
    const x = L.bank.at(-1), n = bankNow(L, today).over;
    L.settings.opening = r2(L.settings.opening - n);
    x.up = r2(x.up - n);
    inBalance(L, moveOver(L, n, x.date));
  }
  // What goes by itself today, and what was due while the banks were closed, because that can still be on its way.
  // A pay of the next three days is there too (`early`): some banks hand it out before its day. `in` is what the bank
  // most likely shows. What the balance before had in it isn't asked about again.
  function bankToday(L, today) {
    const before = L.bank.filter((x) => x.date < today).at(-1), same = L.bank.find((x) => x.date === today), out = [];
    const ask = (key, name, n, date, on = date) => {
      const early = on > today, id = `${key}@${date}`;
      let goes = date; // the last day it can take: after a closed payday some employers pay later, not earlier
      while (!bankOpen(goes)) goes = addDays(goes, 1);
      if ((early ? on > addDays(today, 3) : goes < today) || (before && inIt(before, key, date, on))) return;
      out.push({ key: id, name, amount: r2(n), on, early, in: same ? inIt(same, key, date, on) : !early && !(goes > today && before && before.wait.includes(id)) });
    };
    for (let p = periodOf(addDays(today, -CLOSED_AT_MOST)), end = addDays(today, CLOSED_AT_MOST); p.start <= end; p = shiftPeriod(p.key, 1)) {
      for (const c of paysOf(L, p)) ask('pay', 'Pay', c.came, c.date, c.on);
      for (const x of (L.months[p.key]?.bills || []).filter(goesOut)) if (billDay(x, p) <= today) ask(x.id, x.name, -x.amount, billDay(x, p));
    }
    for (const x of loanLines(L, addDays(today, -CLOSED_AT_MOST), today)) if (!x.extra) ask(x.debt, x.name, -x.paid, x.date);
    return out.sort((x, y) => (x.on < y.on ? -1 : x.on > y.on ? 1 : 0));
  }
  // Something that is written now, but was in the last balance already.
  const inBalance = (L, id) => { L.bank.at(-1).has.push(id); };
  // What is missing becomes a line after all, for the day of the balance. That stays what the bank said.
  function writeGap(L, today, line) {
    const id = uid();
    L.entries.push({ id, date: L.bank.at(-1).date, amount: -bankNow(L, today).off, cat: 'forgotten', note: 'The bank had less', ...line });
    inBalance(L, id);
  }

  // The month ahead: pay, bills, loans and yearly costs on their days, and the everyday money spread evenly.
  // `low` is the least there is in it and `out` the first day there is less than nothing. On a payday the plan for
  // savings goes, or less when the account needs it before the next pay: `hold` is what stays in for that. `lasts` is
  // how much a day would do until the pay after it runs short. Without an income there is no plan to look ahead with.
  function bankAhead(L, today) {
    const b = bankNow(L, today);
    if (!b || b.now === null || L.lean) return null;
    const said = L.bank.at(-1), here = periodOf(today), next = shiftPeriod(here.key, 1), to = addMonths(today, 1), X = structuredClone({ ...L, entries: [] });
    const events = [], add = (date, kind, name, n) => { if (n) events.push({ date, kind, name, amount: r2(n) }); }, coming = (date) => date > today && date <= to;
    ensureMonth(X, next.start);
    for (const [id, n] of Object.entries(said.cards)) add(today, 'card', (L.debts.find((d) => d.id === id) || { name: 'A card' }).name, -n);
    for (const p of [shiftPeriod(here.key, -1), here, next, shiftPeriod(next.key, 1)]) for (const c of p.start < here.start && !X.months[p.key] ? [] : paysOf(X, p)) {
      if (coming(c.on) && !inIt(said, 'pay', c.date, c.on)) add(c.on, 'pay', 'Pay', c.came);
      if (!c.stamped && c.on <= to && c.move > 0) events.push({ date: c.on > today ? c.on : today, kind: 'saved', name: 'To savings', amount: 0, plan: c.move, ref: c.date }); // the pay is there, this part is still to go
    }
    for (const p of [here, next]) for (const x of X.months[p.key].bills.filter(goesOut)) if (coming(billDay(x, p))) add(billDay(x, p), 'bill', x.name, -x.amount);
    for (const x of loanLines(L, addDays(today, 1), to)) if (!x.extra && said.cards[x.debt] === undefined) add(x.date, 'loan', x.name, -x.paid);
    for (const y of L.yearly) if (y.due <= next.key) add(y.due <= here.key ? today : next.start, 'yearly', y.name, -y.amount);
    events.sort(byDate);
    const v = monthView(L, here.key, today), even = (left, days) => Math.max(0, Math.floor(cents(left) / days)) / 100;
    const nextDay = even(monthView(X, next.key, next.start).pot, next.days), usual = even(v.limit - v.bills, here.days);
    const day = v.left > 0 ? Math.min(even(v.left, v.daysLeft), usual) : nextDay; // what is left over isn't spent on the last day, and past the line it goes on like a usual day
    const daily = (d) => (d <= here.end ? day : nextDay), pays = [...new Set(events.filter((e) => e.kind === 'pay').map((e) => e.date))];
    // From one pay to the next: what isn't needed in between can go to savings.
    let room = b.now, lasts = null;
    [today, ...pays].forEach((start, i) => {
      const until = pays[i] || null, last = until ? addDays(until, -1) : to, mine = events.filter((e) => e.date >= start && e.date <= last);
      const before = r2(room + sum(mine, amount));
      let days = 0;
      room = before;
      for (let d = start; d <= last; d = addDays(d, 1), days++) room = r2(room - daily(d));
      if (room < 0 && !lasts) lasts = { from: start, until, day: even(before, days) };
      for (const e of mine.filter((x) => x.kind === 'saved')) {
        const n = Math.min(e.plan, Math.max(0, Math.floor(room)));
        if (n) [e.amount, room] = [-n, r2(room - n)];
      }
    });
    let end = b.now, spend = 0, low = null, out = null;
    for (let d = today; d <= to; d = addDays(d, 1)) {
      const n = daily(d);
      spend = r2(spend + n);
      end = r2(end + sum(events.filter((e) => e.date === d), amount) - n);
      if (!low || end < low.amount) low = { date: d, amount: end };
      if (end < 0 && !out) out = d;
    }
    // The same as a statement, with what is left after every line. The everyday money until the day before a pay is one
    // line, so the lowest point can be read there. What leaves for savings arrives there: `saved` is what they are then.
    const steps = [];
    let left = b.now, kept = savings(L), from = today;
    const live = (until) => {
      let n = 0, days = 0;
      for (; from <= until; from = addDays(from, 1), days++) n = r2(n + daily(from));
      if (n) steps.push({ date: until, kind: 'spend', name: 'Food, gas, shopping', amount: -n, left: (left = r2(left - n)), days });
    };
    for (const e of events) {
      if (e.kind === 'pay') live(addDays(e.date, -1));
      left = r2(left + e.amount);
      steps.push(e.kind === 'saved' ? { ...e, left, saved: (kept = r2(kept - e.amount)) } : { ...e, left });
    }
    live(to);
    const hold = r2(sum(events.filter((e) => e.kind === 'saved' && e.date <= low.date), (e) => e.plan + e.amount));
    return { now: b.now, to, events, steps, savings: kept, day, nextDay, spend, end, low, out, hold, lasts, missing: L.bills.filter((x) => x.amount > 0 && !x.day).length };
  }

  // ---------- what you own minus what you owe ----------
  // A car loses 8 to 15% a year after its first one (Canadian Black Book, read December 2026). The careful end of that
  // keeps the progress honest, and a value that is typed again counts from that day.
  const CAR_LOSS = 0.15;
  const thingNow = (x, day) => (x.car ? r2(x.value * (1 - CAR_LOSS) ** (Math.max(0, daysBetween(x.on, day)) / 365)) : x.value);
  const addThing = (L, { name, value, car }, today) => { L.things.push({ id: uid(), name, value, car: !!car, on: today }); };
  function changeThing(L, id, { name, value, car }, today) {
    const x = L.things.find((y) => y.id === id);
    if (value !== undefined) Object.assign(x, { value, on: today });
    if (name !== undefined) x.name = name;
    if (car !== undefined) x.car = car;
  }
  const dropThing = (L, id) => { L.things = L.things.filter((x) => x.id !== id); };

  // Every part on its own, less than nothing when it is owed. On a card that is paid in full counts what was on it with
  // the last balance: what was bought since then is off the account already.
  function worthParts(L, today) {
    const bank = bankNow(L, today), said = bank && bank.now !== null ? L.bank.at(-1).cards : {}, friends = openFriends(L), of = (way) => sum(friends.filter((x) => x.way === way), (x) => x.left);
    const out = { savings: savings(L), opening: L.settings.opening || 0, invest: L.invest.value, back: of('back'), out: -of('out') };
    if (bank && bank.now !== null) out.bank = bank.now;
    for (const x of L.things) out['t:' + x.id] = thingNow(x, today);
    for (const d of L.debts) out['d:' + d.id] = -(d.full && said[d.id] !== undefined ? said[d.id] : owed(d, today)) || 0;
    return out;
  }
  // The page of a day: every day for five weeks, then the last one of each month, and always the very first. `fresh` is
  // what a part was worth when it was written down, on the day that happened.
  function noteDay(L, today) {
    ensureMonth(L, today);
    const list = L.worth.filter((x) => x.on < today), near = addDays(today, -35), parts = worthParts(L, today), last = list.at(-1), same = L.worth.find((x) => x.on === today), fresh = {};
    if (last) for (const id of Object.keys(parts)) if (last.parts[id] === undefined) fresh[id] = same && same.fresh && same.fresh[id] !== undefined ? same.fresh[id] : parts[id];
    L.worth = [...list.filter((x, i) => i === 0 || x.on >= near || !list[i + 1] || list[i + 1].on.slice(0, 7) !== x.on.slice(0, 7)), { on: today, parts, ...(Object.keys(fresh).length ? { fresh } : {}) }];
  }
  // What changed from one page to the next. A part that is new says nothing about the time before it was written down, so
  // it is no gain and no loss. The same goes for savings and investments that were typed late.
  function worthChange(L, a, b) {
    const out = {}, invested = sum(L.savings.filter((x) => x.kind === 'invest' && x.date > a.on && x.date <= b.on), amount);
    for (const [id, n] of Object.entries(b.parts)) {
      const was = a.parts[id] === undefined ? (b.fresh || {})[id] : a.parts[id];
      if (id === 'opening' || was === undefined) continue;
      out[id] = r2(id === 'savings' && !a.parts.opening ? n - was - b.parts.opening : id === 'invest' && !was ? Math.min(n, invested) : n - was);
    }
    return out;
  }
  // `since` compares with the same day a month ago, because then rent and pay are in it as often, or else with the first
  // day. It counts what is still in the ledger, page by page. `points` go back from today, so what was written down late
  // lifts the whole line and makes no jump in it.
  function worthView(L, today) {
    const parts = worthParts(L, today), all = [...L.worth.filter((x) => x.on < today), { on: today, parts, fresh: (L.worth.find((x) => x.on === today) || {}).fresh }], end = all.length - 1, total = sum(Object.entries(parts).filter(([id]) => id !== 'opening'), ([, n]) => n);
    const names = { bank: 'Everyday account', savings: 'Savings account', invest: 'Investments', back: 'Friends owe you', out: 'You owe friends' }, find = (id) => ((id.startsWith('t:') ? L.things : L.debts).find((x) => x.id === id.slice(2)) || {}).name;
    const name = (id) => names[id] || find(id), order = ['bank', 'savings', 'invest', ...L.things.map((x) => 't:' + x.id), 'back', ...L.debts.map((d) => 'd:' + d.id), 'out'], list = order.filter((id) => parts[id]).map((id) => ({ id, name: name(id), n: parts[id] }));
    const steps = all.slice(1).map((x, i) => worthChange(L, all[i], x)), gain = (from, to = end) => order.map((id) => ({ id, name: name(id), n: sum(steps.slice(from, to), (x) => x[id] || 0) })).filter((x) => x.n), whole = (x) => sum(x, (y) => y.n);
    const month = addMonths(today, -1), at = Math.max(0, all.findLastIndex((x) => x.on <= month)), marks = all.map((_, i) => i).filter((i) => i === 0 || i === end || (all[i + 1].on.slice(0, 7) !== all[i].on.slice(0, 7) && all[i].on.slice(0, 7) < today.slice(0, 7)));
    const points = [{ date: today, value: total }];
    for (let k = marks.length - 2; k >= 0; k--) points.unshift({ date: all[marks[k]].on, value: r2(points[0].value - whole(gain(marks[k], marks[k + 1]))) });
    return {
      total, bank: parts.bank !== undefined, points,
      own: list.filter((x) => x.n > 0), owe: list.filter((x) => x.n < 0).map((x) => ({ ...x, n: -x.n, name: x.id === 'bank' || x.id === 'savings' ? `${x.name}, overdrawn` : x.name })),
      since: end ? { date: all[at].on, change: whole(gain(at)), parts: gain(at) } : null, start: at ? { date: all[0].on, change: whole(gain(0)) } : null,
    };
  }
  // Where it goes with the plan as it is: loans paid on their days and the savings moved on every payday, with the everyday
  // account where it is now. `over` is the month it is no longer below zero.
  function worthAhead(L, today, total = worthView(L, today).total) {
    if (L.lean) return null;
    const { aside, freed } = goals(L, today), of = together(L, today).of, debts = openDebts(L, today).filter((d) => of[d.id]).map((d) => ({ now: owed(d, today), lines: of[d.id].lines })), cars = L.things.filter((x) => x.car);
    const at = (m) => { const date = addMonths(today, m), left = (d) => { const x = d.lines.findLast((l) => l.date <= date); return x ? x.left : d.now; }; return { date, value: Math.round(total + aside * m + (freed ? freed.n * Math.max(0, m - freed.from) : 0) + sum(debts, (d) => d.now - left(d)) - sum(cars, (x) => thingNow(x, today) - thingNow(x, date))) }; };
    let over = null;
    if (total < 0) for (let m = 1; m <= 240 && !over; m++) if (at(m).value >= 0) over = at(m).date.slice(0, 7);
    return { year: at(12), over };
  }

  // ---------- a finished month next to your usual ones ----------
  // Usual is the average of the full months before it, three at most. A short first page, a month that was hardly
  // written and one without an income say nothing about that.
  const LEAST_DAYS = 8;
  const spending = (L, key) => { const p = shiftPeriod(key, 0); return L.entries.filter(within(p.start, p.end)).filter((e) => !e.src && e.cat !== 'debt'); };
  function tells(L, key) {
    const m = L.months[key], p = shiftPeriod(key, 0);
    if (!m || m.lean || m.from > p.start || !Object.keys(L.months).some((k) => k > key)) return false;
    return new Set([...L.entries.map((e) => e.date), ...L.quiet].filter((d) => d >= p.start && d <= p.end)).size >= LEAST_DAYS;
  }
  function lookBack(L, key) {
    const usual = Object.keys(L.months).filter((k) => k < key && tells(L, k)).sort().slice(-3);
    if (usual.length < 2 || !tells(L, key)) return null;
    const mine = spending(L, key), kinds = (list) => new Map(byCategory(list).map((c) => [c.id, c.total])), now = kinds(mine), before = usual.map((k) => kinds(spending(L, k)));
    const list = [...new Set([now, ...before].flatMap((m) => [...m.keys()]))].map((id) => { const n = now.get(id) || 0, u = r2(sum(before, (m) => m.get(id) || 0) / before.length); return { id, name: catOf(id).name, now: n, usual: u, diff: r2(n - u) }; });
    const tellsMuch = list.filter((x) => Math.abs(x.diff) >= Math.max(10, x.usual * 0.1)).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    const big = (x) => { const [a, b] = mine.filter((e) => e.cat === x.id).sort((c, d) => d.amount - c.amount); return a.amount >= x.diff / 2 && (!b || a.amount >= 2 * b.amount) ? { note: a.note || x.name, amount: a.amount } : null; };
    const own = (k) => L.months[k].bills.filter(goesOut), [old, page] = [usual.at(-1), key].map(own), of = (bills, id) => (bills.find((b) => b.id === id) || { amount: 0 }).amount;
    return {
      key, usual, total: { now: sum(list, (x) => x.now), usual: sum(list, (x) => x.usual), diff: sum(list, (x) => x.diff) },
      up: tellsMuch.filter((x) => x.diff > 0).map((x) => ({ ...x, big: big(x) })), down: tellsMuch.filter((x) => x.diff < 0),
      bills: [...page, ...old.filter((b) => !page.some((x) => x.id === b.id))].map((b) => ({ name: b.name, was: of(old, b.id), now: of(page, b.id) })).filter((b) => b.was !== b.now).sort((a, b) => b.now - b.was - (a.now - a.was)),
    };
  }
  // The first day there is one to look at, as far as that can be known now. Null when there is one already.
  function lookFrom(L, today) {
    const have = Object.keys(L.months).filter((k) => tells(L, k)).length, now = periodOf(today);
    return have >= 3 ? null : shiftPeriod(now.key, 3 - have + (L.months[now.key].from > now.start ? 1 : 0)).start;
  }

  // How much of the pay `c` can go to savings: the plan, or less when the account needs it before the next pay.
  function spare(L, c, today) {
    const x = bankAhead(L, today), e = x && x.events.find((y) => y.ref === c.date);
    return e ? -e.amount || 0 : c.move;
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
  // `freed` comes on top once a loan is paid off.
  function homeSavings({ have, monthly, months, growth, fhsa, marginal, fhsaUsed, freed }) {
    const g = Math.pow(1 + growth / 100, 1 / 12);
    let total = have, refunds = 0, year = 0, life = fhsaUsed, saved = have;
    for (let m = 1; m <= months; m++) {
      const now = monthly + (freed && m > freed.from ? freed.n : 0);
      total = total * g + now; saved += now;
      const into = fhsa ? Math.max(0, Math.min(now, HOME.fhsaYear - year, HOME.fhsaLife - life)) : 0;
      year += into; life += into;
      if (m % 12 === 0 || m === months) { const back = year * marginal / 100; refunds += back; total += back; year = 0; }
    }
    return { saved: r2(saved), refunds: r2(refunds), total: r2(total) };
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
    for (let i = 1; i <= 12; i++) paydaysIn(s.pay, shiftPeriod(key, i)).forEach((d, at) => { const x = planOn(s, d); total += toMove(x, x.pay.amount, at >= n); });
    return total;
  }

  // ---------- the goals, read together from one ledger ----------
  const MARGINAL = 30; // about what the FHSA gives back per $100 on a middle income
  // They are about later, so a raise that is on its way counts as if it was there.
  function withRaise(L, today) {
    if (!L.settings.pay.next) return L;
    const X = structuredClone(L);
    startRaise(X, today);
    return X;
  }
  // A loan ends. After the last payment the same money can go to the savings, which is what Hachibu offers then: `n` a
  // month, from `from` months on. Null when there is no end, or when you don't want that counted.
  function freedBy(L, today, open, { end }, days) {
    const loans = open.filter((d) => d.pay);
    return L.goal.keep && loans.length && end ? { n: r2(aMonth(loans.map((d) => [d.pay.amount + d.plus, d.pay.every])) - days), end, from: Math.ceil(daysBetween(today, end) / 30.4375) } : null;
  }
  function basis(L, today, days = 0) {
    const cashNow = savings(L), open = openDebts(L, today), way = together(L, today);
    return { cashNow, have: r2(cashNow + L.invest.value), living: livingOf(L), aside: r2(yearAside(L, today) / 12), open, route: way.of, freed: freedBy(L, today, open, way, days) };
  }
  // What the savings and a lender would allow for a home in `months` months.
  function homeIn(L, today, { have, living, aside, open, route, freed }, months) {
    const H = L.home, q = { have, months, growth: H.growth, fhsa: H.fhsa, marginal: MARGINAL, fhsaUsed: H.fhsaUsed, freed };
    const saved = homeSavings({ ...q, monthly: aside }), cushion = r2(living * 3), forHome = Math.max(0, saved.total - cushion);
    const buyDay = shiftPeriod(today.slice(0, 7), months).start, gone = open.filter((d) => route[d.id] && route[d.id].end && route[d.id].end < buyDay);
    const debts = sum(open.filter((d) => !gone.includes(d)), (d) => (!d.limit && loanMonthly(d)) || Math.max(owed(d, today) * 0.03, 10)); // lenders count a loan's payment, and 3% of a card's balance
    const q2 = { gross: H.gross, savings: forHome, rate: H.rate, years: H.years, partner: H.partner };
    return { q, saved, cushion, forHome, buyDay, gone, debts, q2, reach: homeReach({ ...q2, debts }) };
  }
  // The first month a home of this price is within reach. Null when that never comes on this salary.
  function homeWhen(L, today, price, days) {
    const b = basis(L, today, days), ok = (m) => homeIn(L, today, b, m).reach.price >= price;
    let lo = 1, hi = 480;
    if (!ok(hi)) return null;
    while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (ok(mid)) hi = mid; else lo = mid + 1; }
    return shiftPeriod(today.slice(0, 7), lo).key;
  }
  // `days` is what a change took out of the money for the days: that part of the `rent` or of a `loan` goes back to them when it
  // ends, so it brings nothing for later.
  function goals(ledger, today, days = { rent: 0, loan: 0 }) {
    const L = withRaise(ledger, today), H = L.home, G = L.goal, b = basis(L, today, days.loan), { cashNow, have, living, aside, freed } = b, age = ageOn(G, today);
    const rent = r2(sum(L.bills.filter((x) => /rent/i.test(x.name)), amount) - days.rent);

    const homeAge = Math.max(H.age, Math.ceil(age)), homeYear = Number(G.on.slice(0, 4)) + homeAge - G.age, months = Math.max(1, Math.round((homeAge - age) * 12));
    const { q, saved, cushion, forHome, buyDay, gone, debts, q2, reach } = homeIn(L, today, b, months), drag = debts ? homeReach({ ...q2, debts: 0 }).price - reach.price : 0;
    const score = L.credit.scores.at(-1), credit = score ? { score: score.score, short: Math.max(0, INSURED - score.score) } : null;
    const price = H.price || reach.price, closing = Math.round(price * HOME.closing);
    const down = Math.min(price, Math.max(minDown(price), forHome - closing));
    const cost = homeCosts({ price, down, rate: H.rate, years: H.years });
    const own = cost.payment + cost.taxMonthly + cost.heat + price * HOME.repairs / 12;
    const share = H.gross ? H.gross / (H.gross + H.partner) : 1, mine = Math.round(own * share);
    const extra = mine - Math.round(rent), after = Math.round(aside + (freed && freed.end < buyDay ? freed.n : 0)) - extra;

    const buying = H.on && price > 0, start = Math.max(homeAge, age), payment = Math.round(cost.payment * share);
    const events = [...G.events, ...(freed ? [{ name: 'Loans are paid', age: age + freed.from / 12, once: 0, monthly: -freed.n, years: null }] : []), ...(buying ? [
      { name: 'FHSA refunds', age, once: 0, monthly: -saved.refunds / months, years: months / 12 },
      { name: 'Mortgage', age: start, once: down + closing, monthly: payment, years: H.years },
      { name: 'Upkeep instead of rent', age: start, once: 0, monthly: mine - payment - rent, years: null },
    ] : [])];
    const plan = {
      age, have, living, income: r2(living + aside), real: G.real, draw: G.free >= 60 ? 4 : 3.5, later: G.later, raise: G.raise,
      pension: G.pension, wait: buying ? { until: start, real: H.growth } : null, events,
    };
    return { age, have, cashNow, living, aside, freed, gross: H.gross, rent, homeAge, homeYear, months, q, saved, cushion, forHome, reach, debts, drag, gone, price, closing, down, cost, own, share, mine, extra, after, plan, free: freedom(plan), credit };
  }

  // ---------- try a change first ----------
  // A usual month with everything that is known now, and where it leads: what is left for the days, the last day of the
  // loans, the month a home is within reach, and the age work becomes optional.
  const carCover = (L) => { const b = L.bills.find(covers), y = L.yearly.find(covers); return b ? b.amount : y ? r2(y.amount / y.every) : 0; };
  const billsMonth = (L, today) => r2(sum(L.bills, (b) => (b.next || b).amount) + sum(L.yearly, (y) => y.amount / y.every) + aMonth(openDebts(L, today).filter((d) => d.pay).map((d) => [d.pay.amount + d.plus, d.pay.every])));
  // The home is the same one before and after: bought at the age you planned, or later when it takes longer.
  function outlook(ledger, today, price, days = { rent: 0, loan: 0 }) {
    const L = withRaise(ledger, today), s = L.settings, n = usualCheques(s.pay), aside = n * toMove(s, s.pay.amount, false), bills = billsMonth(L, today), { end, interest } = together(L, today), g = goals(L, today, days);
    const month = { pay: s.pay.amount, aside, bills, left: r2(n * s.pay.amount - aside - bills), end, interest: interest || 0 };
    if (!L.home.on || !L.home.gross) return { ...month, home: null, free: g.free.age };
    const of = price || L.home.price || g.reach.price, by = homeWhen(L, today, of, days.loan), at = by ? Math.max(g.homeAge, ageOn(L.goal, by + '-01')) : g.homeAge;
    return { ...month, home: { reach: g.reach.price, price: of, by }, free: goals({ ...L, home: { ...L.home, price: of, age: at } }, today, days).free.age };
  }
  // What `n` a month less for savings makes of the percent, as near as whole percents come.
  const lessAside = (s, n) => Math.min(70, Math.max(5, Math.round(s.savePct - n / s.livingBase * 100)));
  const rentBill = (L) => L.bills.find((b) => priceKind(b) === 'rent');
  function useRent(L, { amount: n, from, out }, today) {
    const b = rentBill(L), s = L.settings, less = out === 'savings' ? s.savePct - lessAside(s, n - (b ? b.amount : 0)) : 0;
    changeBill(L, b && b.id, { ...(b ? {} : { name: 'Rent', kind: 'bill', used: true }), amount: n, from, less }, today);
  }
  const loanPayment = (loan, rate, months) => { const i = rate / 1200; return i ? loan * i / (1 - Math.pow(1 + i, -months)) : loan / months; };
  const CHANGES = {
    raise: (X, change, today) => { useRaise(X, change, today); return {}; },
    rent: (X, change, today) => { useRent(X, { ...change, from: periodOf(today).key }, today); return { pct: X.settings.savePct }; },
    // `tag` is the price before tax. A dealer takes what a trade-in is worth off before the tax, and what is still owed on
    // it goes on top of the new loan. Money down comes out of the savings.
    car: (X, { tag, trade, worth, down, rate, years, insurance: cover, out }, today) => {
      const before = billsMonth(X, today), old = trade ? X.debts.filter((d) => isCar(d) && owed(d, today) > 0) : [], left = sum(old, (d) => payoffToday(d, today)), rest = r2(tag - (trade ? worth : 0));
      const price = rest > 0 ? withTax(rest, X.settings.province) : rest, need = r2(price + left - down), loan = Math.max(0, need), back = Math.max(0, r2(-need));
      X.debts = X.debts.filter((d) => !old.includes(d));
      X.settings.opening = r2(X.settings.opening - down + back);
      let pay = 0, end = null, interest = 0;
      if (loan) { // the lender counts by the month and the ledger by the day, so a few cents can be left at the end
        pay = Math.ceil(loanPayment(loan, rate, years * 12) * 100) / 100;
        const id = addDebt(X, { name: 'Another car', balance: loan, rate, pay: { every: 'month', amount: pay, date: null, days: [Number(today.slice(8))] }, car: true }, today), d = X.debts.find((y) => y.id === id);
        for (let i = 0; i < 40 && forecast(d, today).payments > years * 12; i++) d.pay.amount = r2(d.pay.amount + 0.05);
        ({ end, interest } = forecast(d, today)); pay = d.pay.amount;
      }
      const b = X.bills.find(covers), y = X.yearly.find(covers);
      if (b) b.amount = cover; else if (y) y.amount = r2(cover * y.every); else if (cover) X.bills.push({ id: uid(), name: 'Car insurance', amount: cover, kind: 'bill', used: true });
      const more = r2(billsMonth(X, today) - before), rise = r2(pay - sum(old, (d) => aMonth([[d.pay ? d.pay.amount + d.plus : 0, d.pay ? d.pay.every : 'month']])));
      if (out === 'savings') X.settings.savePct = lessAside(X.settings, more);
      return { price, owed: left, under: trade ? Math.max(0, r2(left - worth)) : 0, loan, back, pay, end, interest, more, rise, pct: X.settings.savePct };
    },
  };
  // `before` and `after`, and what is worth knowing about the change itself. The ledger stays as it is.
  function tryOut(ledger, change, today) {
    const L = structuredClone(ledger), X = structuredClone(ledger);
    if (change.type === 'raise') dropRaise(L, today); // one that waits already is not how it is now
    const said = CHANGES[change.type](X, change, today), before = outlook(L, today);
    ensureMonth(X, today);
    const price = before.home && before.home.price, after = outlook(X, today, price), gone = r2(before.left - after.left); // what the days give up
    return { ...said, before, after: change.type === 'raise' || !gone ? after : outlook(X, today, price, change.type === 'rent' ? { rent: gone, loan: 0 } : { rent: 0, loan: said.loan ? Math.min(gone, said.rise) : 0 }) };
  }

  // ---------- what Apple Pay wrote down ----------
  // An automation on the iPhone adds a line to a text file for every tap: the day, the amount and the shop. Each part is
  // known by what it looks like, so their order doesn't matter, and nothing is guessed: what isn't clear is left open.
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MONTH = `(${MONTHS.join('|')})[a-z]*\\.?`;
  const CLOCK = '(?:(?:,? at|,|t)? *(\\d{1,2}:\\d{2})(?::\\d{2}(?:\\.\\d+)?)?(?: ?([ap]\\.?m\\.?))?(?: ?(?:[ecmpan][sd]t|gmt|utc|z|[+-]\\d{2}:?\\d{2})(?![a-z]))?)?';
  const dayLike = ([re, ...at]) => [new RegExp(`(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,? )?${re}${CLOCK}`, 'i'), at];
  const DAYS = [[`${MONTH} (\\d{1,2}),? (\\d{4})`, 3, 1, 2], [`(\\d{1,2}) ${MONTH},? (\\d{4})`, 3, 2, 1], ['(\\d{4})-(\\d{2})-(\\d{2})', 1, 2, 3]].map(dayLike);
  const SLASHED = '(\\d{1,2})/(\\d{1,2})/(\\d{4}|\\d{2})(?![\\d/])';
  const OUR_MONEY = ['', '$', 'CA$', 'C$', 'CAD', 'CAD$', '$CAD'];
  const OTHER_MONEY = /^(?:(?:US|MX|AU?|NZ|HK|SG?|R|NT)\$|\$(?:US|MX)|[€£₹¥₩₱฿₫₺₽]|USD|EUR|GBP|INR|JPY|CNY|MXN|AUD|NZD|CHF|HKD|SGD|KRW|AED|SEK|NOK|DKK|ISK|PLN|CZK|HUF|TRY|THB|PHP|VND|BRL|ZAR|DOP|CUP|JMD)$/;
  // The first day in a text and where it stands. `date` is null for one that doesn't exist, like February 31.
  function findDay(s, kinds = DAYS) {
    const [m, [y, mm, d]] = kinds.map(([re, at]) => [re.exec(s), at]).filter(([x]) => x).sort((a, b) => a[0].index - b[0].index)[0] || [null, []];
    if (!m) return null;
    const month = MONTHS.indexOf(m[mm].slice(0, 3).toLowerCase()) + 1 || Number(m[mm]), key = `${m[y].padStart(4, '20')}-${pad(month)}`, real = month >= 1 && month <= 12 && Number(m[d]) >= 1 && Number(m[d]) <= shiftPeriod(key, 0).days;
    return { date: real ? `${key}-${pad(Number(m[d]))}` : null, time: m[4] ? `${m[4]}${m[5] ? ' ' + m[5] : ''}` : null, clock: m[4] ? `${pad(m[5] ? (parseInt(m[4], 10) % 12) + (/p/i.test(m[5]) ? 12 : 0) : parseInt(m[4], 10))}:${m[4].slice(-2)}` : null, from: m.index, to: m.index + m[0].length };
  }
  // 1/5/27 is in January in one country and in May in another. The file itself can say which: read the right way, its days
  // exist, are over, and follow each other. When both ways do that, a day like this stays unclear.
  function dayKinds(lines, today) {
    const ways = [[3, 1, 2], [3, 2, 1]].map((at) => dayLike([SLASHED, ...at])), days = ways.map((way) => lines.map((s) => findDay(s, [way])).filter(Boolean).map((x) => x.date));
    const [a, b] = days.map((list) => list.length > 0 && list.every((d, i) => d && d <= today && (!i || d >= addDays(list[i - 1], -1)))), n = a && (!b || String(days[0]) === String(days[1])) ? 0 : b && !a ? 1 : -1;
    return n < 0 ? DAYS : [...DAYS, ways[n]];
  }
  // `amount` in our dollars, or null with what the line `said`: other money, less than nothing, a number that isn't clear.
  // `sure` tells it from a shop that is called 360.
  function readMoney(part) {
    const m = /^([-−+]?)([^\d.,−+-]*)(\d[\d.,]*)([^\d.,−-]*)$/.exec(part.replace(/\s/g, '')), sign = m && (m[2] + m[4]).toUpperCase(), ours = OUR_MONEY.includes(sign);
    if (!m || !(ours || OTHER_MONEY.test(sign))) return null;
    const clear = ours && !m[1] && /^(\d+|\d{1,3}(,\d{3})+)([.,]\d{1,2})?$/.test(m[3]), amount = clear ? parseAmount(m[3]) : null;
    return { amount, said: clear ? null : part, sure: sign !== '' || /[.,]\d{1,2}$/.test(m[3]) };
  }
  const spaces = (s) => s.replace(/[\u00a0\u202f]/g, ' '), SPLIT = /[|;\t¦｜]/, LABEL = /^(?:date|day|when|time|amount|total|price|cost|merchant|shop|store|name|card)\s*[:=]\s*/i;
  const clean = (x) => x.replace(/^[\s"]+|[\s"]+$/g, '').replace(LABEL, '');
  // An amount and a shop with only a space between them, or nothing at all.
  const CODE = '(?:CAD|USD|EUR|GBP|INR)', CENTS = '(?:CA)?\\$\\d[\\d,]*\\.\\d{2}', SUM = `[-−+]?(?:(?:(?:CA|C|US|MX|AU|A|NZ|HK)?\\$|[€£₹¥]|${CODE}) ?\\d[\\d,]*(?:\\.\\d{1,2})?(?: ?${CODE})?|\\d[\\d,]*\\.\\d{2}(?: ?(?:\\$|${CODE}))?)`;
  const TOGETHER = [`^(?<sum>${SUM}) (?<shop>.+)$`, `^(?<shop>.+?) (?<sum>${SUM})$`, `^(?<sum>${CENTS})(?<shop>\\D.*)$`, `^(?<shop>.*\\D)(?<sum>${CENTS})$`].map((re) => new RegExp(re));
  function pull(x) {
    const m = !readMoney(x) && TOGETHER.map((re) => re.exec(x)).find(Boolean);
    return m ? [m.groups.sum, clean(m.groups.shop)] : [x];
  }
  // The parts of a line next to its day. Not everybody finds the | on the keyboard: a sign, or a letter that looks like it,
  // which stands alone beside the day is what this line has between its parts.
  function partsBeside(s, on) {
    let rest = ` ${s.slice(0, on.from)} | ${s.slice(on.to)} `.replace(/ +/g, ' ');
    if (!SPLIT.test(s)) {
      const c = (/\| ([-–—/:•·*~>=!lI]) /.exec(rest) || / ([-–—/:•·*~>=!lI]) \|/.exec(rest) || [])[1], cut = c ? rest.split(new RegExp(` [${c}](?= )`)) : [];
      if (cut.length > (/[!lI]/.test(c) ? 2 : 1)) rest = cut.join(' |'); // one letter alone can be from a name, like I Love Sushi
      rest = rest.replace(/(\D),/g, '$1|').replace(/,(\D)/g, '|$1'); // a comma between two digits is part of a number
    }
    const all = rest.split(SPLIT).map(clean), parts = all.filter(Boolean);
    return parts.length === 1 && all.length < 4 ? pull(parts[0]) : parts; // from four on there is an empty part: something was left out
  }
  // One payment: the line with its day, and the lines below it when each part has its own. Wallet's notifications also tell
  // of money that came `back`, with a plus in front, and of payments that were declined: `off`, so nothing was paid.
  const DECLINED = /\b(?:declined|not approved|unsuccessful)\b/i;
  function readTap([first, ...more], today, kinds) {
    const s = spaces(first), on = findDay(s, kinds);
    if (!on || !on.date || on.date > today) return null;
    const beside = partsBeside(s, on), below = more.map((x) => clean(spaces(x))).filter(Boolean), parts = [...beside, ...(below.length === 1 && !beside.length ? pull(below[0]) : below)];
    const sums = parts.map(readMoney), sure = sums.findIndex((x) => x && x.sure), n = sure >= 0 ? sure : sums.findIndex(Boolean), names = parts.filter((_, i) => i !== n), told = names.filter((x) => !DECLINED.test(x)), off = told.length < names.length;
    const shop = (SPLIT.test(s) || below.length ? told[0] : told.join(', ')) || '';
    return { date: on.date, time: on.time, clock: on.clock, amount: n < 0 ? null : sums[n].amount, said: n < 0 ? null : sums[n].said, shop, ...(n < 0 && !shop && !off ? { empty: true } : {}), ...(n >= 0 && /^\+/.test(parts[n]) ? { back: true } : {}), ...(off ? { off } : {}) };
  }
  // Every payment in the file. `id` is made of its line and how many like it came before, so it stays the same. `empty` is
  // a line with only its day: the shortcut ran, and there was no payment to write down.
  function readTaps(text, today) {
    const seen = {}, all = String(text).split(/\r?\n/).map((x) => x.trim()).filter(Boolean), kinds = dayKinds(all, today), dayOf = (s) => findDay(s, kinds), list = [];
    let loose = false; // a line without a day that belongs nowhere: from there on, what is below a day isn't surely of that day
    for (const line of all) {
      let s = line;
      for (let on = dayOf(s); on && on.from === 0; on = dayOf(s)) { const next = dayOf(s.slice(on.to)); if (!next) break; list.push([s.slice(0, on.to + next.from)]); s = s.slice(on.to + next.from); } // no new line was made between them
      const last = list.at(-1), sum = readMoney(clean(spaces(s))), has = (x) => { const y = readTap(x, today, kinds); return !!y && (y.amount !== null || y.said !== null); };
      if (dayOf(s)) list.push([s]);
      else if (last && !loose && !SPLIT.test(s) && !(sum && sum.sure && has(last))) last.push(s);
      else { list.push([s]); loose = true; }
    }
    return list.filter((x) => /\d/.test(x.join(''))).map((lines) => {
      const alone = readTap(lines.slice(0, 1), today, kinds), x = lines.length > 1 ? readTap(lines, today, kinds) : alone, raw = lines.join('\n'), own = alone && !alone.empty ? lines[0] : raw;
      let n = 2166136261;
      for (let i = 0; i < own.length; i++) n = Math.imul(n ^ own.charCodeAt(i), 16777619) >>> 0;
      const key = n.toString(36), id = `${key}:${(seen[key] = (seen[key] || 0) + 1)}`;
      return x && !x.empty ? { id, raw, ...x } : { id, raw, bad: true, ...(x ? { empty: true, date: x.date } : {}) };
    });
  }
  // The same payment can be in the file twice, moments apart: a first try was declined, or a second shortcut listens to what
  // Wallet says. `again` leads from the later line to the one it repeats, two by two, so two coffees that both shortcuts saw
  // are still two. `near` leads to one that is as much alike but has its repeat already.
  const minute = (x) => daysBetween('2000-01-01', x.date) * 1440 + Number(x.clock.slice(0, 2)) * 60 + Number(x.clock.slice(3));
  const nameOf = (s) => bare(s.split(/[,·–]/)[0]), sameShop = (a, b) => !a || !b || plain(a) === plain(b) || nameOf(a).some((w) => nameOf(b).includes(w)); // the town can stand behind it
  const noSum = (x) => x.amount === null && x.said === null;
  const alike = (a, b) => !!a.clock && !!b.clock && ![a, b].some((x) => x.back || x.off) && Math.abs(minute(a) - minute(b)) <= 10 && (noSum(a) || noSum(b) || (a.amount === b.amount && a.said === b.said)) && sameShop(a.shop, b.shop);
  function doubles(all) {
    const again = new Map(), other = new Map(), near = new Map();
    all.forEach((x, i) => {
      const like = all.slice(Math.max(0, i - 8), i).filter((y) => alike(x, y)), y = like.findLast((z) => !again.has(z.id) && !other.has(z.id));
      if (y) { again.set(x.id, y); other.set(y.id, x); } else if (like.length) near.set(x.id, like.at(-1));
    });
    return { again, other, near };
  }
  // What came after the last line that was dealt with. Each payment gets the kind a line by hand would get. `twin` is the
  // line that was typed by hand for it, and `known` says that it counts by itself, like a bill.
  function newTaps(L, text, today) {
    const all = readTaps(text, today), written = new Set(L.entries.map((e) => e.tap).filter(Boolean)), fresh = all.slice(all.findLastIndex((x) => x.id === L.taps.last) + 1).filter((x) => !written.has(x.id));
    const { again, other, near } = doubles(all), byHand = L.entries.filter((e) => !e.tap && e.amount > 0), apart = (e, x) => Math.abs(daysBetween(e.date, x.date));
    return {
      last: all.length ? all.at(-1).id : L.taps.last, bad: fresh.filter((x) => x.bad && !x.empty).map((x) => x.raw), empty: fresh.filter((x) => x.empty).map((x) => x.raw),
      list: fresh.filter((x) => !x.bad).map((line) => {
        const o = other.get(line.id), x = o ? { ...line, ...(noSum(line) ? { amount: o.amount, said: o.said } : {}), shop: line.shop || o.shop } : line; // what this line left out
        const cat = guessCat(x.shop, L), before = cat === 'car' && L.entries.findLast((e) => e.cat === 'car' && plain(e.note) === plain(x.shop)), car = cat === 'car' ? (before && before.car) || carKind(x.shop) || 'other' : null;
        if (again.has(x.id)) return { ...x, cat, car, twin: null, known: null, again: again.get(x.id) };
        const twin = (x.amount && byHand.filter((e) => (e.whole || e.amount) === x.amount && apart(e, x) <= 1).sort((a, b) => apart(a, x) - apart(b, x))[0]) || null, by = x.amount && counted(L, x.shop, x.amount, x.date, car);
        if (twin) byHand.splice(byHand.indexOf(twin), 1);
        return { ...x, cat, car, twin, known: by && by.by !== 'new' && by.by !== 'maybe' ? by : null, near: near.get(x.id) || null };
      }),
    };
  }
  function takeTaps(L, { list, take, last, card = null }, today) {
    const taken = new Set(take.map((x) => x.id));
    for (const x of take) {
      const e = { id: uid(), date: x.date, amount: x.amount, note: x.shop, cat: x.cat, ...(x.cat === 'car' ? { car: x.car } : {}), tap: x.id }, b = L.bank.find((y) => y.date === x.date);
      L.entries.push(e);
      if (card) onCard(L, e.id, card, today);
      if (b && b.at && x.clock && x.clock <= b.at) b.has.push(e.id); // paid before the balance was typed that day, so it was in it
    }
    for (const x of list) if (x.twin && !taken.has(x.id)) L.entries.find((e) => e.id === x.twin.id).tap = x.id; // that line is this payment, so it isn't taken for the next one
    L.taps.last = last;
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
    const rise = billRises(L, today)[0];
    if (rise) return { id: 'rise', rise };
    const want = dueWants(L, today)[0];
    if (want) return { id: 'want', want };
    const debt = L.debts.find((d) => !d.done && !d.full && !owed(d, today));
    if (debt) return { id: 'freed', debt };
    const least = leastStep(L, today);
    if (least) return least;
    const card = statementStep(L, today);
    if (card) return card;
    const again = renewals(L, today)[0];
    if (again) return { id: 'renew', item: again };
    const blank = blankDays(L, today);
    if (blank >= 3) return { id: 'catchup', days: blank, from: addDays(today, -blank) };
    if (blank) return { id: 'yesterday', date: addDays(today, -1) };
    if (phone && copyDue(L, today)) return { id: 'copy' };
    const item = serviceDue(L, today);
    if (item) return { id: 'service', item };
    if (!m.kaizen) return { id: 'kaizen' };
    if (!isWritten(L, today)) return { id: 'write' };
    if (scoreDue(L, today)) return { id: 'score', last: L.credit.scores.at(-1) };
    if (L.craft.name && !L.craft.log[today]) return { id: 'craft' };
    const list = L.renewLater > today ? [] : renewAsk(L);
    if (list.length) return { id: 'renewAsk', list };
    return { id: 'done' };
  }

  return {
    r2, sum, money, parseAmount, parseBalance, PROVINCES, taxOf, withTax,
    iso, addDays, daysBetween, periodOf, shiftPeriod, bankOpen, usualCheques, paydaysIn, payLands, toMove,
    CATS, catOf, uid, newLedger, firstMonth, ensureMonth, monthView, echo, leaks, guessCat,
    stampPayday, duePaydays, nextPayday, addSaving, savings, niceStep, kaizenIdeas, chooseKaizen, kaizenStatus,
    wantAdvice, daysOfMoney, addWant, closeWant, notSpent, dueWants,
    changeBill, endBill, bringBack, jar, yearlyShare, addYearly, changeYearly, dropYearly, payYearly, moneyIn, moveAside, moveOver, readSavings, fromSavings, evenPart, share, openFriends, squareUp, letGo, reshare, removeEntry, startLean, endLean, runway, blankDays, catchUp,
    owed, payoffToday, openDebts, firstDebt, dearer, debtCost, DEAR, sendOn, forecast, together, extraView, betterThere, nextLoanPayment, loanLines, loanMonthly, balanceOn, schedule, byYear, paidSoFar, debtsView, debtPath, plusToEndBy, addDebt, dropDebt, changeDebt, sameMoney, moveExtra, payExtra, markExtra, boughtOpen, onCard, lastCard, finishDebt, passOn, investMoney,
    UNDER, INSURED, BANDS, scoreFits, scoreBand, noteScore, reportChecked, carried, leastOf, cardLines, cardDue, cardPace, skipLeast, billLines, cardBalance, skipStatement, creditView,
    readTaps, newTaps, takeTaps, CAR, carKind, isCar, hasCar, covers, carAsk, justOnce, forCar, sameCover, carBillName, lineToBill, yearlyCar, carKinds, carOf, carMonth, carTotals, carView, counted, bankNow, bankAhead, spare, bankToday, readBank, wentOver, inBalance, writeGap, oldCarLines, moveToCar, parseKm, parseLitres, litresFit, odometer, noteKm, kmClash, kmFits, addMonths, setEvery, serviceDone, addService, serviceBook, serviceOff, serviceLater, fuel, HOME, minDown, insurance, mortgagePayment, stressRate, homeCosts, homeReach, homeSavings, homeMonthly, newHomeRebate, freedom, livingFor, ageOn, goals, seasonNotes,
    CAR_LOSS, thingNow, addThing, changeThing, dropThing, noteDay, worthView, worthAhead, lookBack, lookFrom,
    priceKind, rentRule, comparable, onceMore, billIsNow, billRises, riseSeen, gapBills, billWasMore, renewals, renewAsk, setRenew, renewLater, renewed,
    TOPICS, emergency, tipCheck, fallSize, project, craftStats, raisePlan, planRaise, useRaise, dropRaise, setPlus, tryOut, useRent, rentBill, carCover, comingPaydays, changePlan, planOn, yearAside, isWritten, habits, copyDue, nextStep,
  };
});
