#!/usr/bin/env node
/**
 * Draws the app icons for the PWA (approved extra 23).
 *
 *   node scripts/pwa-icons.mjs
 *
 * The artwork is one SVG - the Auto Hub mark, a car silhouette on the brand
 * blue - rendered to PNG at the three sizes a phone asks for. Chrome does the
 * rendering, so there is no image library to install.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public/icons');
fs.mkdirSync(out, { recursive: true });

function artwork({ pad = 0, size = 512 } = {}) {
  const inner = 512 - pad * 2;
  const scale = inner / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1d4ed8"/>
      <stop offset="1" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="#0f172a"/>
  <g transform="translate(${pad} ${pad}) scale(${scale})">
    <rect x="26" y="26" width="460" height="460" rx="104" fill="url(#brand)"/>
    <path d="M136 300 L166 214 C172 196 188 186 206 186 L306 186 C324 186 340 196 346 214 L376 300"
          fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="120" y="296" width="272" height="58" rx="20" fill="#ffffff"/>
    <circle cx="176" cy="356" r="26" fill="#0f172a"/>
    <circle cx="336" cy="356" r="26" fill="#0f172a"/>
    <circle cx="176" cy="356" r="10" fill="#ffffff"/>
    <circle cx="336" cy="356" r="10" fill="#ffffff"/>
    <path d="M150 214 L206 214 M306 214 L362 214" stroke="#ffffff" stroke-width="18" stroke-linecap="round"/>
  </g>
</svg>`;
}

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();

async function render(file, size, options) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${artwork({ ...options, size })}</body></html>`,
    { waitUntil: 'load' },
  );
  const element = await page.$('svg');
  await element.screenshot({ path: path.join(out, file), omitBackground: true });
  console.log('public/icons/' + file, `${size}x${size}`);
}

await render('icon-192.png', 192);
await render('icon-512.png', 512);
// A maskable icon keeps its content inside the safe circle Android may crop to.
await render('icon-maskable-512.png', 512, { pad: 78 });
await browser.close();
