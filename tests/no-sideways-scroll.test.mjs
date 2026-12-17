import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';
import { execFileSync } from 'node:child_process';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * A page that scrolls sideways at phone width is broken, and it is invisible in
 * a desktop capture: the Arabic security page had a horizontal scrollbar for
 * exactly that reason, because the sidebar's search field would not shrink and
 * the Arabic text made it wider than the screen.
 *
 * This measures the real thing in a real browser: the page is put in a 390px
 * frame, the document's scrollWidth is read against its clientWidth, and any
 * page wider than the screen fails. Chrome is needed for that, so the test skips
 * itself on a machine without it rather than failing for the wrong reason.
 */
const CHROME = (() => {
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      execFileSync('which', [name], { stdio: 'ignore' });
      return name;
    } catch (err) {
      /* try the next one */
    }
  }
  return null;
})();

const PAGES = ['/', '/cars', '/login', '/staff/activity', '/staff/stock-ageing', '/admin/security', '/admin/status', '/staff/changelog'];

const FRAME = `<!doctype html><html><body style="margin:0">
<iframe id="f" src="PAGE" style="width:390px;height:844px;border:0"></iframe>
<div id="ovf">pending</div>
<script>window.addEventListener('load', function () {
  setTimeout(function () {
    var doc = document.getElementById('f').contentDocument;
    var d = doc.documentElement;
    /* A wide table is meant to scroll inside its own card. Everything else that
       scrolls sideways is a layout that did not fit: the sidebar's search field
       was one, and its scrollbar was drawn under the header where nobody would
       think to look for the cause. */
    var guilty = [];
    doc.querySelectorAll('*').forEach(function (el) {
      var style = doc.defaultView.getComputedStyle(el);
      if (style.overflowX !== 'auto' && style.overflowX !== 'scroll') return;
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (el.closest('.table-wrap')) return;
      guilty.push(el.tagName + '.' + String(el.className || '').split(' ')[0] + ' ' + el.scrollWidth + ' in ' + el.clientWidth);
    });
    document.getElementById('ovf').textContent = 'OVF ' + d.scrollWidth + ' ' + d.clientWidth + ' ' + guilty.slice(0, 4).join(' ; ');
  }, 500);
});</script></body></html>`;

test('no page scrolls sideways at phone width, in either language', async (t) => {
  if (!CHROME) {
    t.skip('no Chrome on this machine, so the layout cannot be measured here');
    return;
  }
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
  const js = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');
  const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'ah-ovf-'));

  for (const lang of ['ar', 'en']) {
    await admin.request(`/language?lang=${lang}&next=%2F`);
    for (const path of PAGES) {
      /* One retry: while the browser runs, the keep-alive connection the test
         client holds can be closed under it, and that is not a layout problem. */
      /* Three tries, not two: while Chrome runs, the keep-alive connection the
         test client holds can be closed under it, and under a loaded machine that
         can happen twice in a row. A closed socket is not a layout problem, and a
         layout test that fails for it teaches people to ignore the gate. */
      let html;
      for (let attempt = 1; ; attempt += 1) {
        try {
          html = await (await admin.request(path)).text();
          break;
        } catch (err) {
          if (attempt >= 3) throw err;
          await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
        }
      }
      const page = html
        .replace(/<link rel="stylesheet" href="\/assets\/styles\.css[^"]*">/, `<style>${css}</style>`)
        .replace(/<script src="\/assets\/app\.js[^"]*" defer><\/script>/, `<script>${js}</script>`);
      fs.writeFileSync(nodePath.join(dir, 'page.html'), page);
      fs.writeFileSync(nodePath.join(dir, 'frame.html'), FRAME.replace('PAGE', 'page.html'));
      /* Its own profile directory, so a browser started by another test at the
         same moment cannot take the default one, and one retry: a reading that
         has not landed yet is not a layout that fits. */
      const read = () =>
        execFileSync(
          CHROME,
          ['--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', `--user-data-dir=${nodePath.join(dir, 'profile')}`, '--window-size=520,1000', '--virtual-time-budget=8000', '--dump-dom', `file://${nodePath.join(dir, 'frame.html')}`],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 },
        );
      let dom = read();
      if (!/OVF (\d+)/.test(dom)) dom = read();
      const m = /OVF (\d+) (\d+) ?([^<]*)/.exec(dom);
      assert.ok(m, `${path} (${lang}) gave no reading`);
      const [scroll, client] = [Number(m[1]), Number(m[2])];
      const guilty = (m[3] || '').trim();
      assert.ok(scroll <= client, `${path} scrolls sideways in ${lang} at 390: ${scroll} wide in a ${client} box`);
      assert.equal(guilty, '', `${path} (${lang}) has a box that scrolls sideways at 390: ${guilty}`);
    }
  }
  fs.rmSync(dir, { recursive: true, force: true });
});
