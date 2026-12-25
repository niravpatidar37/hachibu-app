// Made from proofs/rules.ts by proofs/make.cjs. Change it there, not here.
const Rules = (() => {
'use strict';

// The rules behind the numbers Hachibu shows you. Money is in whole cents, premiums in whole dollars.
// Each promise written above a function is proven for every amount, not only tested on a few: see
// README.md. The app runs this same code: make.cjs takes the types off and changes nothing else.

// How many whole times d goes into n. Found by doubling and halving, so nothing is rounded on the way.
//@ requires d > 0
//@ ensures d * \result <= n
//@ ensures n < d * \result + d
function whole(n, d) {
  //@ type n nat
  //@ type d nat
  //@ type \result nat
  //@ type low nat
  //@ type high nat
  let low = 0;
  let high = 1;
  while (high * d <= n) {
    //@ invariant high >= 1
    //@ decreases n + 1 - high
    high = high * 2;
  }
  while (low + 1 < high) {
    //@ invariant low < high
    //@ invariant low * d <= n
    //@ invariant n < high * d
    //@ decreases high - low
    const mid = Math.floor((low + high) / 2);
    if (mid * d <= n) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return low;
}

// The nearest whole number to n / d. Exactly half goes up, the way a till rounds.
//@ requires d > 0
//@ ensures 2 * d * \result <= 2 * n + d
//@ ensures 2 * n < 2 * d * \result + d
function nearest(n, d) {
  //@ type n nat
  //@ type d nat
  //@ type \result nat
  const count = whole(2 * n + d, 2 * d);
  return count;
}

// A price tag with sales tax added. The rate is in thousandths of a percent, so 13% is 13000.
// It is never less than the tag, and at most half a cent away from the exact amount.
//@ ensures \result >= tag
//@ ensures 200000 * \result <= 2 * (tag * (100000 + rate)) + 100000
//@ ensures 2 * (tag * (100000 + rate)) < 200000 * \result + 100000
function withTax(tag, rate) {
  //@ type tag nat
  //@ type rate nat
  //@ type \result nat
  const price = nearest(tag * (100000 + rate), 100000);
  return price;
}

// What to move first out of one paycheque, in whole dollars. `base` is the monthly pay you settled
// your life on, and `cheques` is how many of them make a usual month.
//@ requires cheques > 0
//@ requires pct <= 100
// It never asks for more than what came in.
//@ ensures \result <= came
// However big the cheque, what stays to live on is no more than your usual share, to the nearest dollar.
//@ ensures 100 * cheques * came + base * pct <= 100 * base + 5000 * cheques + 100 * cheques * \result
function moveFirst(came, base, cheques, pct, extra) {
  //@ type came nat
  //@ type base nat
  //@ type cheques nat
  //@ type pct nat
  //@ type extra nat
  //@ type \result nat
  const all = came * cheques;
  const usual = all < base ? all : base;
  const above = all < base ? 0 : all - base;
  const dollars = nearest(usual * pct + above * 100 + extra * 100, 10000 * cheques);
  return dollars * 100 < came ? dollars * 100 : came;
}

// What today can cost, in whole dollars. `left` is what the month still has, today's spending put back in.
//@ requires days > 0
// Spend it every day until the month ends, and you never cross the line.
//@ ensures \result * days <= left
// It is not a full dollar lower than it could be.
//@ ensures left < (\result + 100) * days
function dayShare(left, days) {
  //@ type left nat
  //@ type days nat
  //@ type \result nat
  const dollars = whole(left, 100 * days);
  return dollars * 100;
}

// The monthly share for a cost that comes once a year, in whole dollars.
//@ requires months > 0
// The jar holds enough when the bill comes.
//@ ensures have + \result * months >= cost
function jarShare(cost, have, months) {
  //@ type cost nat
  //@ type have nat
  //@ type months nat
  //@ type \result nat
  const missing = cost > have ? cost - have : 0;
  const dollars = whole(missing, 100 * months);
  return dollars * 100 * months < missing ? (dollars + 1) * 100 : dollars * 100;
}

// The insurance premium on a mortgage, in whole dollars. It is added to the loan.
//@ requires down <= price
// With 20% down there is none.
//@ ensures 5 * down >= price ==> \result === 0
// With less, it is between 2.8% and 4.2% of the loan, to the nearest dollar.
//@ ensures 5 * down < price ==> 28 * price <= 1000 * \result + 500 + 28 * down
//@ ensures 5 * down < price ==> 1000 * \result + 42 * down <= 42 * price + 500
function premium(price, down, years) {
  //@ type price nat
  //@ type down nat
  //@ type years nat
  //@ type \result nat
  if (5 * down >= price) return 0;
  const loan = down < price ? price - down : 0;
  const first = 100 * loan <= 85 * price ? 280 : 100 * loan <= 90 * price ? 310 : 400;
  const rate = years > 25 ? first + 20 : first;
  const dollars = nearest(loan * rate, 10000);
  return dollars;
}

// The interest a loan gathers over some days. The yearly rate is in thousandths of a percent.
//@ ensures 73000000 * \result <= 2 * (balance * rate * days) + 36500000
//@ ensures 2 * (balance * rate * days) < 73000000 * \result + 36500000
function interest(balance, rate, days) {
  //@ type balance nat
  //@ type rate nat
  //@ type days nat
  //@ type \result nat
  const cents = nearest(balance * rate * days, 36500000);
  return cents;
}

// What is still owed after a payment. The last payment is only as big as it has to be.
//@ ensures \result <= owed
//@ ensures \result + pay >= owed
//@ ensures \result === 0 || \result + pay === owed
function leftAfter(owed, pay) {
  //@ type owed nat
  //@ type pay nat
  //@ type \result nat
  return pay < owed ? owed - pay : 0;
}

// The interest you don't pay when you owe `now` instead of `balance` and send `more` with every
// payment. `gaps` are the days between the payments.
//@ requires now <= balance
// Paying extra never costs you anything.
//@ ensures \result >= 0
function interestSaved(balance, now, rate, pay, more, gaps) {
  //@ type balance nat
  //@ type now nat
  //@ type rate nat
  //@ type pay nat
  //@ type more nat
  //@ type gaps nat[]
  //@ type slow nat
  //@ type fast nat
  //@ type i nat
  let slow = balance;
  let fast = now;
  let slowCost = 0;
  let fastCost = 0;
  let i = 0;
  while (i < gaps.length) {
    //@ invariant i <= gaps.length
    //@ invariant fast <= slow
    //@ invariant fastCost <= slowCost
    //@ decreases gaps.length - i
    const a = interest(slow, rate, gaps[i]);
    const b = interest(fast, rate, gaps[i]);
    slowCost = slowCost + a;
    fastCost = fastCost + b;
    slow = leftAfter(slow + a, pay);
    fast = leftAfter(fast + b, pay + more);
    i = i + 1;
  }
  return slowCost - fastCost;
}

// How many payments that takes off the end.
//@ requires now <= balance
// Paying extra never makes the loan last longer.
//@ ensures \result >= 0
function paymentsSaved(balance, now, rate, pay, more, gaps) {
  //@ type balance nat
  //@ type now nat
  //@ type rate nat
  //@ type pay nat
  //@ type more nat
  //@ type gaps nat[]
  //@ type slow nat
  //@ type fast nat
  //@ type i nat
  let slow = balance;
  let fast = now;
  let slowCount = 0;
  let fastCount = 0;
  let i = 0;
  while (i < gaps.length) {
    //@ invariant i <= gaps.length
    //@ invariant fast <= slow
    //@ invariant fastCount <= slowCount
    //@ decreases gaps.length - i
    slowCount = slow > 0 ? slowCount + 1 : slowCount;
    fastCount = fast > 0 ? fastCount + 1 : fastCount;
    const a = interest(slow, rate, gaps[i]);
    const b = interest(fast, rate, gaps[i]);
    slow = leftAfter(slow + a, pay);
    fast = leftAfter(fast + b, pay + more);
    i = i + 1;
  }
  return slowCount - fastCount;
}

// What to pay on a card so that it ends up under a share of its limit, in whole dollars. Credit
// scores look at that share.
//@ ensures \result <= owed
// Pay this, and the card is under the line, or empty.
//@ ensures \result === owed || 100 * owed < pct * limit + 100 * \result
// A dollar less would not do it.
//@ ensures \result === 0 || pct * limit + 100 * \result <= 100 * owed + 10000
function payUnder(owed, limit, pct) {
  //@ type owed nat
  //@ type limit nat
  //@ type pct nat
  //@ type \result nat
  const line = pct * limit;
  const over = 100 * owed < line ? 0 : 100 * owed - line;
  const dollars = whole(over, 10000);
  const pay = 100 * owed < line ? 0 : (dollars + 1) * 100;
  return pay < owed ? pay : owed;
}

return { whole, nearest, withTax, moveFirst, dayShare, jarShare, premium, interest, leftAfter, interestSaved, paymentsSaved, payUnder };
})();
if (typeof module === 'object' && module.exports) module.exports = Rules;
