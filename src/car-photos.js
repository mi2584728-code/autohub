'use strict';
/**
 * Photographs for the catalogue.
 *
 * The showroom's own demo cars keep the pictures in public/photos. A generated
 * catalogue car gets a photograph instead of the drawn artwork only when we hold
 * a photograph of that exact model, and the files live in
 * public/photos/catalogue so the site never depends on another server.
 *
 * A photograph of a different brand, or of a different model of the same brand,
 * is worse than the drawing: a customer who sees a Toyota on a Perodua listing
 * stops trusting the listing. So there is no body-type or colour fallback here.
 *
 * Nothing here is required for the site to work: a car with no photograph keeps
 * the drawn artwork, and if a file is missing the page falls back to the drawing
 * through the onerror attribute in src/ui.js.
 *
 * Sources, authors and licences: docs/PHOTO-CREDITS.md.
 */

/** One photograph per model, keyed exactly as the catalogue names it. */
const MODEL_PHOTOS = {
  "Kia Commercial K4000": "/assets/photos/catalogue/kia-commercial-k4000.jpg",
  "Kia Commercial K2700": "/assets/photos/catalogue/kia-commercial-k2700.jpg",
  "Kia Commercial K2500": "/assets/photos/catalogue/kia-commercial-k2500.jpg",
  "Perodua Aruz": "/assets/photos/catalogue/perodua-aruz.jpg",
  "Perodua Bezza": "/assets/photos/catalogue/perodua-bezza.jpg",
  "Suzuki Dzire": "/assets/photos/catalogue/suzuki-dzire.jpg",
  "Toyota Corolla": "/assets/photos/catalogue/toyota-corolla.jpg",
  "Peugeot 408": "/assets/photos/catalogue/peugeot-408.jpg",
  "Nissan Qashqai": "/assets/photos/catalogue/nissan-qashqai.jpg",
  "Opel Mokka": "/assets/photos/catalogue/opel-mokka.jpg",
  "Honda HR-V": "/assets/photos/catalogue/honda-hr-v.jpg"
};

/**
 * Photos already shown on the page being rendered. A model photograph is used
 * once per page, so a page of results never shows the same picture twice.
 */
const usedOnPage = new Set();

function resetUsed() {
  usedOnPage.clear();
}

/** The photograph for this car, or null when we hold no correct one. */
function photoFor(car) {
  if (!car) return null;
  const key = `${car.Brand || ''} ${car.Model || ''}`.trim();
  const url = MODEL_PHOTOS[key];
  if (!url) return null;
  if (usedOnPage.has(url)) return null;
  usedOnPage.add(url);
  return url;
}

module.exports = { photoFor, resetUsed, MODEL_PHOTOS };
