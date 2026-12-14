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
  const deposit = (cash * down) / 100;
  const financed = cash - deposit;
  const monthly = rate > 0 ? (financed * rate) / (1 - Math.pow(1 + rate, -months)) : financed / months;
  const total = deposit + monthly * months;

  const rows = [];
  let remaining = financed;
  for (let n = 1; n <= months; n += 1) {
    const due = new Date(from.getFullYear(), from.getMonth() + n, 1);
    const interest = remaining * rate;
    const principal = Math.min(remaining, monthly - interest);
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
