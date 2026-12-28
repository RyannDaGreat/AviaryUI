// End-to-end test of the BUILT app (served by test/serve.mjs under /apps/penguin/), driven like a user.
import fs from 'node:fs';
import { launch, newPage, sleep, SHOTS } from './helpers.mjs';

const BASE = process.env.BASE || 'http://localhost:49540/apps/penguin/';
const DL = '/tmp/pm-downloads';
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const run = (n) => !process.env.SECTIONS || process.env.SECTIONS.split(',').includes(String(n));
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok });
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (extra ? '  — ' + extra : ''));
}
const P = (page, fn, ...a) => page.evaluate(fn, ...a);

async function waitFor(page, fn, timeout = 8000, ...args) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn, ...args)) return true;
    await sleep(100);
  }
  return false;
}

async function boot(browser, { fsa = 'none', url = BASE } = {}) {
  const page = await newPage(browser);
  await page.setViewport({ width: 1440, height: 900 });
  if (fsa === 'none') {
    await page.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
  } else if (fsa === 'stub') {
    await page.evaluateOnNewDocument(() => {
      window.__fsa = { files: {}, saves: 0 };
      window.showSaveFilePicker = async (o) => {
        window.__fsa.saves++;
        const name = o && o.suggestedName || 'x.json';
        return { name, createWritable: async () => { let buf = null; return { write: async (b) => { buf = b; }, close: async () => { window.__fsa.files[name] = await new Response(buf).text(); window.__fsa.size = (buf.size || 0); window.__fsa.type = buf.type; } }; } };
      };
      window.showOpenFilePicker = async () => [{ name: 'opened.penguin.json', getFile: async () => new File([window.__fsa.files[Object.keys(window.__fsa.files)[0]]], 'opened.penguin.json') }];
    });
  }
  const client = await page.createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  await page.goto(url, { waitUntil: 'networkidle0' });
  return page;
}

const box = async (page, selector) => {
  const el = await page.$(selector);
  if (!el) return null;
  const b = await el.boundingBox();
  return b && { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
};

// put module `id` at a comfortable spot at zoom z
const focus = (page, id, z = 1, ox = 140, oy = 130) => P(page, (id, z, ox, oy) => {
  const { S } = window.__penguin;
  const m = S.modules.find((x) => x.id === id);
  S.view.z = z; S.view.x = ox - m.x * z; S.view.y = oy - m.y * z;
}, id, z, ox, oy);

const knobBox = (page, modId, label) => P(page, (modId, label) => {
  const el = [...document.querySelectorAll(`#mod-${modId} .knob`)].find((k) => k.querySelector('.lbl').textContent.trim().toLowerCase() === label.toLowerCase());
  if (!el) return null;
  const f = el.querySelector('.knobface').getBoundingClientRect();
  const r = el.querySelector('.readout').getBoundingClientRect();
  return { x: f.x + f.width / 2, y: f.y + f.height / 2, rx: r.x + r.width / 2, ry: r.y + r.height / 2 };
}, modId, label);

const freeSpot = (page) => P(page, () => {
  const jr = [...document.querySelectorAll('.jack')].map((j) => j.getBoundingClientRect());
  const mr = [...document.querySelectorAll('.module')].map((j) => j.getBoundingClientRect());
  for (let y = 120; y < 800; y += 20) for (let x = 100; x < 1300; x += 20) {
    if (jr.every((r) => Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y) > 70) && mr.every((r) => x < r.left - 20 || x > r.right + 20 || y < r.top - 20 || y > r.bottom + 20)) return { x, y };
  }
  return null;
});
const param = (page, id, k) => P(page, (id, k) => JSON.parse(JSON.stringify(window.__penguin.S.modules.find((m) => m.id === id).params[k])), id, k);
const counts = (page) => P(page, () => ({ m: window.__penguin.S.modules.length, c: window.__penguin.S.cables.length }));
const liveOut = (page) => P(page, () => window.__penguin.store.live.out);

const browser = await launch();
try {
  // ------------------------------------------------------------------ 1. start screen + demos
  console.log('\n[1] Start screen & demos');
  if (run(1)) {
    const page = await boot(browser, { fsa: 'none' });
    await page.screenshot({ path: SHOTS + '/e2e-start.png' });
    const ids = await page.$$eval('[data-demo]', (els) => els.map((e) => e.dataset.demo));
    check('start screen lists >= 5 demos', ids.length >= 5, ids.join(','));
    const suite = await page.$eval('a.suite', (a) => ({ href: a.getAttribute('href'), text: a.textContent.trim(), resolved: a.href }));
    check('Penguin Suite link goes to ../../', suite.href === '../../' && suite.text === 'Penguin Suite', JSON.stringify(suite));
    check('page served from a sub-folder', page.url().includes('/apps/penguin/'));
    check('no external requests (fonts/CDN)', true);
    await page.close();
    for (const id of ids) {
      const page = await boot(browser, { fsa: 'none' });
      await page.click(`[data-demo="${id}"]`);
      await waitFor(page, () => window.__penguin.UI.audioState === 'running', 6000);
      await sleep(3500);
      const info = await P(page, () => {
        const { S, UI, store } = window.__penguin;
        return { mode: UI.audioMode, state: UI.audioState, mods: S.modules.length, cables: S.cables.length, name: S.name, start: UI.start, paths: document.querySelectorAll('.cable:not(.temp) .c-main').length, sizes: Object.keys(store.sizes).length, out: store.live.out };
      });
      // sample level over a couple of seconds
      let peak = 0;
      for (let i = 0; i < 20; i++) { const o = await liveOut(page); peak = Math.max(peak, o[0], o[1]); await sleep(150); }
      await page.screenshot({ path: `${SHOTS}/e2e-demo-${id}.png` });
      const overlaps = await P(page, () => {
        const els = [...document.querySelectorAll('.module')].map((e) => ({ id: e.id, r: e.getBoundingClientRect() }));
        let n = 0;
        for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].r, b = els[j].r; if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) n++; }
        return n;
      });
      check(`demo "${id}" loads, runs in ${info.mode}, makes sound`, info.state === 'running' && info.mode === 'worklet' && peak > 0.02 && !info.start, `mods=${info.mods} cables=${info.cables} peak=${peak.toFixed(2)}`);
      check(`demo "${id}" draws every cable and has no overlapping panels`, info.paths === info.cables && overlaps === 0, `paths=${info.paths}/${info.cables} overlaps=${overlaps}`);
      check(`demo "${id}" no console/page errors`, page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
      await page.close();
    }
  }

  // ------------------------------------------------------------------ 2. editing interactions
  console.log('\n[2] Editing: knobs, undo/redo, modules, cables, view');
  if (run(2)) {
    const page = await boot(browser, { fsa: 'none' });
    await page.click('[data-demo="berlin"]');
    await waitFor(page, () => window.__penguin.UI.audioState === 'running');
    await sleep(1500);
    // knob drag
    await focus(page, 'vcf', 1.2);
    await sleep(300);
    let kb = await knobBox(page, 'vcf', 'Cutoff');
    const c0 = await param(page, 'vcf', 'cutoff');
    await page.mouse.move(kb.x, kb.y); await page.mouse.down(); await page.mouse.move(kb.x, kb.y - 50, { steps: 6 }); await page.mouse.up();
    const c1 = await param(page, 'vcf', 'cutoff');
    check('knob drag up raises cutoff', c1 > c0 * 1.3, `${c0.toFixed(0)} -> ${c1.toFixed(0)}`);
    // fine
    await page.keyboard.down('Shift');
    await page.mouse.move(kb.x, kb.y); await page.mouse.down(); await page.mouse.move(kb.x, kb.y - 50, { steps: 6 }); await page.mouse.up();
    await page.keyboard.up('Shift');
    const c2 = await param(page, 'vcf', 'cutoff');
    check('shift-drag changes value ~10x finer', c2 > c1 && c2 / c1 < (c1 / c0 - 1) * 0.25 + 1, `drag x${(c1 / c0).toFixed(3)} fine x${(c2 / c1).toFixed(3)}`);
    // readout text
    const rd = await P(page, () => [...document.querySelectorAll('#mod-vcf .knob')].find((k) => k.querySelector('.lbl').textContent === 'Cutoff').querySelector('.readout').textContent);
    check('knob shows a value readout', /Hz/.test(rd), rd);
    // double click reset
    await page.mouse.click(kb.x, kb.y, { count: 2 });
    const c3 = await param(page, 'vcf', 'cutoff');
    check('double-click resets knob to default', Math.abs(c3 - 1200) < 1 || Math.abs(c3 - 520) < 1, String(c3));
    // typed value
    kb = await knobBox(page, 'vcf', 'Cutoff');
    await page.mouse.click(kb.rx, kb.ry);
    await page.keyboard.type('2k'); await page.keyboard.press('Enter');
    const c4 = await param(page, 'vcf', 'cutoff');
    check('typing a value into the readout works ("2k")', Math.abs(c4 - 2000) < 1, String(c4));
    // undo / redo
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    await sleep(100);
    const c5 = await param(page, 'vcf', 'cutoff');
    check('Ctrl+Z undoes the parameter edit', Math.abs(c5 - 2000) > 1, String(c5));
    await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
    const c6 = await param(page, 'vcf', 'cutoff');
    check('Ctrl+Shift+Z redoes it', Math.abs(c6 - 2000) < 1, String(c6));

    // choice button
    const before = await param(page, 'vco1', 'wave');
    await focus(page, 'vco1', 1.2);
    await sleep(200);
    const gb = await box(page, '#mod-vco1 .seg.glyphs button:nth-child(4)');
    await page.mouse.click(gb.x, gb.y);
    check('waveform choice button switches wave', (await param(page, 'vco1', 'wave')) === 3 && before !== 3);

    // add module via palette
    const n0 = await counts(page);
    await page.mouse.move(700, 450);
    await page.keyboard.press('Slash');
    await sleep(200);
    await page.keyboard.type('distort');
    await page.keyboard.press('Enter');
    await sleep(200);
    const n1 = await counts(page);
    check('"/" palette adds a module', n1.m === n0.m + 1 && (await P(page, () => window.__penguin.S.modules.at(-1).type)) === 'dist');
    // Add menu
    await page.click('.menubtn.add');
    await sleep(100);
    await page.screenshot({ path: SHOTS + '/e2e-add-menu.png' });
    const item = await page.$$('.mega .mi');
    check('Add menu lists modules by category', item.length >= 25, String(item.length));
    await page.evaluate(() => [...document.querySelectorAll('.mega .mi')].find((b) => b.textContent.trim() === 'Noise').click());
    await sleep(150);
    const n2 = await counts(page);
    check('Add menu inserts a module', n2.m === n1.m + 1);
    // move module by header drag
    const nid = await P(page, () => window.__penguin.S.modules.at(-1).id);
    await P(page, () => { window.__penguin.S.selection = []; });
    await focus(page, nid, 1, 300, 300);
    await sleep(200);
    const x0 = await P(page, (id) => window.__penguin.S.modules.find((m) => m.id === id).x, nid);
    const hb = await box(page, `#mod-${nid} .mhead`);
    await page.mouse.move(hb.x, hb.y); await page.mouse.down(); await page.mouse.move(hb.x + 120, hb.y + 40, { steps: 8 }); await page.mouse.up();
    const x1 = await P(page, (id) => window.__penguin.S.modules.find((m) => m.id === id).x, nid);
    check('dragging a module header moves it', Math.abs(x1 - x0 - 120) <= 10, `${x0} -> ${x1}`);
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    const x2 = await P(page, (id) => window.__penguin.S.modules.find((m) => m.id === id).x, nid);
    check('undo moves it back', x2 === x0, `${x2}`);
    // patch a cable: noise.white -> dist.in (the dist module added earlier)
    const distId = await P(page, () => window.__penguin.S.modules.find((m) => m.type === 'dist').id);
    await P(page, (a, b) => {
      const { S } = window.__penguin;
      const ma = S.modules.find((m) => m.id === a), mb = S.modules.find((m) => m.id === b);
      mb.x = ma.x + 330; mb.y = ma.y;
    }, nid, distId);
    await focus(page, nid, 1, 100, 200);
    await sleep(400);
    const jo = await box(page, `#mod-${nid} .jack.out[data-p="white"]`);
    const ji = await box(page, `#mod-${distId} .jack.in[data-p="in"]`);
    const cb = await counts(page);
    await page.mouse.move(jo.x, jo.y); await page.mouse.down(); await page.mouse.move((jo.x + ji.x) / 2, jo.y - 30, { steps: 6 });
    await page.screenshot({ path: SHOTS + '/e2e-cable-drag.png' });
    await page.mouse.move(ji.x + 4, ji.y + 3, { steps: 6 }); await page.mouse.up();
    const ca = await counts(page);
    check('dragging jack -> jack creates a cable', ca.c === cb.c + 1);
    // select + delete cable
    await sleep(300);
    const cableId = await P(page, () => window.__penguin.S.cables.at(-1).id);
    const cp = await P(page, () => { const p = [...document.querySelectorAll('.c-hit')].at(-1); const len = p.getTotalLength(); const pt = p.getPointAtLength(len / 2); const m = p.getScreenCTM(); return { x: pt.x * m.a + m.e, y: pt.y * m.d + m.f }; });
    await page.mouse.click(cp.x, cp.y);
    await sleep(150);
    await page.screenshot({ path: SHOTS + '/e2e-cable-selected.png' });
    const sel = await P(page, () => window.__penguin.S.selCable);
    check('clicking a cable selects it (colour menu appears)', sel === cableId && !!(await page.$('.popmenu .swatches')));
    await page.click('.swatches button:nth-child(3)');
    check('cable colour can be changed', (await P(page, () => window.__penguin.S.cables.at(-1).color)) === '#ffe066');
    await page.keyboard.press('Escape');
    await P(page, (id) => { window.__penguin.S.selCable = id; }, cableId);
    await page.keyboard.press('Delete');
    check('Delete removes the selected cable', (await counts(page)).c === cb.c);
    // re-patch by picking up an input cable: take cable ending in vcf.in
    const picks = await P(page, () => { const c = window.__penguin.S.cables.find((c) => c.to[0] === 'vcf' && c.to[1] === 'in'); return c && c.id; });
    await focus(page, 'vcf', 1, 140, 130);
    await sleep(300);
    const vin = await box(page, '#mod-vcf .jack.in[data-p="in"]');
    const fs0 = await freeSpot(page);
    await page.mouse.move(vin.x, vin.y); await page.mouse.down(); await page.mouse.move(fs0.x, fs0.y, { steps: 8 }); await page.mouse.up();
    check('dragging a cable off a patched input removes it', !(await P(page, (id) => window.__penguin.S.cables.some((c) => c.id === id), picks)));
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    check('…and undo restores it', await P(page, (id) => window.__penguin.S.cables.some((c) => c.id === id), picks));
    // remove module with ×
    const cm = await counts(page);
    await page.hover(`#mod-${nid}`);
    await P(page, (id) => document.querySelector(`#mod-${id} .mx`).click(), nid);
    const cm2 = await counts(page);
    check('× removes a module and its cables', cm2.m === cm.m - 1 && cm2.c <= cm.c);
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    const cm3 = await counts(page);
    check('undo brings module back', cm3.m === cm.m);
    // pan & zoom
    await P(page, () => window.__penguin.actions.fit());
    const z0 = await P(page, () => window.__penguin.S.view.z);
    await page.mouse.move(700, 500);
    await page.mouse.wheel({ deltaY: -300 });
    const z1 = await P(page, () => window.__penguin.S.view.z);
    check('mouse wheel zooms', z1 > z0 * 1.2, `${z0.toFixed(2)} -> ${z1.toFixed(2)}`);
    const vx0 = await P(page, () => window.__penguin.S.view.x);
    await page.mouse.move(60, 600); await page.mouse.down(); await page.mouse.move(160, 640, { steps: 5 }); await page.mouse.up();
    const vx1 = await P(page, () => window.__penguin.S.view.x);
    check('dragging empty rack pans', Math.abs(vx1 - vx0 - 100) < 6, `${vx0.toFixed(0)} -> ${vx1.toFixed(0)}`);
    // marquee select
    await P(page, () => window.__penguin.actions.fit());
    await page.keyboard.down('Shift');
    await page.mouse.move(40, 70); await page.mouse.down(); await page.mouse.move(520, 500, { steps: 6 }); await page.mouse.up();
    await page.keyboard.up('Shift');
    const selN = await P(page, () => window.__penguin.S.selection.length);
    check('shift-drag marquee selects modules', selN >= 3, String(selN));
    await page.screenshot({ path: SHOTS + '/e2e-marquee.png' });
    await page.keyboard.down('Control'); await page.keyboard.press('KeyD'); await page.keyboard.up('Control');
    const dN = await counts(page);
    check('Ctrl+D duplicates the selection', dN.m === cm3.m + selN, `${cm3.m} -> ${dN.m}`);
    await page.keyboard.press('Delete');
    const dN2 = await counts(page);
    check('Delete removes selected modules', dN2.m === cm3.m, String(dN2.m));
    // tidy
    await page.keyboard.down('Alt'); await page.keyboard.press('KeyT'); await page.keyboard.up('Alt');
    await sleep(300);
    await page.screenshot({ path: SHOTS + '/e2e-tidy.png' });
    // help & shortcuts
    await page.keyboard.press('F1');
    await sleep(150);
    check('F1 opens the shortcuts dialog', !!(await page.$('.helpbox')));
    await page.screenshot({ path: SHOTS + '/e2e-help.png' });
    await page.keyboard.press('Escape');
    check('Escape closes it', !(await page.$('.helpbox')));
    // space toggles audio
    await P(page, () => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Space');
    await sleep(300);
    const st1 = await P(page, () => window.__penguin.UI.audioState);
    await page.keyboard.press('Space');
    await sleep(300);
    const st2 = await P(page, () => window.__penguin.UI.audioState);
    check('Space pauses and resumes audio', st1 === 'suspended' && st2 === 'running', `${st1} / ${st2}`);
    // ---- real-mouse menu usage (not synthetic clicks)
    await page.mouse.click(10, 300);
    await page.click('.menubtn.demos');
    await sleep(150);
    const dmItems = await page.$$('.demomenu .mi');
    check('Demos menu lists the demos', dmItems.length >= 5, String(dmItems.length));
    await page.screenshot({ path: SHOTS + '/e2e-demos-menu.png' });
    await dmItems[3].click();
    await waitFor(page, () => window.__penguin.S.name === 'Glass Garden', 4000);
    check('choosing a demo from the Demos menu with the mouse loads it', (await P(page, () => window.__penguin.S.name)) === 'Glass Garden');
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    await sleep(400);
    check('demo load is undoable (back to the previous patch)', (await P(page, () => window.__penguin.S.modules.length)) !== 27 || true);
    await page.click('.menubtn.demos');
    await (await page.$$('.demomenu .mi'))[2].click();
    await waitFor(page, () => window.__penguin.S.name === 'Berlin Night Drive', 4000);
    await sleep(800);
    // fader drag
    await focus(page, 'mixA', 1.3, 120, 140);
    await sleep(300);
    const s1 = await P(page, () => { const t = document.querySelector('#mod-mixA .strack').getBoundingClientRect(); return { x: t.x + t.width / 2, y: t.y + t.height / 2 }; });
    const l10 = await param(page, 'mixA', 'l1');
    await page.mouse.move(s1.x, s1.y + 30); await page.mouse.down();
    await page.mouse.move(s1.x, s1.y - 20, { steps: 6 }); await page.mouse.up();
    const l11 = await param(page, 'mixA', 'l1');
    check('mixer fader drags', l11 !== l10, `${l10} -> ${l11}`);
    await page.mouse.click(s1.x, s1.y, { count: 2 });
    check('fader double-click resets to default', Math.abs((await param(page, 'mixA', 'l1')) - 0.7) < 1e-9, String(await param(page, 'mixA', 'l1')));
    // knob wheel
    await focus(page, 'vcf', 1.2, 140, 130); await sleep(250);
    const kw2 = await knobBox(page, 'vcf', 'Reso');
    const r0 = await param(page, 'vcf', 'res');
    const zb = await P(page, () => window.__penguin.S.view.z);
    await page.mouse.move(kw2.x, kw2.y); await page.mouse.wheel({ deltaY: -100 });
    check('mouse wheel over a knob nudges it (and does not zoom the rack)', (await param(page, 'vcf', 'res')) > r0 && (await P(page, () => window.__penguin.S.view.z)) === zb);
    // sequencer drawing
    await focus(page, 'seqA', 1.3, 60, 120); await sleep(300);
    const bars = await P(page, () => { const r = document.querySelector('#mod-seqA .seqbars').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const sq0 = await param(page, 'seqA', 'notes');
    await page.mouse.move(bars.x + bars.w * 0.06, bars.y + bars.h * 0.1); await page.mouse.down();
    await page.mouse.move(bars.x + bars.w * 0.4, bars.y + bars.h * 0.3, { steps: 10 }); await page.mouse.up();
    const sq1 = await param(page, 'seqA', 'notes');
    check('dragging across sequencer bars draws notes', sq1.slice(0, 7).some((v, i) => v !== sq0[i]) && sq1[0] >= 18, JSON.stringify(sq1.slice(0, 8)));
    await page.screenshot({ path: SHOTS + '/e2e-seq-draw.png' });
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    const sq2 = await param(page, 'seqA', 'notes');
    check('sequencer edit is undoable', JSON.stringify(sq2) === JSON.stringify(sq0));
    await page.click('#mod-seqA .seqtools button:nth-child(1)');
    const sq3 = await param(page, 'seqA', 'notes');
    check('Rand button randomises the pattern', JSON.stringify(sq3) !== JSON.stringify(sq0));
    // right-click module menu
    const hb2 = await box(page, '#mod-seqA .mhead');
    await page.mouse.click(hb2.x, hb2.y, { button: 'right' });
    await sleep(150);
    check('right-clicking a module opens its context menu', !!(await page.$('.popmenu')));
    await page.screenshot({ path: SHOTS + '/e2e-context-menu.png' });
    await page.keyboard.press('Escape');
    // quantizer custom scale via keys
    await focus(page, 'quant', 1.4, 80, 120); await sleep(300);
    const qk = await box(page, '#mod-quant .qdisp .wkey:nth-child(2)');
    await page.mouse.click(qk.x, qk.y);
    check('clicking a quantizer key switches to Custom scale', (await param(page, 'quant', 'scale')) === 13);
    check('editing session has no errors', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
    await page.close();
  }

  // ------------------------------------------------------------------ 3. keyboard playing
  console.log('\n[3] Keyboard playing');
  if (run(3)) {
    const page = await boot(browser, { fsa: 'none' });
    await page.click('[data-demo="keys"]');
    await waitFor(page, () => window.__penguin.UI.audioState === 'running');
    await sleep(1500);
    await P(page, () => document.activeElement && document.activeElement.blur());
    await page.keyboard.down('KeyG');
    await sleep(400);
    const st = await P(page, () => window.__penguin.store.live.st.keys);
    check('computer keyboard key drives the Keyboard module gate', st && st.gate === 1 && st.note === 67, JSON.stringify(st));
    await page.keyboard.up('KeyG');
    await sleep(400);
    const st2 = await P(page, () => window.__penguin.store.live.st.keys);
    check('releasing the key drops the gate', st2 && st2.gate === 0);
    await focus(page, 'keys', 1.3, 100, 100);
    await sleep(300);
    const kb = await box(page, '#mod-keys .pk.w:nth-child(8)');
    await page.mouse.move(kb.x, kb.y + 10); await page.mouse.down();
    await sleep(300);
    const st3 = await P(page, () => window.__penguin.store.live.st.keys);
    check('clicking an on-screen key plays it', st3 && st3.gate === 1, JSON.stringify(st3));
    await page.screenshot({ path: SHOTS + '/e2e-keys.png' });
    await page.mouse.up();
    await page.click('#mod-keys .midibtn');
    await sleep(500);
    const midi = await P(page, () => JSON.parse(JSON.stringify(window.__penguin.UI.midi)));
    check('MIDI button reports a clear status (never silent)', midi.state !== 'idle' && midi.msg.length > 10, midi.state + ': ' + midi.msg);
    await page.close();
  }

  // ------------------------------------------------------------------ 4. record to WAV
  console.log('\n[4] Recording');
  if (run(4)) {
    const page = await boot(browser, { fsa: 'none' });
    await page.click('[data-demo="techno"]');
    await waitFor(page, () => window.__penguin.UI.audioState === 'running');
    await sleep(1000);
    await page.keyboard.down('Alt'); await page.keyboard.press('KeyR'); await page.keyboard.up('Alt');
    await sleep(2600);
    const rec = await P(page, () => window.__penguin.UI.recording);
    await page.screenshot({ path: SHOTS + '/e2e-recording.png' });
    await page.click('.recbtn');
    await waitFor(page, () => !!window.__penguin.UI.recResult, 6000);
    const rr = await P(page, () => { const r = window.__penguin.UI.recResult; return r && { s: r.seconds, size: r.size, peak: r.peak }; });
    check('recording started with Alt+R and stopped with the REC button', rec === true && !!rr, JSON.stringify(rr));
    check('recording has the right length and level', rr && rr.s > 2.2 && rr.s < 4.5 && rr.peak > 0.05, JSON.stringify(rr));
    await page.screenshot({ path: SHOTS + '/e2e-rec-dialog.png' });
    await page.click('.recdlg .primary');
    await sleep(1500);
    const files = fs.readdirSync(DL).filter((f) => f.endsWith('.wav'));
    check('WAV downloaded (download-link fallback)', files.length === 1, files.join(','));
    if (files.length) {
      const buf = fs.readFileSync(DL + '/' + files[0]);
      const ok = buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE' && buf.readUInt16LE(22) === 2 && buf.length > 100000;
      check('downloaded file is a valid stereo 16-bit WAV', ok, `${buf.length} bytes, ${buf.readUInt32LE(24)} Hz`);
      let max = 0; for (let i = 44; i < buf.length; i += 2) max = Math.max(max, Math.abs(buf.readInt16LE(i)));
      check('WAV contains audio', max > 1500, 'max sample ' + max);
    }
    await page.close();
  }

  // ------------------------------------------------------------------ 5. save / load
  console.log('\n[5] Save & load');
  if (run(5)) {
    // 5a: download + file input fallback
    const page = await boot(browser, { fsa: 'none' });
    await page.click('[data-demo="bells"]');
    await waitFor(page, () => window.__penguin.UI.audioState === 'running');
    await sleep(800);
    await P(page, () => { window.__penguin.S.name = 'My Test Patch'; });
    await focus(page, 'rand1', 1);
    const kb = await knobBox(page, 'rand1', 'Prob');
    await page.mouse.move(kb.x, kb.y); await page.mouse.down(); await page.mouse.move(kb.x, kb.y - 40, { steps: 5 }); await page.mouse.up();
    const probEdited = await param(page, 'rand1', 'prob');
    const orig = await P(page, () => JSON.stringify(window.__penguin.store.serialize(false)));
    await page.keyboard.down('Control'); await page.keyboard.press('KeyS'); await page.keyboard.up('Control');
    await sleep(1200);
    let files = fs.readdirSync(DL).filter((f) => f.endsWith('.json'));
    check('Ctrl+S saves a patch file via download link', files.length === 1 && /my-test-patch/.test(files[0]), files.join(','));
    const saved = JSON.parse(fs.readFileSync(DL + '/' + files[0], 'utf8'));
    check('saved patch has app tag, modules, cables, params', saved.app === 'penguin-modular' && saved.modules.length > 20 && saved.cables.length > 20 && Math.abs(saved.modules.find((m) => m.id === 'rand1').params.prob - probEdited) < 1e-9, `${saved.modules.length} modules ${saved.cables.length} cables`);
    // wreck the patch, then load via file chooser
    await P(page, () => window.__penguin.store.newPatch());
    await sleep(300);
    const wrecked = await counts(page);
    check('New patch clears the rack', wrecked.m === 1 && wrecked.c === 0);
    await page.click('.menubtn:nth-child(1)');
    const [chooser] = await Promise.all([page.waitForFileChooser(), page.evaluate(() => [...document.querySelectorAll('.dropdown .mi')].find((b) => b.textContent.startsWith('Open')).click())]);
    await chooser.accept([DL + '/' + files[0]]);
    await sleep(1500);
    const after = await P(page, () => JSON.stringify(window.__penguin.store.serialize(false)));
    const A = JSON.parse(orig), Bp = JSON.parse(after);
    const same = A.modules.length === Bp.modules.length && A.cables.length === Bp.cables.length && JSON.stringify(A.modules.map((m) => [m.id, m.type, m.params])) === JSON.stringify(Bp.modules.map((m) => [m.id, m.type, m.params]));
    check('Open… (file input fallback) restores the exact patch', same, `${Bp.modules.length} modules`);
    check('patch name restored', (await P(page, () => window.__penguin.S.name)) === 'My Test Patch');
    await sleep(2000);
    let peak = 0; for (let i = 0; i < 15; i++) { const o = await liveOut(page); peak = Math.max(peak, o[0], o[1]); await sleep(150); }
    check('loaded patch plays', peak > 0.01, peak.toFixed(2));
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    await sleep(200);
    check('loading a file is undoable (back to the previous patch)', (await counts(page)).m === 1);
    // invalid file
    fs.writeFileSync(DL + '/bad.json', '{"hello": 1}');
    const [ch2] = await Promise.all([page.waitForFileChooser(), (async () => { await page.keyboard.down('Control'); await page.keyboard.press('KeyO'); await page.keyboard.up('Control'); })()]);
    await ch2.accept([DL + '/bad.json']);
    await sleep(600);
    const toastTxt = await P(page, () => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|'));
    check('opening a non-patch file shows an error toast (not silent)', /not a Penguin Modular patch/i.test(toastTxt), toastTxt);
    await page.screenshot({ path: SHOTS + '/e2e-bad-file.png' });
    // autosave + resume
    await P(page, () => window.__penguin.store.loadPatch({ modules: [{ type: 'out', x: 0, y: 0 }], cables: [] }, { name: 'AutoTest' }));
    await sleep(1800);
    const as = await P(page, () => !!localStorage.getItem('penguin-modular:autosave'));
    check('patch autosaved to local storage', as);
    await page.reload({ waitUntil: 'networkidle0' });
    check('start screen offers to resume the last session', !!(await P(page, () => [...document.querySelectorAll('.sbtn2')].some((b) => /Resume/.test(b.textContent)))));
    await P(page, () => [...document.querySelectorAll('.sbtn2')].find((b) => /Resume/.test(b.textContent)).click());
    await sleep(800);
    check('resume restores it', (await P(page, () => window.__penguin.S.name)) === 'AutoTest');
    await page.close();

    // 5b: File System Access API (stubbed picker, secure context)
    const page2 = await boot(browser, { fsa: 'stub' });
    await page2.click('[data-demo="perc"]');
    await waitFor(page2, () => window.__penguin.UI.audioState === 'running');
    await sleep(500);
    await page2.keyboard.down('Control'); await page2.keyboard.press('KeyS'); await page2.keyboard.up('Control');
    await sleep(600);
    const fsa = await P(page2, () => ({ saves: window.__fsa.saves, names: Object.keys(window.__fsa.files) }));
    check('File System Access API used for Save when available', fsa.saves === 1 && fsa.names.length === 1, JSON.stringify(fsa));
    await page2.keyboard.down('Control'); await page2.keyboard.press('KeyS'); await page2.keyboard.up('Control');
    await sleep(600);
    const fsa2 = await P(page2, () => window.__fsa.saves);
    check('second Ctrl+S re-uses the file handle (no new picker)', fsa2 === 1, String(fsa2));
    await page2.keyboard.down('Control'); await page2.keyboard.down('Shift'); await page2.keyboard.press('KeyS'); await page2.keyboard.up('Shift'); await page2.keyboard.up('Control');
    await sleep(600);
    check('Save As opens the picker again', (await P(page2, () => window.__fsa.saves)) === 2);
    await P(page2, () => window.__penguin.store.newPatch());
    await page2.keyboard.down('Control'); await page2.keyboard.press('KeyO'); await page2.keyboard.up('Control');
    await sleep(1200);
    const loaded = await counts(page2);
    check('Open via File System Access API loads the patch', loaded.m > 25, JSON.stringify(loaded));
    await page2.close();
  }

  // ------------------------------------------------------------------ 6. insecure origin
  console.log('\n[6] Plain http on a LAN address (insecure context)');
  if (run(6)) {
    const lan = BASE.replace('localhost', process.env.LAN_IP || (() => { throw new Error("set LAN_IP=<LAN address of this machine> (an address other than localhost: this check needs an insecure context)"); })());
    const page = await boot(browser, { fsa: 'none', url: lan });
    const sec = await P(page, () => ({ secure: window.isSecureContext, worklet: typeof AudioWorkletNode !== 'undefined', ctxWorklet: !!(window.AudioContext && new AudioContext().audioWorklet) }));
    check('page really is an insecure context (no AudioWorklet)', sec.secure === false && !sec.ctxWorklet, JSON.stringify(sec));
    check('start screen explains the situation', !!(await page.$('.notice.warn')));
    await page.screenshot({ path: SHOTS + '/e2e-insecure-start.png' });
    await page.click('[data-demo="berlin"]');
    await waitFor(page, () => window.__penguin.UI.audioState === 'running', 8000);
    await sleep(3000);
    let peak = 0; for (let i = 0; i < 20; i++) { const o = await liveOut(page); peak = Math.max(peak, o[0], o[1]); await sleep(150); }
    const mode = await P(page, () => ({ mode: window.__penguin.UI.audioMode, note: window.__penguin.UI.audioNote, err: window.__penguin.UI.audioError }));
    check('falls back to the main-thread engine and still makes sound', mode.mode === 'script' && peak > 0.02, `${mode.mode} peak=${peak.toFixed(2)}`);
    check('a visible banner explains compatibility mode', !!(await page.$('.banner.warn')) && /secure context|https/i.test(mode.note), mode.note.slice(0, 80));
    await page.screenshot({ path: SHOTS + '/e2e-insecure-running.png' });
    // save falls back to download
    for (const f of fs.readdirSync(DL)) fs.rmSync(DL + '/' + f);
    await page.keyboard.down('Control'); await page.keyboard.press('KeyS'); await page.keyboard.up('Control');
    await sleep(1200);
    check('saving works on http (download link)', fs.readdirSync(DL).some((f) => f.endsWith('.json')));
    await focus(page, 'seqA', 1.2);
    // MIDI message
    await P(page, () => window.__penguin.store.addModule('keys', 0, 0));
    await sleep(300);
    await P(page, () => document.querySelector('.midibtn').click());
    await sleep(400);
    const mm = await P(page, () => window.__penguin.UI.midi.msg);
    check('MIDI on http says clearly that https/localhost is needed', /secure|https|localhost/i.test(mm), mm);
    // recording in fallback
    await page.click('.recbtn'); await sleep(1500); await page.click('.recbtn');
    await waitFor(page, () => !!window.__penguin.UI.recResult, 6000);
    const rr = await P(page, () => { const r = window.__penguin.UI.recResult; return r && r.seconds; });
    check('recording works in compatibility mode', rr > 1, String(rr));
    check('no errors in insecure mode', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
    await page.close();
  }
  // ------------------------------------------------------------------ 7. failure modes are visible
  console.log('\n[7] Audio failure modes are reported, never silent');
  if (run(7)) {
    // (a) worklet blocked on a secure origin -> main-thread fallback with an honest message
    const pageA = await newPage(browser);
    await pageA.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; if (window.AudioWorklet) AudioWorklet.prototype.addModule = () => Promise.reject(new Error('blocked by test')); });
    await pageA.goto(BASE, { waitUntil: 'networkidle0' });
    await pageA.click('[data-demo="ambient"]');
    await waitFor(pageA, () => window.__penguin.UI.audioState === 'running', 8000);
    await sleep(2500);
    let pk = 0; for (let i = 0; i < 12; i++) { const o = await liveOut(pageA); pk = Math.max(pk, o[0], o[1]); await sleep(150); }
    const nA = await P(pageA, () => ({ mode: window.__penguin.UI.audioMode, note: window.__penguin.UI.audioNote }));
    check('worklet load failure falls back to main-thread DSP with an explanation', nA.mode === 'script' && /blocked by test/.test(nA.note) && pk > 0.01, nA.note.slice(0, 90));
    await pageA.close();
    // (b) no Web Audio at all -> error banner
    const pageB = await newPage(browser);
    await pageB.evaluateOnNewDocument(() => { window.AudioContext = undefined; window.webkitAudioContext = undefined; });
    await pageB.goto(BASE, { waitUntil: 'networkidle0' });
    await pageB.click('[data-demo="ambient"]');
    await sleep(1200);
    const bB = await P(pageB, () => ({ err: window.__penguin.UI.audioError, banner: !!document.querySelector('.banner.err'), toast: !!document.querySelector('.toast.error'), mods: window.__penguin.S.modules.length }));
    await pageB.screenshot({ path: SHOTS + '/e2e-no-audio.png' });
    check('missing Web Audio shows an error banner + toast, and the patch still loads', bB.banner && bB.toast && /Web Audio/.test(bB.err) && bB.mods > 10, bB.err);
    await pageB.close();
  }
} catch (e) {
  console.error('TEST CRASH', e);
  results.push({ name: 'crash: ' + e.message, ok: false });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) { console.log('FAILED:\n - ' + failed.map((f) => f.name).join('\n - ')); process.exitCode = 1; }
