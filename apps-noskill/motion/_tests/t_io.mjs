import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, openPage, shot, sleep, APP } from './lib.mjs';

let pass = 0, failN = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); } else { failN++; console.log('  FAIL', name, extra); } };
const media = path.resolve('_tests/media');
const dl = path.resolve('_tests/downloads');
fs.rmSync(dl, { recursive: true, force: true });
fs.mkdirSync(dl, { recursive: true });

async function setupDownloads(page) {
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
}
const waitFile = async (re, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const f = fs.readdirSync(dl).find((x) => re.test(x) && !x.endsWith('.crdownload'));
    if (f) return path.join(dl, f);
    await sleep(200);
  }
  return null;
};
const canvasStat = (page) => page.evaluate(() => {
  const c = document.querySelector('canvas.cv');
  const g = document.createElement('canvas'); g.width = 64; g.height = 36;
  const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 36);
  const d = x.getImageData(0, 0, 64, 36).data;
  let s = 0, mn = 255, mx = 0;
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; mn = Math.min(mn, l); mx = Math.max(mx, l); }
  return { mean: Math.round(s / (d.length / 4)), range: Math.round(mx - mn) };
});

const browser = await launch();
try {
  // ================= A. fallback (no File System Access) =================
  console.log('A. import / save / load via download + file input');
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
  page.logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.logs.push(m.text()); });
  page.on('pageerror', (e) => page.logs.push('pageerror ' + e.message));
  await setupDownloads(page);
  await page.goto(APP, { waitUntil: 'load' });
  await sleep(600);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  await S(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.includes('New empty project')).click(); });
  await sleep(400);
  check('FSA absent in this run', (await S(() => 'showSaveFilePicker' in window)) === false);

  const [chooser] = await Promise.all([page.waitForFileChooser(), S(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Import media')).click(); })]);
  await chooser.accept([`${media}/clip.webm`, `${media}/clip.mp4`, `${media}/pic.png`, `${media}/tone.wav`]);
  await sleep(3500);
  const med = await S(() => JSON.parse(JSON.stringify(window.__S.project.media)));
  console.log('   media:', med.map((m) => `${m.name}:${m.kind}:${m.w}x${m.h}:${m.dur && m.dur.toFixed(2)}:aud=${m.hasAudio}`).join(' | '));
  check('4 media imported', med.length === 4);
  check('video meta', med.filter((m) => m.kind === 'video').every((m) => m.w === 640 && m.h === 360 && m.dur > 2.5));
  check('video audio detected', med.filter((m) => m.kind === 'video').every((m) => m.hasAudio));
  check('image meta', med.some((m) => m.kind === 'image' && m.w === 800));
  check('wav meta', med.some((m) => m.kind === 'audio' && Math.abs(m.dur - 2) < 0.1));
  await shot(page, 'io-1-imported');

  // place all on the timeline via "+" buttons, sequentially
  for (let i = 0; i < 4; i++) {
    await S((i) => { document.querySelectorAll('.item button[aria-label="Add to timeline"]')[i].click(); }, i);
    await sleep(250);
    // move playhead to the end for next one (so they line up)
    await S(() => { const S_ = window.__S; const end = Math.max(...S_.project.clips.map((c) => c.start + c.dur)); window.__player.seek(end); });
  }
  const clips = await S(() => JSON.parse(JSON.stringify(window.__S.project.clips)));
  check('4 clips placed', clips.length === 4, String(clips.length));
  check('audio clip on audio track', await S(() => { const p = window.__S.project; const a = p.clips.find((c) => c.type === 'audio'); return p.tracks.find((t) => t.id === a.track).type === 'audio'; }));
  const vclip = clips.find((c) => c.type === 'video' && c.name.endsWith('webm'));
  await S((t) => window.__player.seek(t), vclip.start + 1.0);
  await sleep(1200);
  const st = await canvasStat(page);
  check('video frame renders (not blank)', st.range > 40, JSON.stringify(st));
  await shot(page, 'io-2-video-frame');
  const mp4 = clips.find((c) => c.type === 'video' && c.name.endsWith('mp4'));
  await S((t) => window.__player.seek(t), mp4.start + 1.0);
  await sleep(1200);
  const st2 = await canvasStat(page);
  check('mp4 frame renders', st2.range > 40, JSON.stringify(st2));
  const img = clips.find((c) => c.type === 'image');
  await S((t) => window.__player.seek(t), img.start + 1.0);
  await sleep(800);
  const st3 = await canvasStat(page);
  check('image renders', st3.range > 40, JSON.stringify(st3));

  // save via Ctrl+S -> download
  await S(() => { const s = window.__S; s.project.name = 'IO Test'; });
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  const saved = await waitFile(/\.pmotion$/);
  check('project downloaded', !!saved, String(saved));
  const sz = saved ? fs.statSync(saved).size : 0;
  const mediaSz = ['clip.webm', 'clip.mp4', 'pic.png', 'tone.wav'].reduce((a, f) => a + fs.statSync(`${media}/${f}`).size, 0);
  check('project file embeds media', sz > mediaSz, `${sz} vs ${mediaSz}`);
  check('dirty flag cleared', (await S(() => window.__S.dirty)) === false);
  const toast = await S(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|'));
  console.log('   toast:', toast);

  // export a project that contains real video (seek-driven frames)
  console.log('B. export project with imported video');
  await S(() => { window.__S.project.inPoint = 0; window.__S.project.outPoint = 2; });
  await page.keyboard.down('Control'); await page.keyboard.press('e'); await page.keyboard.up('Control');
  await sleep(400);
  const selB = async (label, val) => S((label, val) => { const lab = [...document.querySelectorAll('.dlg label')].find((l) => l.textContent.trim().startsWith(label)); const s = lab.querySelector('select'); s.value = val; s.dispatchEvent(new Event('change', { bubbles: true })); }, label, val);
  await selB('Resolution', '360'); await selB('Range', 'range'); await selB('Format', 'webm');
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Start export')).click(); });
  let doneB = false; const tb = Date.now();
  while (Date.now() - tb < 90000) { doneB = await S(() => !!document.querySelector('.dlg video.rv')); if (doneB) break; await sleep(500); }
  check('export with video clips finished', doneB, `${Date.now() - tb}ms`);
  if (doneB) {
    await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Save')).click(); });
    const vf = await waitFile(/IO Test\.webm$/);
    check('video-project export saved', !!vf);
    if (vf) {
      const pr = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', vf]).toString());
      check('export has video+audio', pr.streams.some((x) => x.codec_type === 'video') && pr.streams.some((x) => x.codec_type === 'audio'));
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1', '-i', vf, '-frames:v', '1', path.join(dl, 'vframe.png')]);
    }
  }
  await S(() => { window.__S.dialog = null; });
  await sleep(300);

  // new project then open
  await S(() => { window.confirm = () => true; });
  await S(() => { [...document.querySelectorAll('.mbtn')].find((b) => b.textContent.trim() === 'File').click(); });
  await S(() => { [...document.querySelectorAll('.dd .mi')].find((b) => b.textContent.includes('New project')).click(); });
  await sleep(500);
  check('new project is empty', (await S(() => window.__S.project.clips.length)) === 0);
  const [chooser2] = await Promise.all([page.waitForFileChooser(), page.keyboard.down('Control').then(() => page.keyboard.press('o')).then(() => page.keyboard.up('Control'))]);
  await chooser2.accept([saved]);
  await sleep(2500);
  const re = await S(() => ({ clips: window.__S.project.clips.length, media: window.__S.project.media.length, name: window.__S.project.name }));
  check('project reloaded', re.clips === 4 && re.media === 4 && re.name === 'IO Test', JSON.stringify(re));
  await S((t) => window.__player.seek(t), vclip.start + 1.0);
  await sleep(1500);
  const st4 = await canvasStat(page);
  check('reloaded video renders', st4.range > 40, JSON.stringify(st4));
  await shot(page, 'io-3-reloaded');

  // corrupt file -> clear error
  const bad = path.join(dl, 'bad.pmotion');
  fs.writeFileSync(bad, 'this is not a project');
  const [chooser3] = await Promise.all([page.waitForFileChooser(), S(() => { [...document.querySelectorAll('.mbtn')].find((b) => b.textContent.trim() === 'File').click(); })
    .then(() => S(() => { [...document.querySelectorAll('.dd .mi')].find((b) => b.textContent.includes('Open project')).click(); }))]);
  await chooser3.accept([bad]);
  await sleep(800);
  const errToast = await S(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|'));
  check('corrupt file gives visible error', /not a Penguin Motion project|Could not open/.test(errToast), errToast);

  // ================= C. export WebCodecs =================
  console.log('C. export (WebCodecs)');
  await S(() => { [...document.querySelectorAll('.mbtn')].find((b) => b.textContent.trim() === 'Demos').click(); });
  await S(() => { [...document.querySelectorAll('.dd .mi')].find((b) => b.textContent.includes('Green-Screen')).click(); });
  await sleep(1500);
  await S(() => { const p = window.__S.project; p.inPoint = 3; p.outPoint = 5; });
  await page.keyboard.down('Control'); await page.keyboard.press('e'); await page.keyboard.up('Control');
  await sleep(500);
  check('export dialog open', (await S(() => window.__S.dialog)) === 'export');
  await shot(page, 'io-4-export-dialog');
  const sel = async (label, val) => S((label, val) => {
    const lab = [...document.querySelectorAll('.dlg label')].find((l) => l.textContent.trim().startsWith(label));
    const s = lab.querySelector('select'); s.value = val; s.dispatchEvent(new Event('change', { bubbles: true }));
  }, label, val);
  await sel('Resolution', '360');
  await sel('Range', 'range');
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Start export')).click(); });
  const t0 = Date.now();
  let done = false;
  while (Date.now() - t0 < 120000) {
    done = await S(() => !!document.querySelector('.dlg video.rv'));
    const err = await S(() => document.querySelector('.dlg .errbox') && document.querySelector('.dlg .errbox').textContent);
    if (err) { console.log('   export error:', err); break; }
    if (done) break;
    await sleep(500);
  }
  check('mp4 export finished', done, `${Date.now() - t0}ms`);
  console.log('   export info:', await S(() => JSON.stringify(window.__lastExport)));
  await shot(page, 'io-5-export-done');
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Save MP4') || b.textContent.includes('Save WEBM')).click(); });
  const vid = await waitFile(/\.(mp4|webm)$/);
  check('export downloaded', !!vid, String(vid));
  if (vid) {
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', vid]).toString());
    const v = probe.streams.find((s) => s.codec_type === 'video'), a = probe.streams.find((s) => s.codec_type === 'audio');
    console.log('   probe:', v && `${v.codec_name} ${v.width}x${v.height} ${v.r_frame_rate}`, a && `${a.codec_name} ${a.sample_rate}`, 'dur', probe.format.duration);
    check('video stream 640x360', v && v.width === 640 && v.height === 360);
    check('duration ~2s', Math.abs(parseFloat(probe.format.duration) - 2) < 0.3, probe.format.duration);
    check('has audio stream', !!a);
    // decode a frame to verify it's not blank
    const png = path.join(dl, 'frame.png');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1', '-i', vid, '-frames:v', '1', png]);
    check('frame decodes', fs.existsSync(png) && fs.statSync(png).size > 5000);
  }
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Back')).click(); });
  await sel('Format', 'webm');
  await sel('Resolution', '360');
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Start export')).click(); });
  const t1 = Date.now();
  done = false;
  while (Date.now() - t1 < 120000) { done = await S(() => !!document.querySelector('.dlg video.rv')); if (done) break; await sleep(500); }
  check('webm export finished', done);
  console.log('   export info:', await S(() => JSON.stringify(window.__lastExport)));

  // ================= D. MediaRecorder fallback =================
  console.log('D. export (MediaRecorder fallback)');
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Back')).click(); });
  await S(() => { const cb = [...document.querySelectorAll('.dlg label.small input')][0]; cb.click(); });
  await sel('Format', 'webm');
  await sel('Resolution', '360');
  await shot(page, 'io-6-export-realtime');
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Start export')).click(); });
  const t2 = Date.now();
  done = false;
  while (Date.now() - t2 < 60000) { done = await S(() => !!document.querySelector('.dlg video.rv')); const err = await S(() => document.querySelector('.dlg .errbox') && document.querySelector('.dlg .errbox').textContent); if (err) { console.log('   err', err); break; } if (done) break; await sleep(500); }
  check('MediaRecorder export finished', done, `${Date.now() - t2}ms`);
  console.log('   export info:', await S(() => JSON.stringify(window.__lastExport)));
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Save')).click(); });
  await sleep(1500);
  const files = fs.readdirSync(dl).filter((f) => /\.(webm|mp4)$/.test(f));
  console.log('   downloads:', files);
  await shot(page, 'io-7-export-mr-done');
  await page.keyboard.press('Escape');

  // ================= E. webcam =================
  console.log('E. webcam recording (fake device)');
  await S(() => { window.__S.dialog = 'webcam'; });
  await sleep(400);
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Enable camera')).click(); });
  await sleep(1500);
  await shot(page, 'io-8-webcam');
  const nClips = await S(() => window.__S.project.clips.length);
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Record')).click(); });
  await sleep(2200);
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Stop')).click(); });
  await sleep(3500);
  const nClips2 = await S(() => window.__S.project.clips.length);
  check('webcam recording added as clip', nClips2 === nClips + 1, `${nClips} -> ${nClips2}`);
  const wc = await S(() => JSON.parse(JSON.stringify(window.__S.project.media.find((m) => m.name.startsWith('Webcam')) || null)));
  console.log('   webcam media:', JSON.stringify(wc));
  check('webcam media has duration', wc && wc.dur > 1);

  console.log('page problems:', page.logs);
  await page.close();
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
