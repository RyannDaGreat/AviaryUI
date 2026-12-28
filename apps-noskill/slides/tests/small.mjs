import { launch, open, shot, click, sleep } from './lib.mjs'
const b = await launch()
try {
  const { page } = await open(b, 'http://localhost:49510/a/b/ps/', { width: 1280, height: 720 })
  await click(page, 'demo-launch'); await sleep(1500)
  await page.evaluate(() => { window.__ps.app.cur = 4 }); await sleep(500)
  await shot(page, 'small')
} finally { await b.close() }
