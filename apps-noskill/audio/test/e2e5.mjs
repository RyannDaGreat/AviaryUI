// File System Access path (mocked picker), transport (loop/pause/edit while playing), keyboard, menus, view options, performance.
import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';

let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };
const browser = await launch();
try {
  const page = await openPage(browser, undefined, {
    beforeLoad: () => {
      window.__fs = { saves: [], writes: [], pickerCalls: 0 };
      window.showSaveFilePicker = async (opts) => {
        window.__fs.pickerCalls++;
        const name = opts.suggestedName;
        return { name, createWritable: async () => ({ write: async (b) => { window.__fs.writes.push({ name, size: b.size }); }, close: async () => {} }) };
      };
    },
  });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const ctrl = async (k, shift = false) => { await page.keyboard.down('Control'); if (shift) await page.keyboard.down('Shift'); await page.keyboard.press(k); if (shift) await page.keyboard.up('Shift'); await page.keyboard.up('Control'); };
  const waitIdle = () => page.waitForFunction(() => !window.__pa.app.busy && !window.__pa.app.dialog, { timeout: 60000 });

  await clickText(page, '.card', 'Sound Design Lab');
  await page.waitForFunction(() => window.__pa.app.screen === 'editor' && !window.__pa.app.busy);
  await sleep(800);

  console.log('File System Access path');
  await ctrl('s');
  await waitIdle();
  let fsState = await ev(() => JSON.parse(JSON.stringify(window.__fs)));
  ok(fsState.pickerCalls === 1 && fsState.writes.length === 1 && /\.pgaudio$/.test(fsState.writes[0].name), `Save uses the picker (${fsState.writes[0] && fsState.writes[0].name}, ${fsState.writes[0] && (fsState.writes[0].size / 1e6).toFixed(1)} MB)`);
  await ev(() => { window.__pa.S.setSel(0, 44100); });
  await page.keyboard.press('Delete');
  ok(await ev(() => window.__pa.app.dirty), 'Delete marks project dirty');
  await ctrl('s');
  await waitIdle();
  fsState = await ev(() => JSON.parse(JSON.stringify(window.__fs)));
  ok(fsState.pickerCalls === 1 && fsState.writes.length === 2, 'second Ctrl+S re-saves silently to the same handle');
  await ctrl('s', true);
  await sleep(500);
  fsState = await ev(() => JSON.parse(JSON.stringify(window.__fs)));
  ok(fsState.pickerCalls === 2, 'Save As asks for a new location');
  await ctrl('z');

  console.log('Transport');
  await ev(() => window.__pa.S.setSel(0, 0));
  await page.keyboard.press('l');
  ok(await ev(() => window.__pa.app.loop), 'L toggles loop');
  await ev(() => window.__pa.S.setSel(44100 * 2, 44100 * 3));
  await page.keyboard.press('Space');
  await sleep(2500);
  ok(await ev(() => window.__pa.app.playing), 'loop play of a 1 s selection is still running after 2.5 s');
  const pos = await ev(() => window.__pa.app.playPos);
  ok(pos >= 44100 * 2 - 3000 && pos <= 44100 * 3 + 3000, `playhead stays inside the loop (${(pos / 44100).toFixed(2)} s)`);
  await page.keyboard.press('p');
  await sleep(200);
  const pz = await ev(() => window.__pa.app.paused);
  const p1 = await ev(() => window.__pa.app.playPos);
  await sleep(500);
  const p2 = await ev(() => window.__pa.app.playPos);
  ok(pz && Math.abs(p1 - p2) < 100, 'P pauses (playhead frozen)');
  await page.keyboard.press('p');
  await sleep(300);
  ok(!(await ev(() => window.__pa.app.paused)), 'P resumes');
  // edit while playing: mute a track -> keeps playing
  await page.click('.th .ms[title="Mute"]');
  await sleep(300);
  ok(await ev(() => window.__pa.app.playing), 'mute while playing keeps playing');
  await ev(() => { const a = window.__pa.app; a.selTracks = [a.project.tracks[1].id]; });
  await ctrl('i');
  await sleep(400);
  ok(await ev(() => window.__pa.app.playing), 'edit while playing keeps playing');
  await page.keyboard.press('Escape');
  await sleep(300);
  ok(!(await ev(() => window.__pa.app.playing)), 'Escape stops');
  await page.keyboard.press('l');

  console.log('Keyboard & menus');
  await ev(() => { window.__pa.S.setSel(0, 0); });
  await page.keyboard.press('End');
  const endPos = await ev(() => window.__pa.app.sel.s);
  ok(endPos === (await ev(() => window.__pa.S.projectEnd())), 'End moves cursor to the end');
  await page.keyboard.press('Home');
  ok((await ev(() => window.__pa.app.sel.s)) === 0, 'Home moves cursor to start');
  await page.keyboard.down('Shift'); await page.keyboard.press('End'); await page.keyboard.up('Shift');
  ok((await ev(() => window.__pa.app.sel.e)) === endPos, 'Shift+End selects to the end');
  await ctrl('a', true);
  ok((await ev(() => window.__pa.app.sel.e)) === (await ev(() => window.__pa.app.sel.s)), 'Ctrl+Shift+A selects none');
  await ctrl('a');
  const sel = await ev(() => ({ ...window.__pa.app.sel }));
  ok(sel.s === 0 && sel.e === endPos, 'Ctrl+A selects everything');
  await ctrl('e');
  ok(Math.abs((await ev(() => window.__pa.app.view.spp)) - endPos / 900) / (endPos / 900) < 0.5, 'Ctrl+E zooms to selection');
  await page.keyboard.press('-');
  await page.keyboard.press('=');
  await page.keyboard.press('0');
  for (const [m, i] of [['View', 'Waveform in dB scale'], ['View', 'Waveform in dB scale']]) await menu(page, m, i);
  // spectrogram settings submenu
  await clickText(page, '.menubar .top', 'View');
  await sleep(150);
  const sub = await page.$$('.menu .item');
  for (const h of sub) { const t = await h.evaluate((e) => e.textContent.trim()); if (t.startsWith('Spectrogram')) { await h.hover(); break; } }
  await sleep(200);
  await clickText(page, '.menu .menu .item', 'Spectrogram scale: Linear');
  await sleep(200);
  ok((await ev(() => window.__pa.app.spectro.scale)) === 'linear', 'spectrogram scale menu works');
  await shot(page, '80-spectro-linear');
  await menu(page, 'View', 'Spectrogram').catch(() => {});
  await page.keyboard.press('Escape');
  await ev(() => { window.__pa.app.spectro.scale = 'mel'; window.__pa.S.touch(); });
  // tool buttons
  for (const [aria, tool] of [['Envelope tool', 'envelope'], ['Draw tool', 'draw'], ['Zoom tool', 'zoom'], ['Time shift tool', 'shift'], ['Selection tool', 'select']]) {
    await page.click(`button[aria-label="${aria}"]`);
    ok((await ev(() => window.__pa.app.tool)) === tool, `toolbar: ${aria}`);
  }
  // zoom tool drag zoom
  await page.click('button[aria-label="Zoom tool"]');
  const r = await ev(() => { const r = document.querySelector('.canvas-wrap').getBoundingClientRect(); return { x: r.left, y: r.top }; });
  const spp0 = await ev(() => window.__pa.app.view.spp);
  await page.mouse.move(r.x + 200, r.y + 150); await page.mouse.down(); await page.mouse.move(r.x + 400, r.y + 150, { steps: 4 }); await page.mouse.up();
  ok((await ev(() => window.__pa.app.view.spp)) < spp0 / 2, 'zoom tool: drag zooms to region');
  await page.click('button[aria-label="Selection tool"]');
  // track context menu
  await page.click('.th .mini');
  await page.waitForSelector('.menu');
  ok(true, 'track menu opens');
  await shot(page, '81-track-menu');
  await page.keyboard.press('Escape');
  // context menu on canvas
  await page.mouse.click(r.x + 300, r.y + 200, { button: 'right' });
  await page.waitForSelector('.menu');
  ok(true, 'canvas context menu opens');
  await page.keyboard.press('Escape');
  // start screen reachable and brand click
  await page.click('.brand');
  await page.waitForSelector('.start');
  ok(true, 'brand button returns to the start screen');

  console.log('Performance (10 min stereo)');
  await ev(() => { window.__pa.app.screen = 'editor'; });
  const perf = await ev(async () => {
    const S = window.__pa.S, P = window.__pa.Proj, a = window.__pa.app;
    const sr = 44100, n = sr * 600;
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = Math.sin(i * 0.05) * 0.5 * Math.sin(i * 0.00002); L[i] = v; R[i] = v * 0.8; }
    const t0 = performance.now();
    S.commit('big', (p) => { const src = P.addSource([L, R]); const t = P.newTrack('Long', 1); t.clips.push(P.newClip(src.id, 0, 0, n)); p.tracks.push(t); a.selTracks = [t.id]; });
    S.zoomFit();
    await new Promise((r) => setTimeout(r, 100));
    const t1 = performance.now();
    const times = [];
    for (let i = 0; i < 6; i++) { const s = performance.now(); a.view.x0 += 20000; S.touch(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); times.push(performance.now() - s); }
    return { build: t1 - t0, frames: times.map((x) => Math.round(x)) };
  });
  console.log('   ', JSON.stringify(perf));
  ok(perf.build < 3000 && Math.max(...perf.frames) < 400, 'a 10-minute stereo track draws and scrolls responsively');
  await shot(page, '82-long');
  console.log('page logs:', page.logs);
  ok(page.logs.length === 0, 'no console errors');
} catch (e) {
  fails++;
  console.log('TEST ERROR', e.stack || e.message);
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
