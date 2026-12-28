import { launch, openPage, shot, sleep } from './lib.mjs';

let pass = 0, failN = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); } else { failN++; console.log('  FAIL', name, extra); } };

const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  const clipsOf = () => S(() => JSON.parse(JSON.stringify(window.__S.project.clips)));
  const click = async (sel) => { const el = await page.$(sel); await el.click(); await sleep(150); };
  const clickText = async (sel, text) => {
    const ok = await S((sel, text) => { const el = [...document.querySelectorAll(sel)].find((x) => x.textContent.trim().includes(text)); if (el) { el.click(); return true; } return false; }, sel, text);
    await sleep(200);
    return ok;
  };

  // --- new project
  await clickText('button', 'New empty project');
  await sleep(500);
  check('start screen closed', !(await S(() => window.__S.startScreen)));
  check('empty project has tracks', (await S(() => window.__S.project.tracks.length)) === 5);

  // --- add scene via Scenes tab double click
  await clickText('.tabs button', 'Scenes');
  await sleep(300);
  await S(() => { document.querySelectorAll('.card')[0].dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  await sleep(300);
  let clips = await clipsOf();
  check('scene clip added', clips.length === 1 && clips[0].type === 'gen', JSON.stringify(clips.map((c) => c.type)));
  // add second scene appended at end by moving playhead
  await S(() => window.__player.seek(5));
  await S(() => { document.querySelectorAll('.card')[3].dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  await sleep(300);
  clips = await clipsOf();
  check('second scene added', clips.length === 2);

  // --- title
  await clickText('.tabs button', 'Titles');
  await S(() => window.__player.seek(1));
  await S(() => { document.querySelectorAll('.card')[1].dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  await sleep(300);
  clips = await clipsOf();
  check('title added', clips.some((c) => c.type === 'title'));
  await shot(page, 'edit-1-added');

  // --- select first scene clip by clicking
  const clipRect = async (id) => S((id) => { const r = document.querySelector(`[data-clip="${id}"]`).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, id);
  const scene1 = clips.find((c) => c.type === 'gen');
  let r = await clipRect(scene1.id);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  await sleep(300);
  check('selection set', (await S(() => window.__S.selection.length)) === 1);
  const insp = await S(() => document.querySelector('.insp .body').textContent);
  check('inspector shows transform', insp.includes('Position X') && insp.includes('Opacity'));

  // --- param edit through number input
  await S(() => window.__player.seek(0));
  await S(() => { const inp = document.querySelectorAll('.prow')[0].querySelector('input.num'); inp.focus(); });
  const posInput = (await page.$$('.prow'))[0];
  const num = await posInput.$('input.num');
  await num.focus();
  await S(() => document.activeElement.select());
  await page.keyboard.type('120');
  await page.keyboard.press('Tab');
  await sleep(300);
  clips = await clipsOf();
  check('position X edited', clips.find((c) => c.id === scene1.id).p.x === 120, String(clips.find((c) => c.id === scene1.id).p.x));

  // --- keyframes: toggle at t=0, move to 2s, change value
  const dia = await posInput.$('.dia');
  await dia.click();
  await sleep(200);
  await S(() => window.__player.seek(2));
  await sleep(200);
  const num2 = await (await page.$$('.prow'))[0].$('input.num');
  await num2.focus();
  await S(() => document.activeElement.select());
  await page.keyboard.type('-200');
  await page.keyboard.press('Tab');
  await sleep(300);
  clips = await clipsOf();
  const kf = clips.find((c) => c.id === scene1.id).kf.x;
  check('keyframes created', kf && kf.length === 2 && kf[1].v === -200 && Math.abs(kf[1].t - 2) < 0.01, JSON.stringify(kf));
  await S(() => window.__player.seek(1));
  await sleep(200);
  const mid = await S(() => document.querySelectorAll('.prow')[0].querySelector('input.num').value);
  check('interpolated value at 1s is ~-40', Math.abs(parseFloat(mid) - (-40)) < 3, mid);

  // --- keyframes tab + graph editor
  await clickText('.insp .tabs button', 'Keyframes');
  await sleep(300);
  await shot(page, 'edit-2-graph');
  // click on the keyframe in the graph
  const gc = await (await page.$('canvas.gc')).boundingBox();
  check('graph canvas visible', gc && gc.width > 100);
  // select second keyframe: its x position is at the right of the canvas ... compute via scaling
  await page.mouse.click(gc.x + gc.width * (30 + (2 / 5.0) * (292 - 36)) / 292, gc.y + gc.height * 0.5);
  await sleep(200);
  const gsel = await S(() => window.__S.graphSel);
  console.log('   graphSel', gsel);
  await S(() => { window.__S.graphSel = 0; });
  await sleep(200);
  await shot(page, 'edit-3-graph-sel');
  const ebtn = await page.$$('.eb');
  check('ease buttons shown', ebtn.length >= 12);
  await ebtn[10].click(); // backOut
  await sleep(200);
  clips = await clipsOf();
  check('easing changed', clips.find((c) => c.id === scene1.id).kf.x[0].e === 'backOut');
  await ebtn[15].click(); // bezier
  await sleep(200);
  clips = await clipsOf();
  check('bezier easing', clips.find((c) => c.id === scene1.id).kf.x[0].e === 'bezier' && clips.find((c) => c.id === scene1.id).kf.x[0].b.length === 4);
  await shot(page, 'edit-4-bezier');

  // --- undo / redo via keyboard
  await S(() => document.activeElement && document.activeElement.blur());
  const before = (await clipsOf()).find((c) => c.id === scene1.id).kf.x[0].e;
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(200);
  const afterU = (await clipsOf()).find((c) => c.id === scene1.id).kf.x[0].e;
  check('undo reverts easing', afterU !== before && afterU === 'backOut', afterU);
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('z'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await sleep(200);
  const afterR = (await clipsOf()).find((c) => c.id === scene1.id).kf.x[0].e;
  check('redo restores easing', afterR === 'bezier', afterR);

  // --- effects tab
  await clickText('.insp .tabs button', 'Effects');
  await clickText('.tabs button', 'Effects'); // left bin tab "Effects"
  await sleep(200);
  // add Lift/Gamma/Gain via bin
  await S(() => { const el = [...document.querySelectorAll('.item')].find((x) => x.textContent.includes('Lift / Gamma / Gain')); el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  await sleep(300);
  await S(() => { const el = [...document.querySelectorAll('.item')].find((x) => x.textContent.includes('RGB Curves')); el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  await sleep(300);
  clips = await clipsOf();
  check('two effects added', clips.find((c) => c.id === scene1.id).fx.length === 2, String(clips.find((c) => c.id === scene1.id).fx.length));
  // drag the lift wheel
  const wheel = await (await page.$('.wheel')).boundingBox();
  await page.mouse.move(wheel.x + wheel.width / 2, wheel.y + wheel.height / 2);
  await page.mouse.down();
  await page.mouse.move(wheel.x + wheel.width * 0.85, wheel.y + wheel.height * 0.3, { steps: 6 });
  await page.mouse.up();
  await sleep(300);
  clips = await clipsOf();
  const w = clips.find((c) => c.id === scene1.id).fx[0].p;
  check('lift wheel dragged', w.liftX > 0.3 && w.liftY > 0.2, JSON.stringify([w.liftX, w.liftY]));
  // curves: click to add a point
  const cc = await (await page.$('canvas.cvs')).boundingBox();
  await page.mouse.click(cc.x + cc.width * 0.5, cc.y + cc.height * 0.3);
  await sleep(300);
  clips = await clipsOf();
  check('curve point added', clips.find((c) => c.id === scene1.id).fx[1].p.curves.m.length === 3);
  await shot(page, 'edit-5-effects');

  // --- play / pause / step
  await S(() => window.__player.seek(0));
  await page.keyboard.press('Space');
  await sleep(1300);
  const tPlay = await S(() => window.__S.time);
  check('playback advances', tPlay > 0.5, String(tPlay));
  await page.keyboard.press('Space');
  await sleep(300);
  const playing = await S(() => window.__S.playing);
  check('paused', !playing);
  const t0 = await S(() => window.__S.time);
  await page.keyboard.press('ArrowRight');
  await sleep(200);
  const t1 = await S(() => window.__S.time);
  check('frame step +1', Math.abs(t1 - (Math.round(t0 * 30) / 30 + 1 / 30)) < 0.002, `${t0} -> ${t1}`);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await sleep(150);
  const t2 = await S(() => window.__S.time);
  check('frame step -2', Math.abs(t2 - (t1 - 2 / 30)) < 0.002);

  // --- razor split
  await S(() => window.__player.seek(0));
  clips = await clipsOf();
  const nBefore = clips.length;
  await page.keyboard.press('c');
  r = await clipRect(scene1.id);
  await page.mouse.click(r.x + r.w * 0.5, r.y + r.h * 0.6);
  await sleep(300);
  await page.keyboard.press('v');
  clips = await clipsOf();
  check('razor split', clips.length === nBefore + 1, `${nBefore} -> ${clips.length}`);
  const pieces = clips.filter((c) => c.name === scene1.name && c.type === 'gen' && c.in >= 0).sort((a, b) => a.start - b.start);
  check('split pieces contiguous', pieces.length >= 2 && Math.abs(pieces[0].start + pieces[0].dur - pieces[1].start) < 0.01);
  check('kf distributed on split', pieces[0].kf.x && pieces[1].kf.x, JSON.stringify([pieces[0].kf.x, pieces[1].kf.x]));

  // --- split at playhead via S key, ripple delete
  await S(() => window.__player.seek(7));
  const second = clips.find((c) => c.start >= 4.9 && c.type === 'gen');
  r = await clipRect(second.id);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h * 0.6);
  await page.keyboard.press('s');
  await sleep(250);
  clips = await clipsOf();
  const parts = clips.filter((c) => c.name === second.name).sort((a, b) => a.start - b.start);
  check('S splits at playhead', parts.length === 2 && Math.abs(parts[1].start - 7) < 0.02, JSON.stringify(parts.map((p) => [p.start, p.dur])));
  // ripple delete the first part (selected after split = right piece; select left)
  r = await clipRect(parts[0].id);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h * 0.6);
  const rightStartBefore = parts[1].start;
  await page.keyboard.down('Shift'); await page.keyboard.press('Delete'); await page.keyboard.up('Shift');
  await sleep(250);
  clips = await clipsOf();
  const rightAfter = clips.find((c) => c.id === parts[1].id);
  check('ripple delete closes gap', rightAfter && Math.abs(rightAfter.start - parts[0].start) < 0.02, `${rightStartBefore} -> ${rightAfter && rightAfter.start}`);

  // --- move with snapping: drag title clip close to scene start
  const title = clips.find((c) => c.type === 'title');
  r = await clipRect(title.id);
  const target = clips.filter((c) => c.type === 'gen').sort((a, b) => a.start - b.start)[1];
  const zoom = await S(() => window.__S.zoom);
  // drag title so its start lands ~3px away from target end (snap)
  const wantStart = target.start + target.dur + 0.03;
  const dx = (wantStart - title.start) * zoom;
  await page.mouse.move(r.x + r.w / 2, r.y + r.h / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.w / 2 + dx / 2, r.y + r.h / 2, { steps: 5 });
  await page.mouse.move(r.x + r.w / 2 + dx, r.y + r.h / 2, { steps: 5 });
  await page.mouse.up();
  await sleep(250);
  clips = await clipsOf();
  const moved = clips.find((c) => c.id === title.id);
  const snapped = clips.some((c) => c.id !== title.id && (Math.abs(c.start + c.dur - moved.start) < 0.002 || Math.abs(c.start - moved.start) < 0.002 || Math.abs(c.start - (moved.start + moved.dur)) < 0.002 || Math.abs(moved.start) < 0.002));
  check('drag moved clip', Math.abs(moved.start - title.start) > 0.3, `${title.start} -> ${moved.start}`);
  check('drag snapped to an edge', snapped, `moved.start=${moved.start}`);

  // --- trim right edge
  r = await clipRect(title.id);
  const durBefore = moved.dur;
  await page.mouse.move(r.x + r.w - 2, r.y + r.h / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.w - 2 - 60, r.y + r.h / 2, { steps: 6 });
  await page.mouse.up();
  await sleep(250);
  clips = await clipsOf();
  const trimmed = clips.find((c) => c.id === title.id);
  check('trim right shortens clip', trimmed.dur < durBefore - 0.3, `${durBefore} -> ${trimmed.dur}`);
  // trim left edge
  r = await clipRect(title.id);
  await page.mouse.move(r.x + 2, r.y + r.h / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + 2 + 30, r.y + r.h / 2, { steps: 4 });
  await page.mouse.up();
  await sleep(250);
  clips = await clipsOf();
  const trimmedL = clips.find((c) => c.id === title.id);
  check('trim left moves start', trimmedL.start > trimmed.start + 0.1 && Math.abs((trimmedL.start + trimmedL.dur) - (trimmed.start + trimmed.dur)) < 0.02);

  // --- track toggles
  await S(() => { document.querySelector('.head button[aria-label="Toggle mute"]').click(); });
  await S(() => { document.querySelector('.head button[aria-label="Toggle lock"]').click(); });
  await sleep(200);
  const tr0 = await S(() => ({ mute: window.__S.project.tracks[0].mute, lock: window.__S.project.tracks[0].lock }));
  check('track mute/lock toggles', tr0.mute && tr0.lock, JSON.stringify(tr0));
  await S(() => { document.querySelector('.head button[aria-label="Toggle mute"]').click(); document.querySelector('.head button[aria-label="Toggle lock"]').click(); });

  // --- markers & in/out
  await S(() => window.__player.seek(3));
  await page.keyboard.press('m');
  await page.keyboard.press('i');
  await S(() => window.__player.seek(6));
  await page.keyboard.press('o');
  await sleep(200);
  const mk = await S(() => ({ m: window.__S.project.markers.length, i: window.__S.project.inPoint, o: window.__S.project.outPoint }));
  check('marker + in/out', mk.m === 1 && Math.abs(mk.i - 3) < 0.05 && Math.abs(mk.o - 6) < 0.05, JSON.stringify(mk));

  // --- zoom
  const z0 = await S(() => window.__S.zoom);
  await page.keyboard.press('=');
  await sleep(100);
  const z1 = await S(() => window.__S.zoom);
  check('zoom in key', z1 > z0);
  await page.mouse.move(700, 800);
  await page.keyboard.down('Control');
  await page.mouse.wheel({ deltaY: -300 });
  await page.keyboard.up('Control');
  await sleep(200);
  const z2 = await S(() => window.__S.zoom);
  check('ctrl+wheel zoom', z2 > z1, `${z1} -> ${z2}`);
  await clickText('.bar button', 'Fit');
  await sleep(200);
  await shot(page, 'edit-6-final');

  // --- transitions via menu in clip inspector
  await clickText('.insp .tabs button', 'Clip');
  r = await clipRect(clips.find((c) => c.type === 'gen').id);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h * 0.6);
  await sleep(200);
  await S(() => { const sel = document.querySelector('select[aria-label="In transition"]'); sel.value = 'wipeR'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(250);
  clips = await clipsOf();
  check('transition set', clips.some((c) => c.tin.type === 'wipeR'));

  // --- menu: add adjustment layer, add track, shortcuts dialog
  await clickText('.mbtn', 'Add');
  await clickText('.dd .mi', 'Adjustment layer');
  await sleep(200);
  clips = await clipsOf();
  check('adjustment layer added', clips.some((c) => c.type === 'adjust'));
  await page.keyboard.type('?');
  await sleep(300);
  check('shortcuts dialog', (await S(() => window.__S.dialog)) === 'shortcuts');
  await shot(page, 'edit-7-shortcuts');
  await page.keyboard.press('Escape');
  await sleep(200);
  check('esc closes dialog', (await S(() => window.__S.dialog)) === null);

  console.log('console problems:', page.logs);
  if (page.logs.length) failN++;
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
