'use strict';
/**
 * 165: a discount the shop has to agree to.
 *
 * The car carries the price the shop asked. A sale under that price is a
 * discount, and past a limit the owner sets, the sale is no longer the
 * salesperson's to give: it waits for a manager, or it is refused outright,
 * depending on the second setting. Both settings live with the rest of the
 * owner's settings, so the number is his to change without a deploy.
 */


/** The setting's value, read straight from the table so this module needs nothing
 * from the routes that will use it. */
function setting(db, key, fallback) {
  const row = db.prepare('SELECT Value FROM Setting WHERE Key = ?').get(key);
  return row ? row.Value : fallback;
}

/** The discount over which a sale needs the owner's approval, or null when there is no limit. */
function limitOf(db) {
  const raw = String(setting(db, 'discount.approvalLimit', '') || '').replace(/[^\d.]/g, '');
  if (!raw) return null;
  const limit = Number(raw);
  return Number.isFinite(limit) && limit > 0 ? limit : null;
}

/** What happens to a sale over the limit: 'approval' waits for a manager, 'refuse' blocks it. */
function modeOf(db) {
  return String(setting(db, 'discount.overLimit', 'approval') || 'approval').toLowerCase() === 'refuse'
    ? 'refuse'
    : 'approval';
}

/**
 * The discount on a proposed sale, and whether it is past the limit.
 * A trade-in is part of the deal but not part of the price, so it does not
 * change the discount: the customer paid the amount, whatever came back in metal.
 */
function checkDiscount(db, askingPrice, amount) {
  const asking = Number(askingPrice || 0);
  const paid = Number(amount || 0);
  const gap = asking - paid;
  const limit = limitOf(db);
  return {
    gap,
    limit,
    over: limit !== null && gap > limit + 0.5,
    mode: modeOf(db),
  };
}

module.exports = { limitOf, modeOf, checkDiscount };
