// Long-run stability: every demo for N steps; velocity must stay bounded and fields finite.
import { launch, openPage } from './util.mjs';
const N = Number(process.argv[2] || 1500);
const browser = await launch();
let bad = 0;
try {
  const { page, errors } = await openPage(browser);
  await page.evaluate(() => { const p = window.__pf; p.stopLoop(); p.app.ui.start = false; p.app.params.res.sim = 128; p.app.params.res.dye = 384; p.sim.resize(true); });
  for (const id of ['lava', 'ink', 'galaxy', 'campfire', 'logo', 'mix', 'vortex', 'tunnel']) {
    const r = await page.evaluate(async (id, N) => {
      const p = window.__pf; p.loadScene(id, { silent: true });
      const out = [];
      for (let k = 0; k < N / 300; k++) {
        p.step(300);
        const f = p.sim.exportFields();
        let mx = 0, ink = 0, glow = 0;
        for (let i = 0; i < f.vel.length; i += 4) mx = Math.max(mx, Math.abs(f.vel[i] - 127.5), Math.abs(f.vel[i + 1] - 127.5));
        for (let i = 0; i < f.ink.length; i += 4) ink += f.ink[i] + f.ink[i + 3];
        for (let i = 0; i < f.glow.length; i += 4) glow += f.glow[i] + f.glow[i + 3];
        out.push(`${(mx * 4 / 127.5).toFixed(2)}h/s ink${Math.round(ink / 1000)} glow${Math.round(glow / 1000)}`);
      }
      return out;
    }, id, N);
    const worst = Math.max(...r.map((s) => parseFloat(s)));
    const flag = worst > 3.1 ? 'UNSTABLE' : 'ok';
    if (flag !== 'ok') bad++;
    console.log(id.padEnd(9), flag, r.join(' | '));
  }
  console.log('errors', errors);
} finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
