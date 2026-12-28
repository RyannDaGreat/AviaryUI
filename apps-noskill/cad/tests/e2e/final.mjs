// Consolidated UI test: start screen, every demo via cards and the Demos menu, menus, dialogs, dimensions,
// autosave restore, and the "no WebGL" message. Run: PCAD_URL=http://host:49640/ node tests/e2e/final.mjs
import puppeteer from 'puppeteer';
import { launch, open, sleep, shot, URL_BASE } from './lib.mjs';

const results = [];
const check = (name, ok, extra = '') => { results.push([name, !!ok]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const DEMOS = ['bracket', 'gear', 'enclosure', 'bishop', 'flange'];

const browser = await launch();
try {
  const { page, logs } = await open(browser, URL_BASE);
  const A = (fn, ...a) => page.evaluate(fn, ...a);
  await sleep(2500);
  check('start screen visible', !!(await page.$('[data-testid="start-screen"]')));
  check('Penguin Suite link goes to ../../', (await A(() => [...document.querySelectorAll('a')].filter((a) => /Penguin Suite/.test(a.textContent)).map((a) => a.getAttribute('href')))).every((h) => h === '../../'));
  const thumbs = await A(() => document.querySelectorAll('.demo img').length);
  check('demo thumbnails rendered', thumbs === 5, 'thumbs=' + thumbs);
  await shot(page, 'final-start');

  // every demo through the start-screen card
  for (const d of DEMOS) {
    if (!(await page.$('[data-testid="start-screen"]'))) await A(() => (window.__app.showStart = true));
    await sleep(200);
    await page.click(`[data-demo="${d}"]`); await sleep(1500);
    const info = await A(() => ({ n: window.__app.result.bodies.length, errs: Object.entries(window.__app.result.status).filter(([, s]) => s.state === 'error').map(([k, s]) => k + ':' + s.msg), warn: Object.entries(window.__app.result.status).filter(([, s]) => s.state === 'warn').map(([k, s]) => k + ':' + s.msg), tris: window.__vp.bodies.reduce((s, b) => s + b.mesh.geometry.attributes.position.count / 3, 0), name: window.__app.project.name }));
    check(`demo card "${d}" builds with no errors`, info.errs.length === 0 && info.n >= 1 && info.tris > 100, `${info.name}: bodies=${info.n} tris=${info.tris} ${info.errs} ${info.warn}`);
    await shot(page, 'final-demo-' + d);
  }
  // Demos menu
  for (let i = 0; i < DEMOS.length; i++) {
    await page.click('.m:nth-child(5) .mt'); await sleep(150);
    await page.click(`.dd [role=menuitem]:nth-child(${i + 1})`); await sleep(1200);
    const ok = await A(() => Object.values(window.__app.result.status).every((s) => s.state !== 'error') && window.__app.result.bodies.length >= 1);
    check(`Demos menu item ${i + 1} (${DEMOS[i]})`, ok);
  }

  // menus & dialogs
  await page.click('.m:nth-child(6) .mt'); await sleep(150);
  await page.click('.dd [role=menuitem]:nth-child(1)'); await sleep(300);
  check('shortcuts dialog opens', !!(await page.$('[role=dialog][aria-label="Keyboard shortcuts"]')));
  await shot(page, 'final-shortcuts');
  await page.keyboard.press('Escape'); await sleep(200);
  check('Esc closes dialog', !(await page.$('[role=dialog][aria-label="Keyboard shortcuts"]')));
  await page.keyboard.press('?'); await sleep(200);
  check('? opens shortcuts', !!(await page.$('[role=dialog]')));
  await page.keyboard.press('Escape'); await sleep(200);
  for (const [i, name] of [[3, 'Insert'], [4, 'View'], [2, 'Edit'], [1, 'File']]) {
    await page.click(`.m:nth-child(${i}) .mt`); await sleep(150);
    check(`${name} menu opens`, (await A(() => document.querySelectorAll('.dd [role=menuitem]').length)) > 3);
    await page.keyboard.press('Escape'); await sleep(100);
  }
  // view shortcuts & ortho toggle
  await page.keyboard.press('o'); await sleep(400);
  check('ortho toggle (O)', await A(() => window.__app.viewOpts.ortho && window.__vp.camera.type === 'OrthographicCamera'));
  await page.keyboard.press('1'); await sleep(500);
  await shot(page, 'final-front-ortho');
  await page.keyboard.press('o'); await sleep(300);

  // parameters tab editing through the UI
  await A(() => window.__app.loadDemo('bracket')); await sleep(900);
  await page.click('.tabs button:nth-child(2)'); await sleep(200);
  const inp = (await page.$$('[data-testid="param-table"] .prow .expr input'))[0];
  await inp.click(); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control'); await page.keyboard.type('120'); await sleep(900);
  check('parameter edit in UI rebuilds', Math.abs((await A(() => window.__app.stats.max[0] - window.__app.stats.min[0])) - 120) < 0.01);
  await shot(page, 'final-params');
  await page.click('.tabs button:nth-child(1)');

  // dimensions: radius / diameter / angle / hdist
  await A(() => window.__app.newProject()); await sleep(300);
  await page.click('[data-testid="new-sketch"]'); await page.click('.pm button:nth-child(1)'); await sleep(700);
  const toPage = (x, y) => A((x, y) => { const v = window.__app.sketchView; const r = document.querySelector('[data-testid="sketch-canvas"]').getBoundingClientRect(); return { x: r.left + v.w / 2 + (x - v.cx) * v.scale, y: r.top + v.h / 2 - (y - v.cy) * v.scale }; }, x, y);
  const click = async (x, y) => { const p = await toPage(x, y); await page.mouse.click(p.x, p.y); await sleep(80); };
  await page.click('[data-tool="circle"]'); await click(0, 0); await click(10, 0); await sleep(150);
  await page.click('[data-tool="dim"]');
  await click(7, 7); await click(14, 14); await sleep(150); await page.keyboard.type('24'); await page.keyboard.press('Enter'); await sleep(300);
  const r = await A(() => window.__app.sketch.entities.find((e) => e.type === 'circle').r);
  check('diameter dimension drives circle (⌀24 → r=12)', Math.abs(r - 12) < 1e-4, 'r=' + r);
  await page.click('[data-tool="line"]'); await click(20, 20); await click(40, 20); await click(40, 30); await page.keyboard.press('Escape'); await sleep(100);
  await page.click('[data-tool="dim"]');
  const lines = await A(() => window.__app.sketch.entities.filter((e) => e.type === 'line' && !e.ref).length);
  await click(30, 20); await click(32, 24); await sleep(150); await page.keyboard.type('30'); await page.keyboard.press('Enter'); await sleep(300);
  const len = await A(() => { const m = new Map(window.__app.sketch.entities.map((e) => [e.id, e])); const l = window.__app.sketch.entities.filter((e) => e.type === 'line' && !e.ref)[0]; const a = m.get(l.a), b = m.get(l.b); return Math.hypot(a.x - b.x, a.y - b.y); });
  check('length dimension drives line', lines >= 2 && Math.abs(len - 30) < 1e-3, 'len=' + len);
  await shot(page, 'final-dims');
  await page.click('[data-testid="finish-sketch"]'); await sleep(300);

  // autosave -> reload -> continue
  await A(() => window.__app.loadDemo('gear')); await sleep(1500);
  await A(() => window.__app.edit('x', (p) => { p.params.find((x) => x.name === 'teeth').expr = '20'; })); await sleep(1400);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__app && window.__app.ready, { timeout: 60000 }); await sleep(1000);
  check('continue-last-session button present', !!(await page.$('[data-testid="start-continue"]')));
  await page.click('[data-testid="start-continue"]'); await sleep(1200);
  check('autosave restored edited gear (teeth=20)', (await A(() => window.__app.project.params.find((p) => p.name === 'teeth').expr)) === '20' && (await A(() => window.__app.result.bodies.length)) === 1);

  console.log(logs.filter((l) => !/\[toast\]/.test(l)).join('\n'));
  await page.close();

  // no-WebGL environment: app must explain instead of failing silently
  const b2 = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-3d-apis', '--disable-webgl', '--disable-software-rasterizer'], defaultViewport: { width: 1300, height: 800 } });
  try {
    const { page: p2 } = await open(b2, URL_BASE);
    await sleep(1500);
    await p2.evaluate(() => window.__app.loadDemo('bracket')); await sleep(1200);
    const msg = await p2.evaluate(() => document.querySelector('.glerr')?.textContent || '');
    check('no WebGL: clear message shown', /WebGL/.test(msg), msg.slice(0, 80));
    check('no WebGL: model still builds', await p2.evaluate(() => window.__app.result.bodies.length === 1));
    await shot(p2, 'final-nowebgl');
  } finally { await b2.close(); }
} finally {
  await browser.close();
  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exitCode = 1;
}
