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

/** Make one photo of a car the primary one. */
function setPrimary(db, carId, photoId) {
  db.prepare('UPDATE CarPhoto SET IsPrimary = 0 WHERE CarID = ?').run(carId);
  db.prepare('UPDATE CarPhoto SET IsPrimary = 1 WHERE PhotoID = ? AND CarID = ?').run(photoId, carId);
}

module.exports = { photosForCar, attachPhotos, saveUploadedPhoto, addPhoto, removePhoto, setPrimary };
