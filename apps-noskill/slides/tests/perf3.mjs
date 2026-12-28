import { launch, sleep } from './lib.mjs'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1500, height: 900 })
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await page.waitForSelector('[data-testid=demo-photos]')
  await page.click('[data-testid=demo-photos]')
  await page.waitForSelector('[data-testid=editor]')
  await sleep(6000)
  const r = await page.evaluate(async () => {
    const d = window.__ps.app.deck
    const out = []
    const urls = Object.entries(JSON.parse(JSON.stringify({})))
    const imgs = [...document.querySelectorAll('.stage img')]
    return { n: document.querySelectorAll('img').length, stageImgs: imgs.length }
  })
  console.log(r)
  const r2 = await page.evaluate(async () => {
    const srcs = [...new Set([...document.querySelectorAll('img')].map((i) => i.src))]
    const res = []
    for (const s of srcs) { const t = performance.now(); const im = new Image(); im.src = s + ' '; await im.decode().catch(() => {}); res.push(Math.round(performance.now() - t)) }
    return res
  })
  console.log('fresh decode ms per asset', r2)
} finally { await browser.close() }
