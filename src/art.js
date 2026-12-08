'use strict';
/**
 * Car artwork.
 *
 * A car with no photograph of its exact model gets a neutral studio plate: a
 * dark panel tinted with the brand's own colour, the brand wordmark set small
 * at the top, the model name set quietly in the middle with a hairline rule
 * under it, and the year and body type in the corner. The card draws the
 * status pill over it. Nothing is illustrated: there is no drawn car, no
 * wheels and no silhouette anywhere on the site.
 *
 * The six views a car page shows (front, side, rear, interior, engine,
 * chassis) use the same plate with the view name as the quiet label, so a
 * gallery of a car we hold no photograph of still reads as one deliberate set.
 *
 * Everything is inline SVG: it renders at any size, needs no files, and stays
 * sharp on a projector.
 */

const BRAND_COLORS = {
  Toyota: ['#c8102e', '#4a0511'],
  Hyundai: ['#0a3d7a', '#04182f'],
  Kia: ['#123047', '#061019'],
  Nissan: ['#c3002f', '#5d0016'],
  MG: ['#c1121f', '#5c0810'],
  Chevrolet: ['#c9a227', '#6b5209'],
  BMW: ['#0b6bb5', '#052c4d'],
  'Mercedes-Benz': ['#2f3a46', '#0d1319'],
  Skoda: ['#3f9a3b', '#194d1a'],
  Renault: ['#d4a300', '#6b5200'],
  Chery: ['#8e1d3a', '#3c0a19'],
  Fiat: ['#9e1b32', '#450612'],
  Peugeot: ['#1d3f72', '#0a1a31'],
  Citroen: ['#a3232f', '#3f0d13'],
  Opel: ['#c9a227', '#4d3d09'],
  Volkswagen: ['#1b4f9c', '#081f3f'],
  Seat: ['#8a1c2b', '#33080f'],
  Cupra: ['#6a4a2f', '#241708'],
  Audi: ['#3a3f46', '#111418'],
  Porsche: ['#7a1f1f', '#2a0808'],
  Volvo: ['#1c3d5a', '#081521'],
  'Land Rover': ['#2f4a35', '#0d1a10'],
  Jaguar: ['#1f3a2e', '#081410'],
  Lexus: ['#3a3a3a', '#101010'],
  Infiniti: ['#2b3a4a', '#0b1218'],
  Honda: ['#b3202a', '#3d070c'],
  Mazda: ['#2b2f36', '#0c0e12'],
  Mitsubishi: ['#b3202a', '#3d070c'],
  Subaru: ['#1b3f8b', '#071531'],
  Suzuki: ['#1f6fbf', '#082744'],
  Ford: ['#1a4b9c', '#061a38'],
  Jeep: ['#2f4a2f', '#0c150c'],
  Dodge: ['#8b1a1a', '#2b0606'],
  Ram: ['#5a4a3a', '#1c1510'],
  Tesla: ['#8b1a1a', '#2b0606'],
  Mini: ['#3a3a3a', '#111111'],
  Smart: ['#4a6f8b', '#14222b'],
  Maserati: ['#1f3a5a', '#08131f'],
  Bentley: ['#2f3a2f', '#0d130d'],
  BYD: ['#1f4a8b', '#081a31'],
  Geely: ['#1f4a8b', '#081a31'],
  Changan: ['#1f4a8b', '#081a31'],
  CheryExeed: ['#1f4a8b', '#081a31'],
  Exeed: ['#2b3a4a', '#0b1218'],
  Haval: ['#8b1a1a', '#2b0606'],
  Jetour: ['#1f4a8b', '#081a31'],
  Soueast: ['#2b3a4a', '#0b1218'],
  BAIC: ['#1f4a8b', '#081a31'],
  Dongfeng: ['#1f4a8b', '#081a31'],
  JAC: ['#1f4a8b', '#081a31'],
  Brilliance: ['#2b3a4a', '#0b1218'],
  Omoda: ['#2b3a4a', '#0b1218'],
  Jaecoo: ['#2b3a4a', '#0b1218'],
  KGM: ['#1f4a8b', '#081a31'],
  Xpeng: ['#1f3a4a', '#08131a'],
  'Alfa Romeo': ['#8b1a1a', '#2b0606'],
  Isuzu: ['#1a4b9c', '#061a38'],
  'Great Wall': ['#8b1a1a', '#2b0606'],
};

/** The paint colour names used in the demo data, as hex. */
const PAINT = {
  'Pearl White': '#eef1f6',
  White: '#f8fafc',
  Silver: '#c4cbd6',
  Grey: '#78838f',
  Gray: '#78838f',
  Black: '#1c222b',
  Blue: '#1f4ea8',
  Red: '#b3221f',
  Bronze: '#8a6a44',
  Green: '#2f5d43',
  Beige: '#cdbfa4',
  Yellow: '#e0b521',
  Orange: '#c2621f',
  Brown: '#5a4433',
  Gold: '#b99a4d',
};

function colorsFor(brand) {
  return BRAND_COLORS[brand] || ['#1f3a93', '#0a1533'];
}

function hexToRgb(hex) {
  const clean = String(hex).replace('#', '');
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
}

function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

/** Mix a colour toward white (amount > 0) or black (amount < 0). */
function shade(hex, amount) {
  const target = amount >= 0 ? [255, 255, 255] : [0, 0, 0];
  const weight = Math.abs(amount);
  return rgbToHex(hexToRgb(hex).map((value, i) => value + (target[i] - value) * weight));
}

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}

/* ---------------------------------------------------------------------------
 * Body shapes. Each one returns the outline, the glass, and any extra lines,
 * all on the same 640x400 canvas so every card in a grid lines up.
 * ------------------------------------------------------------------------- */

const SHAPES = {
  sedan: {
    body: `M78 236 C78 220 88 212 106 209 L196 200 C214 197 226 190 240 172
           L392 172 C408 188 420 196 438 200 L520 208 C544 212 560 220 560 236
           L560 254 C560 259 556 262 550 262 L90 262 C84 262 78 259 78 254 Z`,
    glass: `M252 178 L384 178 L396 206 L238 206 Z`,
    pillar: 322,
    belt: `M90 236 L550 236`,
    door: `M322 206 L322 258`,
  },
  suv: {
    body: `M76 232 C76 214 88 206 108 202 L196 190 C214 186 226 178 238 154
           L398 154 C412 180 424 188 444 192 L524 202 C548 206 562 214 562 232
           L562 250 C562 255 558 258 552 258 L88 258 C82 258 76 255 76 250 Z`,
    glass: `M250 160 L386 160 L400 190 L234 190 Z`,
    pillar: 320,
    belt: `M88 232 L552 232`,
    door: `M320 190 L320 254`,
  },
  hatchback: {
    body: `M78 236 C78 220 88 212 106 209 L192 200 C210 197 222 190 236 172
           L430 172 C448 182 466 192 486 198 L518 206 C544 212 560 220 560 236
           L560 254 C560 259 556 262 550 262 L90 262 C84 262 78 259 78 254 Z`,
    glass: `M248 178 L424 178 L438 206 L234 206 Z`,
    pillar: 326,
    belt: `M90 236 L550 236`,
    door: `M326 206 L326 258`,
  },
  coupe: {
    body: `M78 240 C78 226 88 218 106 214 L200 204 C222 200 240 190 258 184
           L392 184 C410 190 428 198 448 204 L522 212 C546 216 560 224 560 240
           L560 256 C560 261 556 264 550 264 L90 264 C84 264 78 261 78 256 Z`,
    glass: `M268 192 L382 192 L394 210 L252 210 Z`,
    pillar: 322,
    belt: `M90 240 L550 240`,
    door: `M322 210 L322 260`,
  },
  pickup: {
    body: `M76 234 C76 218 88 210 108 206 L196 196 C214 192 226 184 238 166
           L332 166 C346 184 358 190 376 194 L384 194 L384 200 L556 200
           L556 252 C556 257 552 260 546 260 L88 260 C82 260 76 257 76 252 Z`,
    glass: `M250 172 L326 172 L338 196 L238 196 Z`,
    pillar: 296,
    belt: `M88 234 L384 234`,
    door: `M296 196 L296 256`,
    extra: `<path d="M384 200 L556 200 L556 210 L384 210 Z" fill="#0d1117" opacity="0.32"/>
            <path d="M398 210 L398 248" stroke="#0d1117" stroke-opacity="0.2" stroke-width="3"/>
            <path d="M470 210 L470 248" stroke="#0d1117" stroke-opacity="0.2" stroke-width="3"/>`,
  },
  van: {
    body: `M76 230 C76 210 90 200 112 196 L196 150 L466 150 C492 158 512 176 528 196
           L548 202 C560 206 562 214 562 230 L562 252 C562 257 558 260 552 260
           L88 260 C82 260 76 257 76 252 Z`,
    glass: `M212 158 L456 158 L468 190 L196 190 Z`,
    pillar: 330,
    belt: `M88 230 L552 230`,
    door: `M330 190 L330 256`,
  },
};

function shapeFor(bodyType) {
  const key = String(bodyType || 'sedan').toLowerCase();
  if (SHAPES[key]) return SHAPES[key];
  if (/suv|crossover|4x4|off/.test(key)) return SHAPES.suv;
  if (/hatch|city/.test(key)) return SHAPES.hatchback;
  if (/coupe|coup|sport/.test(key)) return SHAPES.coupe;
  if (/pick|truck/.test(key)) return SHAPES.pickup;
  if (/van|mpv|wagon|bus/.test(key)) return SHAPES.van;
  return SHAPES.sedan;
}

function carArtSvg(car, { width = 640, height = 400 } = {}) {
  const [light, dark] = colorsFor(car.Brand);
  const paint = PAINT[car.Color] || '#dbe3f2';
  const shape = shapeFor(car.BodyType);
  const id = `c${car.CarID || 0}`;
  const rim = shade(paint, -0.45);
  // The glass polygon gives the roofline and the beltline: the B-pillar runs
  // between them at the x the shape names.
  const glassPoints = (shape.glass.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const roofY = glassPoints[1];
  const beltY = glassPoints[glassPoints.length - 1];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="${width}" height="${height}" role="img" aria-label="${escapeXml(car.Brand)} ${escapeXml(car.Model)} ${escapeXml(car.Color || '')}">
  <defs>
    <linearGradient id="bg-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
    <radialGradient id="glow-${id}" cx="0.3" cy="0.15" r="0.8">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="paint-${id}" x1="0" y1="0" x2="0.15" y2="1">
      <stop offset="0%" stop-color="${shade(paint, 0.22)}"/>
      <stop offset="55%" stop-color="${paint}"/>
      <stop offset="100%" stop-color="${shade(paint, -0.28)}"/>
    </linearGradient>
    <linearGradient id="glass-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e9f1fc" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#7d97b8" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="floor-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <rect width="640" height="400" fill="url(#bg-${id})"/>
  <rect width="640" height="400" fill="url(#glow-${id})"/>
  <ellipse cx="320" cy="304" rx="252" ry="30" fill="url(#floor-${id})"/>

  <g>
    <path d="${shape.body}" fill="url(#paint-${id})" stroke="${shade(paint, -0.5)}" stroke-opacity="0.5" stroke-width="1.5"/>
    <path d="${shape.glass}" fill="url(#glass-${id})" stroke="${shade(paint, -0.6)}" stroke-opacity="0.45" stroke-width="1.5"/>
    <path d="M${shape.pillar} ${roofY} L${shape.pillar} ${beltY}" stroke="${shade(paint, -0.6)}" stroke-opacity="0.45" stroke-width="3"/>
    <path d="${shape.belt}" stroke="${shade(paint, -0.4)}" stroke-opacity="0.3" stroke-width="2"/>
    <path d="${shape.door}" stroke="${shade(paint, -0.45)}" stroke-opacity="0.28" stroke-width="2" fill="none"/>
    <rect x="${shape.pillar + 10}" y="${beltY + 12}" width="24" height="6" rx="3" fill="${shade(paint, -0.45)}" opacity="0.55"/>
    ${shape.extra || ''}
    <rect x="524" y="${beltY - 16}" width="30" height="13" rx="6" fill="#ffe9a8" opacity="0.95"/>
    <rect x="82" y="${beltY - 16}" width="24" height="13" rx="5" fill="#ffd7d7" opacity="0.92"/>
    <circle cx="180" cy="260" r="38" fill="#0b0f16" opacity="0.9"/>
    <circle cx="460" cy="260" r="38" fill="#0b0f16" opacity="0.9"/>
    <circle cx="180" cy="260" r="33" fill="#141a24"/>
    <circle cx="460" cy="260" r="33" fill="#141a24"/>
    <circle cx="180" cy="260" r="18" fill="${rim}"/>
    <circle cx="460" cy="260" r="18" fill="${rim}"/>
    <circle cx="180" cy="260" r="7" fill="#8b96a5"/>
    <circle cx="460" cy="260" r="7" fill="#8b96a5"/>
    <path d="M180 245 L180 275 M165 260 L195 260" stroke="#7d8794" stroke-width="2.5" stroke-opacity="0.55"/>
    <path d="M460 245 L460 275 M445 260 L475 260" stroke="#7d8794" stroke-width="2.5" stroke-opacity="0.55"/>
  </g>

  <text x="36" y="368" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700"
        letter-spacing="3" fill="#ffffff" fill-opacity="0.78">${escapeXml(String(car.Brand).toUpperCase())}</text>
  <text x="604" y="368" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="15"
        fill="#ffffff" fill-opacity="0.6">${escapeXml(String(car.Year || ''))}${car.BodyType ? ` \u00b7 ${escapeXml(car.BodyType)}` : ''}</text>
</svg>`;
}

/* ---------------------------------------------------------------------------
 * The six studio views.
 *
 * A car on a real site is never one picture. Each car gets a fixed set of six
 * rendered views so a gallery looks complete and consistent without scraping
 * anyone's photographs:
 *
 *   front     head-on: grille, headlights, badge, plate
 *   side      the profile on the cards (carArtSvg)
 *   rear      tail lights, plate, exhaust
 *   interior  dashboard, wheel, centre screen, seats
 *   engine    the engine bay under the bonnet
 *   chassis   the underside: axles, exhaust, suspension
 *
 * They share the backdrop, the paint and the footer, so six thumbnails read as
 * one set. Staff can upload real photographs for a car; those replace the
 * renders on the gallery (src/photos.js).
 * ------------------------------------------------------------------------- */

const VIEWS = [
  { key: 'front', label: 'Front' },
  { key: 'side', label: 'Side' },
  { key: 'rear', label: 'Rear' },
  { key: 'interior', label: 'Interior' },
  { key: 'engine', label: 'Engine' },
  { key: 'chassis', label: 'Chassis' },
];

/** Shared frame: backdrop, floor shadow, brand footer, paint gradients. */
function frame(car, inner, { width = 640, height = 400, floor = true } = {}) {
  const [light, dark] = colorsFor(car.Brand);
  const paint = PAINT[car.Color] || '#dbe3f2';
  const id = `v${car.CarID || 0}${(car.viewKey || '')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="${width}" height="${height}" role="img" aria-label="${escapeXml(car.Brand)} ${escapeXml(car.Model)} ${escapeXml(car.viewKey || '')}">
  <defs>
    <linearGradient id="bg-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/><stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
    <radialGradient id="glow-${id}" cx="0.3" cy="0.12" r="0.85">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.36"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="paint-${id}" x1="0" y1="0" x2="0.1" y2="1">
      <stop offset="0%" stop-color="${shade(paint, 0.24)}"/><stop offset="55%" stop-color="${paint}"/><stop offset="100%" stop-color="${shade(paint, -0.3)}"/>
    </linearGradient>
    <linearGradient id="glass-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#eaf2fc" stop-opacity="0.96"/><stop offset="100%" stop-color="#6f8bab" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="floor-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.32"/><stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="640" height="400" fill="url(#bg-${id})"/>
  <rect width="640" height="400" fill="url(#glow-${id})"/>
  ${floor ? `<ellipse cx="320" cy="318" rx="248" ry="26" fill="url(#floor-${id})"/>` : ''}
  ${inner({ paint, id, light, dark })}
  <text x="36" y="368" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700" letter-spacing="3" fill="#ffffff" fill-opacity="0.78">${escapeXml(String(car.Brand).toUpperCase())}</text>
  <text x="604" y="368" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#ffffff" fill-opacity="0.6">${escapeXml(String(car.Model || ''))} \u00b7 ${escapeXml(String(car.Year || ''))}</text>
</svg>`;
}

const BODY_HEIGHT = { sedan: 0, suv: 26, hatchback: -4, coupe: -10, pickup: 18, van: 46 };

function frontView(car) {
  const tall = BODY_HEIGHT[String(car.BodyType || 'sedan').toLowerCase()] || 0;
  const roofY = 116 - tall;
  const shoulderY = 196 - tall * 0.5;
  const baseY = 300;
  return frame(car, ({ paint, id }) => {
    const line = shade(paint, -0.45);
    return `
  <g>
    <!-- cabin: roof, windscreen, mirrors -->
    <path d="M224 ${roofY} C224 ${roofY - 16} 238 ${roofY - 24} 258 ${roofY - 24} L382 ${roofY - 24} C402 ${roofY - 24} 416 ${roofY - 16} 416 ${roofY} L428 ${shoulderY - 46} L212 ${shoulderY - 46} Z" fill="url(#glass-${id})" stroke="${line}" stroke-opacity="0.45" stroke-width="2"/>
    <path d="M212 ${shoulderY - 52} L428 ${shoulderY - 52}" stroke="${line}" stroke-opacity="0.5" stroke-width="3"/>
    <rect x="188" y="${shoulderY - 40}" width="26" height="12" rx="6" fill="${shade(paint, -0.15)}"/>
    <rect x="426" y="${shoulderY - 40}" width="26" height="12" rx="6" fill="${shade(paint, -0.15)}"/>
    <!-- body: shoulders, bonnet, bumper -->
    <path d="M196 ${baseY - 6} L196 ${shoulderY - 34} C196 ${shoulderY - 62} 210 ${shoulderY - 74} 236 ${shoulderY - 78} L404 ${shoulderY - 78} C430 ${shoulderY - 74} 444 ${shoulderY - 62} 444 ${shoulderY - 34} L444 ${baseY - 6} C444 ${baseY + 2} 436 ${baseY + 6} 424 ${baseY + 6} L216 ${baseY + 6} C204 ${baseY + 6} 196 ${baseY + 2} 196 ${baseY - 6} Z" fill="url(#paint-${id})" stroke="${line}" stroke-opacity="0.4" stroke-width="2"/>
    <path d="M320 ${shoulderY - 74} L320 ${shoulderY + 24}" stroke="${shade(paint, 0.3)}" stroke-opacity="0.35" stroke-width="3"/>
    <path d="M204 ${shoulderY - 30} L436 ${shoulderY - 30}" stroke="${line}" stroke-opacity="0.22" stroke-width="2"/>
    <!-- headlights -->
    <path d="M204 ${shoulderY - 22} L258 ${shoulderY - 30} L262 ${shoulderY - 2} L206 ${shoulderY + 4} Z" fill="#f7fbff" opacity="0.96"/>
    <path d="M436 ${shoulderY - 22} L382 ${shoulderY - 30} L378 ${shoulderY - 2} L434 ${shoulderY + 4} Z" fill="#f7fbff" opacity="0.96"/>
    <path d="M210 ${shoulderY - 12} L252 ${shoulderY - 18}" stroke="#9fb6d4" stroke-width="4"/>
    <path d="M430 ${shoulderY - 12} L388 ${shoulderY - 18}" stroke="#9fb6d4" stroke-width="4"/>
    <!-- grille with the badge -->
    <rect x="262" y="${shoulderY + 2}" width="116" height="46" rx="12" fill="#0f151e" opacity="0.92"/>
    <g stroke="#3b4553" stroke-width="3">
      <path d="M272 ${shoulderY + 16} L368 ${shoulderY + 16}"/><path d="M272 ${shoulderY + 27} L368 ${shoulderY + 27}"/><path d="M272 ${shoulderY + 38} L368 ${shoulderY + 38}"/>
    </g>
    <circle cx="320" cy="${shoulderY + 25}" r="15" fill="${shade(paint, 0.4)}" stroke="#0b0f16" stroke-width="2"/>
    <path d="M320 ${shoulderY + 17} L320 ${shoulderY + 33} M312 ${shoulderY + 25} L328 ${shoulderY + 25}" stroke="#0b0f16" stroke-width="2"/>
    <!-- bumper, plate, fog lights -->
    <rect x="204" y="${shoulderY + 52}" width="232" height="26" rx="10" fill="${shade(paint, -0.3)}" opacity="0.92"/>
    <rect x="288" y="${shoulderY + 57}" width="64" height="16" rx="4" fill="#eef2f8" opacity="0.94"/>
    <circle cx="222" cy="${shoulderY + 65}" r="7" fill="#ffe9a8" opacity="0.8"/>
    <circle cx="418" cy="${shoulderY + 65}" r="7" fill="#ffe9a8" opacity="0.8"/>
    <rect x="196" y="${baseY - 2}" width="248" height="10" rx="5" fill="#0d131c" opacity="0.5"/>
    <!-- tyre shoulders at the edges -->
    <rect x="170" y="${shoulderY + 34}" width="24" height="72" rx="10" fill="#11161d"/>
    <rect x="446" y="${shoulderY + 34}" width="24" height="72" rx="10" fill="#11161d"/>
    <path d="M176 ${shoulderY + 40} L176 ${shoulderY + 100} M464 ${shoulderY + 40} L464 ${shoulderY + 100}" stroke="#2b333c" stroke-width="4"/>
  </g>`;
  });
}

function rearView(car) {
  const tall = BODY_HEIGHT[String(car.BodyType || 'sedan').toLowerCase()] || 0;
  const roofY = 128 - tall;
  const shoulderY = 208 - tall * 0.5;
  const baseY = 306;
  return frame(car, ({ paint, id }) => {
    const line = shade(paint, -0.45);
    return `
  <g>
    <path d="M232 ${roofY} C232 ${roofY - 14} 246 ${roofY - 22} 266 ${roofY - 22} L374 ${roofY - 22} C394 ${roofY - 22} 408 ${roofY - 14} 408 ${roofY} L424 ${shoulderY - 44} L216 ${shoulderY - 44} Z" fill="url(#glass-${id})" stroke="${line}" stroke-opacity="0.45" stroke-width="2"/>
    <path d="M198 ${baseY - 4} L198 ${shoulderY - 36} C198 ${shoulderY - 66} 214 ${shoulderY - 80} 242 ${shoulderY - 84} L398 ${shoulderY - 84} C426 ${shoulderY - 80} 442 ${shoulderY - 66} 442 ${shoulderY - 36} L442 ${baseY - 4} C442 ${baseY + 4} 434 ${baseY + 8} 422 ${baseY + 8} L218 ${baseY + 8} C206 ${baseY + 8} 198 ${baseY + 4} 198 ${baseY - 4} Z" fill="url(#paint-${id})" stroke="${line}" stroke-opacity="0.4" stroke-width="2"/>
    <rect x="206" y="${shoulderY - 18}" width="228" height="28" rx="9" fill="#a51f1c" opacity="0.94"/>
    <rect x="216" y="${shoulderY - 12}" width="96" height="14" rx="7" fill="#ff7064" opacity="0.95"/>
    <rect x="328" y="${shoulderY - 12}" width="96" height="14" rx="7" fill="#ff7064" opacity="0.95"/>
    <path d="M206 ${shoulderY + 18} L434 ${shoulderY + 18}" stroke="${line}" stroke-opacity="0.22" stroke-width="2"/>
    <circle cx="320" cy="${shoulderY + 40}" r="15" fill="${shade(paint, 0.4)}" stroke="#0b0f16" stroke-width="2"/>
    <path d="M320 ${shoulderY + 32} L320 ${shoulderY + 48} M312 ${shoulderY + 40} L328 ${shoulderY + 40}" stroke="#0b0f16" stroke-width="2"/>
    <rect x="288" y="${shoulderY + 62}" width="64" height="18" rx="4" fill="#eef2f8" opacity="0.92"/>
    <rect x="204" y="${baseY - 12}" width="232" height="14" rx="6" fill="#0d131c" opacity="0.55"/>
    <rect x="246" y="${baseY + 2}" width="26" height="10" rx="5" fill="#2b3138"/>
    <rect x="368" y="${baseY + 2}" width="26" height="10" rx="5" fill="#2b3138"/>
    <rect x="170" y="${shoulderY + 30}" width="24" height="70" rx="10" fill="#11161d"/>
    <rect x="446" y="${shoulderY + 30}" width="24" height="70" rx="10" fill="#11161d"/>
  </g>`;
  });
}

function interiorView(car) {
  return frame(car, ({ paint, id }) => {
    const trim = shade(paint, -0.5);
    return `
  <g>
    <path d="M0 0 L640 0 L640 150 L0 150 Z" fill="#cfe0f4" opacity="0.55"/>
    <path d="M0 150 L640 150 L640 400 L0 400 Z" fill="#1b2129"/>
    <path d="M120 150 L520 150 L560 210 L80 210 Z" fill="#2b333d"/>
    <path d="M96 196 C96 176 130 164 170 160 L470 160 C510 164 544 176 544 196 L544 250 C544 262 532 270 516 270 L124 270 C108 270 96 262 96 250 Z" fill="#232a33"/>
    <rect x="286" y="176" width="168" height="88" rx="10" fill="#0d131c" stroke="${trim}" stroke-opacity="0.5" stroke-width="2"/>
    <g stroke="#4f9dd8" stroke-width="3" opacity="0.85">
      <path d="M300 244 L340 214 L372 232 L404 196 L438 214"/>
      <path d="M300 196 L300 250 M360 196 L360 250 M420 196 L420 250" stroke-opacity="0.25"/>
    </g>
    <circle cx="196" cy="228" r="60" fill="none" stroke="#0e131a" stroke-width="16"/>
    <circle cx="196" cy="228" r="44" fill="#1a2029" stroke="${trim}" stroke-opacity="0.6" stroke-width="2"/>
    <circle cx="196" cy="228" r="18" fill="${shade(paint, -0.2)}" opacity="0.9"/>
    <path d="M196 184 L196 200 M154 240 L180 236 M238 240 L212 236" stroke="#3a4551" stroke-width="6"/>
    <rect x="112" y="182" width="44" height="30" rx="6" fill="#10161e"/>
    <rect x="120" y="190" width="28" height="6" rx="3" fill="#5cc2a8" opacity="0.9"/>
    <rect x="120" y="200" width="20" height="5" rx="2" fill="#c9d3df" opacity="0.7"/>
    <rect x="470" y="186" width="52" height="34" rx="6" fill="#10161e"/>
    <g stroke="#39424f" stroke-width="2"><path d="M480 196 L512 196"/><path d="M480 206 L512 206"/></g>
    <rect x="292" y="284" width="150" height="14" rx="7" fill="#0f151d"/>
    <circle cx="318" cy="291" r="7" fill="${shade(paint, -0.1)}"/>
    <path d="M100 320 C160 300 220 296 280 300 L300 400 L60 400 Z" fill="#2f3742"/>
    <path d="M540 320 C480 300 420 296 360 300 L340 400 L580 400 Z" fill="#2f3742"/>
    <path d="M120 336 C176 320 224 318 272 322" stroke="#4a5461" stroke-width="3" fill="none"/>
    <path d="M520 336 C464 320 416 318 368 322" stroke="#4a5461" stroke-width="3" fill="none"/>
    <rect x="0" y="118" width="640" height="10" fill="#0f141a" opacity="0.8"/>
  </g>`;
  });
}

function engineView(car) {
  return frame(car, ({ paint, id }) => {
    const metal = shade(paint, -0.15);
    return `
  <g>
    <rect x="60" y="96" width="520" height="248" rx="16" fill="#141a22"/>
    <rect x="72" y="108" width="496" height="224" rx="12" fill="#1d242e"/>
    <path d="M72 150 L568 150" stroke="#39424f" stroke-width="8"/>
    <path d="M120 150 L120 210 M520 150 L520 210" stroke="#39424f" stroke-width="8"/>
    <rect x="196" y="168" width="248" height="120" rx="14" fill="${metal}" opacity="0.95"/>
    <rect x="214" y="184" width="212" height="24" rx="8" fill="${shade(paint, 0.25)}" opacity="0.9"/>
    <rect x="214" y="220" width="212" height="12" rx="6" fill="#0f151d" opacity="0.55"/>
    <rect x="214" y="240" width="150" height="10" rx="5" fill="#0f151d" opacity="0.45"/>
    <circle cx="320" cy="252" r="22" fill="${shade(paint, 0.4)}" stroke="#0f151d" stroke-width="2"/>
    <circle cx="320" cy="252" r="8" fill="#0f151d"/>
    <path d="M196 196 C150 190 130 176 118 160" stroke="#2c333c" stroke-width="12" fill="none"/>
    <path d="M444 196 C490 190 512 176 524 160" stroke="#2c333c" stroke-width="12" fill="none"/>
    <rect x="86" y="196" width="74" height="86" rx="8" fill="#10161e"/>
    <rect x="94" y="206" width="58" height="10" rx="4" fill="#8b96a5" opacity="0.5"/>
    <rect x="94" y="222" width="58" height="10" rx="4" fill="#8b96a5" opacity="0.35"/>
    <rect x="480" y="196" width="70" height="60" rx="8" fill="#10161e"/>
    <rect x="490" y="206" width="50" height="8" rx="4" fill="#5cc2a8" opacity="0.6"/>
    <rect x="486" y="268" width="60" height="34" rx="8" fill="#242c36"/>
    <path d="M96 300 L544 300" stroke="#2b333c" stroke-width="10"/>
    <rect x="270" y="296" width="100" height="18" rx="6" fill="#0f151d"/>
  </g>`;
  });
}

function chassisView(car) {
  return frame(car, ({ paint }) => {
    const metal = shade(paint, -0.4);
    return `
  <g>
    <rect x="86" y="150" width="468" height="150" rx="20" fill="${metal}" opacity="0.95"/>
    <rect x="110" y="168" width="420" height="114" rx="14" fill="#141a22"/>
    <path d="M110 206 L530 206" stroke="#39424f" stroke-width="6"/>
    <path d="M110 244 L530 244" stroke="#39424f" stroke-width="6"/>
    <rect x="150" y="120" width="34" height="180" rx="8" fill="#0f151d"/>
    <rect x="456" y="120" width="34" height="180" rx="8" fill="#0f151d"/>
    <circle cx="167" cy="150" r="34" fill="#0b0f16"/><circle cx="167" cy="150" r="16" fill="#2b333c"/>
    <circle cx="473" cy="150" r="34" fill="#0b0f16"/><circle cx="473" cy="150" r="16" fill="#2b333c"/>
    <circle cx="167" cy="296" r="34" fill="#0b0f16"/><circle cx="167" cy="296" r="16" fill="#2b333c"/>
    <circle cx="473" cy="296" r="34" fill="#0b0f16"/><circle cx="473" cy="296" r="16" fill="#2b333c"/>
    <path d="M167 150 L300 190 L473 150" stroke="#39424f" stroke-width="8" fill="none"/>
    <path d="M167 296 L300 258 L473 296" stroke="#39424f" stroke-width="8" fill="none"/>
    <rect x="288" y="188" width="64" height="72" rx="10" fill="#242c36"/>
    <path d="M320 190 L320 258" stroke="#4a5461" stroke-width="6"/>
    <path d="M200 224 L440 224" stroke="#7b8794" stroke-width="10" opacity="0.85"/>
    <rect x="404" y="210" width="66" height="28" rx="10" fill="#5a6470"/>
    <rect x="176" y="262" width="96" height="34" rx="8" fill="#1b222b"/>
    <path d="M240 200 L268 200" stroke="#39424f" stroke-width="6"/>
  </g>`;
  });
}

const RENDERERS = { front: frontView, rear: rearView, interior: interiorView, engine: engineView, chassis: chassisView };

/** One view of a car. `view` is one of VIEWS; 'side' uses the card artwork. */
function carViewSvg(car, view, options = {}) {
  const key = String(view || 'side').toLowerCase();
  if (key === 'side') return carArtSvg(car, options);
  const render = RENDERERS[key];
  if (!render) return carArtSvg(car, options);
  return render({ ...car, viewKey: key });
}


/* ---------------------------------------------------------------------------
 * The neutral studio plate.
 *
 * A car with no photograph of its model gets this instead of a drawing: a dark
 * panel tinted with the brand's own colour, the brand wordmark set small, the
 * model name set quietly in the middle, and a hairline rule under it. It reads
 * as a deliberate studio plate rather than a missing image, and there is no
 * cartoon shape anywhere on the site.
 *
 * The status pill is drawn over it by the card, not inside it, so the plate
 * stays the same wherever it is used (cards, gallery, share previews).
 * ------------------------------------------------------------------------- */

function plateLabelSize(text, cap) {
  const chars = Math.max(6, String(text || '').length);
  return Math.max(18, Math.min(cap, Math.round((620 / chars) * 0.62)));
}

function studioPlate(car, { width = 640, height = 400, kicker = '', label = '', note = '', cap = 34 } = {}) {
  const [light, dark] = colorsFor(car.Brand);
  const top = shade(light, -0.66);
  const bottom = shade(dark, -0.5);
  const id = 'p' + String(car.CarID || 0) + String(kicker.length) + String(label.length);
  const size = plateLabelSize(label, cap);
  const aria = [...new Set([kicker, label, note].filter(Boolean))].join(' ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="${width}" height="${height}" role="img" aria-label="${escapeXml(aria)}">
  <defs>
    <linearGradient id="bg-${id}" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0%" stop-color="${top}"/>
      <stop offset="100%" stop-color="${bottom}"/>
    </linearGradient>
    <radialGradient id="gl-${id}" cx="0.5" cy="0.08" r="0.95">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.12"/>
      <stop offset="62%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fl-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.42"/>
    </linearGradient>
  </defs>
  <rect width="640" height="400" fill="url(#bg-${id})"/>
  <rect width="640" height="400" fill="url(#gl-${id})"/>
  <rect y="286" width="640" height="114" fill="url(#fl-${id})"/>
  <line x1="0" y1="286" x2="640" y2="286" stroke="#ffffff" stroke-opacity="0.08"/>
  <rect x="0.5" y="0.5" width="639" height="399" fill="none" stroke="#ffffff" stroke-opacity="0.06"/>
  <text x="40" y="58" font-family="Inter Tight, Segoe UI, Arial, sans-serif" font-size="12.5" font-weight="600" letter-spacing="3.4" fill="#ffffff" fill-opacity="0.5">${escapeXml(String(kicker || '').toUpperCase())}</text>
  <text x="320" y="212" text-anchor="middle" font-family="Inter Tight, Segoe UI, Arial, sans-serif" font-size="${size}" font-weight="300" letter-spacing="0.4" fill="#ffffff" fill-opacity="0.93">${escapeXml(label)}</text>
  <line x1="292" y1="238" x2="348" y2="238" stroke="#ffffff" stroke-opacity="0.22"/>
  <text x="600" y="366" text-anchor="end" font-family="Inter Tight, Segoe UI, Arial, sans-serif" font-size="12" fill="#ffffff" fill-opacity="0.42">${escapeXml(note)}</text>
</svg>`;
}

// The drawn artwork is retired: both renderers now return the studio plate.
const _carArtSvg = carArtSvg;
carArtSvg = function carArtPlate(car, opts = {}) {
  return studioPlate(car, {
    ...opts,
    kicker: String(car.Brand || ''),
    label: String(car.Model || ''),
    note: [car.Year, car.BodyType].filter(Boolean).join(' \u00b7 '),
    cap: 34,
  });
};

const _carViewSvg = carViewSvg;
carViewSvg = function carViewPlate(car, view, opts = {}) {
  const found = VIEWS.find((v) => v.key === String(view || 'side'));
  return studioPlate(car, {
    ...opts,
    kicker: String(car.Brand || ''),
    label: String(found ? found.label : view || '').toUpperCase(),
    note: String(car.Model || ''),
    cap: 26,
  });
};

module.exports = { carArtSvg, carViewSvg, VIEWS, BRAND_COLORS, PAINT, shapeFor };
