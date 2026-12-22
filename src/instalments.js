'use strict';
/**
 * 141: the instalment plan, written out.
 *
 * The calculator on the car page gives one monthly figure and a total. That is
 * an answer, not a plan: a customer signing up for five years wants to see what
 * each month costs, what of it is the price of borrowing, and what is left to
 * pay after each one. This is the same arithmetic the page's calculator runs -
 * one annuity at the same annual rate - written month by month so the two can
 * never disagree.
 */
const ANNUAL_RATE = 0.215;

const pad = (n) => String(n).padStart(2, '0');

/**
 * @param {object} options
 * @param {number} options.price        the cash price
 * @param {number} [options.downPercent] deposit as a share of the price, 0-60
 * @param {number} [options.years]       term in years, 1-7
 * @param {Date}   [options.from]        the day the plan is drawn up
 */
function plan({ price, downPercent = 20, years = 5, from = new Date() } = {}) {
  const cash = Math.max(0, Number(price) || 0);
  const down = Math.min(60, Math.max(0, Math.round(Number(downPercent) || 0)));
  const term = Math.min(7, Math.max(1, Math.round(Number(years) || 5)));
  const rate = ANNUAL_RATE / 12;
  const months = term * 12;
  /* Whole pounds from the first figure to the last. The page prints rounded
     money, so a plan computed in fractions printed a total no reader could
     arrive at: sixty instalments of 27,335 plus a deposit of 250,000 came to
     1,890,100 while the total line said 1,890,123. Every figure below is the
     one the page prints, so the column adds up to the total under it. */
  const deposit = Math.round((cash * down) / 100);
  const financed = cash - deposit;
  const monthly = Math.round(rate > 0 ? (financed * rate) / (1 - Math.pow(1 + rate, -months)) : financed / months);
  const total = deposit + monthly * months;

  const rows = [];
  let remaining = financed;
  for (let n = 1; n <= months; n += 1) {
    const due = new Date(from.getFullYear(), from.getMonth() + n, 1);
    let interest = Math.round(remaining * rate);
    let principal = monthly - interest;
    if (n === months || principal > remaining) {
      /* The last instalment clears what is left, and its interest is the rest
         of the payment. The balance after it is zero to the pound, and the
         interest column still adds up to the total minus the cash price. */
      principal = remaining;
      interest = monthly - principal;
    }
    remaining = Math.max(0, remaining - principal);
    rows.push({
      n,
      due: `${due.getFullYear()}-${pad(due.getMonth() + 1)}-01`,
      amount: monthly,
      interest,
      principal,
      remaining,
    });
  }

  return {
    price: cash,
    downPercent: down,
    years: term,
    months,
    rate: ANNUAL_RATE,
    deposit,
    financed,
    monthly,
    total,
    extra: total - cash,
    rows,
  };
}

module.exports = { plan, ANNUAL_RATE };
