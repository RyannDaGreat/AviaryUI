import { launch, sleep } from './lib.mjs'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1500, height: 900 })
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await page.waitForSelector('[data-testid=demo-photos]')
  const r = await page.evaluate(async () => {
    const idx = await import('/src/demos/index.js')
    const t = performance.now(); const d = idx.buildDemo('photos'); const tb = performance.now() - t
    const t2 = performance.now(); window.__ps.loadDeckObject(d, 'x'); const tl = performance.now() - t2
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    return { build: Math.round(tb), load: Math.round(tl), total: Math.round(performance.now() - t) }
  })
  console.log(r)
  await sleep(500)
  const t = Date.now()
  await page.evaluate(() => { window.__ps.app.cur = 3 })
  await sleep(300)
  console.log('switch', Date.now() - t)
} finally { await browser.close() }
