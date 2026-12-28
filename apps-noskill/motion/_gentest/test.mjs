// usage: node test.mjs scenes [id,id|all]   |  node test.mjs music [id,...|all]
import { createRequire } from 'node:module';
const puppeteer = createRequire(new URL('../package.json', import.meta.url).pathname)('puppeteer');
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);  // the app folder
const OUT = ROOT + '/_gentest/out';
fs.mkdirSync(OUT, { recursive: true });
const mode = process.argv[2] || 'scenes';
const only = (process.argv[3] || 'all').split(',');
const TIMES = (process.argv[4] || '0,2.5,5,9').split(',').map(Number);

const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (!m.text().includes('Canvas2D')) console.log('[page]', m.text()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto('about:blank');
  if (mode === 'scenes') {
    const src = fs.readFileSync(ROOT + '/src/lib/gen/scenes.js', 'utf8');
    await page.addScriptTag({ type: 'module', content: src + '\nwindow.SCENES=SCENES;window.SCENE_LIST=SCENE_LIST;window.__ready=true;' });
    await page.waitForFunction('window.__ready === true');
    const ids = await page.evaluate(() => Object.keys(window.SCENES));
    console.log('scenes:', ids.length, 'list:', await page.evaluate(() => window.SCENE_LIST.length));
    for (const id of ids) {
      if (only[0] !== 'all' && !only.includes(id)) continue;
      const res = await page.evaluate(async (id, TIMES) => {
        const S = window.SCENES[id];
        const W = 1280, H = 720;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const ctx = c.getContext('2d', { willReadFrequently: false });
        const sheet = document.createElement('canvas');
        sheet.width = W; sheet.height = H;
        const sc = sheet.getContext('2d');
        // checkerboard for transparent scenes
        const out = { id, times: [] };
        const cols = 2;
        TIMES.forEach((t, i) => {
          ctx.clearRect(0, 0, W, H);
          S.draw(ctx, t, W, H, {});
        });
        // timing
        const tm = [];
        for (let rep = 0; rep < 12; rep++) {
          const t = 0.37 + rep * 0.83;
          const t0 = performance.now();
          ctx.clearRect(0, 0, W, H);
          S.draw(ctx, t, W, H, {});
          ctx.getImageData(0, 0, 1, 1);
          tm.push(performance.now() - t0);
        }
        tm.sort((a, b) => a - b);
        out.median = tm[6]; out.max = tm[11];
        TIMES.forEach((t, i) => {
          ctx.clearRect(0, 0, W, H);
          S.draw(ctx, t, W, H, {});
          const x = (i % cols) * (W / 2), y = Math.floor(i / cols) * (H / 2);
          if (S.transparent) {
            sc.fillStyle = '#3a4a6a'; sc.fillRect(x, y, W / 2, H / 2);
            sc.fillStyle = '#556';
            for (let yy = 0; yy < H / 2; yy += 40) for (let xx = 0; xx < W / 2; xx += 40) if (((xx + yy) / 40) % 2 === 0) sc.fillRect(x + xx, y + yy, 40, 40);
          }
          sc.drawImage(c, x, y, W / 2, H / 2);
        });
        // determinism
        const A = document.createElement('canvas'); A.width = W; A.height = H;
        const a = A.getContext('2d');
        S.draw(a, 3.21, W, H, {}); const d1 = a.getImageData(0, 0, W, H).data;
        a.clearRect(0, 0, W, H);
        S.draw(ctx, 7.7, W, H, {}); // out-of-order
        a.clearRect(0, 0, W, H);
        S.draw(a, 3.21, W, H, {}); const d2 = a.getImageData(0, 0, W, H).data;
        let diff = 0;
        for (let i = 0; i < d1.length; i++) if (d1[i] !== d2[i]) diff++;
        out.diff = diff;
        // alpha stats
        let transparentPx = 0;
        for (let i = 3; i < d1.length; i += 4) if (d1[i] === 0) transparentPx++;
        out.transparentFrac = transparentPx / (W * H);
        // small size scaling check
        const sm = document.createElement('canvas'); sm.width = 320; sm.height = 180;
        const smc = sm.getContext('2d');
        S.draw(smc, 1, 320, 180, {});
        out.small = true;
        out.png = sheet.toDataURL('image/png');
        return out;
      }, id, TIMES);
      fs.writeFileSync(`${OUT}/${id}.png`, Buffer.from(res.png.split(',')[1], 'base64'));
      console.log(`${id.padEnd(18)} median ${res.median.toFixed(2)}ms max ${res.max.toFixed(2)}ms  nondeterministic px: ${res.diff}  transparentFrac ${res.transparentFrac.toFixed(3)}`);
    }
  }
  if (mode === 'music') {
    const src = fs.readFileSync(ROOT + '/src/lib/gen/music.js', 'utf8');
    await page.addScriptTag({ type: 'module', content: src + '\nwindow.MUSIC=MUSIC;window.MUSIC_BY_ID=MUSIC_BY_ID;window.renderMusic=renderMusic;window.__ready=true;' });
    await page.waitForFunction('window.__ready === true');
    const ids = await page.evaluate(() => window.MUSIC.map((m) => m.id));
    for (const id of ids) {
      if (only[0] !== 'all' && !only.includes(id)) continue;
      const res = await page.evaluate(async (id) => {
        const meta = window.MUSIC_BY_ID[id];
        const t0 = performance.now();
        const buf = await window.renderMusic(id);
        const ms = performance.now() - t0;
        const t1 = performance.now();
        const again = await window.renderMusic(id);
        const cacheOk = again === buf;
        const sr = buf.sampleRate, n = buf.length;
        const L = buf.getChannelData(0), Rr = buf.getChannelData(1);
        let peak = 0, nan = 0, sumsq = 0, corrNum = 0, lE = 0, rE = 0;
        for (let i = 0; i < n; i++) {
          const a = L[i], b = Rr[i];
          if (a !== a || b !== b) nan++;
          const m = Math.max(Math.abs(a), Math.abs(b));
          if (m > peak) peak = m;
          sumsq += a * a + b * b; corrNum += a * b; lE += a * a; rE += b * b;
        }
        const corr = corrNum / Math.sqrt(lE * rE + 1e-12);
        // fft
        const N = 2048;
        const fft = (re, im) => {
          const n = re.length;
          for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
          for (let len = 2; len <= n; len <<= 1) {
            const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
            for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
              const ur = re[i + k], ui = im[i + k]; const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci; const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
              re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
              const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
          }
        };
        const hop = Math.floor(sr * 0.05);
        const frames = Math.floor((n - N) / hop);
        const W = Math.min(1200, frames), H = 220;
        const cv = document.createElement('canvas'); cv.width = 1200; cv.height = H + 80;
        const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, cv.width, cv.height);
        const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
        const bandE = []; // per second low/mid/high
        const secs = Math.ceil(n / sr);
        for (let s = 0; s < secs; s++) bandE.push([0, 0, 0, 0, 0]);
        const re = new Float32Array(N), im = new Float32Array(N);
        const img = cx.createImageData(1200, H);
        for (let fr = 0; fr < frames; fr++) {
          const o = fr * hop;
          for (let i = 0; i < N; i++) { re[i] = (L[o + i] + Rr[o + i]) * 0.5 * win[i]; im[i] = 0; }
          fft(re, im);
          const sec = Math.min(secs - 1, Math.floor(o / sr));
          const x = Math.floor(fr / frames * 1200);
          for (let y = 0; y < H; y++) {
            const fq = 30 * Math.pow(18000 / 30, 1 - y / H);
            const bin = Math.min(N / 2 - 1, Math.round(fq / sr * N));
            const mag = Math.hypot(re[bin], im[bin]) / (N / 4);
            const db = 20 * Math.log10(mag + 1e-7);
            const v = clamp01((db + 100) / 75);
            for (let xx = x; xx < Math.min(1200, Math.floor((fr + 1) / frames * 1200)); xx++) { const p = (y * 1200 + xx) * 4;
            img.data[p] = 255 * Math.min(1, v * 2); img.data[p + 1] = 255 * clamp01(v * 2 - 0.8); img.data[p + 2] = 255 * clamp01(v * 1.2 - 0.1) * (1 - 0.5 * v); img.data[p + 3] = 255; }
          }
          for (let b = 1; b < N / 2; b++) {
            const fq = b * sr / N; const e = re[b] * re[b] + im[b] * im[b];
            const k = fq < 250 ? 0 : fq < 2500 ? 1 : 2;
            bandE[sec][k] += e;
          }
        }
        function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
        cx.putImageData(img, 0, 0);
        // waveform envelope
        cx.fillStyle = '#3af'; const col = 1200;
        for (let x = 0; x < col; x++) {
          const a = Math.floor(x / col * n), b = Math.floor((x + 1) / col * n);
          let mx = 0; for (let i = a; i < b; i += 4) { const v = Math.abs(L[i]); if (v > mx) mx = v; }
          cx.fillRect(x, H + 40 - mx * 38, 1, mx * 76);
        }
        // RMS per second
        const rmsSec = [];
        for (let s = 0; s < secs; s++) { let ss = 0, c = 0; for (let i = s * sr; i < Math.min(n, (s + 1) * sr); i++) { ss += L[i] * L[i] + Rr[i] * Rr[i]; c += 2; } rmsSec.push(20 * Math.log10(Math.sqrt(ss / c) + 1e-9)); }
        const bands = bandE.map((e) => { const tot = e[0] + e[1] + e[2] + 1e-12; return [Math.round(100 * e[0] / tot), Math.round(100 * e[1] / tot), Math.round(100 * e[2] / tot)]; });
        return { id, name: meta.name, kind: meta.kind, metaDur: meta.duration, dur: buf.duration, ch: buf.numberOfChannels, sr, peak, nan, rms: Math.sqrt(sumsq / (2 * n)), corr, ms, cacheOk, rmsSec, bands, png: cv.toDataURL('image/png') };
      }, id);
      fs.writeFileSync(OUT + '/music_' + id + '.png', Buffer.from(res.png.split(',')[1], 'base64'));
      console.log(`${res.id.padEnd(14)} ${res.kind} dur ${res.dur.toFixed(3)} (meta ${res.metaDur}) ch ${res.ch} sr ${res.sr} peak ${res.peak.toFixed(3)} nan ${res.nan} rms ${(20*Math.log10(res.rms)).toFixed(1)}dB stereoCorr ${res.corr.toFixed(2)} render ${res.ms.toFixed(0)}ms cache ${res.cacheOk}`);
      console.log('  rms dB/sec: ' + res.rmsSec.map((v) => v.toFixed(0)).join(' '));
      console.log('  low/mid/high %: ' + res.bands.map((b) => b.join('/')).join(' '));
    }
  }
} finally {
  await browser.close();
}
