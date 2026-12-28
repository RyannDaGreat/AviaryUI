// Save / load project, export WAV/MP3/OGG, import WAV/MP3/OGG/FLAC, labels IO, drag-drop import. Uses the download fallback.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';
import { encodeFlac16 } from './flac.mjs';

let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };
const DL = '/tmp/pa-downloads';
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

async function waitFile(re, timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const f = fs.readdirSync(DL).find((x) => re.test(x) && !x.endsWith('.crdownload'));
    if (f) { await new Promise((r) => setTimeout(r, 300)); return path.join(DL, f); }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('download not found: ' + re + ' have ' + fs.readdirSync(DL).join(','));
}

const browser = await launch();
try {
  const client = await browser.target().createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  const page = await openPage(browser, undefined, { beforeLoad: () => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; } });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const sig = () => ev(() => {
    const a = window.__pa.app; const P = window.__pa.Proj;
    return JSON.stringify({
      tracks: a.project.tracks.map((t) => ({ n: t.name, g: t.gain, p: t.pan, v: t.view, c: t.clips.map((c) => [c.start, c.len, c.fadeIn, c.fadeOut, c.env ? c.env.length : 0]) })),
      labels: a.project.labels.map((l) => [l.start, l.end, l.text]),
      sums: a.project.tracks.map((t) => { const p = P.renderRange(t, 0, 441000, 1)[0]; let s = 0; for (let i = 0; i < p.length; i += 7) s += Math.abs(p[i]); return Math.round(s * 1000); }),
    });
  });
  const waitIdle = () => page.waitForFunction(() => !window.__pa.app.busy && !window.__pa.app.dialog, { timeout: 90000 });
  const chooseFile = async (clickFn, files) => { const p = page.waitForFileChooser(); await clickFn(); const c = await p; await c.accept(files); };
  const ctrl = async (k) => { await page.keyboard.down('Control'); await page.keyboard.press(k); await page.keyboard.up('Control'); };

  await clickText(page, '.card', 'Podcast Intro');
  await page.waitForFunction(() => window.__pa.app.screen === 'editor' && !window.__pa.app.busy);
  await sleep(800);
  await ev(() => { const a = window.__pa.app; a.selTracks = [a.project.tracks[1].id]; window.__pa.S.setSel(44100, 44100 * 3); });
  await ctrl('c');
  await ev(() => window.__pa.S.setSel(44100 * 10, 44100 * 10));
  await ctrl('v');
  const sigBefore = await sig();

  console.log('Save project (download fallback)');
  await ctrl('s');
  const pf = await waitFile(/\.pgaudio$/);
  const pbytes = fs.readFileSync(pf);
  ok(pbytes.subarray(0, 8).toString() === 'PGAUDIO1', `project file written: ${path.basename(pf)} (${(pbytes.length / 1e6).toFixed(1)} MB)`);
  await waitIdle();
  ok(!(await ev(() => window.__pa.app.dirty)), 'dirty flag cleared after save');

  console.log('New project, then open the saved file');
  await menu(page, 'File', 'New project');
  await sleep(300);
  ok((await ev(() => window.__pa.app.project.tracks.length)) === 0, 'new project is empty');
  await chooseFile(() => menu(page, 'File', 'Open project…'), [pf]);
  await page.waitForFunction(() => window.__pa.app.project.tracks.length > 0 && !window.__pa.app.busy, { timeout: 30000 });
  await sleep(300);
  const sigAfter = await sig();
  ok(sigAfter === sigBefore, 'reloaded project is identical (tracks, clips, labels, audio checksums)');
  await shot(page, '60-reloaded');

  console.log('Export WAV / MP3 / OGG');
  const exportAs = async (fmt, setup) => {
    await menu(page, 'File', 'Export audio…');
    await page.waitForSelector('.modal');
    await page.select('#ef', fmt);
    if (setup) await setup();
    await clickText(page, '.modal button', 'Export…');
    await waitIdle();
  };
  await exportAs('wav');
  const wavF = await waitFile(/\.wav$/);
  const wav = fs.readFileSync(wavF);
  const wsr = wav.readUInt32LE(24), wch = wav.readUInt16LE(22), wbits = wav.readUInt16LE(34), wdata = wav.readUInt32LE(40);
  const projLen = await ev(() => window.__pa.S.projectEnd());
  ok(wav.subarray(0, 4).toString() === 'RIFF' && wsr === 44100 && wch === 2 && wbits === 16, `WAV header ok (${wsr} Hz, ${wch} ch, ${wbits} bit)`);
  ok(Math.abs(wdata / 4 - projLen) <= 2, `WAV length matches project (${wdata / 4} vs ${projLen} samples)`);
  let pk = 0; for (let i = 44; i < wav.length; i += 2) pk = Math.max(pk, Math.abs(wav.readInt16LE(i)));
  ok(pk > 3000 && pk <= 32767, `WAV has audio, peak ${(20 * Math.log10(pk / 32768)).toFixed(1)} dBFS`);
  fs.renameSync(wavF, path.join(DL, 'keep-export.wavx'));

  await exportAs('mp3');
  const mp3F = await waitFile(/\.mp3$/);
  const mp3 = fs.readFileSync(mp3F);
  ok(mp3.length > 100000 && (mp3[0] === 0xff || mp3.subarray(0, 3).toString() === 'ID3'), `MP3 written (${(mp3.length / 1024).toFixed(0)} KB, header ${mp3[0].toString(16)} ${mp3[1].toString(16)})`);
  fs.renameSync(mp3F, path.join(DL, 'keep-export.mp3x'));

  await exportAs('ogg');
  const oggF = await waitFile(/\.(ogg|webm)$/);
  const ogg = fs.readFileSync(oggF);
  ok(ogg.length > 20000, `OGG/WebM written (${path.basename(oggF)}, ${(ogg.length / 1024).toFixed(0)} KB, magic ${ogg.subarray(0, 4).toString('latin1').replace(/[^ -~]/g, '.')})`);
  fs.renameSync(oggF, path.join(DL, 'keep-export.' + path.extname(oggF).slice(1) + 'x'));

  // selection export (WAV 24-bit mono)
  await ev(() => window.__pa.S.setSel(44100, 44100 * 2));
  await exportAs('wav', async () => { await page.select('#eb', '24'); await page.select('#ec', '1'); await page.select('#esc', 'selection'); });
  const wav2F = await waitFile(/\.wav$/);
  const wav2 = fs.readFileSync(wav2F);
  ok(wav2.readUInt16LE(34) === 24 && wav2.readUInt16LE(22) === 1 && Math.abs(wav2.readUInt32LE(40) / 3 - 44100) <= 2, 'selection export: 24-bit mono, 1.0 s');
  fs.renameSync(wav2F, path.join(DL, 'keep-sel.wavx'));

  console.log('Import WAV / MP3 / OGG / FLAC');
  const decodeCheck = async (file) => {
    const b64 = fs.readFileSync(file).toString('base64');
    return ev(async (b64) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const ctx = new OfflineAudioContext(2, 1, 44100);
      const buf = await ctx.decodeAudioData(bin.buffer);
      return { dur: buf.duration, ch: buf.numberOfChannels };
    }, b64);
  };
  const dm = await decodeCheck(path.join(DL, 'keep-export.mp3x'));
  ok(Math.abs(dm.dur - projLen / 44100) < 0.2, `MP3 decodes in the browser (${dm.dur.toFixed(2)} s)`);
  const dgg = await decodeCheck(path.join(DL, fs.readdirSync(DL).find((f) => /keep-export\.(ogg|webm)x$/.test(f))));
  ok(Math.abs(dgg.dur - projLen / 44100) < 0.2, `OGG/WebM decodes in the browser (${dgg.dur.toFixed(2)} s)`);

  // FLAC test file: 1.5 s stereo 440/660 Hz
  const n = 66150, L = new Int16Array(n), R = new Int16Array(n);
  for (let i = 0; i < n; i++) { L[i] = Math.round(12000 * Math.sin((2 * Math.PI * 440 * i) / 44100)); R[i] = Math.round(12000 * Math.sin((2 * Math.PI * 660 * i) / 44100)); }
  fs.writeFileSync('/tmp/pa-test.flac', encodeFlac16([L, R], 44100));
  await menu(page, 'File', 'New project').catch(() => {});
  await sleep(300);
  await ev(() => { window.__pa.app.dirty = false; });
  await menu(page, 'File', 'New project');
  await sleep(300);
  const imports = [
    ['keep-export.wavx', 'wav', projLen / 44100],
    ['keep-export.mp3x', 'mp3', projLen / 44100],
    [fs.readdirSync(DL).find((f) => /keep-export\.(ogg|webm)x$/.test(f)), 'ogg', projLen / 44100],
    ['/tmp/pa-test.flac', 'flac', 1.5],
  ];
  for (const [f, label, dur] of imports) {
    let file = f.startsWith('/') ? f : path.join(DL, f);
    const real = file.replace(/x$/, '');
    if (file.endsWith('x') && !fs.existsSync(real)) fs.copyFileSync(file, real);
    if (file.endsWith('x')) file = real;
    const before = await ev(() => window.__pa.app.project.tracks.length);
    await chooseFile(() => menu(page, 'File', 'Import audio…'), [file]);
    await waitIdle();
    await sleep(400);
    const after = await ev(() => window.__pa.app.project.tracks.map((t) => t.clips[0] ? t.clips[0].len : 0));
    ok(after.length === before + 1 && Math.abs(after[after.length - 1] / 44100 - dur) < 0.25, `import ${label}: new track with ${(after[after.length - 1] / 44100).toFixed(2)} s`);
  }
  await shot(page, '61-imported');
  const chk = await ev(() => { const P = window.__pa.Proj; const t = window.__pa.app.project.tracks[3]; const p = P.renderRange(t, 20000, 40000, 2); let a = 0, b = 0; for (let i = 0; i < p[0].length; i++) { a += p[0][i] ** 2; b += p[1][i] ** 2; } return [Math.sqrt(a / p[0].length), Math.sqrt(b / p[0].length), P.trackChannels(t)]; });
  ok(chk[2] === 2 && Math.abs(chk[0] - 0.2584) < 0.02 && Math.abs(chk[1] - 0.2584) < 0.02, `FLAC decoded to stereo with the right level (rms ${chk[0].toFixed(3)}, ${chk[1].toFixed(3)})`);

  console.log('Drag & drop import');
  const wavB64 = fs.readFileSync(path.join(DL, 'keep-sel.wavx')).toString('base64');
  const t0 = await ev(() => window.__pa.app.project.tracks.length);
  await ev(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bin], 'dropped.wav', { type: 'audio/wav' }));
    document.querySelector('.app').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, wavB64);
  await sleep(1500);
  ok((await ev(() => window.__pa.app.project.tracks.length)) === t0 + 1, 'dropping a file imports it');

  console.log('Label export / import');
  await ev(() => { const S = window.__pa.S; S.setSel(44100, 88200); S.addLabel('alpha'); S.setSel(100000, 100000); S.addLabel('beta'); });
  await menu(page, 'Labels', 'Export labels…');
  const labF = await waitFile(/labels\.txt$/);
  const txt = fs.readFileSync(labF, 'utf8');
  ok(/alpha/.test(txt) && /beta/.test(txt) && txt.split('\n')[0].split('\t').length === 3, 'labels exported as tab-separated text');
  await ev(() => { window.__pa.app.project.labels.length = 0; window.__pa.S.touch(); });
  await chooseFile(() => menu(page, 'Labels', 'Import labels…'), [labF]);
  await sleep(500);
  ok((await ev(() => window.__pa.app.project.labels.length)) === 2, 'labels re-imported');

  console.log('page logs:', page.logs);
  ok(page.logs.filter((l) => !/Failed to load resource/.test(l)).length === 0, 'no console errors');
} catch (e) {
  fails++;
  console.log('TEST ERROR', e.stack || e.message);
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
