// usage: node closeup.mjs <demo> <moduleId> [zoom]  -> /tmp/shots/close-<demo>-<id>.png
import { launch, newPage, sleep, URL, SHOTS } from './helpers.mjs';
const [demo, ids, zoom = '1'] = process.argv.slice(2);
const browser = await launch();
try {
  const page = await newPage(browser);
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.click(`[data-demo="${demo}"]`);
  await sleep(3500);
  for (const id of ids.split(',')) {
    await page.evaluate((id, z) => {
      const { S, UI } = window.__penguin;
      const m = S.modules.find((x) => x.id === id);
      S.view.z = +z; S.view.x = 80 - m.x * +z; S.view.y = 80 - m.y * +z;
    }, id, zoom);
    await sleep(700);
    await page.screenshot({ path: `${SHOTS}/close-${demo}-${id}.png`, clip: { x: 0, y: 46, width: 1100, height: 700 } });
  }
  console.log('errors', page.errors);
} finally { await browser.close(); }
