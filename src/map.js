'use strict';
/**
 * 456: where the branches are, drawn.
 *
 * No map service and no tiles: an outline of Egypt and a pin per branch, from the
 * latitude and longitude on the branch record. The outline is a coarse polygon -
 * enough to recognise the country and to see that Alexandria is on the coast and
 * New Cairo is east of Giza - and the page says so, because a drawing that looks
 * like a road map and is not one would be a worse lie than no drawing.
 *
 * The pins are numbered rather than labelled: five branches, four of them inside
 * thirty kilometres of each other, and a label on each would be a pile. The
 * legend under the drawing names them, with their car counts, in the same order.
 */

/* A coarse outline of Egypt, [latitude, longitude], clockwise from Salloum. */
const OUTLINE = [
  [31.57, 25.15], [31.35, 27.24], [31.2, 29.92], [31.26, 32.3], [31.13, 34.25],
  [30.0, 34.6], [28.5, 34.5], [27.73, 34.25], [27.25, 33.81], [24.7, 35.3],
  [23.9, 35.79], [22.0, 36.9], [22.0, 25.0], [25.5, 25.0], [29.2, 25.15],
];

/** The window the drawing shows: Egypt and a little sea around it. */
const BOUNDS = { south: 21.6, north: 31.9, west: 24.4, east: 37.3 };

/**
 * @param branches [{ BranchID, Name, Latitude, Longitude, Cars }]
 * @returns { svg, pins, missing } - pins in legend order, missing for branches
 *          with no position on record.
 */
function branchMap(branches, { width = 520, height = 470 } = {}) {
  /* One degree of longitude is about cos(latitude) as wide as a degree of
     latitude, and at Egypt's latitude that is a tenth: without the correction the
     country comes out visibly stretched east to west. */
  const SQUEEZE = Math.cos(((BOUNDS.north + BOUNDS.south) / 2) * (Math.PI / 180));
  const project = (lat, lon) => {
    const x = ((lon - BOUNDS.west) / (BOUNDS.east - BOUNDS.west)) * width * SQUEEZE + (width * (1 - SQUEEZE)) / 2;
    const y = ((BOUNDS.north - lat) / (BOUNDS.north - BOUNDS.south)) * height;
    return [x, y];
  };

  const land = OUTLINE.map(([lat, lon]) => project(lat, lon).map((n) => n.toFixed(1)).join(',')).join(' ');
  const placed = (branches || []).filter((branch) => branch.Latitude != null && branch.Longitude != null);
  const missing = (branches || []).filter((branch) => branch.Latitude == null || branch.Longitude == null);

  /* Four of the five branches are inside thirty kilometres of each other, so on a
     country-sized drawing their pins land on top of one another and the numbers
     cannot be read. A pin that would cover one already drawn is nudged a few
     pixels away, which the page says out loud: the legend keeps the exact branch,
     and the nudge is small enough not to move a pin to another city. */
  const drawnAt = [];
  const nudge = (x, y) => {
    let [px, py] = [x, y];
    for (let step = 1; step < 8; step += 1) {
      const clash = drawnAt.some((point) => Math.hypot(point[0] - px, point[1] - py) < 20);
      if (!clash) break;
      const angle = (Math.PI * 2 * step) / 8;
      px = x + Math.cos(angle) * 20;
      py = y + Math.sin(angle) * 20;
    }
    drawnAt.push([px, py]);
    return [px, py];
  };

  const pins = placed.map((branch, index) => {
    const [x, y] = nudge(...project(Number(branch.Latitude), Number(branch.Longitude)));
    return {
      branch,
      number: index + 1,
      x,
      y,
      markup: `<g class="map-pin">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="15"></circle>
        <text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}" text-anchor="middle">${index + 1}</text>
      </g>`,
    };
  });

  /* Not .chart-wide: that class is hidden under 720px because a chart with six
     value labels cannot be read on a phone. A map has no labels to collide - the
     numbers are in the legend - so it shows at every width. */
  const svg = `<div class="map-drawing"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Where the branches are">
    <polygon class="map-land" points="${land}"></polygon>
    ${pins.map((pin) => pin.markup).join('')}
  </svg></div>`;

  return { svg, pins, missing };
}

module.exports = { branchMap, OUTLINE, BOUNDS };
