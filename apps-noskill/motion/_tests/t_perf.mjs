import { launch, openPage, sleep } from './lib.mjs';

const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  await S(() => document.querySelectorAll('.dcard')[0].click());
  await sleep(2500);
  const res = await S(async () => {
    const p = window.__player, gl = p.renderer.gl, proj = window.__S.project; const px = new Uint8Array(4); gl.finish = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const out = {};
    const time = (label, fn, n = 4) => { fn(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < n; i++) { fn(); gl.finish(); } out[label] = Math.round((performance.now() - t0) / n); };
    const t = 6;
    time('full frame t=6', () => p.comp.draw(proj, t));
    const layers = p.comp.buildLayers(proj, t);
    out.nLayers = layers.length;
    time('buildLayers only', () => p.comp.buildLayers(proj, t));
    // each layer individually
    const per = [];
    for (const L of layers) {
      const lbl = L.key.slice(0, 8) + ':' + L.fx.map((f) => f.type).join(',');
      const t0 = performance.now();
      for (let i = 0; i < 3; i++) { p.renderer.render([L], proj.bg, 0, proj.width, proj.height); gl.finish(); }
      per.push(lbl + ' ' + Math.round((performance.now() - t0) / 3));
    }
    out.per = per;
    time('empty render', () => p.renderer.render([], proj.bg, 0, proj.width, proj.height));
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
} finally { await browser.close(); }
