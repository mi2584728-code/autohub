'use strict';
/**
 * The address this install is served from, in one place.
 *
 * Four things need it and must agree: the canonical link on every page, the
 * sitemap, robots.txt and the QR code printed for a car. They disagreed once -
 * the canonical link said https while the QR code still encoded http - and the
 * QR is the one of the four that ends up on paper, where it cannot be corrected
 * afterwards.
 *
 * AUTOHUB_PUBLIC_URL wins when it is set: a branch printing a stack of stickers
 * needs the address those stickers will be scanned at next month, not the host
 * some request happened to arrive on. Otherwise the request's own host decides,
 * and the scheme comes from the proxy header when there is one, because Render
 * terminates TLS in front of the app and the app itself only ever sees http. A
 * local development host is the only one that answers http.
 */
function publicBase(ctx) {
  const configured = String(process.env.AUTOHUB_PUBLIC_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (configured) return configured;
  const headers = (ctx && ctx.req && ctx.req.headers) || {};
  const host = String(headers.host || 'localhost:3000').replace(/[^A-Za-z0-9.:-]/g, '');
  const forwarded = String(headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = forwarded === 'https' || forwarded === 'http' ? forwarded : local ? 'http' : 'https';
  return `${proto}://${host}`;
}

module.exports = { publicBase };
