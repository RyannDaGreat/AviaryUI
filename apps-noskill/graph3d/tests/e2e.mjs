// End-to-end test: drives the built/dev app like a user. Usage: node tests/e2e.mjs [baseUrl]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, watch, sleep } from './helpers.mjs';

function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal) return i.address;
  return 'localhost';
}
const PORT = process.env.PORT || '49610';
const LAN = process.argv[2] || `http://${lanIp()}:${PORT}/`;
const LOCAL = LAN.replace(/\/\/[^/:]+/, '//localhost');
const DL = fs.mkdtempSync(path.join(os.tmpdir(), 'pg3d-dl-'));
fs.mkdirSync('shots', { recursive: true });

const results = [];
const consoleLog = [];
async function step(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log('  ✓', name);
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log('  ✗', name, '\n     ', e.message.split('\n')[0]);
  }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };

async function waitFile(dir, pattern, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const f = fs.readdirSync(dir).find((n) => pattern.test(n) && !n.endsWith('.crdownload'));
    if (f) { await sleep(150); return path.join(dir, f); }
    await sleep(100);
  }
  throw new Error('download not found: ' + pattern);
}
const clean = (dir) => fs.readdirSync(dir).forEach((f) => fs.rmSync(path.join(dir, f)));

const tris = (page) => page.$eval('[data-testid=tri-count]', (e) => parseInt(e.textContent.replace(/[^\d]/g, ''), 10));
const rowCount = (page) => page.$$eval('[data-row]', (e) => e.length);
const waitTris = async (page, min = 1, ms = 9000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if ((await tris(page)) >= min) return; await sleep(150); }
  throw new Error('no triangles drawn');
};
async function menu(page, label, item) {
  await page.evaluate((l) => [...document.querySelectorAll('.menu-btn')].find((b) => b.textContent.trim() === l).click(), label);
  await sleep(120);
  if (item) {
    await page.evaluate((it) => [...document.querySelectorAll('.menu-item')].find((b) => b.textContent.trim().startsWith(it)).click(), item);
    await sleep(150);
  }
}
async function typeInRow(page, idx, text) {
  const sel = `[data-row]:nth-of-type(${idx + 1}) input.expr`;
  const inputs = await page.$$('input.expr');
  const el = inputs[idx];
  await el.click();
  await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(text, { delay: 4 });
  await sleep(250);
  void sel;
}
const kindOf = async (page, idx, want) => {
  // the engine analyses on animation frames (slow with software GL), so poll briefly for the wanted kind
  const t0 = Date.now();
  let k = '';
  for (;;) {
    k = await page.$$eval('[data-row]', (rows, i) => (rows[i] ? rows[i].dataset.kind : 'missing'), idx);
    if (!want || k === want || Date.now() - t0 > 5000) return k;
    await sleep(100);
  }
};
const until = async (fn, ms = 4000) => {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) return v;
    await sleep(100);
  }
};
const docOf = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__pg3d.app.doc)));

const browser = await launch();
try {
  // ------------------------------------------------------------------ LAN (insecure context) run
  console.log('\n== plain http from LAN:', LAN);
  const page = await browser.newPage();
  watch(page, consoleLog);
  const client = await page.createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await page.goto(LAN, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });

  await step('start screen shows with at least 6 demo cards', async () => {
    await page.waitForSelector('[data-testid=start-dialog]', { timeout: 8000 });
    const n = await page.$$eval('[data-demo]', (e) => e.length);
    assert(n >= 6, 'cards: ' + n);
    await sleep(1500);
    await page.screenshot({ path: 'shots/e2e-start.png' });
  });
  await step('page is NOT a secure context and says so', async () => {
    const sec = await page.evaluate(() => window.isSecureContext);
    if (LAN.includes('localhost')) return;
    assert(sec === false, 'expected insecure context on LAN ip');
    const chip = await page.$$eval('.statusbar .chip', (e) => e.map((x) => x.textContent).join('|'));
    assert(/http/.test(chip), 'status chip: ' + chip);
  });
  await step('Penguin Suite link goes to ../../', async () => {
    const href = await page.$eval('a.suite-link', (a) => a.getAttribute('href'));
    assert(href === '../../', href);
    const text = await page.$eval('a.suite-link', (a) => a.textContent);
    assert(/Penguin Suite/.test(text), text);
  });

  const demoIds = await page.$$eval('[data-demo]', (e) => e.map((x) => x.dataset.demo));
  await step('open every demo (first from the start screen, rest via the Demos menu)', async () => {
    for (let i = 0; i < demoIds.length; i++) {
      const id = demoIds[i];
      if (i === 0) await page.click(`[data-demo="${id}"]`);
      else {
        await menu(page, 'Demos');
        await page.evaluate((idx) => document.querySelectorAll('.menu-item')[idx].click(), i);
      }
      await waitTris(page, 1, 12000);
      await sleep(1100);
      const rows = await rowCount(page);
      const errs = await page.$$eval('[data-kind=error]', (e) => e.length);
      assert(rows >= 2, id + ' rows ' + rows);
      assert(errs === 0, id + ' has ' + errs + ' error rows');
      await page.screenshot({ path: `shots/e2e-demo-${id}.png` });
    }
  });

  await step('menus open, close with Esc, and list their commands', async () => {
    for (const m of ['File', 'Edit', 'View', 'Demos', 'Help']) {
      await page.evaluate((l) => [...document.querySelectorAll('.menu-btn')].find((b) => b.textContent.trim() === l).click(), m);
      await sleep(120);
      const n = await page.$$eval('.menu .menu-item', (e) => e.length);
      assert(n >= 4, m + ' items ' + n);
      if (m === 'View') await page.screenshot({ path: 'shots/e2e-menu-view.png' });
      await page.keyboard.press('Escape');
      await sleep(80);
      assert((await page.$('.menu')) === null, m + ' did not close');
    }
  });
  await step('shortcuts dialog opens with ? and closes with Esc', async () => {
    await page.keyboard.press('?');
    await page.waitForSelector('table.keys');
    await page.screenshot({ path: 'shots/e2e-shortcuts.png' });
    await page.keyboard.press('Escape');
    await sleep(100);
    assert((await page.$('.dialog')) === null, 'dialog still open');
  });
  await step('syntax guide dialog inserts an example row', async () => {
    await menu(page, 'Help', 'Expression syntax guide');
    await page.waitForSelector('.syntax-row');
    const before = await rowCount(page);
    await page.click('.syntax-row .btn');
    await sleep(200);
    assert((await rowCount(page)) === before + 1, 'row not inserted');
  });

  // ------------------------------------------------------------------ editing
  await step('New graph, then type expressions of every kind', async () => {
    await menu(page, 'File', 'New graph');
    await sleep(300);
    await typeInRow(page, 0, 'z = x*y/3');
    assert((await kindOf(page, 0)) === 'explicit', 'kind ' + (await kindOf(page, 0)));
    await waitTris(page, 100);
    const specs = [
      ['(cos(t), sin(t), t/3); t in [0, 6*pi]', 'curve'],
      ['x^2 + y^2 + z^2 = 9', 'implicit'],
      ['((2 + cos(v))*cos(u), (2 + cos(v))*sin(u), sin(v))', 'surface'],
      ['field(-y, x, 0.2)', 'field'],
      ['rho = 2 + sin(5*phi)', 'sphsurf'],
      ['r = 3*sin(5*theta)', 'polarcurve'],
      ['z = r*cos(2*theta)', 'polarsurf'],
      ['(1, 2, 3)', 'points'],
      ['line((0,0,0), (1,2,3), (3,0,1))', 'line'],
      ['ode((-y, x, 0.2), (2, 0, -3), 20)', 'ode'],
      ['tube((2cos(t), 2sin(t), sin(3t)), 0.25); t in [0, 2*pi]', 'tube'],
      ['a = 2', 'slider'],
      ['f(x, y) = x*y', 'func'],
      ['2 + 3*4', 'value'],
      ['# hello', 'note'],
    ];
    for (let i = 0; i < specs.length; i++) {
      await page.keyboard.press('Enter');
      await sleep(120);
      await page.keyboard.type(specs[i][0], { delay: 3 });
      await sleep(200);
      const k = await kindOf(page, i + 1, specs[i][1]);
      const em = k === 'error' ? await page.$$eval('[data-row]', (r, j) => r[j].querySelector('.errmsg').textContent + ' / ' + r[j].querySelector('input.expr').value, i + 1) : '';
      assert(k === specs[i][1], `${specs[i][0]} → ${k} ${em}, wanted ${specs[i][1]}`);
    }
    await sleep(1500);
    const katex = await page.$$eval('.katex', (e) => e.length);
    assert(katex >= 10, 'pretty math rendered: ' + katex);
    const val = await page.$$eval('.value', (e) => e.map((x) => x.textContent).join(','));
    assert(/= 14/.test(val), 'value row: ' + val);
    await page.screenshot({ path: 'shots/e2e-kinds.png' });
  });
  await step('errors are explained and unknown variables get a one-click slider', async () => {
    await page.keyboard.press('Enter');
    await page.keyboard.type('z = k*x', { delay: 3 });
    await sleep(300);
    const n = await rowCount(page);
    assert((await kindOf(page, n - 1, 'error')) === 'error', 'no error row');
    const msg = await page.$eval('[data-kind=error] .errmsg', (e) => e.textContent);
    assert(/Unknown variable ‘k’/.test(msg), msg);
    await page.evaluate(() => [...document.querySelectorAll('[data-kind=error] .errmsg .btn')][0].click());
    await sleep(500);
    assert((await kindOf(page, n - 1, 'explicit')) === 'explicit', 'row did not recover after adding slider');
    const lastInput = (await page.$$('input.expr'))[n - 1];
    await lastInput.click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await sleep(200);
    await page.keyboard.type('z = sin(', { delay: 3 });
    await sleep(250);
    // the new row is inserted directly below row n-1 (above the slider the quick-fix added)
    assert((await kindOf(page, n, 'error')) === 'error', 'syntax error not reported: ' + (await kindOf(page, n)));
    assert((await kindOf(page, n + 1)) === 'slider', 'quick-fix slider missing');
    await page.screenshot({ path: 'shots/e2e-errors.png' });
  });
  await step('undo / redo (keyboard and buttons) restore expression text', async () => {
    await page.keyboard.press('Escape');
    await sleep(200);
    const before = (await docOf(page)).rows.length;
    await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
    await sleep(250);
    const mid = (await docOf(page)).rows.map((r) => r.text);
    await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('z'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
    await sleep(250);
    const after = (await docOf(page)).rows.map((r) => r.text);
    assert(mid.join('|') !== after.join('|'), 'undo had no effect');
    assert(after.length === before, 'redo restored row count');
    // button path
    await page.click('button[aria-label=Undo]');
    await sleep(200);
    const afterBtn = (await docOf(page)).rows.map((r) => r.text).join('|');
    assert(afterBtn === mid.join('|'), 'undo button');
    await page.click('button[aria-label=Redo]');
    await sleep(200);
  });
  await step('deleting a row and undoing it brings it back', async () => {
    const n0 = await rowCount(page);
    await page.evaluate(() => document.querySelectorAll('[data-row] .row-actions .btn[aria-label="Delete this row"]')[2].click());
    await sleep(200);
    assert((await rowCount(page)) === n0 - 1, 'delete failed');
    await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
    await sleep(250);
    assert((await rowCount(page)) === n0, 'undo of delete failed');
  });

  // ------------------------------------------------------------------ sliders
  await step('slider: drag with keyboard, then animate with play', async () => {
    const idx = await page.$$eval('[data-row]', (rows) => rows.findIndex((r) => r.dataset.kind === 'slider'));
    assert(idx >= 0, 'no slider row');
    const range = (await page.$$('[data-kind=slider] input[type=range]'))[0];
    const txt = async () => (await page.$$eval('input.expr', (e, i) => e[i].value, idx));
    const t0 = await txt();
    await range.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    await until(async () => (await txt()) !== t0, 4000);
    const t1 = await txt();
    assert(t0 !== t1, 'slider text did not change: ' + t0 + ' → ' + t1);
    await page.click('[data-kind=slider] .slider-ctl .btn');
    await sleep(900);
    const t2 = await txt();
    assert(t2 !== t1, 'animation did not run');
    await page.click('[data-kind=slider] .slider-ctl .btn');
    const t3 = await txt();
    await sleep(500);
    assert((await txt()) === t3, 'animation did not pause');
  });
  await step('Space plays and pauses all sliders', async () => {
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Space');
    await sleep(300);
    assert(await page.evaluate(() => window.__pg3d.app.ui.playing), 'not playing');
    await page.keyboard.press('Space');
    await sleep(200);
    assert(!(await page.evaluate(() => window.__pg3d.app.doc.rows.some((r) => r.slider && r.slider.playing))), 'still playing');
  });

  // ------------------------------------------------------------------ scene settings
  await step('scene panel: bounds, clip box and display toggles', async () => {
    await page.click('#tab-scene');
    await sleep(200);
    const xmax = (await page.$$('.bounds-grid input'))[1];
    await xmax.click();
    await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control');
    await page.keyboard.type('8');
    await page.keyboard.press('Tab');
    await sleep(300);
    assert((await docOf(page)).bounds.x[1] === 8, 'bounds not updated');
    await page.keyboard.press('Escape');
    await page.keyboard.press('c');
    await sleep(300);
    assert((await docOf(page)).clip.on === true, 'clip not enabled');
    await page.screenshot({ path: 'shots/e2e-scene-panel.png' });
    await page.keyboard.press('c');
    await page.keyboard.press('g'); await page.keyboard.press('a'); await page.keyboard.press('b');
    await sleep(200);
    const v = (await docOf(page)).view;
    assert(!v.grid && !v.axes && !v.box, 'view toggles: ' + JSON.stringify(v));
    await page.keyboard.press('g'); await page.keyboard.press('a'); await page.keyboard.press('b');
    // undo covers bounds
    await page.click('#tab-exprs');
  });
  await step('camera: view presets, reset and orbit keys change the camera', async () => {
    const pos = () => page.evaluate(() => window.__pg3d.scene.camera.position.toArray());
    const p0 = await pos();
    await page.keyboard.press('2'); await sleep(800);
    const p1 = await pos();
    assert(Math.hypot(...p1.map((v, i) => v - p0[i])) > 1, 'top view did not move camera');
    assert(p1[2] > 20, 'top view should be high on z: ' + p1);
    await page.keyboard.press('r'); await sleep(800);
    await page.keyboard.press('ArrowLeft'); await sleep(150);
    const p2 = await pos();
    assert(Math.hypot(...p2.map((v, i) => v - p1[i])) > 1, 'orbit key');
  });
  await step('mouse orbit and wheel zoom work', async () => {
    const box = await (await page.$('canvas')).boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const d0 = await page.evaluate(() => window.__pg3d.scene.camera.position.length());
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 120, cy + 40, { steps: 8 }); await page.mouse.up();
    await page.mouse.wheel({ deltaY: -400 });
    await sleep(500);
    const d1 = await page.evaluate(() => window.__pg3d.scene.camera.position.length());
    assert(d1 < d0 - 1, `zoom ${d0} → ${d1}`);
    await page.screenshot({ path: 'shots/e2e-orbit.png' });
  });
  await step('row settings: colour mode, contours, projections, quality', async () => {
    await menu(page, 'Demos');
    await page.evaluate(() => document.querySelectorAll('.menu-item')[0].click());
    await waitTris(page, 100);
    await sleep(800);
    await page.evaluate(() => document.querySelectorAll('[data-kind=explicit] .row-actions .btn')[0].click());
    await sleep(300);
    const sels = await page.$$('[data-kind=explicit] .settings select');
    assert(sels.length >= 4, 'settings selects ' + sels.length);
    await page.select('[data-kind=explicit] select[aria-label="Colour mode"]', 'custom');
    await sleep(200);
    await page.type('[data-kind=explicit] input[aria-label="Colour expression"]', 'sin(x*y)');
    await sleep(600);
    await page.select('[data-kind=explicit] select[aria-label="Colour map"]', 'turbo');
    await page.select('[data-kind=explicit] select[aria-label="Surface style"]', 'mesh');
    await sleep(600);
    await page.screenshot({ path: 'shots/e2e-row-settings.png' });
    const doc = await docOf(page);
    const r = doc.rows.find((x) => x.text.startsWith('z ='));
    assert(r.cmode === 'custom' && r.cexpr === 'sin(x*y)' && r.cmap === 'turbo' && r.style === 'mesh', JSON.stringify(r));
  });

  // ------------------------------------------------------------------ trace
  await step('trace: hover reports coordinates that satisfy z = a(x²−y²)/4', async () => {
    await menu(page, 'Demos');
    await page.evaluate(() => document.querySelectorAll('.menu-item')[0].click());
    await waitTris(page, 100);
    await sleep(800);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('t');
    await sleep(200);
    const box = await (await page.$('canvas')).boundingBox();
    // the first row of the saddle demo is `a = 1`, so z = (x^2 - y^2)/4
    let ok = false, lastTxt = '';
    for (const [fx, fy] of [[0.5, 0.55], [0.45, 0.62], [0.6, 0.6], [0.4, 0.5]]) {
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy, { steps: 4 });
      await sleep(350);
      const vals = await page.evaluate(() => ['x', 'y', 'z'].map((k) => document.querySelector(`[data-testid=trace-${k}]`)?.textContent));
      lastTxt = vals.join(',');
      if (vals.every((v) => v !== null && v !== undefined)) {
        const [x, y, z] = vals.map(parseFloat);
        // either the explicit surface, the curve or the point may be hit; accept surface hits
        const label = await page.$eval('.hud span[title]', (e) => e.title).catch(() => '');
        if (/^z =/.test(label)) { assert(Math.abs(z - (x * x - y * y) / 4) < 0.08, `z=${z} vs ${(x * x - y * y) / 4}`); ok = true; break; }
      }
    }
    assert(ok, 'never hit the surface: ' + lastTxt);
    await page.screenshot({ path: 'shots/e2e-trace.png' });
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.58);
    await sleep(200);
    assert(await page.evaluate(() => window.__pg3d.app.ui.traceLocked), 'click did not lock the trace');
    await page.keyboard.press('Enter');
    await sleep(200);
    assert((await page.evaluate(() => window.__pg3d.app.ui.pins.length)) === 1, 'pin failed');
    await page.keyboard.press('Escape');
    await page.keyboard.press('t');
  });
  await step('trace on a curve: arrow keys step along the Lorenz trajectory', async () => {
    await menu(page, 'Demos');
    await page.evaluate(() => [...document.querySelectorAll('.menu-item')].find((b) => /Lorenz/.test(b.textContent)).click());
    await waitTris(page, 1);
    await sleep(900);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    // find a screen position on the curve using the scene internals
    const pt = await page.evaluate(() => {
      const { scene } = window.__pg3d;
      const o = [...scene.objects.values()].find((x) => x.pickCurve);
      const c = o.pickCurve;
      const i = Math.floor(c.n * 0.35);
      const v = scene.camera.position.clone().set(c.positions[i * 3], c.positions[i * 3 + 1], c.positions[i * 3 + 2]);
      v.applyMatrix4(scene.dataGroup.matrixWorld).project(scene.camera);
      const r = scene.canvas.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
    });
    await page.keyboard.press('t');
    await page.mouse.move(pt.x + 1, pt.y + 1, { steps: 3 });
    await sleep(400);
    const hv = await page.evaluate(() => JSON.parse(JSON.stringify(window.__pg3d.app.ui.hover)));
    assert(hv && hv.kind === 'curve', 'did not hit the curve: ' + JSON.stringify(hv));
    await page.mouse.click(pt.x + 1, pt.y + 1);
    await sleep(150);
    await page.keyboard.press('ArrowRight'); await sleep(150);
    await page.keyboard.press('ArrowRight'); await sleep(150);
    const hv2 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__pg3d.app.ui.hover)));
    assert(hv2.index > hv.index, `index ${hv.index} → ${hv2.index}`);
    assert(hv2.t > hv.t, 't should grow');
    await page.screenshot({ path: 'shots/e2e-trace-curve.png' });
    await page.keyboard.press('Escape'); await page.keyboard.press('t');
  });

  // ------------------------------------------------------------------ exports (download fallback)
  await step('export PNG (download fallback on http)', async () => {
    clean(DL);
    await page.keyboard.press('p');
    await page.waitForSelector('[data-testid=do-png]');
    await page.screenshot({ path: 'shots/e2e-png-dialog.png' });
    await page.click('[data-testid=do-png]');
    const f = await waitFile(DL, /\.png$/);
    const b = fs.readFileSync(f);
    assert(b.slice(1, 4).toString() === 'PNG', 'not a PNG');
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
    assert(w > 1000 && h > 800, `png size ${w}x${h}`);
    fs.copyFileSync(f, 'shots/exported.png');
  });
  await step('export STL of a surface demo is a valid binary STL', async () => {
    clean(DL);
    await menu(page, 'Demos');
    await page.evaluate(() => [...document.querySelectorAll('.menu-item')].find((b) => /Torus knot/.test(b.textContent)).click());
    await waitTris(page, 1000);
    await sleep(500);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('m');
    await page.waitForSelector('[data-testid=do-stl]');
    await page.click('[data-testid=do-stl]');
    const f = await waitFile(DL, /\.stl$/);
    const b = fs.readFileSync(f);
    const n = b.readUInt32LE(80);
    assert(n > 1000, 'triangles ' + n);
    assert(b.length === 84 + n * 50, `size ${b.length} vs ${84 + n * 50}`);
    // all coordinates are finite and the largest extent is 80 mm
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const x = b.readFloatLE(84 + i * 50 + 12 + v * 12 + k * 4); assert(Number.isFinite(x), 'nan'); mn[k] = Math.min(mn[k], x); mx[k] = Math.max(mx[k], x); }
    const ext = Math.max(...mx.map((v, k) => v - mn[k]));
    assert(Math.abs(ext - 80) < 0.2, 'extent ' + ext);
    fs.copyFileSync(f, 'shots/exported.stl');
  });
  await step('STL export with nothing meshable explains why (no silent failure)', async () => {
    await menu(page, 'Demos');
    await page.evaluate(() => [...document.querySelectorAll('.menu-item')].find((b) => /Lorenz/.test(b.textContent)).click());
    await sleep(700);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('m');
    await page.waitForSelector('[data-testid=do-stl]');
    await page.click('[data-testid=do-stl]');
    await sleep(400);
    const t = await page.$$eval('[data-testid=toast]', (e) => e.map((x) => x.textContent).join('|'));
    assert(/no visible surface/i.test(t), 'toast: ' + t);
    await page.keyboard.press('Escape');
  });

  // ------------------------------------------------------------------ save / load (download + file chooser)
  await step('save to a file (download), edit, then load it back from the file chooser', async () => {
    clean(DL);
    await menu(page, 'Demos');
    await page.evaluate(() => [...document.querySelectorAll('.menu-item')].find((b) => /Gyroid/.test(b.textContent)).click());
    await sleep(500);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
    const f = await waitFile(DL, /\.json$/);
    const saved = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert(saved.app === 'penguin-graph-3d' && saved.doc.rows.length >= 3, 'saved json');
    assert(/Gyroid/.test(saved.doc.name), 'name saved');
    fs.copyFileSync(f, 'shots/saved-sample.json');
    // switch to a different document
    await menu(page, 'File', 'New graph');
    await sleep(300);
    assert(!/Gyroid/.test((await docOf(page)).name), 'new graph did not reset');
    const [chooser] = await Promise.all([page.waitForFileChooser(), page.keyboard.down('Control').then(() => page.keyboard.press('o')).then(() => page.keyboard.up('Control'))]);
    await chooser.accept([f]);
    await sleep(900);
    const d = await docOf(page);
    assert(/Gyroid/.test(d.name), 'loaded name ' + d.name);
    assert(d.clip.on === true, 'clip box restored');
    assert(d.rows.some((r) => /sin\(x\)\*cos\(y\)/.test(r.text)), 'rows restored');
    await waitTris(page, 100);
  });
  await step('loading a broken file shows an error and keeps the current graph', async () => {
    const bad = path.join(DL, 'bad.json');
    fs.writeFileSync(bad, '{ not json');
    const before = (await docOf(page)).name;
    const [chooser] = await Promise.all([page.waitForFileChooser(), menu(page, 'File', 'Open file')]);
    await chooser.accept([bad]);
    await sleep(500);
    const t = await page.$$eval('[data-testid=toast]', (e) => e.map((x) => x.textContent).join('|'));
    assert(/Could not open file/.test(t), 'toast: ' + t);
    assert((await docOf(page)).name === before, 'document changed after bad load');
    const bad2 = path.join(DL, 'bad2.json');
    fs.writeFileSync(bad2, JSON.stringify({ hello: 'world' }));
    const [c2] = await Promise.all([page.waitForFileChooser(), menu(page, 'File', 'Open file')]);
    await c2.accept([bad2]);
    await sleep(500);
    const t2 = await page.$$eval('[data-testid=toast]', (e) => e.map((x) => x.textContent).join('|'));
    assert(/no list of expressions/.test(t2), 'toast2: ' + t2);
  });
  await step('share link round-trips a document (clipboard-less fallback dialog)', async () => {
    await page.evaluate(() => { document.execCommand = () => false; });
    await menu(page, 'File', 'Copy share link');
    await sleep(400);
    let link = '';
    if (await page.$('textarea.share')) link = await page.$eval('textarea.share', (e) => e.value);
    else throw new Error('expected the manual-copy dialog on an insecure context');
    assert(/#doc=/.test(link), 'link ' + link.slice(0, 60));
    await page.keyboard.press('Escape');
    const p2 = await browser.newPage();
    watch(p2, consoleLog);
    await p2.goto(link, { waitUntil: 'load' });
    await sleep(1500);
    const name = await p2.evaluate(() => window.__pg3d.app.doc.name);
    assert(/Gyroid/.test(name), 'shared doc name ' + name);
    await p2.close();
  });

  // ------------------------------------------------------------------ theme & layout
  await step('light theme and a narrow phone layout render', async () => {
    await page.keyboard.press('Escape');
    await page.click('button[aria-label="Toggle light or dark theme"]');
    await sleep(900);
    assert((await page.evaluate(() => document.documentElement.dataset.theme)) === 'light', 'theme attr');
    await page.screenshot({ path: 'shots/e2e-light.png' });
    await page.setViewport({ width: 420, height: 800 });
    await sleep(900);
    await page.screenshot({ path: 'shots/e2e-narrow.png' });
    await page.setViewport({ width: 1440, height: 900 });
    await page.click('button[aria-label="Toggle light or dark theme"]');
    await sleep(500);
  });
  await step('autosave restores the last session after a reload', async () => {
    await sleep(900);
    await page.goto(LAN + '#nostart', { waitUntil: 'load' });
    await page.reload({ waitUntil: 'load' });
    await sleep(1500);
    const name = await page.evaluate(() => window.__pg3d.app.doc.name);
    assert(/Gyroid/.test(name), 'restored: ' + name);
  });
  await page.close();

  // ------------------------------------------------------------------ localhost: File System Access path (mocked picker)
  console.log('\n== secure context (localhost) with a mocked File System Access picker');
  const sp = await browser.newPage();
  watch(sp, consoleLog);
  await sp.evaluateOnNewDocument(() => {
    window.__fsa = { writes: [], opens: 0 };
    window.showSaveFilePicker = async (o) => {
      let data = null;
      return {
        name: o.suggestedName,
        createWritable: async () => ({ write: async (b) => { data = b; }, close: async () => { window.__fsa.writes.push({ name: o.suggestedName, type: data.type, size: data.size }); window.__fsa.last = data; } }),
      };
    };
    window.showOpenFilePicker = async () => {
      window.__fsa.opens++;
      return [{ name: 'mock.pgraph.json', getFile: async () => new File([window.__fsa.last], 'mock.pgraph.json') }];
    };
  });
  await sp.goto(LOCAL + '#demo=terrain', { waitUntil: 'load' });
  await sp.reload({ waitUntil: 'load' });
  await sleep(2500);
  await step('secure context: Save uses the picker and Open reads back through it', async () => {
    await sp.keyboard.down('Control'); await sp.keyboard.press('s'); await sp.keyboard.up('Control');
    await sleep(600);
    const w = await sp.evaluate(() => window.__fsa.writes);
    assert(w.length === 1 && /\.pgraph\.json$/.test(w[0].name), JSON.stringify(w));
    await menu(sp, 'File', 'New graph');
    await sleep(300);
    await sp.keyboard.down('Control'); await sp.keyboard.press('o'); await sp.keyboard.up('Control');
    await sleep(800);
    assert((await sp.evaluate(() => window.__fsa.opens)) === 1, 'picker not used');
    const name = await sp.evaluate(() => window.__pg3d.app.doc.name);
    assert(/terrain/i.test(name), 'name ' + name);
    const chip = await sp.$$eval('.statusbar .chip', (e) => e.map((x) => x.textContent).join('|'));
    assert(/file picker/.test(chip), chip);
  });
  await sp.close();

  // ------------------------------------------------------------------ keyboard-only creation
  const p3 = await browser.newPage();
  watch(p3, consoleLog);
  await p3.goto(LAN + '#nostart', { waitUntil: 'load' });
  await step('Templates menu adds a row of the chosen kind', async () => {
    await sleep(1500);
    await p3.evaluate(() => [...document.querySelectorAll('.addbar .btn')].find((b) => /Templates/.test(b.textContent)).click());
    await sleep(200);
    const before = await rowCount(p3);
    await p3.evaluate(() => [...document.querySelectorAll('.addbar .menu-item')].find((b) => /Vector field/.test(b.textContent)).click());
    await sleep(500);
    assert((await rowCount(p3)) === before + 1, 'template row');
    const kinds = await p3.$$eval('[data-row]', (r) => r.map((x) => x.dataset.kind));
    assert(kinds.includes('field'), kinds.join());
  });
  await p3.close();
} finally {
  await browser.close();
}

const bad = results.filter((r) => !r.ok);
const realErrors = consoleLog.filter((l) => !/favicon/.test(l));
console.log(`\n${results.length - bad.length}/${results.length} steps passed`);
if (realErrors.length) console.log('console problems:\n' + [...new Set(realErrors)].slice(0, 12).join('\n'));
else console.log('no console errors or warnings');
fs.writeFileSync('shots/e2e-results.json', JSON.stringify({ results, consoleLog: realErrors }, null, 2));
process.exit(bad.length ? 1 : 0);
