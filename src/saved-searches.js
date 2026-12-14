'use strict';
/**
 * Saved searches and price-drop alerts.
 *
 * A signed-in customer can save the search they are looking at (brand, model,
 * body type, top price). The search is stored in SavedSearch. When a member of
 * staff lowers the price of a car on the car form, onPriceDrop() runs: every
 * active search the car matches gets a SavedSearchHit row with the old and the
 * new price, and the customer sees it in their account.
 *
 * The alert is deliberately quiet and inside the account. The schema has no
 * e-mail or push channel, so nothing is sent out: the promise to the customer
 * is "you will see it when you open your account", which is exactly what the
 * code can keep.
 */
const crypto = require('node:crypto');
const { nowString } = require('./cars');

function clean(value) {
  const text = String(value === undefined || value === null ? '' : value).trim();
  return text ? text : null;
}

function cleanPrice(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

/** 'Toyota · SUV · up to EGP 900,000' - what the customer sees in their list. */
function describe({ brand, model, bodyType, maxPrice }) {
  const parts = [];
  if (brand) parts.push(brand);
  if (model) parts.push(model);
  if (bodyType) parts.push(bodyType);
  if (maxPrice) parts.push(`up to EGP ${Number(maxPrice).toLocaleString('en-US')}`);
  return parts.length ? parts.join(' · ') : 'Every car';
}

function normalise(filters = {}) {
  return {
    brand: clean(filters.brand),
    model: clean(filters.model),
    bodyType: clean(filters.bodyType),
    maxPrice: cleanPrice(filters.maxPrice),
  };
}

/** Save the current search for this customer. Returns the new SearchID. */
function createSearch(db, customerId, filters) {
  const values = normalise(filters);
  const label = clean(filters.label) || describe(values);
  const info = db
    .prepare(
      `INSERT INTO SavedSearch (CustomerID, Label, Brand, Model, BodyType, MaxPrice, CreatedAt, Status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
    )
    .run(customerId, label, values.brand, values.model, values.bodyType, values.maxPrice, nowString());
  return { searchId: Number(info.lastInsertRowid), label };
}

/** Does this car answer the saved search? */
function matches(search, car) {
  if (!car) return false;
  if (search.Brand && String(car.Brand || '').toLowerCase() !== String(search.Brand).toLowerCase()) return false;
  if (search.Model && !String(car.Model || '').toLowerCase().includes(String(search.Model).toLowerCase())) return false;
  if (search.BodyType && String(car.BodyType || '').toLowerCase() !== String(search.BodyType).toLowerCase()) return false;
  return true;
}

/**
 * Called after a car's price changed. Writes one hit per active search the car
 * matches and the new price still satisfies, and returns how many were written.
 */
function onPriceDrop(db, car, oldPrice, newPrice) {
  if (!car || !(Number(newPrice) < Number(oldPrice))) return 0;
  const bodyType = car.BodyType
    ? car.BodyType
    : (db.prepare('SELECT BodyType FROM CarSpec WHERE CarID = ?').get(car.CarID) || {}).BodyType;
  const candidate = { ...car, BodyType: bodyType };
  const searches = db.prepare("SELECT * FROM SavedSearch WHERE Status = 'Active'").all();
  let written = 0;
  for (const search of searches) {
    if (!matches(search, candidate)) continue;
    if (search.MaxPrice && Number(newPrice) > Number(search.MaxPrice)) continue;
    db.prepare(
      'INSERT INTO SavedSearchHit (SearchID, CarID, OldPrice, NewPrice, CreatedAt) VALUES (?, ?, ?, ?, ?)',
    ).run(search.SearchID, car.CarID, Number(oldPrice), Number(newPrice), nowString());
    written += 1;
  }
  return written;
}

/** Every saved search of one customer, newest first, with its price-drop hits. */
function listForCustomer(db, customerId) {
  const searches = db
    .prepare('SELECT * FROM SavedSearch WHERE CustomerID = ? ORDER BY SearchID DESC')
    .all(customerId);
  if (!searches.length) return [];
  const hits = db
    .prepare(
      `SELECT h.*, c.Brand, c.Model, c.Year, c.Status AS CarStatus
       FROM SavedSearchHit h
       JOIN Car c ON c.CarID = h.CarID
       WHERE h.SearchID IN (${searches.map(() => '?').join(',')})
       ORDER BY h.HitID DESC`,
    )
    .all(...searches.map((search) => search.SearchID));
  const bySearch = new Map();
  for (const hit of hits) {
    if (!bySearch.has(hit.SearchID)) bySearch.set(hit.SearchID, []);
    bySearch.get(hit.SearchID).push(hit);
  }
  return searches.map((search) => ({ ...search, hits: bySearch.get(search.SearchID) || [] }));
}

/** How many unseen price drops this customer has, for the account badge. */
function unseenCount(db, customerId) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS c FROM SavedSearchHit h
       JOIN SavedSearch s ON s.SearchID = h.SearchID
       WHERE s.CustomerID = ? AND h.SeenAt IS NULL`,
    )
    .get(customerId);
  return row ? row.c : 0;
}

/** Mark every price drop of this customer as read. */
function markSeen(db, customerId) {
  db.prepare(
    `UPDATE SavedSearchHit SET SeenAt = ?
     WHERE SeenAt IS NULL AND SearchID IN (SELECT SearchID FROM SavedSearch WHERE CustomerID = ?)`,
  ).run(nowString(), customerId);
}

/** Stop watching one saved search. Scoped to the customer, so nobody else's can be closed. */
function closeSearch(db, customerId, searchId) {
  const info = db
    .prepare("UPDATE SavedSearch SET Status = 'Closed' WHERE SearchID = ? AND CustomerID = ? AND Status = 'Active'")
    .run(Number(searchId), customerId);
  return info.changes > 0;
}

/**
 * 122: the share link of one search.
 *
 * The token is random and belongs to the search, so a link tells whoever opens
 * it nothing about the customer and cannot be walked to the next search. It is
 * made once and kept: a link that changes every time it is looked at is not a
 * link anyone can pass on.
 */
function shareToken(db, customerId, searchId) {
  const search = db
    .prepare('SELECT SearchID, ShareToken FROM SavedSearch WHERE SearchID = ? AND CustomerID = ?')
    .get(Number(searchId), customerId);
  if (!search) return null;
  if (search.ShareToken) return search.ShareToken;
  const token = crypto.randomBytes(9).toString('base64url');
  db.prepare('UPDATE SavedSearch SET ShareToken = ? WHERE SearchID = ?').run(token, search.SearchID);
  return token;
}

/** The search a share link points at, or null. A closed search is not shared. */
function findByToken(db, token) {
  const text = String(token || '');
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(text)) return null;
  const search = db.prepare("SELECT * FROM SavedSearch WHERE ShareToken = ? AND Status = 'Active'").get(text);
  return search || null;
}

module.exports = {
  createSearch,
  shareToken,
  findByToken,
  describe,
  matches,
  onPriceDrop,
  listForCustomer,
  unseenCount,
  markSeen,
  closeSearch,
};
