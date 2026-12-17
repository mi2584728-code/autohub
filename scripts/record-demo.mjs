/**
 * 409: a short screen recording of the demo script.
 *
 * Drives a real Chrome over the DevTools protocol - no puppeteer - and keeps the
 * screencast frames it sends, so what lands in the file is the app drawing itself
 * rather than a slideshow of stills. ffmpeg then holds each frame for the time it
 * was on screen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { startApp, login, root, ACCOUNTS } from '../tests/helpers.mjs';

// The first argument that is not a flag is the file to write.
const positional = process.argv.slice(2).find((a) => !a.startsWith('--'));
const out = path.resolve(positional || path.join(root, 'docs', 'screenshots', 'autohub-demo.mp4'));
const W = 1280, H = 800;
const frames = '/tmp/demo-frames';
fs.rmSync(frames, { recursive: true, force: true });
fs.mkdirSync(frames, { recursive: true });

const app = await startApp();
// The cold-start strip is tied to the first 90 seconds after the process starts,
// and it is honest there: it says the server just woke up. It does not belong in
// a recording of the demo, so the recorder warms the app first and waits that
// window out. --warm=90 does it; without the flag it records at once.
const warm = Number((process.argv.find((a) => a.startsWith('--warm=')) || '').split('=')[1] || 0);
if (warm > 0) {
  await fetch(`${app.base}/`);
  console.log(`warming the app for ${warm}s so the cold-start strip is gone`);
  await new Promise((r) => setTimeout(r, warm * 1000));
}
const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
const cookie = (admin.jar && [...admin.jar].map(([k, v]) => `${k}=${v}`).join('; ')) || '';

const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=9223', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 60; i += 1) {
  try {
    const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
    const page = list.find((t) => t.type === 'page');
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
  } catch {}
  await sleep(250);
}
if (!ws) { chrome.kill(); await app.close(); throw new Error('chrome did not open a debugging port'); }
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

let next = 0;
const waiting = new Map();
const shots = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg.result || {}); waiting.delete(msg.id); return; }
  if (msg.method === 'Page.screencastFrame') {
    const file = path.join(frames, `f${String(shots.length).padStart(5, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(msg.params.data, 'base64'));
    shots.push({ file, at: Date.now() });
    send('Page.screencastFrameAck', { sessionId: msg.params.sessionId });
  }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++next;
  waiting.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});

await send('Page.enable');
await send('Network.enable');
if (cookie) {
  for (const pair of cookie.split('; ')) {
    const [name, ...rest] = pair.split('=');
    await send('Network.setCookie', { name, value: rest.join('='), domain: '127.0.0.1', path: '/' });
  }
}
await send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

const hold = async (ms, scroll = 0) => {
  await sleep(ms);
  if (scroll) {
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: scroll });
    await sleep(900);
  }
};
const open = async (url, ms = 2600, scroll = 0) => {
  await send('Page.navigate', { url: `${app.base}${url}` });
  await hold(Math.min(ms, 900));
  await dismissTour();
  await hold(Math.max(0, ms - 900), scroll);
};
// The first-visit tour covers the catalogue; a recording of the demo script
// should not spend its first ten seconds behind it.
const dismissTour = async () => {
  await send('Runtime.evaluate', { expression: `
    (() => {
      const skip = document.getElementById('ah-tour-skip');
      if (skip) { skip.click(); return 'dismissed'; }
      return 'none';
    })()` });
  await sleep(600);
};

const catalogue = await (await admin.request('/cars')).text();
const brandHref = (catalogue.match(/href="(\/cars\?[^"]*brand=[^"]*)"/) || [])[1] || '/cars?brand=Toyota';
const carHref = (catalogue.match(/href="(\/cars\/\d+)"/) || [])[1] || '/cars/1';

// The beats of docs/DEMO-SCRIPT.md, in its order.
await open('/', 2200);
// 303 keeps the tour in localStorage; a recording does not need it twice.
await send('Runtime.evaluate', { expression: `localStorage.setItem('ah-tour-done','1')` });
await send('Page.reload', {});
await sleep(1200);
await open('/cars', 2600, 320);
await open(brandHref, 2400, 260);
await open(carHref, 2800, 420);
await open('/branches', 2200, 200);
await open('/staff', 2600, 260);
await open('/staff/reports', 2600, 300);
await hold(1200);

await send('Page.stopScreencast');
ws.close();
chrome.kill();
await app.close();

if (shots.length < 5) throw new Error(`only ${shots.length} frames captured`);
// Each frame holds until the next arrived; the last one holds for a second.
const list = [];
let total = 0;
for (let i = 0; i < shots.length; i += 1) {
  const span = i + 1 < shots.length ? Math.max(0.04, (shots[i + 1].at - shots[i].at) / 1000) : 1;
  list.push(`file '${shots[i].file}'`, `duration ${span.toFixed(3)}`);
  total += span;
}
fs.writeFileSync('/tmp/demo-frames.txt', `${list.join('\n')}\n`);
execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', '/tmp/demo-frames.txt',
  '-vf', 'fps=12,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-movflags', '+faststart', out], { stdio: 'ignore', timeout: 300000 });
console.log(`frames ${shots.length}, ${total.toFixed(1)}s, wrote ${out}`);
