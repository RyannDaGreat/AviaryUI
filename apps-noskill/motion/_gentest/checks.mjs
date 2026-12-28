import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname;  // the app folder
const puppeteer = createRequire(ROOT + 'package.json')('puppeteer');
const src = fs.readFileSync(ROOT + 'src/lib/gen/scenes.js', 'utf8');
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => { if (!m.text().includes('Canvas2D')) console.log('[page]', m.text()); });
  await page.goto('about:blank');
  await page.addScriptTag({ type: 'module', content: src + '\nwindow.SCENES=SCENES;window.SCENE_LIST=SCENE_LIST;window.__ready=true;' });
  await page.waitForFunction('window.__ready === true');
  const res = await page.evaluate(() => {
    const out = [];
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
    // 1. green penguin background
    {
      const W = 1280, H = 720;
      const ctx = mk(W, H);
      for (const id of ['greenPenguin', 'greenOrbs']) {
        for (const t of [0, 0.37, 1.1, 3.3, 7.9]) {
          ctx.clearRect(0, 0, W, H);
          SCENES[id].draw(ctx, t, W, H, {});
          const px = (x, y) => Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data).join(',');
          out.push(`${id} t=${t} top-centre ${px(W * 0.5, H * 0.06)} | centre-left ${px(W * 0.28, H * 0.3)} | corner TL ${px(0, 0)} | corner BR ${px(W - 1, H - 1)} | bottom-centre ${px(W * 0.5, H - 2)}`);
        }
      }
      // hue check with magenta screen and no spill
      ctx.clearRect(0, 0, W, H);
      let bad = 0, total = 0, badSpill = 0;
      for (const t of [0, 0.4, 1.3, 2.6, 5.1, 6.6]) {
        SCENES.greenPenguin.draw(ctx, t, W, H, { bg: '#ff00ff', spill: 0 });
        const d = ctx.getImageData(0, 0, W, H).data;
        for (let i = 0; i < d.length; i += 4) { total++; if (d[i + 1] > d[i] + 12 && d[i + 1] > d[i + 2] + 12) bad++; }
        SCENES.greenPenguin.draw(ctx, t, W, H, { bg: '#ff00ff', spill: 1 });
        const d2 = ctx.getImageData(0, 0, W, H).data;
        for (let i = 0; i < d2.length; i += 4) { if (d2[i + 1] > d2[i] + 12 && d2[i + 1] > d2[i + 2] + 12) badSpill++; }
      }
      out.push(`penguin hue test (magenta screen, spill 0): green-dominant pixels ${bad} / ${total}; with spill=1 (intentional edge tint): ${badSpill}`);
      // hue test on default green screen: count of non-green-screen pixels that are green-dominant using default bg
    }
    // 2. transparent scenes: alpha 0 in empty areas
    for (const s of SCENE_LIST) {
      if (!s.transparent) continue;
      const W = 1280, H = 720, ctx = mk(W, H);
      // pre-fill with opaque junk to verify clearRect is called
      ctx.fillStyle = '#f0f'; ctx.fillRect(0, 0, W, H);
      s.draw(ctx, 0, W, H, {});
      const d = ctx.getImageData(0, 0, W, H).data;
      let z = 0; for (let i = 3; i < d.length; i += 4) if (d[i] === 0) z++;
      ctx.fillStyle = '#f0f'; ctx.fillRect(0, 0, W, H);
      s.draw(ctx, 4.2, W, H, {});
      const d2 = ctx.getImageData(0, 0, W, H).data;
      let z2 = 0; for (let i = 3; i < d2.length; i += 4) if (d2[i] === 0) z2++;
      out.push(`${s.id}: alpha==0 fraction t=0: ${(z / (W * H)).toFixed(3)}  t=4.2: ${(z2 / (W * H)).toFixed(3)}`);
    }
    // 3. robustness: odd sizes, odd t, odd params, ctx state restore
    const errs = [];
    for (const s of SCENE_LIST) {
      for (const [W, H] of [[320, 180], [1920, 1080], [640, 640], [1080, 1920]]) {
        const ctx = mk(W, H);
        ctx.globalAlpha = 0.5; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#123456';
        for (const t of [0, -3, NaN, 1e4, 0.016]) {
          try {
            s.draw(ctx, t, W, H, t === 0.016 ? { count: 'abc', color: '', speed: null } : undefined);
          } catch (e) { errs.push(`${s.id} ${W}x${H} t=${t}: ${e.message}`); }
        }
        const m = ctx.getTransform();
        if (ctx.globalAlpha !== 0.5 || ctx.globalCompositeOperation !== 'multiply' || ctx.fillStyle !== '#123456' || m.a !== 1 || m.e !== 0) errs.push(`${s.id}: ctx state not restored`);
      }
    }
    out.push('robustness errors: ' + (errs.length ? errs.join('; ') : 'none'));
    // 4. determinism across all scenes at random times w/ param override
    let nd = 0;
    for (const s of SCENE_LIST) {
      const W = 640, H = 360, a = mk(W, H), b = mk(W, H);
      for (const t of [0.5, 3.7, 12.3]) {
        s.draw(a, t, W, H, {}); s.draw(b, 99, W, H, {}); b.clearRect(0, 0, W, H); s.draw(b, t, W, H, {});
        const d1 = a.getImageData(0, 0, W, H).data, d2 = b.getImageData(0, 0, W, H).data;
        for (let i = 0; i < d1.length; i++) if (d1[i] !== d2[i]) { nd++; break; }
        a.clearRect(0, 0, W, H);
      }
    }
    out.push('scenes with nondeterministic output: ' + nd);
    out.push('scene count ' + SCENE_LIST.length + ' ids: ' + SCENE_LIST.map((s) => s.id).join(','));
    return out.join('\n');
  });
  console.log(res);
} finally {
  await browser.close();
}
