'use strict';
/**
 * 448: a forecast of next month, or an honest refusal.
 *
 * A forecast made from three or four months is arithmetic dressed up as
 * knowledge, and in a demo that a buyer might see it is worse than no number at
 * all. So the rule lives here, away from the page: below a year of recorded
 * sales there is no forecast, and the answer says how much history there is so
 * the page can print that instead of a figure.
 *
 * Above a year it is deliberately simple and explainable - the average of the
 * last twelve months - because a manager can check an average by hand. It is
 * not a prediction of anything else, and the page says what it is.
 */

/** Months of recorded sales a forecast needs before it will give a figure. */
const NEED = 12;

/**
 * @param months [{ key: 'YYYY-MM', revenue: Number }] oldest first, one per month
 *               that has a sale.
 * @returns { ok: false, have, need } or { ok: true, value, months }
 */
function forecastNextMonth(months) {
  const held = (months || []).filter((month) => month && month.key);
  if (!held.length) return { ok: false, have: 0, need: NEED };
  const span = monthsBetween(held[0].key, held[held.length - 1].key) + 1;
  if (span < NEED) {
    return { ok: false, have: span, need: NEED, first: held[0].key, last: held[held.length - 1].key };
  }
  const window = held.slice(-NEED);
  const total = window.reduce((sum, month) => sum + (Number(month.revenue) || 0), 0);
  return {
    ok: true,
    value: Math.round(total / window.length),
    months: window,
    first: window[0].key,
    last: window[window.length - 1].key,
  };
}

/** How many whole months separate two 'YYYY-MM' keys. */
function monthsBetween(from, to) {
  const [fy, fm] = String(from).split('-').map(Number);
  const [ty, tm] = String(to).split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

module.exports = { forecastNextMonth, monthsBetween, NEED };
