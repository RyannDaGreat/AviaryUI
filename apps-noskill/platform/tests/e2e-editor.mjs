// Drives the editor like a user: tools, undo/redo, entities, inspector, selection, settings, play-test, save/open, packs, demos.
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep, shot, watch } from './lib.mjs';
const URL = process.argv[2] || 'http://localhost:49550/';
const mode = process.argv[3] || 'fallback'; // fallback: no File System Access API | fake: injected fake pickers
const DL = '/tmp/e2e-dl-' + mode;
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const browser = await launch();
const errors = []; let fails = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== '' ? ' — ' + extra : '')); if (!ok) fails++; };
const tid = (id) => `[data-testid="${id}"]`;
try {
  const cdp = await browser.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  const page = await browser.newPage();
  watch(page, errors);
  if (mode === 'fallback') {
    await page.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
  } else {
    await page.evaluateOnNewDocument(() => {
      window.__fakeFiles = {};
      window.showSaveFilePicker = async (o) => ({ name: o.suggestedName, createWritable: async () => ({ write: async (t) => { window.__fakeFiles[o.suggestedName] = t; }, close: async () => {} }) });
      window.showOpenFilePicker = async () => { const k = Object.keys(window.__fakeFiles); const n = k[k.length - 1]; return [{ name: n, getFile: async () => ({ name: n, text: async () => window.__fakeFiles[n] }) }]; };
    });
  }
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await sleep(500);
  const ed = (fn, ...a) => page.evaluate(fn, ...a);
  const cell = (x, y) => page.evaluate((x, y) => window.__editorApi.cellToScreen(x, y), x, y);
  const clickCell = async (x, y, opts = {}) => { const c = await cell(x, y); await page.mouse.click(c.x + c.z * 8, c.y + c.z * 8, opts); };
  const dragCells = async (x0, y0, x1, y1, opts = {}) => {
    const a = await cell(x0, y0), b = await cell(x1, y1);
    await page.mouse.move(a.x + a.z * 8, a.y + a.z * 8); await page.mouse.down(opts);
    await page.mouse.move((a.x + b.x) / 2 + a.z * 8, (a.y + b.y) / 2 + a.z * 8, { steps: 4 });
    await page.mouse.move(b.x + b.z * 8, b.y + b.z * 8, { steps: 4 }); await page.mouse.up(opts);
  };
  const countTiles = (layer, id) => ed((l, id) => { const a = window.__editor.level.layers[l]; let n = 0; for (const v of a) if (v === id) n++; return n; }, layer, id);
  const entCount = (type) => ed((t) => window.__editor.level.ents.filter((e) => e.type === t).length, type);
  const key = async (k, mods = []) => { for (const m of mods) await page.keyboard.down(m); await page.keyboard.press(k); for (const m of mods.reverse()) await page.keyboard.up(m); };

  // ---- new level dialog
  await page.click(tid('new-level')); await sleep(300);
  check('new level dialog opens', !!(await page.$(tid('level-dialog'))));
  await page.$eval(tid('lv-name'), (el) => { el.value = 'E2E Level'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.select(tid('lv-theme'), 'cave');
  await shot(page, 'ed-newdialog');
  await page.click(tid('lv-apply')); await sleep(800);
  check('editor opened', !!(await page.$(tid('editor-screen'))));
  check('level name shown', (await page.$eval(tid('level-name'), (e) => e.textContent)).includes('E2E Level'));
  await ed(() => window.__editorApi.fitView()); await sleep(300);
  await shot(page, 'ed-new');

  // ---- pencil + undo/redo
  await page.click(tid('pal-tile-2')); // stone
  await dragCells(5, 8, 15, 8);
  check('pencil draws a stroke', (await countTiles('main', 2)) === 11, String(await countTiles('main', 2)));
  await key('z', ['Control']); await sleep(100);
  check('undo removes stroke', (await countTiles('main', 2)) === 0);
  await key('y', ['Control']); await sleep(100);
  check('redo restores stroke', (await countTiles('main', 2)) === 11);
  await page.click(tid('undo-btn')); await sleep(80);
  check('undo button works', (await countTiles('main', 2)) === 0);
  await page.click(tid('redo-btn')); await sleep(80);

  // ---- line, rect, fill, eraser
  await key('l'); await dragCells(5, 5, 12, 5);
  check('line tool', (await countTiles('main', 2)) >= 11 + 8, String(await countTiles('main', 2)));
  await key('r'); await page.click(tid('pal-tile-1')); await key('r'); await dragCells(20, 6, 26, 9);
  check('rect tool (filled ground)', (await countTiles('main', 1)) === 7 * 4 + 0 || (await countTiles('main', 1)) >= 28, String(await countTiles('main', 1)));
  await key('f'); await page.click(tid('pal-tile-3')); await key('f'); await clickCell(22, 7);
  check('flood fill replaces region with ice', (await countTiles('main', 3)) === 28, String(await countTiles('main', 3)));
  await key('e'); await dragCells(20, 6, 26, 6);
  check('eraser removes tiles', (await countTiles('main', 3)) === 28 - 7, String(await countTiles('main', 3)));
  await key('b'); await page.click(tid('pal-tile-2')); await key('b');
  await dragCells(30, 6, 30, 9, { button: 'right' });
  await clickCell(31, 6);
  await clickCell(31, 6, { button: 'right' });
  check('right-click erases', (await ed(() => window.__editor.getTile('main', 31, 6))) === 0);
  await shot(page, 'ed-tiles');

  // ---- layers
  await key('1'); await page.click(tid('ptab-decor')); await page.click(tid('pal-tile-37'));
  await clickCell(8, 7);
  check('decor on background layer', (await countTiles('bg', 37)) === 1);
  await key('3'); await clickCell(9, 7);
  check('decor on foreground layer', (await countTiles('fg', 37)) === 1);
  await key('2');
  check('layer shortcut', (await ed(() => window.__editor.layer)) === 'main');
  await page.click('.eye'); await sleep(100); await page.click('.eye');

  // ---- entities + inspector
  await page.click(tid('ptab-enemy')); await page.click(tid('pal-ent-crab'));
  await clickCell(10, 7);
  check('enemy placed', (await entCount('crab')) === 1);
  check('inspector shows for placed enemy', !!(await page.$(tid('inspector'))));
  await page.$eval(tid('prop-speed'), (el) => { el.value = 60; el.dispatchEvent(new Event('change', { bubbles: true })); });
  check('inspector edit applied', (await ed(() => window.__editor.level.ents.find((e) => e.type === 'crab').props.speed)) === 60);
  await key('z', ['Control']);
  check('inspector edit is undoable', (await ed(() => window.__editor.level.ents.find((e) => e.type === 'crab').props.speed)) === 30);
  await page.click(tid('ptab-mech')); await page.click(tid('pal-ent-platform'));
  await clickCell(16, 10);
  check('platform placed', (await entCount('platform')) === 1);
  await page.$eval(tid('prop-range'), (el) => { el.value = 8; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click(tid('ptab-item')); await page.click(tid('pal-ent-coin'));
  await dragCells(3, 12, 8, 12);
  check('drag places a row of coins', (await entCount('coin')) >= 5, String(await entCount('coin')));
  await page.click(tid('ptab-mech')); await page.click(tid('pal-ent-door')); await clickCell(40, 13);
  await page.click(tid('ptab-core')); await page.click(tid('pal-ent-goal')); await clickCell(50, 13);
  check('goal replaced (unique-ish) and present', (await entCount('goal')) >= 1);
  await page.click(tid('pal-ent-start')); await clickCell(2, 13);
  check('single start', (await entCount('start')) === 1);
  await shot(page, 'ed-entities');

  // ---- select, copy, paste, delete
  await key('s'); await dragCells(4, 4, 16, 9);
  check('marquee selects', !!(await ed(() => window.__editor.sel)));
  await key('c', ['Control']);
  check('copy fills clipboard', !!(await ed(() => window.__editor.clip)));
  const before = await countTiles('main', 2);
  await key('v', ['Control']); await sleep(100);
  await clickCell(40, 4);
  const after = await countTiles('main', 2);
  check('paste duplicates tiles', after > before, `${before} -> ${after}`);
  await key('Escape');
  await key('z', ['Control']);
  check('paste is undoable', (await countTiles('main', 2)) === before);
  await key('s'); await dragCells(4, 4, 16, 9); await key('Delete'); await sleep(100);
  check('delete clears selection contents', (await countTiles('main', 2)) < before);
  await key('z', ['Control']);
  // move selected entity by dragging
  const cx0 = await ed(() => { const e = window.__editor.level.ents.find((q) => q.type === 'platform'); return [e.x, e.y]; });
  await dragCells(cx0[0], cx0[1], cx0[0] + 3, cx0[1]);
  const cx1 = await ed(() => { const e = window.__editor.level.ents.find((q) => q.type === 'platform'); return [e.x, e.y]; });
  check('select tool drags an object', cx1[0] === cx0[0] + 3, JSON.stringify([cx0, cx1]));
  await key('z', ['Control']);

  // ---- view: zoom, pan, minimap
  const z0 = await ed(() => window.__editorApi.view.z);
  await page.mouse.move(600, 350); await page.mouse.wheel({ deltaY: -400 }); await sleep(150);
  const z1 = await ed(() => window.__editorApi.view.z);
  check('wheel zooms in', z1 > z0, `${z0.toFixed(2)} -> ${z1.toFixed(2)}`);
  await page.click(tid('zoom-out')); await sleep(80);
  const vx0 = await ed(() => window.__editorApi.view.x);
  await page.keyboard.down('Space'); await page.mouse.move(600, 350); await page.mouse.down(); await page.mouse.move(500, 380, { steps: 5 }); await page.mouse.up(); await page.keyboard.up('Space');
  const vx1 = await ed(() => window.__editorApi.view.x);
  check('space+drag pans', Math.abs(vx1 - vx0) > 10, `${vx0.toFixed(0)} -> ${vx1.toFixed(0)}`);
  const mb = await (await page.$(tid('minimap'))).boundingBox();
  await page.mouse.click(mb.x + mb.width * 0.8, mb.y + mb.height * 0.5); await sleep(150);
  const vx2 = await ed(() => window.__editorApi.view.x);
  check('minimap click navigates', vx2 > vx1 + 20, `${vx1.toFixed(0)} -> ${vx2.toFixed(0)}`);
  await shot(page, 'ed-minimap');
  await key('Home'); await sleep(150);

  // ---- settings dialog + undo
  await page.click(tid('open-settings')); await sleep(300);
  await page.select(tid('lv-theme'), 'volcano');
  await page.$eval(tid('lv-w'), (el) => { el.value = 90; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval(tid('lv-tmin'), (el) => { el.value = 2; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await shot(page, 'ed-settings');
  await page.click(tid('lv-apply')); await sleep(300);
  const lv1 = await ed(() => ({ t: window.__editor.level.theme, w: window.__editor.level.w, tl: window.__editor.level.timeLimit, m: window.__editor.level.music }));
  check('settings applied', lv1.t === 'volcano' && lv1.w === 90 && lv1.tl === 120, JSON.stringify(lv1));
  await key('z', ['Control']); await sleep(100);
  const lv2 = await ed(() => ({ t: window.__editor.level.theme, w: window.__editor.level.w }));
  check('settings undo', lv2.t === 'cave' && lv2.w === 100, JSON.stringify(lv2));
  await key('y', ['Control']);
  await ed(() => window.__editorApi.fitView()); await sleep(200);
  await shot(page, 'ed-volcano');

  // ---- play-test
  await key('p'); await sleep(1500);
  check('play-test starts', !!(await page.$(tid('play-screen'))));
  await shot(page, 'ed-playtest');
  await page.keyboard.press('Escape'); await sleep(400);
  check('pause menu in play-test', !!(await page.$(tid('pause-menu'))));
  await page.click(tid('quit')); await sleep(500);
  check('back in editor after play-test', !!(await page.$(tid('editor-screen'))));
  await page.mouse.move(500, 400); await sleep(100);
  await key('P', ['Shift']); await sleep(1200);
  const playedFrom = await ed(() => window.__pp && Math.round(window.__pp.game.p.x / 16));
  check('play from cursor starts mid-level', playedFrom > 10, String(playedFrom));
  await page.keyboard.press('Escape'); await sleep(300); await page.click(tid('quit')); await sleep(500);
  await key('t'); await clickCell(25, 4); await sleep(1000);
  check('test-from-spot tool plays', !!(await page.$(tid('play-screen'))));
  await page.keyboard.press('Escape'); await sleep(300); await page.click(tid('quit')); await sleep(500);

  // ---- save
  await key('s', ['Control']); await sleep(1500);
  let savedText = null, savedName = null;
  if (mode === 'fallback') {
    const files = fs.readdirSync(DL).filter((f) => !f.endsWith('.crdownload'));
    check('save downloads a file (fallback)', files.length === 1, files.join(','));
    savedName = files[0]; savedText = fs.readFileSync(path.join(DL, savedName), 'utf8');
  } else {
    const fk = await ed(() => window.__fakeFiles);
    savedName = Object.keys(fk)[0]; savedText = fk[savedName];
    check('save uses File System Access picker', !!savedName, savedName);
  }
  let parsed = null; try { parsed = JSON.parse(savedText); } catch (e) { /* */ }
  check('saved file is valid level JSON', parsed && parsed.format === 'penguin-level' && parsed.name === 'E2E Level' && parsed.w === 90, savedName);
  check('toast reports save', !!(await page.$(tid('toasts') + ' .toast')));
  await shot(page, 'ed-saved');

  // ---- open (file chooser / fake picker)
  await page.keyboard.press('Escape');
  await page.click(tid('menu-file')); await sleep(100);
  // modify level then open to check replace flow
  await page.keyboard.press('Escape');
  await key('b'); await page.click(tid('pal-tile-1')); await clickCell(2, 2);
  if (mode === 'fallback') {
    const cp = page.waitForFileChooser({ timeout: 8000 }); await sleep(250); await key('o', ['Control']); const chooser = await cp;
    await chooser.accept([path.join(DL, savedName)]);
  } else await key('o', ['Control']);
  await sleep(600);
  check('unsaved-changes confirm appears', !!(await page.$(tid('confirm'))));
  const btns = await page.$$(tid('confirm') + ' button.btn');
  for (const b of btns) { const t = await b.evaluate((e) => e.textContent); if (t.includes('Discard')) { await b.click(); break; } }
  await sleep(700);
  check('opened level matches', (await ed(() => window.__editor.level.name)) === 'E2E Level' && (await ed(() => window.__editor.level.w)) === 90);
  check('opened tiles restored', (await countTiles('main', 2)) === before && (await entCount('platform')) === 1, String(await countTiles('main', 2)));

  // ---- demos menu
  for (let i = 1; i <= 6; i++) {
    await page.click(tid('menu-demos')); await sleep(120);
    const items = await page.$$('.drop button');
    await items[i - 1].click(); await sleep(400);
    const c = await page.$(tid('confirm'));
    if (c) { const bs = await page.$$(tid('confirm') + ' button.btn'); for (const b of bs) { const t = await b.evaluate((e) => e.textContent); if (t.includes('Discard')) await b.click(); } await sleep(500); }
    const nm = await page.$eval(tid('level-name'), (e) => e.textContent);
    check(`demo ${i} loads in editor`, nm.length > 3, nm.trim());
    await ed(() => window.__editorApi.fitView()); await sleep(300);
    await shot(page, `ed-demo${i}`);
  }

  // ---- pack dialog
  await page.click(tid('menu-file')); await sleep(100);
  await (await page.$(tid('mi-level-pack-manager'))).click(); await sleep(400);
  check('pack dialog opens with 6 levels', (await page.$$(tid('pack-list') + ' li')).length === 6);
  await page.click(tid('pack-add')); await sleep(200);
  check('pack add level', (await page.$$(tid('pack-list') + ' li')).length === 7);
  await shot(page, 'ed-pack');
  await page.click(tid('pack-save')); await sleep(1200);
  let packText = null, packName = null;
  if (mode === 'fallback') { const files = fs.readdirSync(DL).filter((f) => f.includes('pack')); packName = files[0]; packText = packName && fs.readFileSync(path.join(DL, packName), 'utf8'); }
  else { const fk = await ed(() => window.__fakeFiles); packName = Object.keys(fk).find((k) => k.includes('pack')); packText = fk[packName]; }
  let pp = null; try { pp = JSON.parse(packText); } catch (e) { /* */ }
  check('pack file saved with 7 levels', pp && pp.format === 'penguin-pack' && pp.levels.length === 7, packName);
  // remove a level and then reload the pack from file
  await page.evaluate(() => document.querySelectorAll('[data-testid=pack-list] li')[6].querySelector('.danger').click()); await sleep(150);
  check('pack remove level', (await page.$$(tid('pack-list') + ' li')).length === 6);
  if (mode === 'fallback') {
    const cp2 = page.waitForFileChooser({ timeout: 8000 }); await sleep(250); await page.click(tid('pack-load')); const chooser = await cp2;
    await chooser.accept([path.join(DL, packName)]);
  } else { await ed((n) => { window.__fakeFiles['x.pack'] = window.__fakeFiles[n]; delete window.__fakeFiles[n]; window.__fakeFiles[n + '.json'] = window.__fakeFiles['x.pack']; }, packName); await page.click(tid('pack-load')); }
  await sleep(800);
  check('pack loaded from file (7 levels)', (await page.$$(tid('pack-list') + ' li')).length === 7);
  await page.click(tid('pack-play-all')); await sleep(1500);
  check('play-all from pack starts campaign', !!(await page.$(tid('play-screen'))));
  await page.keyboard.press('Escape'); await sleep(300); await page.click(tid('quit')); await sleep(500);

  // ---- help & shortcuts
  await key('?', ['Shift']).catch(() => {}); await sleep(300);
  await page.keyboard.press('Escape');
} catch (e) { errors.push('script: ' + e.stack); }
await browser.close();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails || errors.length ? 1 : 0);
