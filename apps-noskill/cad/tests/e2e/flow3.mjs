import { launch, open, sleep, shot } from './lib.mjs';
const results = [];
const check = (name, ok, extra = '') => { results.push([name, !!ok]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const browser = await launch();
try {
  const { page, logs } = await open(browser);
  const A = (fn, ...a) => page.evaluate(fn, ...a);
  const st = () => A(() => ({ n: window.__app.result.bodies.length, v: window.__app.result.bodies.reduce((s, b) => s + b.m.volume(), 0), bad: Object.entries(window.__app.result.status).filter(([, s]) => s.state === 'error').map(([k, s]) => k + ':' + s.msg) }));
  const setParam = async (name, expr) => { await A((n, e) => window.__app.edit('p' + n, (p) => { p.params.find((x) => x.name === n).expr = e; }), name, expr); await sleep(700); };

  // parametric changes on each demo
  for (const [demo, param, val, desc] of [['bracket', 'width', '100', 'width 100'], ['gear', 'teeth', '32', 'teeth 32'], ['gear', 'module', '3', 'module 3'], ['enclosure', 'explode', '0', 'lid closed'], ['enclosure', 'L', '120', 'L 120'], ['bishop', 'height', '70', 'bishop height 70'], ['flange', 'bolts', '8', 'flange 8 bolts']]) {
    await A((d) => window.__app.loadDemo(d), demo); await sleep(800);
    const v0 = (await st()).v;
    await setParam(param, val);
    const s = await st();
    check(`${demo}: ${desc} rebuilds without errors`, s.bad.length === 0 && (param === 'explode' ? s.n === 2 : Math.abs(s.v - v0) > 1), `v ${v0.toFixed(0)} -> ${s.v.toFixed(0)} ${s.bad.join(',')}`);
    if (demo === 'enclosure' && param === 'explode') { check('enclosure closed has 2 bodies', s.n === 2); await page.keyboard.press('7'); await sleep(500); await shot(page, 'f3-enclosure-closed'); }
    if (demo === 'gear' && param === 'teeth') { await page.keyboard.press('5'); await sleep(500); await shot(page, 'f3-gear32'); }
  }
  // gear: teeth change tooth count in profile
  await A(() => window.__app.loadDemo('gear')); await sleep(600);
  const pr = await A(() => window.__app.sketchInfo('sk_gear').regions.length);
  check('gear sketch has profile region', pr >= 1);

  // new model from UI: revolve, pattern, mirror, move
  await A(() => window.__app.newProject()); await sleep(300);
  await page.click('[data-testid="new-sketch"]'); await page.click('.pm button:nth-child(2)'); await sleep(700);
  const toPage = (x, y) => A((x, y) => { const v = window.__app.sketchView; const r = document.querySelector('[data-testid="sketch-canvas"]').getBoundingClientRect(); return { x: r.left + v.w / 2 + (x - v.cx) * v.scale, y: r.top + v.h / 2 - (y - v.cy) * v.scale }; }, x, y);
  const click = async (x, y) => { const p = await toPage(x, y); await page.mouse.click(p.x, p.y); await sleep(70); };
  await page.click('[data-tool="rect"]'); await click(10, 0); await click(30, 40); await sleep(200);
  await page.click('[data-testid="finish-sketch"]'); await sleep(400);
  await page.click('[aria-label="Revolve"]'); await sleep(900);
  let s = await st();
  const expectV = Math.PI * (30 * 30 - 10 * 10) * 40;
  check('revolve from UI', s.n === 1 && Math.abs(s.v - expectV) / expectV < 0.01 && s.bad.length === 0, `v=${s.v.toFixed(0)} expect ${expectV.toFixed(0)} ${s.bad}`);
  await page.click('[aria-label="Circular pattern"]'); await sleep(400);
  check('pattern without cut source is allowed (source=revolve)', await A(() => window.__app.selected?.type === 'pattern'));
  await A(() => window.__app.undo()); await sleep(300);
  await page.click('[aria-label="Mirror"]'); await sleep(900);
  s = await st();
  check('mirror feature builds', s.bad.length === 0, JSON.stringify(s));
  await page.click('[aria-label="Move body"]'); await sleep(900);
  s = await st();
  check('move feature builds', s.bad.length === 0 && s.n >= 1, JSON.stringify(s));
  // suppress / delete / duplicate / rollback
  const nfeat = await A(() => window.__app.features.length);
  await A(() => window.__app.duplicateFeature(window.__app.features.find((f) => f.type === 'revolve').id)); await sleep(500);
  check('duplicate feature', (await A(() => window.__app.features.length)) === nfeat + 1);
  await A(() => window.__app.setRollback(2)); await sleep(500);
  check('rollback hides later features', await A(() => window.__app.result.status[window.__app.features[3].id].state === 'rolled'));
  await A(() => window.__app.setRollback(null)); await sleep(400);
  await A(() => window.__app.toggleSuppress(window.__app.features.find((f) => f.type === 'revolve').id)); await sleep(600);
  check('suppress feature', await A(() => window.__app.result.status[window.__app.features.find((f) => f.type === 'revolve').id].state === 'suppressed'));
  await A(() => window.__app.undo()); await sleep(400);
  await A(() => window.__app.deleteFeature(window.__app.features[window.__app.features.length - 1].id)); await sleep(500);
  check('delete feature', (await A(() => window.__app.features.length)) === nfeat);
  console.log(logs.filter((l) => !/toast/.test(l)).join('\n'));
} finally {
  await browser.close();
  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
}
