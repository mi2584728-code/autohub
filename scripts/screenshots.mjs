#!/usr/bin/env node
/**
 * 310: a picture of every page, kept in the repository.
 *
 *   node scripts/screenshots.mjs
 *
 * The assignment report needs the console and the shop as they actually look,
 * not as somebody remembers them. This starts the app on a fresh database,
 * signs in, and writes one 1440-wide PNG per page into docs/screenshots/, plus
 * docs/screenshots/README.md listing what each picture is.
 *
 * Chrome does the rendering, the same way scripts/pwa-icons.mjs draws the icons,
 * so there is no image library to install: the page is fetched, its stylesheet
 * and script are inlined, and Chrome screenshots the file.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startApp, login, client, ACCOUNTS } from '../tests/helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs/screenshots');
fs.mkdirSync(out, { recursive: true });
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-shots-'));

const SHOP = [
  ['/', 'shop-home', 'The shop front'],
  ['/cars', 'shop-cars', 'Every car in stock'],
  ['/branches', 'shop-branches', 'The branches'],
  ['/login', 'shop-login', 'Signing in'],
];

const CONSOLE = [
  ['/staff', 'console-dashboard', 'The dashboard'],
  ['/staff/cars', 'console-cars', 'The car list'],
  ['/staff/customers', 'console-customers', 'Customers'],
  ['/staff/parts', 'console-parts', 'Parts stock'],
  ['/staff/activity', 'console-activity', 'The activity log'],
  ['/staff/reports', 'console-reports', 'Every report'],
  ['/staff/inventory', 'console-inventory', 'Stock across branches'],
  ['/staff/stock-ageing', 'console-stock-ageing', 'What has been standing'],
  ['/staff/data-health', 'console-data-health', 'The gaps in the records'],
  ['/staff/purchase-orders', 'console-purchase-orders', 'Purchase orders'],
  ['/staff/suppliers', 'console-suppliers', 'Suppliers'],
  ['/staff/test-drives', 'console-test-drives', 'Test drives'],
  ['/staff/sales', 'console-sales', 'Sales'],
  ['/staff/maintenance', 'console-service', 'The workshop'],
  ['/staff/calendar', 'console-calendar', 'The week ahead'],
  ['/staff/search?q=Corolla', 'console-search', 'The console search'],
  ['/staff/owner', 'console-owner', 'The owner view'],
  ['/admin/users', 'admin-users', 'Accounts'],
  ['/admin/branches', 'admin-branches', 'Branches'],
];

const inline = (html) =>
  html
    .replace(/<link rel="stylesheet" href="\/assets\/styles\.css[^"]*">/, `<style>${css}</style>`)
    .replace(/<script src="\/assets\/app\.js[^"]*" defer><\/script>/, `<script>${js}</script>`);

const app = await startApp();
const rows = [];
const shot = async (session, url, file, caption) => {
  /* Chrome occasionally drops a page mid-load; one retry turns that into a
     pause instead of a half-written folder. */
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const html = await (await session.request(url)).text();
      const file_path = path.join(tmp, `${file}.html`);
      fs.writeFileSync(file_path, inline(html));
      execFileSync(
        'google-chrome',
        ['--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1440,1000',
          `--screenshot=${path.join(out, `${file}.png`)}`, `file://${file_path}`],
        { stdio: 'ignore', timeout: 60000 },
      );
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  console.log(`docs/screenshots/${file}.png  ${caption}`);
  rows.push(`| \`${file}.png\` | ${caption} | \`${url}\` |`);
};

for (const [url, file, caption] of SHOP) await shot(client(app.base), url, file, caption);
const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
for (const [url, file, caption] of CONSOLE) await shot(admin, url, file, caption);
await app.close();

fs.writeFileSync(
  path.join(out, 'README.md'),
  `# Screenshots\n\nEvery page of the app as it renders on a 1440-wide screen, written by\n\`node scripts/screenshots.mjs\`. The console pictures are taken signed in as the\nadministrator, so every menu entry is open.\n\n| Picture | What it is | Page |\n| --- | --- | --- |\n${rows.join('\n')}\n`,
);
console.log(`\n${rows.length} pictures and docs/screenshots/README.md`);
