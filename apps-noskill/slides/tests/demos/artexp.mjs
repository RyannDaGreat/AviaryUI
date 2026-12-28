// Cost breakdown of the ORIGINAL scenes: full vs no grain vs no filters at all (1280px)
import { launch, sleep } from '../lib.mjs'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await sleep(3000)
  const r = await page.evaluate(async () => {
    const art = (await import('/tests/demos/art.orig.js?x=1')).default
    const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
    const svgOf = (u) => atob(u.split(',')[1])
    const url = (s) => 'data:image/svg+xml;base64,' + btoa(s)
    const time = async (u, w = 1280) => {
      const ts = []
      for (let i = 0; i < 4; i++) {
        const t = performance.now()
        const img = new Image(); img.src = u + '#' + i + Math.random()
        await new Promise((res) => (img.onload = res))
        const cv = document.createElement('canvas'); cv.width = w; cv.height = w * 0.625
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cv.width, cv.height); cx.getImageData(0, 0, 1, 1)
        ts.push(performance.now() - t)
      }
      ts.shift(); return Math.round(med(ts))
    }
    const out = {}
    for (const n of art.all) {
      const s = svgOf(art[n](3))
      out[n] = {
        full: await time(url(s)),
        nograin: await time(url(s.replace(/<rect width="1600" height="1000" filter="url\(#grn\)"[^>]*>/, ''))),
        nofilt: await time(url(s.replace(/ filter="url\(#[a-z0-9]+\)"/g, ''))),
        nofiltnomask: await time(url(s.replace(/ filter="url\(#[a-z0-9]+\)"/g, '').replace(/ (mask|clip-path)="url\(#[a-z0-9]+\)"/g, '')))
      }
    }
    return out
  })
  console.table(r)
} finally { await browser.close() }
