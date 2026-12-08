'use strict';
/**
 * Search engine basics.
 *
 * Each model gets its own page with a title and a description in Arabic and
 * English, structured data (schema.org Car) and a canonical address, and
 * /sitemap.xml lists every page worth crawling: the home page, the catalogue,
 * the branches, the model pages and the cars in stock. /robots.txt points at
 * the sitemap and keeps crawlers out of the staff and account areas.
 */
const ui = require('../ui');
const { h, money } = ui;

/**
 * The address the site is served from, used by the sitemap, robots.txt and the
 * canonical links. AUTOHUB_PUBLIC_URL wins when it is set; otherwise the
 * request's own host, so a live host never advertises localhost.
 */
function publicBase(ctx) {
  const configured = String(process.env.AUTOHUB_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const host = String((ctx && ctx.req && ctx.req.headers && ctx.req.headers.host) || 'localhost:3000').replace(/[^A-Za-z0-9.:-]/g, '');
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return `${local ? 'http' : 'https'}://${host}`;
}

function slugOf(brand, model) {
  return `${brand}-${model}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function modelPage(ctx) {
  const db = ctx.db;
  const brand = String(ctx.params.brand || '');
  const model = String(ctx.params.model || '');
  const cars = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.EngineCC, sp.Power, sp.Origin
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE c.Brand = ? AND c.Model = ? AND c.Status = 'Available' ORDER BY c.Price`,
    )
    .all(brand, model);
  if (!cars.length) return ctx.notFound();
  const spec = cars[0];
  const from = Math.min(...cars.map((car) => Number(car.Price)));
  const base = publicBase(ctx);
  const canonical = `${base}/models/${encodeURIComponent(brand)}/${encodeURIComponent(model)}`;
  const arabic = `${brand} ${model} ${spec.Year} في مصر بسعر يبدأ من ${Math.round(from).toLocaleString('en-US')} جنيه. ${cars.length} سيارة متوفرة في ${new Set(cars.map((car) => car.BranchName)).size} فرع، ${spec.BodyType}، ${spec.Fuel}، ${spec.Transmission}. احجز تجربة قيادة من الموقع.`;
  const english = `${brand} ${model} ${spec.Year} in Egypt from EGP ${Math.round(from).toLocaleString('en-US')}. ${cars.length} in stock across ${new Set(cars.map((car) => car.BranchName)).size} branches: ${spec.BodyType}, ${spec.Fuel}, ${spec.Transmission}. Book a test drive online.`;
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${brand} ${model}`,
    brand: { '@type': 'Brand', name: brand },
    model,
    vehicleModelDate: String(spec.Year),
    bodyType: spec.BodyType || undefined,
    fuelType: spec.Fuel || undefined,
    vehicleTransmission: spec.Transmission || undefined,
    seatingCapacity: spec.Seats || undefined,
    vehicleEngine: spec.EngineCC ? { '@type': 'EngineSpecification', engineDisplacement: { '@type': 'QuantitativeValue', value: spec.EngineCC, unitCode: 'CMQ' } } : undefined,
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'EGP',
      lowPrice: from,
      highPrice: Math.max(...cars.map((car) => Number(car.Price))),
      offerCount: cars.length,
      availability: 'https://schema.org/InStock',
    },
  };
  const meta = `<meta name="description" content="${h(arabic)}">
<meta name="description" lang="en" content="${h(english)}">
<link rel="canonical" href="${h(canonical)}">
<meta property="og:title" content="${h(`${brand} ${model}`)}">
<meta property="og:description" content="${h(arabic)}">
<meta property="og:type" content="product">
<script type="application/ld+json">${JSON.stringify(structured)}</script>`;

  const body = `
  <section class="page-head">
    <div>
      <h1>${h(brand)} ${h(model)}</h1>
      <p class="muted">${h(String(cars.length))} in stock from ${money(from)} · ${h(spec.BodyType || '')} · ${h(spec.Fuel || '')} · ${h(spec.Transmission || '')}</p>
    </div>
    <div class="page-actions"><a class="btn btn-ghost" href="/cars?brand=${encodeURIComponent(brand)}&model=${encodeURIComponent(model)}">All filters for this model</a></div>
  </section>
  <div class="car-grid">${cars.map(ui.carCard).join('')}</div>
  <section class="section card">
    <h2>About the ${h(brand)} ${h(model)}</h2>
    <p>${h(english)}</p>
    <p dir="rtl" lang="ar">${h(arabic)}</p>
  </section>`;
  return ctx.html(ui.layout(ctx, { title: `${brand} ${model}`, body, meta }));
}

function sitemap(ctx) {
  const db = ctx.db;
  const base = publicBase(ctx);
  const urls = [`${base}/`, `${base}/cars`, `${base}/branches`, `${base}/chat`, `${base}/trade-in`, `${base}/import-request`];
  for (const row of db.prepare('SELECT Slug FROM BranchDetail WHERE IsPublic = 1').all()) {
    urls.push(`${base}/b/${row.Slug}`);
  }
  for (const row of db.prepare('SELECT DISTINCT Brand, Model FROM Car').all()) {
    urls.push(`${base}/models/${encodeURIComponent(row.Brand)}/${encodeURIComponent(row.Model)}`);
  }
  for (const row of db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 5000").all()) {
    urls.push(`${base}/cars/${row.CarID}`);
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${h(url)}</loc></url>`).join('\n')}
</urlset>`;
  return { kind: 'text', status: 200, body, headers: { 'Content-Type': 'application/xml; charset=utf-8' } };
}

function robots(ctx) {
  const base = publicBase(ctx);
  const body = `User-agent: *
Disallow: /staff
Disallow: /admin
Disallow: /account
Disallow: /api
Allow: /

Sitemap: ${base}/sitemap.xml
`;
  return { kind: 'text', status: 200, body, headers: { 'Content-Type': 'text/plain; charset=utf-8' } };
}

module.exports = function registerSeo(app) {
  app.get('/models/:brand/:model', modelPage);
  app.get('/sitemap.xml', sitemap);
  app.get('/robots.txt', robots);
};

module.exports.slugOf = slugOf;
