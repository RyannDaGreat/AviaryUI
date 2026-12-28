// End-to-end UI test: drives the built/dev app like a user in headless Chrome.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { launch, openPage, sleep, shot, URL_BASE, OUT } from './util.mjs';

const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(cond ? 'PASS' : 'FAIL', name, extra); };
const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-dl-'));

async function waitFile(ext, timeout = 20000, before = new Set()) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const f = fs.readdirSync(dl).find((n) => n.endsWith(ext) && !n.endsWith('.crdownload') && !before.has(n));
    if (f) { await sleep(300); return path.join(dl, f); }
    await sleep(200);
  }
  return null;
}
const frames = (page, n = 3) => page.evaluate(async (n) => {
  const s = window.__pf.sim; const f0 = s.frame; const t0 = performance.now();
  while (s.frame < f0 + n && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 30));
  return s.frame - f0;
}, n);
const stats = (page) => page.evaluate(() => {
  const f = window.__pf.sim.exportFields();
  const sum = (a, step = 4, off = 0) => { let s = 0; for (let i = off; i < a.length; i += step) s += a[i]; return Math.round(s); };
  return { ink: sum(f.ink, 4, 0) + sum(f.ink, 4, 1) + sum(f.ink, 4, 2), smoke: sum(f.ink, 4, 3), glow: sum(f.glow, 4, 0) + sum(f.glow, 4, 1) + sum(f.glow, 4, 2), temp: sum(f.glow, 4, 3), walls: sum(f.walls, 4, 0) };
});
const canvasBox = (page) => page.$eval('[data-testid="sim-canvas"]', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
async function stroke(page, pts, { steps = 8, hold = 0 } = {}) {
  const b = await canvasBox(page);
  const P = pts.map(([u, v]) => [b.x + u * b.w, b.y + v * b.h]);
  await page.mouse.move(P[0][0], P[0][1]);
  await page.mouse.down();
  for (let i = 1; i < P.length; i++) await page.mouse.move(P[i][0], P[i][1], { steps });
  if (hold) await sleep(hold);
  await page.mouse.up();
}

const browser = await launch();
try {
  const browserCdp = await browser.target().createCDPSession();
  await browserCdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });

  const { page, errors } = await openPage(browser);
  // use the download fallback path in this run (picker tested separately)
  await page.evaluate(() => { window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; });

  // ---------- start screen ----------
  ok('start screen visible', await page.$('[data-testid="start-screen"]'));
  const cards = await page.$$('[data-testid^="start-"][class*="card"], .card');
  ok('start screen lists >= 5 demos', (await page.$$('.start .card')).length >= 5, String((await page.$$('.start .card')).length));
  await shot(page, 'ui-01-start');
  const suiteHref = await page.$eval('[data-testid="suite-link"]', (a) => a.getAttribute('href'));
  ok('Penguin Suite link goes to ../../', suiteHref === '../../', suiteHref);
  ok('suite link label', (await page.$eval('[data-testid="suite-link"]', (a) => a.textContent)).includes('Penguin Suite'));

  // choose Ink in Water from the start screen
  await page.click('[data-testid="start-ink"]');
  await frames(page, 2);
  ok('start card loads scene', await page.evaluate(() => window.__pf.app.sceneId === 'ink' && !window.__pf.app.ui.start));

  // ---------- demos menu: every demo ----------
  const demos = ['lava', 'ink', 'galaxy', 'campfire', 'logo', 'mix', 'vortex', 'tunnel'];
  for (const id of demos) {
    await page.click('[data-testid="menu-demos"]');
    await page.waitForSelector(`[data-testid="demo-${id}"]`);
    await page.click(`[data-testid="demo-${id}"]`);
    await frames(page, 4);
    const s = await page.evaluate(() => ({ id: window.__pf.app.sceneId, menu: window.__pf.app.ui.menu }));
    const st = await stats(page);
    ok(`demo ${id} loads and renders`, s.id === id && s.menu === '', JSON.stringify(st));
    if (id === 'campfire') ok('campfire has walls (logs)', st.walls > 100, String(st.walls));
    if (id === 'logo') ok('logo scene has smoke', st.smoke > 1000, String(st.smoke));
    if (id === 'lava') ok('lava has wax + walls', st.smoke > 500 && st.walls > 1000, JSON.stringify(st));
    await page.screenshot({ path: OUT + `ui-demo-${id}.png` });
  }

  // ---------- tools ----------
  await page.click('[data-testid="menu-demos"]');
  await page.click('[data-testid="demo-blank"]');
  await frames(page, 2);
  const tools = ['ink', 'dye', 'smoke', 'fire', 'glow', 'stir', 'wall', 'eraser'];
  const before = await stats(page);
  ok('blank canvas is empty', before.ink + before.glow + before.smoke + before.temp === 0, JSON.stringify(before));
  await page.evaluate(() => { const a = window.__pf.app; a.params.sim.speed = 0.2; a.params.res.sim = 96; window.__pf.commit('test setup'); });
  for (const [i, t] of tools.entries()) {
    await page.click(`[data-testid="tool-${t}"]`);
    const sel = await page.evaluate(() => window.__pf.app.brush.tool);
    const y = 0.25 + (i % 4) * 0.16, x0 = i < 4 ? 0.3 : 0.55;
    const pre = await stats(page);
    await stroke(page, [[x0, y], [x0 + 0.12, y + 0.03], [x0 + 0.2, y]], { hold: t === 'wall' ? 0 : 150 });
    await frames(page, 3);
    const post = await stats(page);
    const grew = { ink: post.ink > pre.ink, dye: post.ink > pre.ink, smoke: post.smoke > pre.smoke, fire: post.temp > pre.temp, glow: post.glow > pre.glow, stir: true, wall: post.walls > pre.walls, eraser: true }[t];
    ok(`tool ${t} selected and paints`, sel === t && grew, `${JSON.stringify(pre)} -> ${JSON.stringify(post)}`);
  }
  await page.screenshot({ path: OUT + 'ui-02-tools.png' });

  // eraser removes
  await page.click('[data-testid="tool-eraser"]');
  await page.evaluate(() => { window.__pf.app.brush.size = 100; });
  const pre = await stats(page);
  await stroke(page, [[0.25, 0.25], [0.45, 0.4], [0.45, 0.7], [0.25, 0.8]], { hold: 300 });
  await frames(page, 3);
  const post = await stats(page);
  ok('eraser removes dye', post.ink < pre.ink || post.glow < pre.glow || post.smoke < pre.smoke, `${JSON.stringify(pre)} -> ${JSON.stringify(post)}`);

  // ---------- undo / redo ----------
  await page.click('[data-testid="tool-ink"]');
  await page.evaluate(() => { window.__pf.app.brush.size = 30; });
  const s0 = await stats(page);
  await stroke(page, [[0.7, 0.3], [0.8, 0.6]], { hold: 200 });
  await frames(page, 3);
  const s1 = await stats(page);
  ok('can undo after stroke', await page.evaluate(() => window.__pf.app.canUndo));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await frames(page, 2);
  const s2 = await stats(page);
  ok('ctrl+z removes the stroke', s2.ink < s1.ink && Math.abs(s2.ink - s0.ink) < Math.abs(s1.ink - s0.ink), `${s0.ink} ${s1.ink} ${s2.ink}`);
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('z'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await frames(page, 2);
  const s3 = await stats(page);
  ok('ctrl+shift+z redoes the stroke', s3.ink > s2.ink, `${s2.ink} -> ${s3.ink}`);
  await page.click('[data-testid="btn-undo"]');
  await frames(page, 1);
  ok('undo button works', await page.evaluate(() => window.__pf.app.canRedo));

  // undo of a settings change
  await page.click('[data-testid="tab-fluid"]');
  const vis0 = await page.evaluate(() => window.__pf.app.params.sim.viscosity);
  await page.evaluate(() => { const sl = document.querySelector('[data-testid="side-panel"] input[type=range][id^="sl-viscosity"]'); sl.value = '0.6'; sl.dispatchEvent(new Event('input', { bubbles: true })); sl.dispatchEvent(new Event('change', { bubbles: true })); });
  const vis1 = await page.evaluate(() => window.__pf.app.params.sim.viscosity);
  ok('viscosity slider changes param', Math.abs(vis1 - 0.6) < 1e-6, String(vis1));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  const vis2 = await page.evaluate(() => window.__pf.app.params.sim.viscosity);
  ok('undo reverts a setting change', Math.abs(vis2 - vis0) < 1e-6, `${vis0} ${vis1} ${vis2}`);
  await page.keyboard.down('Control'); await page.keyboard.press('y'); await page.keyboard.up('Control');
  ok('redo (ctrl+y) re-applies setting', Math.abs((await page.evaluate(() => window.__pf.app.params.sim.viscosity)) - 0.6) < 1e-6);

  // ---------- panels ----------
  for (const tab of ['brush', 'fluid', 'look', 'quality', 'presets']) {
    await page.click(`[data-testid="tab-${tab}"]`);
    await sleep(100);
    await page.screenshot({ path: OUT + `ui-panel-${tab}.png` });
    ok(`panel tab ${tab} shows`, await page.$eval('[data-testid="side-panel"] .body', (b) => b.textContent.length > 40));
  }
  // gravity, vorticity, dissipation, resolution sliders exist
  await page.click('[data-testid="tab-fluid"]');
  const labels = await page.$$eval('[data-testid="side-panel"] .slider label', (ls) => ls.map((l) => l.textContent));
  for (const need of ['Viscosity (thickness)', 'Vorticity (swirl)', 'Gravity (pulls ink)', 'Ink fade', 'Velocity damping']) ok(`slider "${need}"`, labels.includes(need));
  await page.click('[data-testid="tab-quality"]');
  const qlabels = await page.$$eval('[data-testid="side-panel"] .slider label', (ls) => ls.map((l) => l.textContent));
  ok('resolution sliders', qlabels.includes('Fluid grid (long side)') && qlabels.includes('Dye texture (long side)'));
  await page.click('[data-testid="quality-Low"]');
  ok('quality preset applies', await page.evaluate(() => window.__pf.app.params.res.sim === 96 && window.__pf.sim.simLong === 96));

  // ---------- keyboard shortcuts ----------
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const keymap = { i: 'ink', d: 'dye', s: 'smoke', f: 'fire', g: 'glow', t: 'stir', w: 'wall', e: 'eraser' };
  let kok = true;
  for (const [k, t] of Object.entries(keymap)) { await page.keyboard.press(k); if ((await page.evaluate(() => window.__pf.app.brush.tool)) !== t) kok = false; }
  ok('tool keyboard shortcuts', kok);
  await page.keyboard.press('i');
  await page.keyboard.press(' ');
  ok('space pauses', await page.evaluate(() => window.__pf.sim.paused));
  await page.keyboard.press(' ');
  ok('space resumes', await page.evaluate(() => !window.__pf.sim.paused));
  const sz0 = await page.evaluate(() => window.__pf.app.brush.size);
  await page.keyboard.press(']');
  ok('] grows brush', (await page.evaluate(() => window.__pf.app.brush.size)) > sz0);
  await page.keyboard.press('?');
  ok('? opens help', await page.$('[data-testid="help-dialog"]'));
  await page.screenshot({ path: OUT + 'ui-help.png' });
  await page.keyboard.press('Escape');
  ok('escape closes help', !(await page.$('[data-testid="help-dialog"]')));
  await page.keyboard.press('h');
  ok('h hides interface', await page.evaluate(() => window.__pf.app.ui.hidden));
  await page.keyboard.press('h');
  await page.keyboard.press('x');
  ok('x toggles emitter mode', await page.evaluate(() => window.__pf.app.brush.emitter));
  await stroke(page, [[0.5, 0.5], [0.5, 0.5]]);
  ok('emitter placed', (await page.evaluate(() => window.__pf.sim.emitters.length)) === 1);
  await frames(page, 4);
  const stE = await stats(page);
  ok('emitter keeps emitting', stE.ink > 0);
  await page.keyboard.press('x');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  ok('undo removes emitter', (await page.evaluate(() => window.__pf.sim.emitters.length)) === 0);

  // ---------- multi-touch + pen ----------
  await page.keyboard.press('i');
  const bb = await canvasBox(page);
  const pre2 = await stats(page);
  const t1 = await page.touchscreen.touchStart(bb.x + bb.w * 0.2, bb.y + bb.h * 0.5);
  const t2 = await page.touchscreen.touchStart(bb.x + bb.w * 0.6, bb.y + bb.h * 0.5);
  await t1.move(bb.x + bb.w * 0.25, bb.y + bb.h * 0.6);
  await t2.move(bb.x + bb.w * 0.65, bb.y + bb.h * 0.4);
  const seen = await page.evaluate(() => 0);
  await frames(page, 2);
  await t1.end(); await t2.end();
  await frames(page, 3);
  ok('multi-touch paints', (await stats(page)).ink > pre2.ink);
  const pre3 = await stats(page);
  const penInfo = await page.evaluate(async () => {
    const c = document.querySelector('[data-testid="sim-canvas"]');
    const r = c.getBoundingClientRect();
    const mk = (type, x, y, p) => new PointerEvent(type, { pointerId: 77, pointerType: 'pen', pressure: p, clientX: r.x + x * r.width, clientY: r.y + y * r.height, bubbles: true, isPrimary: true, button: 0, buttons: 1 });
    c.dispatchEvent(mk('pointerdown', 0.3, 0.7, 0.2));
    await new Promise((res) => setTimeout(res, 100));
    c.dispatchEvent(mk('pointermove', 0.38, 0.72, 0.9));
    await new Promise((res) => setTimeout(res, 400));
    c.dispatchEvent(mk('pointerup', 0.38, 0.72, 0));
    return true;
  });
  await frames(page, 3);
  ok('pen input paints', penInfo && (await stats(page)).ink > pre3.ink);

  // ---------- save / load scene ----------
  await page.click('[data-testid="menu-demos"]');
  await page.click('[data-testid="demo-mix"]');
  await frames(page, 6);
  const sceneStats = await stats(page);
  const filesBefore = new Set(fs.readdirSync(dl));
  await page.click('[data-testid="menu-file"]');
  await page.click('[data-testid="file-save"]');
  const sceneFile = await waitFile('.pfluid', 30000, filesBefore);
  ok('scene saved as download (.pfluid)', sceneFile && fs.statSync(sceneFile).size > 1000, sceneFile ? `${fs.statSync(sceneFile).size} bytes` : 'none');
  // wipe, then load
  await page.keyboard.press('c');
  await frames(page, 2);
  const wiped = await stats(page);
  ok('canvas cleared before load', wiped.ink < sceneStats.ink * 0.2, `${sceneStats.ink} -> ${wiped.ink}`);
  await page.click('[data-testid="menu-file"]');
  const chooserP = page.waitForFileChooser();
  await page.click('[data-testid="file-open"]');
  const chooser = await chooserP;
  await chooser.accept([sceneFile]);
  await page.waitForFunction(() => window.__pf.app.ui.toast && /Loaded scene/.test(window.__pf.app.ui.toast.msg), { timeout: 20000 });
  await frames(page, 2);
  const loaded = await stats(page);
  ok('scene load restores fluid', loaded.ink > wiped.ink + 1000 && Math.abs(loaded.ink - sceneStats.ink) / sceneStats.ink < 0.5, `${sceneStats.ink} -> ${loaded.ink}`);
  await page.screenshot({ path: OUT + 'ui-scene-loaded.png' });
  // corrupt file is rejected with a message
  const bad = path.join(dl, 'bad.pfluid'); fs.writeFileSync(bad, 'not a scene');
  await page.click('[data-testid="menu-file"]');
  const chooserP2 = page.waitForFileChooser();
  await page.click('[data-testid="file-open"]');
  await (await chooserP2).accept([bad]);
  await page.waitForFunction(() => window.__pf.app.ui.toast && /Could not open scene/.test(window.__pf.app.ui.toast.msg), { timeout: 10000 });
  ok('bad scene file reports an error', true, await page.evaluate(() => window.__pf.app.ui.toast.msg));

  // ---------- presets ----------
  await page.click('[data-testid="tab-presets"]');
  await page.evaluate(() => { window.__pf.app.params.sim.viscosity = 0.33; window.__pf.commit('t'); });
  await page.type('[data-testid="preset-name"]', 'My Syrup');
  await page.click('[data-testid="preset-save"]');
  ok('user preset saved', await page.evaluate(() => window.__pf.app.userPresets.some((p) => p.name === 'My Syrup')));
  ok('preset persisted to localStorage', await page.evaluate(() => /My Syrup/.test(localStorage.getItem('penguin-fluid-presets-v1') || '')));
  await page.evaluate(() => { window.__pf.app.params.sim.viscosity = 0.9; });
  await page.click('[data-testid="user-preset"]');
  ok('user preset loads', Math.abs((await page.evaluate(() => window.__pf.app.params.sim.viscosity)) - 0.33) < 1e-6);
  const fb2 = new Set(fs.readdirSync(dl));
  await page.click('[data-testid="preset-export"]');
  const presetFile = await waitFile('.json', 15000, fb2);
  ok('preset exported to file', presetFile && JSON.parse(fs.readFileSync(presetFile, 'utf8')).format === 'penguin-fluid-preset');
  await page.evaluate(() => { window.__pf.app.params.sim.viscosity = 0.05; });
  const chooserP3 = page.waitForFileChooser();
  await page.click('[data-testid="preset-import"]');
  await (await chooserP3).accept([presetFile]);
  await page.waitForFunction(() => Math.abs(window.__pf.app.params.sim.viscosity - 0.33) < 1e-6, { timeout: 10000 });
  ok('preset imported from file', true);

  // ---------- image import ----------
  const imgPath = path.join(dl, 'test-logo.png');
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#d4122e'; g.beginPath(); g.arc(110, 100, 70, 0, 7); g.fill();
    g.fillStyle = '#1230d4'; g.fillRect(170, 40, 110, 120); return c.toDataURL('image/png');
  });
  fs.writeFileSync(imgPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
  await page.click('[data-testid="menu-demos"]');
  await page.click('[data-testid="demo-blank"]');
  await page.evaluate(() => { const a = window.__pf.app; a.params.look.bg0 = '#efe9dc'; a.params.look.bg1 = '#fbf8f1'; a.params.look.opaque = 0; window.__pf.commit('test bg'); });
  await frames(page, 2);
  await page.click('[data-testid="menu-file"]');
  const chooserP4 = page.waitForFileChooser();
  await page.click('[data-testid="file-import"]');
  await (await chooserP4).accept([imgPath]);
  await page.waitForSelector('[data-testid="import-dialog"]');
  await page.screenshot({ path: OUT + 'ui-import-dialog.png' });
  await page.click('[data-testid="import-confirm"]');
  await frames(page, 3);
  const imp = await stats(page);
  ok('image import deposits dye', imp.ink > 20000, JSON.stringify(imp));
  await page.evaluate(() => { window.__pf.app.ui.panel = false; });
  await page.screenshot({ path: OUT + 'ui-image-imported.png' });
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await frames(page, 2);
  ok('undo reverts image import', (await stats(page)).ink < imp.ink * 0.1);

  // ---------- snapshot + record ----------
  const fb3 = new Set(fs.readdirSync(dl));
  await page.keyboard.press('p');
  const png = await waitFile('.png', 15000, fb3);
  ok('snapshot PNG downloaded', png && fs.statSync(png).size > 2000 && fs.readFileSync(png).slice(1, 4).toString() === 'PNG', png ? `${fs.statSync(png).size} bytes` : '');
  const fb4 = new Set(fs.readdirSync(dl));
  await page.click('[data-testid="btn-record"]');
  ok('recording started', await page.evaluate(() => window.__pf.app.recording));
  await sleep(2500);
  await page.click('[data-testid="btn-record"]');
  const webm = await waitFile('.webm', 25000, fb4);
  ok('WebM recording downloaded', webm && fs.statSync(webm).size > 1000, webm ? `${fs.statSync(webm).size} bytes` : 'none');
  if (webm) ok('webm header', fs.readFileSync(webm).slice(0, 4).toString('hex') === '1a45dfa3');

  // ---------- clear / pause / step buttons ----------
  await page.click('[data-testid="btn-pause"]');
  ok('pause button', await page.evaluate(() => window.__pf.sim.paused));
  await page.click('[data-testid="btn-step"]');
  await page.click('[data-testid="btn-pause"]');
  ok('resume button', await page.evaluate(() => !window.__pf.sim.paused));

  const realErrors = errors.filter((e) => !/not a Penguin Fluid scene file/.test(e));
  ok('no console errors', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));
  await page.close();
} catch (e) {
  console.error('TEST CRASH', e);
  ok('test run completed', false, String(e));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log('FAILED:', failed.map((f) => f.name + ' ' + f.extra).join('\n')); process.exitCode = 1; }
