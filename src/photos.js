'use strict';
/**
 * Car photos.
 *
 * The assignment's Car table has no photo attribute, so photos live in their own
 * table (CarPhoto) and the seven diagram tables stay exactly as specified.
 *
 * One photo per car is marked primary: that is the picture on the cards, the hero
 * and the top of the car page. The others appear in the gallery on the car page.
 * A car with no photo falls back to the generated artwork (src/art.js).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { nowString } = require('./cars');

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'cars');
const UPLOAD_URL = '/assets/uploads/cars';
const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

/** All photos of one car, primary first. */
function photosForCar(db, carId) {
  return db
    .prepare('SELECT * FROM CarPhoto WHERE CarID = ? ORDER BY IsPrimary DESC, SortOrder ASC, PhotoID ASC')
    .all(carId);
}

/**
 * Add PhotoUrl (the primary photo) and PhotoCount to a list of car rows.
 * One query for the whole page instead of one per car.
 */
function attachPhotos(db, cars) {
  if (!cars || !cars.length) return cars;
  const ids = cars.map((car) => car.CarID);
  const rows = db
    .prepare(
      `SELECT PhotoID, CarID, Url, IsPrimary FROM CarPhoto
       WHERE CarID IN (${ids.map(() => '?').join(',')})
       ORDER BY IsPrimary DESC, SortOrder ASC, PhotoID ASC`,
    )
    .all(...ids);
  const byCar = new Map();
  for (const row of rows) {
    if (!byCar.has(row.CarID)) byCar.set(row.CarID, []);
    byCar.get(row.CarID).push(row);
  }
  for (const car of cars) {
    const list = byCar.get(car.CarID) || [];
    car.PhotoUrl = list.length ? list[0].Url : null;
    car.PhotoCount = list.length;
  }
  return cars;
}

/**
 * Save an uploaded image into public/uploads/cars and return its public URL.
 * The file type is checked against a whitelist and the size against a limit,
 * and the name on disk is random so a visitor cannot choose the path.
 */
function saveUploadedPhoto(file) {
  if (!file || !file.data || !file.data.length) throw new Error('Choose an image file to upload.');
  const ext = ALLOWED_TYPES[file.contentType];
  if (!ext) throw new Error('Only JPG, PNG and WebP images are accepted.');
  if (file.data.length > MAX_BYTES) throw new Error('That image is larger than 6 MB. Use a smaller one.');
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const fileName = `${crypto.randomBytes(8).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, fileName), file.data);
  return { url: `${UPLOAD_URL}/${fileName}`, fileName };
}

/** Insert a photo; the first photo of a car becomes its primary one. */
function addPhoto(db, carId, { url, fileName = null, caption = null }) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM CarPhoto WHERE CarID = ?').get(carId).n;
  const info = db
    .prepare(
      `INSERT INTO CarPhoto (CarID, Url, FileName, Caption, IsPrimary, SortOrder, UploadedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(carId, url, fileName, caption, count === 0 ? 1 : 0, count, nowString());
  return Number(info.lastInsertRowid);
}

/** Delete a photo and, if it was the primary one, promote the next photo. */
function removePhoto(db, carId, photoId) {
  const photo = db.prepare('SELECT * FROM CarPhoto WHERE PhotoID = ? AND CarID = ?').get(photoId, carId);
  if (!photo) return false;
  db.prepare('DELETE FROM CarPhoto WHERE PhotoID = ?').run(photoId);
  if (photo.FileName) {
    try {
      fs.unlinkSync(path.join(UPLOAD_DIR, photo.FileName));
    } catch (err) {
      /* the file may already be gone; the row is what matters */
    }
  }
  if (photo.IsPrimary) {
    const next = db.prepare('SELECT PhotoID FROM CarPhoto WHERE CarID = ? ORDER BY SortOrder, PhotoID LIMIT 1').get(carId);
    if (next) db.prepare('UPDATE CarPhoto SET IsPrimary = 1 WHERE PhotoID = ?').run(next.PhotoID);
  }
  return true;
}

/**
 * 124: the order of a car's photos, as the manager dragged them.
 *
 * Only the photos that belong to this car are touched: an id from another car
 * in the list is ignored rather than moved, so a mistyped form cannot rearrange
 * someone else's car. The order is written as 0, 1, 2 so it never drifts into
 * ties, and a photo the form left out keeps a place after the ones it named.
 */
function setOrder(db, carId, orderedIds) {
  const own = db.prepare('SELECT PhotoID FROM CarPhoto WHERE CarID = ? ORDER BY SortOrder, PhotoID').all(carId).map((row) => row.PhotoID);
  const wanted = String(orderedIds || '')
    .split(',')
    .map((value) => Number(String(value).trim()))
    .filter((value) => Number.isInteger(value) && own.includes(value));
  const seen = new Set();
  const order = [];
  for (const id of wanted) {
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
  }
  for (const id of own) if (!seen.has(id)) order.push(id);
  const update = db.prepare('UPDATE CarPhoto SET SortOrder = ? WHERE PhotoID = ? AND CarID = ?');
  order.forEach((id, index) => update.run(index, id, carId));
  // The list is drawn cover first, so a photo dragged to the front has to become
  // the cover: otherwise the manager's order and the page would disagree.
  if (order.length) setPrimary(db, carId, order[0]);
  return order.length;
}

/** 124: move one photo one place up or down, for the buttons that work without JavaScript. */
function movePhoto(db, carId, photoId, direction) {
  const list = db.prepare('SELECT PhotoID FROM CarPhoto WHERE CarID = ? ORDER BY SortOrder, PhotoID').all(carId).map((row) => row.PhotoID);
  const at = list.indexOf(Number(photoId));
  if (at === -1) return false;
  const to = direction === 'up' ? at - 1 : at + 1;
  if (to < 0 || to >= list.length) return false;
  const swapped = list.slice();
  swapped[at] = list[to];
  swapped[to] = list[at];
  const update = db.prepare('UPDATE CarPhoto SET SortOrder = ? WHERE PhotoID = ? AND CarID = ?');
  swapped.forEach((id, index) => update.run(index, id, carId));
  if (swapped.length) setPrimary(db, carId, swapped[0]);
  return true;
}

/** Make one photo of a car the primary one. */
function setPrimary(db, carId, photoId) {
  db.prepare('UPDATE CarPhoto SET IsPrimary = 0 WHERE CarID = ?').run(carId);
  db.prepare('UPDATE CarPhoto SET IsPrimary = 1 WHERE PhotoID = ? AND CarID = ?').run(photoId, carId);
}

/** Delete the stored file behind an upload. A file already gone is not an error. */
function deleteFile(fileName) {
  if (!fileName) return;
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, fileName));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

module.exports = { photosForCar, attachPhotos, saveUploadedPhoto, addPhoto, removePhoto, setPrimary, setOrder, movePhoto, deleteFile };
