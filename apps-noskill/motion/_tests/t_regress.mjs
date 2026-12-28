// Regression tests for bugs found by the independent QA pass.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, shot, sleep } from './lib.mjs';

let pass = 0, failN = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); } else { failN++; console.log('  FAIL', name, extra); } };
const media = path.resolve('_tests/media');
const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  await S(() => document.querySelector('.primary.big').click());
  await sleep(400);
  // helper project: one gen clip, scaleX keys 100 -> 400 over 4s
  await S(async () => {
    const proj = window.__projectLib;
    const store = window.__store;
    const p = proj.createProject({ name: 'R', width: 640, height: 360 });
    const v1 = p.tracks.find((t) => t.name === 'V1').id;
    const a = proj.createClip('gen', v1, 0, 5, { gen: { scene: 'sunsetCoast', params: {} }, name: 'A' });
    proj.setKeyframe(a, 'scaleX', 0, 100, 'easeInOut'); proj.setKeyframe(a, 'scaleX', 4, 400, 'easeInOut');
    proj.setKeyframe(a, 'x', 0, -300, 'backOut'); proj.setKeyframe(a, 'x', 5, 300, 'linear');
    proj.setKeyframe(a, 'y', 0, 0, 'bounce'); proj.setKeyframe(a, 'y', 4, 100, 'linear');
    p.clips.push(a);
    store.setProject(p);
    window.__S.startScreen = false;
    window.__orig = JSON.parse(JSON.stringify(a));
    window.__proj = proj;
  });
  await sleep(500);

  // 1. split preserves animation (incl. easing)
  const diffs = await S(() => {
    const proj = window.__proj;
    const orig = window.__orig;
    window.__S.time = 2.0;
    window.__S.selection = [window.__S.project.clips[0].id];
    window.__store.splitAtPlayhead();
    const [l, r] = window.__S.project.clips.slice().sort((a, b) => a.start - b.start);
    const out = {};
    let worst = 0;
    for (const key of ['scaleX', 'x', 'y']) {
      let w = 0;
      for (let t = 0.1; t < 5; t += 0.37) {
        const want = proj.paramAt(orig, key, t);
        const got = t < 2 ? proj.paramAt(l, key, t) : proj.paramAt(r, key, t - 2);
        w = Math.max(w, Math.abs(want - got) / (Math.abs(want) + 50));
      }
      out[key] = +w.toFixed(4); worst = Math.max(worst, w);
    }
    out.worst = worst;
    return out;
  });
  console.log('   split deviation per param:', JSON.stringify(diffs));
  check('split keeps animation within 3% (bezier subdivision + baked bounce)', diffs.worst < 0.03, JSON.stringify(diffs));
  await S(() => window.__store.undo());

  // 2. ruler scrubbing releases cleanly (no pageerror, no stuck listener)
  const ruler = await (await page.$('.ruler')).boundingBox();
  await page.mouse.move(ruler.x + 200, ruler.y + 10);
  await page.mouse.down();
  await page.mouse.move(ruler.x + 300, ruler.y + 10, { steps: 4 });
  await page.mouse.up();
  const tAfter = await S(() => window.__S.time);
  await page.mouse.move(ruler.x + 600, ruler.y + 10, { steps: 4 });
  await sleep(200);
  const tHover = await S(() => window.__S.time);
  check('ruler: playhead does not follow hover after release', Math.abs(tAfter - tHover) < 1e-6, `${tAfter} vs ${tHover}`);
  check('ruler: no page errors', page.logs.filter((l) => l.includes('pageerror')).length === 0, page.logs.join('|'));

  // 3. graph editor: Delete removes the keyframe, not the clip
  await S(() => { const c = window.__S.project.clips[0]; window.__S.selection = [c.id]; window.__S.rightTab = 'curves'; window.__S.graphKey = 'scaleX'; window.__S.graphSel = -1; });
  await sleep(400);
  const gc = await (await page.$('canvas.gc')).boundingBox();
  // first key sits at the left edge, value 100 (bottom)
  await page.mouse.click(gc.x + gc.width * (30 / 292), gc.y + gc.height * (0.82));
  await sleep(200);
  const sel = await S(() => window.__S.graphSel);
  await page.keyboard.press('Delete');
  await sleep(300);
  const st = await S(() => ({ clips: window.__S.project.clips.length, keys: window.__S.project.clips[0].kf.scaleX ? window.__S.project.clips[0].kf.scaleX.length : 0 }));
  check('graph: Delete removes only the selected keyframe', st.clips === 1 && st.keys === 1, JSON.stringify({ sel, ...st }));
  await S(() => window.__store.undo());

  // 3b. graph: double-click adds a keyframe
  await S((x, y) => { const c = document.querySelector('canvas.gc'); c.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: x, clientY: y })); }, gc.x + gc.width * 0.5, gc.y + gc.height * 0.2);
  await sleep(300);
  const nk = await S(() => window.__S.project.clips[0].kf.scaleX.length);
  check('graph: double-click adds a key', nk === 3, String(nk));
  await S(() => window.__store.undo());

  // 4. graph clamps to parameter bounds (blur radius max 120)
  await S(async () => {
    const proj = window.__proj;
    const c = window.__S.project.clips[0];
    window.__store.addEffect(c.id, 'blur');
    const fx = window.__S.project.clips[0].fx[0];
    window.__store.edit('k', (p) => { const cc = p.clips[0]; proj.setKeyframe(cc, `fx.${fx.id}.radius`, 0, 10); proj.setKeyframe(cc, `fx.${fx.id}.radius`, 3, 50); });
    window.__S.graphKey = `fx.${fx.id}.radius`;
    window.__S.rightTab = 'curves';
    window.__S.graphSel = 1;
  });
  await sleep(400);
  const gc2 = await (await page.$('canvas.gc')).boundingBox();
  // drag the selected key way above the top of the graph
  const startX = gc2.x + gc2.width * ((30 + (3 / 5) * (292 - 36)) / 292);
  await page.mouse.move(startX, gc2.y + gc2.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(startX, gc2.y - 5, { steps: 6 });
  await page.mouse.up();
  await sleep(300);
  const rv = await S(() => { const c = window.__S.project.clips[0]; const k = Object.keys(c.kf).find((x) => x.startsWith('fx.')); return Math.max(...c.kf[k].map((q) => q.v)); });
  check('graph: value clamped to Blur radius max (120)', rv <= 120.0001, String(rv));

  // 5. locked track delete shows a message
  await S(() => { const t = window.__S.project.tracks.find((t) => t.name === 'V1'); t.lock = true; window.__S.selection = [window.__S.project.clips[0].id]; });
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await S(() => { window.__S.selection = [window.__S.project.clips[0].id]; });
  await page.keyboard.press('Delete');
  await sleep(300);
  const toastTxt = await S(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|'));
  check('delete on locked track explains why nothing happened', /locked/.test(toastTxt), toastTxt);
  check('clip survived', (await S(() => window.__S.project.clips.length)) === 1);
  await S(() => { window.__S.project.tracks.find((t) => t.name === 'V1').lock = false; });

  // 6. paste twice does not stack
  await S(() => { window.__S.selection = [window.__S.project.clips[0].id]; window.__S.time = 0; });
  await page.keyboard.down('Control'); await page.keyboard.press('c'); await page.keyboard.up('Control');
  await S(() => { window.__S.time = 6; });
  await page.keyboard.down('Control'); await page.keyboard.press('v'); await page.keyboard.up('Control');
  await sleep(200);
  await page.keyboard.down('Control'); await page.keyboard.press('v'); await page.keyboard.up('Control');
  await sleep(200);
  const starts = await S(() => window.__S.project.clips.map((c) => +c.start.toFixed(2)).sort((a, b) => a - b));
  check('paste twice places clips one after another', starts.length === 3 && starts[2] > starts[1] + 4, JSON.stringify(starts));
  await S(() => { window.__S.selection = []; });

  // 7. imported clip: inspector clamps duration; empty field ignored; fade handle vs trim
  const [chooser] = await Promise.all([page.waitForFileChooser(), S(() => { window.__S.leftTab = 'media'; [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Import media')).click(); })]);
  await chooser.accept([`${media}/clip.mp4`]);
  await sleep(2500);
  await S(() => document.querySelector('.item button[aria-label="Add to timeline"]').click());
  await sleep(500);
  const vclip = await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'video'); window.__S.rightTab = 'clip'; return { id: c.id, dur: c.dur, start: c.start }; });
  const inputs = await page.$$('.insp .grid3 input');
  await inputs[1].focus(); await S(() => document.activeElement.select()); await page.keyboard.type('99'); await page.keyboard.press('Tab');
  await sleep(300);
  let d = await S((id) => window.__S.project.clips.find((c) => c.id === id).dur, vclip.id);
  check('inspector duration clamps to media length', d <= 3.01, String(d));
  await inputs[1].focus(); await S(() => document.activeElement.select()); await page.keyboard.press('Backspace'); await page.keyboard.press('Tab');
  await sleep(300);
  d = await S((id) => window.__S.project.clips.find((c) => c.id === id).dur, vclip.id);
  check('empty duration field is ignored', d > 2.9, String(d));
  // trim left edge at mid-height of a selected clip with audio -> must trim, not set a fade
  await S((id) => { window.__S.selection = [id]; }, vclip.id);
  await sleep(300);
  await S((id) => { document.querySelector(`[data-clip="${id}"]`).scrollIntoView({ inline: 'center' }); }, vclip.id);
  await sleep(300);
  const cr = await S((id) => { const r = document.querySelector(`[data-clip="${id}"]`).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, vclip.id);
  await page.mouse.move(cr.x + 2, cr.y + cr.h / 2);
  await page.mouse.down();
  await page.mouse.move(cr.x + 42, cr.y + cr.h / 2, { steps: 5 });
  await page.mouse.up();
  await sleep(300);
  const after = await S((id) => { const c = window.__S.project.clips.find((c) => c.id === id); return { start: c.start, fadeIn: c.fadeIn, in: c.in }; }, vclip.id);
  check('left-edge drag on selected audio-bearing clip trims (no fade)', after.fadeIn === 0 && after.start > vclip.start + 0.1, JSON.stringify(after));

  // 8. corrupt / hostile project files
  const dir = path.resolve('_tests/downloads'); fs.mkdirSync(dir, { recursive: true });
  const hostile = path.join(dir, 'fps0.json');
  fs.writeFileSync(hostile, JSON.stringify({ clips: [], tracks: [{ id: 't', type: 'video' }], fps: 0, width: 'x', height: 0, name: '  ' }));
  await S(() => { window.confirm = () => true; delete window.showOpenFilePicker; });
  const [ch2] = await Promise.all([page.waitForFileChooser(), page.keyboard.down('Control').then(() => page.keyboard.press('o')).then(() => page.keyboard.up('Control'))]);
  await ch2.accept([hostile]);
  await sleep(1500);
  const hp = await S(() => ({ fps: window.__S.project.fps, w: window.__S.project.width, h: window.__S.project.height, name: window.__S.project.name }));
  check('hostile project values are sanitised (no hang)', hp.fps === 30 || hp.fps === 1, JSON.stringify(hp));
  check('hostile size sanitised', hp.w === 1280 && hp.h === 64, JSON.stringify(hp));
  const trunc = path.join(dir, 'trunc.pmotion');
  fs.writeFileSync(trunc, Buffer.concat([Buffer.from('PMOTION1'), Buffer.from([0xff, 0xff, 0, 0]), Buffer.from('{"app"')]));
  const [ch3] = await Promise.all([page.waitForFileChooser(), page.keyboard.down('Control').then(() => page.keyboard.press('o')).then(() => page.keyboard.up('Control'))]);
  await ch3.accept([trunc]);
  await sleep(800);
  const tt = await S(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|'));
  check('truncated project: clear message', /truncated or corrupted/.test(tt), tt);

  // 9. misc
  await S(() => { document.querySelector('.bar') ; });
  console.log('page logs:', page.logs);
} finally { await browser.close(); }
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
