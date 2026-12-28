import { launch, sleep } from './lib.mjs'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1500, height: 900 })
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await page.waitForSelector('[data-testid=demo-photos]')
  await sleep(8000)
  const r = await page.evaluate(async () => {
    const art = await import('/src/demos/art.js')
    const names = Object.keys(art).filter((k) => typeof art[k] === 'function' && !['crop'].includes(k))
    const out = {}
    for (const n of names.slice(0, 8)) {
      let url
      try { url = art[n](3) } catch (e) { continue }
      if (typeof url !== 'string') continue
      for (const w of [640, 1280, 1920]) {
        const t = performance.now()
        const img = new Image(); img.src = url
        await new Promise((r) => (img.onload = r))
        const cv = document.createElement('canvas'); cv.width = w; cv.height = Math.round(w * 0.625)
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
        cv.getContext('2d').getImageData(0, 0, 1, 1)
        out[n + '@' + w] = Math.round(performance.now() - t)
      }
    }
    return out
  })
  console.log(r)
} finally { await browser.close() }
