// Renders each demo level at 1:1 in horizontal strips so the layout can be inspected.
import fs from 'node:fs';
import { launch, watch, SHOTS } from './lib.mjs';
const which = process.argv[2] ? [Number(process.argv[2])] : [0, 1, 2, 3, 4, 5];
const strip = Number(process.argv[3] || 1100);
const browser = await launch();
const errors = [];
try {
  const page = await browser.newPage();
  watch(page, errors);
  await page.goto('http://localhost:49550/', { waitUntil: 'networkidle0' });
  for (const i of which) {
    const parts = await page.evaluate(async (i, strip) => {
      const { DEMOS } = await import('/src/lib/demos.js');
      const { drawEditorView } = await import('/src/lib/render.js');
      const lv = DEMOS[i].build();
      const out = [];
      const W = lv.w * 16, H = lv.h * 16;
      for (let x = 0; x < W; x += strip) {
        const c = document.createElement('canvas'); c.width = Math.min(strip, W - x); c.height = H;
        const ctx = c.getContext('2d');
        drawEditorView(ctx, lv, { x, y: 0, z: 1, w: c.width, h: c.height }, { time: 0, grid: true, layers: { bg: true, main: true, fg: true, ents: true }, active: 'main', dim: false, showPaths: true });
        // tile coordinates ruler
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '9px monospace';
        for (let tx = Math.ceil(x / 16); tx < (x + c.width) / 16; tx += 5) { ctx.fillText(String(tx), tx * 16 - x + 1, 9); }
        for (let ty = 0; ty < lv.h; ty += 2) ctx.fillText(String(ty), 1, ty * 16 + 20);
        out.push(c.toDataURL('image/png'));
      }
      return out;
    }, i, strip);
    parts.forEach((d, k) => fs.writeFileSync(`${SHOTS}/level${i + 1}-${k}.png`, Buffer.from(d.split(',')[1], 'base64')));
    console.log('level', i + 1, parts.length, 'strips');
  }
} catch (e) { errors.push(String(e.stack)); }
await browser.close();
console.log(errors.length ? errors.join('\n') : 'ok');
