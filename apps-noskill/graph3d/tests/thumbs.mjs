// Generates the demo thumbnails shown on the start screen from the live renderer.
import fs from 'node:fs';
import { launch, BASE, watch, sleep } from './helpers.mjs';

const out = 'src/assets/thumbs';
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
try {
  const page = await browser.newPage();
  const log = [];
  watch(page, log);
  await page.setViewport({ width: 1200, height: 800 });
  await page.goto(BASE + '#demo=saddle', { waitUntil: 'load' });
  const ids = await page.evaluate(() => null);
  void ids;
  const demoIds = ['saddle', 'torus-knot', 'gyroid', 'lorenz', 'waves', 'klein', 'orbitals', 'vortex', 'seashell', 'coords', 'heart', 'terrain'];
  const zoom = { saddle: 1.25, 'torus-knot': 1.5, gyroid: 1.25, lorenz: 1.7, waves: 1.3, klein: 1.5, orbitals: 1.9, vortex: 1.25, seashell: 1.45, coords: 1.5, heart: 1.5, terrain: 1.25 };
  for (const id of demoIds) {
    await page.goto(BASE + '#demo=' + id, { waitUntil: 'load' });
    await page.reload({ waitUntil: 'load' });
    await sleep(id === 'gyroid' || id === 'heart' ? 7000 : 4000);
    // freeze animations, hide overlays that are not part of the 3D view
    await page.evaluate(() => { window.__pg3d.app.doc.rows.forEach((r) => { if (r.slider) r.slider.playing = false; }); window.__pg3d.app.ui.playing = false; });
    await sleep(2500);
    const url = await page.evaluate((z) => window.__pg3d.scene.thumbnail(480, 300, z), zoom[id] || 1.3);
    fs.writeFileSync(`${out}/${id}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    console.log('thumb', id, Math.round(url.length / 1024) + ' KB');
  }
  console.log(log.join('\n') || 'no console errors');
} finally {
  await browser.close();
}
