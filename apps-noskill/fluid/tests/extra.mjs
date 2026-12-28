// Extra scenarios: LAN/insecure origin, FS Access API stub, WebGL failure screen, resize, drag&drop, right-click, small screens.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { launch, openPage, sleep, OUT } from './util.mjs';

const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(cond ? 'PASS' : 'FAIL', name, extra); };
const BASE = process.env.PF_URL || 'http://localhost:49530/';
const LAN = process.env.PF_LAN || '';
const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-dl2-'));
const frames = (page, n = 3) => page.evaluate(async (n) => {
  const s = window.__pf.sim; const f0 = s.frame; const t0 = performance.now();
  while (s.frame < f0 + n && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 30));
}, n);

const browser = await launch();
try {
  const cdp = await browser.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });

  // ---- 1. insecure LAN origin ----
  if (LAN) {
    const { page, errors } = await openPage(browser, LAN);
    const info = await page.evaluate(() => ({ secure: window.isSecureContext, picker: typeof window.showSaveFilePicker, app: window.__pf.app.secure }));
    ok('LAN origin is insecure context', info.secure === false, JSON.stringify(info));
    ok('no save picker on insecure origin', info.picker === 'undefined');
    await page.evaluate(() => { window.__pf.app.ui.start = false; });
    await frames(page, 3);
    ok('insecure notice toast shown', await page.evaluate(() => !!window.__pf.app.ui.toast && /http/i.test(window.__pf.app.ui.toast.msg)), await page.evaluate(() => window.__pf.app.ui.toast && window.__pf.app.ui.toast.msg));
    ok('http badge in stats', !!(await page.$('.stats .tag.warn')));
    await page.screenshot({ path: OUT + 'extra-lan.png' });
    await page.click('[data-testid="menu-file"]');
    const note = await page.$eval('.drop .note', (n) => n.textContent);
    ok('file menu explains download fallback', /download/i.test(note), note);
    await page.click('[data-testid="file-save"]');
    const t0 = Date.now(); let f = null;
    while (Date.now() - t0 < 25000 && !f) { f = fs.readdirSync(dl).find((n) => n.endsWith('.pfluid')); await sleep(300); }
    ok('save over LAN http falls back to download', !!f);
    ok('LAN page has no console errors', errors.length === 0, errors.join('|'));
    await page.close();
  } else console.log('SKIP LAN (set PF_LAN)');

  // ---- 2. FS Access API stub: picker path is used when it exists ----
  {
    const { page, errors } = await openPage(browser);
    await page.evaluate(() => { window.__pf.app.ui.start = false; });
    await page.evaluate(() => {
      window.__saved = [];
      window.showSaveFilePicker = async (opts) => ({ name: opts.suggestedName, createWritable: async () => { const chunks = []; return { write: async (b) => chunks.push(b), close: async () => { window.__saved.push({ name: opts.suggestedName, size: chunks.reduce((s, c) => s + c.size, 0) }); } }; } });
    });
    await frames(page, 2);
    await page.click('[data-testid="menu-file"]');
    await page.click('[data-testid="file-save"]');
    await page.waitForFunction(() => window.__saved.length > 0, { timeout: 20000 });
    const s = await page.evaluate(() => window.__saved[0]);
    ok('File System Access picker used for scene save', s.name.endsWith('.pfluid') && s.size > 1000, JSON.stringify(s));
    ok('toast mentions saved file', await page.evaluate(() => /saved to/.test(window.__pf.app.ui.toast.msg)));
    // cancelled picker -> no crash, informative toast
    await page.evaluate(() => { window.showSaveFilePicker = async () => { const e = new Error('cancel'); e.name = 'AbortError'; throw e; }; });
    await page.click('[data-testid="menu-file"]');
    await page.click('[data-testid="file-save"]');
    await page.waitForFunction(() => /cancelled/i.test(window.__pf.app.ui.toast ? window.__pf.app.ui.toast.msg : ''), { timeout: 20000 });
    ok('cancelled save is reported', true);
    ok('picker run: no console errors', errors.length === 0, errors.join('|'));
    await page.close();
  }

  // ---- 3. right click removes emitter, drag&drop image, resize ----
  {
    const { page, errors } = await openPage(browser);
    await page.evaluate(() => { window.__pf.app.ui.start = false; window.showSaveFilePicker = undefined; });
    await page.evaluate(() => { const a = window.__pf.app; a.params.res.sim = 96; });
    await page.click('[data-testid="menu-demos"]');
    await page.click('[data-testid="demo-blank"]');
    await frames(page, 2);
    await page.keyboard.press('s'); await page.keyboard.press('x');
    const box = await page.$eval('[data-testid="sim-canvas"]', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    await page.mouse.click(box.x + box.w * 0.5, box.y + box.h * 0.6);
    ok('emitter placed by click', (await page.evaluate(() => window.__pf.sim.emitters.length)) === 1);
    await page.mouse.click(box.x + box.w * 0.5, box.y + box.h * 0.6, { button: 'right' });
    ok('right-click removes emitter', (await page.evaluate(() => window.__pf.sim.emitters.length)) === 0);
    await page.keyboard.press('x');

    // drag & drop of an image onto the page
    const dropped = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#e03'; g.fillRect(0, 0, 64, 64);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const file = new File([blob], 'dropped.png', { type: 'image/png' });
      const dt = new DataTransfer(); dt.items.add(file);
      window.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      return true;
    });
    await page.waitForSelector('[data-testid="import-dialog"]', { timeout: 10000 });
    ok('dropping an image opens the import dialog', dropped);
    await page.click('[data-testid="import-mode-1"]');
    await page.click('[data-testid="import-confirm"]');
    await frames(page, 2);
    const glow = await page.evaluate(() => { const f = window.__pf.sim.exportFields(); let s = 0; for (let i = 0; i < f.glow.length; i += 4) s += f.glow[i]; return s; });
    ok('light-mode import fills the glow layer', glow > 10000, String(glow));

    // resize keeps content, no errors
    const before = await page.evaluate(() => { const f = window.__pf.sim.exportFields(); let s = 0; for (let i = 0; i < f.glow.length; i += 4) s += f.glow[i]; return s / (f.dw * f.dh); });
    await page.setViewport({ width: 900, height: 700 });
    await sleep(1200); await frames(page, 3);
    const after = await page.evaluate(() => { const f = window.__pf.sim.exportFields(); let s = 0; for (let i = 0; i < f.glow.length; i += 4) s += f.glow[i]; return { v: s / (f.dw * f.dh), aspect: window.__pf.sim.aspect }; });
    ok('window resize keeps the fluid (resampled)', after.v > before * 0.4, `${before.toFixed(2)} -> ${after.v.toFixed(2)} aspect ${after.aspect.toFixed(2)}`);
    await page.screenshot({ path: OUT + 'extra-resized.png' });

    // phone-sized viewport layout
    await page.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true });
    await sleep(1000); await frames(page, 2);
    await page.screenshot({ path: OUT + 'extra-mobile.png' });
    ok('mobile layout renders', true);
    await page.evaluate(() => { window.__pf.app.ui.panel = true; });
    await sleep(300);
    await page.screenshot({ path: OUT + 'extra-mobile-panel.png' });
    ok('resize/drop/right-click: no console errors', errors.length === 0, errors.join('|'));
    await page.close();
  }

  // ---- 4. WebGL unavailable -> clear message, no blank page ----
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1000, height: 700 });
    await page.evaluateOnNewDocument(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { if (type === 'webgl2' || type === 'webgl') return null; return orig.call(this, type, ...a); };
    });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForSelector('[data-testid="error-screen"]', { timeout: 15000 });
    const msg = await page.$eval('[data-testid="error-screen"]', (e) => e.textContent);
    ok('WebGL failure shows an explanatory screen', /WebGL/.test(msg) && /can.t start/.test(msg), msg.slice(0, 120));
    await page.screenshot({ path: OUT + 'extra-nowebgl.png' });
    await page.close();
  }
} catch (e) {
  console.error('CRASH', e);
  ok('extra run completed', false, String(e));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log('FAILED:\n' + failed.map((f) => f.name + ' ' + f.extra).join('\n')); process.exitCode = 1; }
