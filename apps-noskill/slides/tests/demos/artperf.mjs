// Rasterisation cost per art scene. usage: node tests/demos/artperf.mjs [orig|new] [portrait]
import { launch, sleep } from '../lib.mjs'
const which = process.argv[2] === 'orig' ? '/tests/demos/art.orig.js' : '/src/demos/art.js'
const portrait = process.argv[3] === 'portrait'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1500, height: 900 })
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await page.waitForSelector('[data-testid=demo-photos]')
  await sleep(3000)
  const r = await page.evaluate(async (mod, portrait) => {
    const art = (await import(/* @vite-ignore */ mod + '?t=' + Date.now())).default
    const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
    const out = {}
    for (const n of art.all) {
      const tg = performance.now()
      const url = art[n](3, { portrait })
      const gen = Math.round(performance.now() - tg)
      for (const w of [640, 1280, 1920]) {
        const ts = []
        for (let rep = 0; rep < 6; rep++) {
          const t = performance.now()
          const img = new Image(); img.src = url + '#r' + rep + '_' + w
          await new Promise((res, rej) => { img.onload = res; img.onerror = rej })
          const cv = document.createElement('canvas'); cv.width = w; cv.height = Math.round(w * (portrait ? 1.4 : 0.625))
          const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cv.width, cv.height); cx.getImageData(0, 0, 1, 1)
          ts.push(performance.now() - t)
        }
        ts.shift() // drop warm-up
        out[n + "@" + w] = Math.round(med(ts)) + "/" + Math.round(Math.min(...ts))
      }
      out[n + ' KB/gen'] = Math.round(url.length * 0.75 / 1024) + 'KB/' + gen + 'ms'
    }
    return out
  }, which, portrait)
  console.log(which, portrait ? 'portrait' : 'landscape')
  const names = [...new Set(Object.keys(r).map((k) => k.split(/[@ ]/)[0]))]
  for (const n of names) console.log(n.padEnd(11), [640, 1280, 1920].map((w) => String(r[n + '@' + w]).padStart(5)).join(' '), r[n + ' KB/gen'])
} finally { await browser.close() }
