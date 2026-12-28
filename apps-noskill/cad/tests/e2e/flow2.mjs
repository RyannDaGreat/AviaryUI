import { launch, open, sleep, shot, URL_BASE, projectFn } from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const results = [];
const check = (name, ok, extra = '') => { results.push([name, !!ok]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const DL = '/tmp/pcad-dl';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });

const browser = await launch();
try {
  const { page, logs } = await open(browser, URL_BASE);
  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  const A = (fn, ...a) => page.evaluate(fn, ...a);
  const proj = async (x, y, z) => page.evaluate(`(${projectFn.toString()})()(${x},${y},${z})`);
  const waitFile = async (re, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const f = fs.readdirSync(DL).find((n) => re.test(n) && !n.endsWith('.crdownload')); if (f) return path.join(DL, f); await sleep(150); } return null; };
  const vol = () => A(() => window.__app.result.bodies.reduce((s, b) => s + b.m.volume(), 0));
  console.log('secure context:', await A(() => window.isSecureContext), 'FSA:', await A(() => !!window.showSaveFilePicker));

  await A(() => window.__app.loadDemo('bracket')); await sleep(1200);
  await page.keyboard.press('7'); await sleep(600);
  const v0 = await vol();

  // ---- section
  await page.keyboard.press('x'); await sleep(500);
  check('section panel visible', !!(await page.$('[data-testid="section-panel"]')));
  await A(() => { window.__app.section = { on: true, axis: 'Z', offset: 20, flip: false }; }); await sleep(900);
  await shot(page, 'f2-section');
  const secOk = await A(() => { const g = window.__vp.bodies[0].mesh.geometry; return g.attributes.position.count / 3; });
  check('section changes displayed mesh', secOk > 0, 'tris=' + secOk);
  await page.keyboard.press('x'); await sleep(300);

  // ---- measure
  await page.keyboard.press('m'); await sleep(300);
  const p1 = await proj(0, 0, 0), p2 = await proj(80, 0, 0);
  await page.mouse.click(p1.x, p1.y); await sleep(200); await page.mouse.click(p2.x, p2.y); await sleep(400);
  const mt = await A(() => window.__app.measure.text);
  check('measure distance ~80', /d 7\d\.\d+|d 80/.test(mt) || /d 8\d/.test(mt), mt);
  await shot(page, 'f2-measure');
  await page.keyboard.press('Escape'); await sleep(200);
  check('measure cancelled with Esc', await A(() => !window.__app.pick));

  // ---- fillet edge pick
  await page.keyboard.press('f'); await sleep(900);
  await page.keyboard.press('7'); await sleep(500);
  const e1 = await proj(40, 50, 6);
  await page.mouse.move(e1.x, e1.y); await sleep(300);
  await shot(page, 'f2-edgehover');
  await page.mouse.click(e1.x, e1.y); await sleep(500);
  const ne = await A(() => window.__app.selected.edges.length);
  check('edge picked', ne === 1, 'edges=' + ne);
  await page.keyboard.press('Escape'); await sleep(900);
  const v1 = await vol();
  check('fillet removes material', v1 < v0 - 5 && (await A(() => window.__app.result.status[window.__app.selId].state)) === 'ok', `${v0.toFixed(0)} -> ${v1.toFixed(0)}`);
  await shot(page, 'f2-fillet');

  // ---- save (download fallback) & load
  await page.click('.mt:nth-of-type(1)').catch(() => {});
  await A(() => window.__app.saveProject(false));
  const saved = await waitFile(/\.pcad$/);
  check('project saved as download', !!saved, saved || '');
  const txt = saved ? fs.readFileSync(saved, 'utf8') : '';
  const obj = txt ? JSON.parse(txt) : null;
  check('saved JSON valid', obj && obj.app === 'penguin-cad' && obj.features.length > 10, obj && obj.features.length + ' features');
  await A(() => window.__app.newProject()); await sleep(500);
  check('new project is empty', await A(() => window.__app.features.length === 0));
  // open through file chooser
  await page.click('.m:nth-child(1) .mt'); await sleep(200);
  const [chooser] = await Promise.all([page.waitForFileChooser(), page.click('.dd [role=menuitem]:nth-child(2)')]);
  await chooser.accept([saved]); await sleep(1500);
  const v2 = await vol();
  check('load restores model', Math.abs(v2 - v1) < 1e-3, `${v2.toFixed(1)} vs ${v1.toFixed(1)}`);

  // ---- exports
  for (const [kind, re, test] of [['stl', /\.stl$/, (b) => b.length > 84 && b.readUInt32LE(80) > 100], ['obj', /\.obj$/, (b) => /\nf \d/.test(b.toString())], ['step', /\.step$/, (b) => /ISO-10303-21/.test(b.toString()) && /FACETED_BREP|MANIFOLD_SOLID/.test(b.toString())]]) {
    await A((k) => window.__app.exportModel(k), kind);
    const f = await waitFile(re);
    check('export ' + kind, f && test(fs.readFileSync(f)), f ? fs.statSync(f).size + ' bytes' : 'no file');
  }
  const skId = await A(() => window.__app.features.find((f) => f.type === 'sketch').id);
  await A((id) => { window.__app.selId = id; }, skId);
  for (const [kind, re, test] of [['svg', /\.svg$/, (s) => /<svg/.test(s) && /<(line|path|polygon|polyline)/.test(s)], ['dxf', /\.dxf$/, (s) => /ENTITIES/.test(s) && /EOF/.test(s)]]) {
    await A((k) => window.__app.exportSketch(k), kind);
    const f = await waitFile(re);
    check('export sketch ' + kind, f && test(fs.readFileSync(f, 'utf8')), f ? fs.statSync(f).size + ' bytes' : 'no file');
  }
  console.log(logs.join('\n'));
} finally {
  await browser.close();
  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
}
