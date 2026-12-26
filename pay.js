// What is left of a yearly salary: income tax, CPP and EI, worked out the way payroll does it. For Ontario only.
// Source: CRA, T4127 Payroll Deductions Formulas, 124th edition, in force from January 1, 2027. The amounts are new
// every January. `tests/pay.test.js` holds what the CRA's own calculator says.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Pay = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const YEAR = 2027, PAYS = { week: 52, '2weeks': 26, twice: 24, month: 12 };
  // From this much a year: the rate, and what that rate takes too much from the steps below it.
  const FED = [[0, 0.14, 0], [60044, 0.205, 3903], [120088, 0.26, 10508], [186157, 0.29, 16092], [265203, 0.33, 26701]];
  const ONT = [[0, 0.0505, 0], [55023, 0.0915, 2256], [110049, 0.1116, 4468], [150000, 0.1216, 5968], [220000, 0.1316, 8168]];
  const HEALTH = [[20000, 0.06, 0, 300], [36000, 0.06, 300, 450], [48000, 0.25, 450, 600], [72000, 0.25, 600, 750], [200000, 0.25, 750, 900]]; // the Ontario Health Premium
  const CPP = { free: 3500, top: 76700, rate: 0.0575, base: 0.0475, more: 0.01, most: 4209, mostBase: 3477, rate2: 0.04, most2: 428 }, EI = { rate: 0.0164, most: 1161.12 };

  const c2 = (n) => Math.round((n + 1e-9) * 100) / 100;
  const at = (steps, a) => { const [, rate, less] = steps.findLast(([from]) => a >= from); return rate * a - less; };
  // The basic amount shrinks for high incomes.
  const basic = (a) => (a <= 186157 ? 16879 : a >= 265203 ? 15214 : c2(16879 - (a - 186157) * (1665 / 79046)));

  // The tax on one pay, from the year's taxable income `a` and the CPP and EI of a whole year.
  function taxOn(a, cpp, ei, n) {
    const paidIn = cpp + ei, fed = Math.max(0, at(FED, a) - 0.14 * (basic(a) + paidIn + Math.min(a, 1540)));
    const ont = Math.max(0, at(ONT, a) - 0.0505 * (13261 + paidIn)), full = ont + 0.2 * Math.max(0, ont - 5940) + 0.36 * Math.max(0, ont - 7603);
    const step = HEALTH.findLast(([from]) => a > from), health = step ? Math.min(step[3], step[2] + step[1] * (a - step[0])) : 0;
    return { fed: c2(fed / n), prov: c2((full - Math.min(full, Math.max(0, 2 * 306 - full)) + health) / n) };
  }

  // Every pay of a year with this salary. CPP and EI stop when the year's most is paid in, and start over in January.
  function payYear(salary, every) {
    const n = PAYS[every], gross = c2(salary / n), free = Math.floor(CPP.free / n * 100) / 100, out = [];
    const usual = c2(Math.max(0, gross - free) * CPP.rate), base = Math.min(CPP.mostBase, n * usual * CPP.base / CPP.rate), eiYear = Math.min(EI.most, n * c2(gross * EI.rate));
    let earned = 0, cppIn = 0, cpp2In = 0, eiIn = 0;
    for (let i = 0; i < n; i++) {
      const cpp = c2(Math.min(usual, CPP.most - cppIn)), cpp2 = c2(Math.min(CPP.most2 - cpp2In, CPP.rate2 * Math.max(0, earned + gross - Math.max(earned, CPP.top)))), ei = c2(Math.min(gross * EI.rate, EI.most - eiIn));
      const { fed, prov } = taxOn(n * (gross - c2(cpp * CPP.more / CPP.rate) - cpp2), base, eiYear, n);
      earned += gross; cppIn += cpp; cpp2In += cpp2; eiIn += ei;
      out.push({ gross, fed, prov, tax: c2(fed + prov), cpp, cpp2, ei, net: c2(gross - fed - prov - cpp - cpp2 - ei) });
    }
    return out;
  }
  // One usual pay. `later` says from which month it is more, and how much at most, because CPP and EI are paid up.
  function takeHome(salary, every) {
    if (!(salary > 0)) return null;
    const all = payYear(salary, every), n = all.length, up = all.findIndex((x) => x.net > all[0].net + 1);
    return { ...all[0], later: up < 0 ? null : { month: Math.floor((up + 0.5) / n * 12) + 1, most: Math.max(...all.map((x) => x.net)) } };
  }
  return { YEAR, takeHome, payYear };
});
