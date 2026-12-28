// Micro-benchmarks: cost of full-frame primitives at 1280x800 (software raster). Reports min/median of 7 runs.
import { launch, sleep } from '../lib.mjs'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await sleep(2000)
  const r = await page.evaluate(async () => {
    const art = (await import('/src/demos/art.js?m=' + Date.now())).default
    const svgG = atob(art.dunes(1).split(',')[1])
    const png = svgG.match(/xlink:href="(data:image\/png[^"]+)"/)[1]
    const head = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1600" height="1000" viewBox="0 0 1600 1000">'
    const grad = '<linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fa0"/><stop offset=".5" stop-color="#05a"/><stop offset="1" stop-color="#0a5"/></linearGradient>'
    const gradA = '<linearGradient id="la" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>'
    const rad = '<radialGradient id="rg" cx="800" cy="500" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(800 500) scale(1250 820)"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>'
    // tiny vignette image 48x30 as svg-embedded png is not available here; use the grain png upscaled instead as a proxy
    const lgu = '<linearGradient id="gu" gradientUnits="userSpaceOnUse" x1="300" y1="-80" x2="500" y2="1000"><stop offset="0" stop-color="#fffbe0" stop-opacity=".85"/><stop offset=".75" stop-color="#fffbe0" stop-opacity=".18"/><stop offset="1" stop-color="#fffbe0" stop-opacity="0"/></linearGradient>'
    const poly = 'M280 -80L340 -80L700 1000L300 1000z'
    const cases = {
      empty: '',
      'wedge grad x1': `<defs>${lgu}</defs><path d="${poly}" fill="url(#gu)" fill-opacity=".2"/>`,
      'wedge grad x30': `<defs>${lgu}</defs>` + Array.from({ length: 30 }, (_, i) => `<path d="${poly}" fill="url(#gu)" fill-opacity=".2" transform="translate(${i * 3} 0)"/>`).join(''),
      'wedge solid x30': Array.from({ length: 30 }, (_, i) => `<path d="${poly}" fill="#fffbe0" fill-opacity=".2" transform="translate(${i * 3} 0)"/>`).join(''),
      'rect grad x30': `<defs>${lgu}</defs>` + Array.from({ length: 30 }, (_, i) => `<rect x="${200 + i * 3}" y="-80" width="400" height="1080" fill="url(#gu)" fill-opacity=".2"/>`).join(''),
      'rot rect grad x30': `<defs>${lgu}</defs>` + Array.from({ length: 30 }, (_, i) => `<rect x="-200" y="-80" width="400" height="1080" fill="url(#gu)" fill-opacity=".2" transform="translate(${500 + i * 3} 0) rotate(-15)"/>`).join(''),
      'rot rect bbox grad x30': `<defs><linearGradient id="bg"><stop offset="0" stop-color="#fffbe0" stop-opacity="0"/><stop offset=".5" stop-color="#fffbe0" stop-opacity=".85"/><stop offset="1" stop-color="#fffbe0" stop-opacity="0"/></linearGradient></defs>` + Array.from({ length: 30 }, (_, i) => `<rect x="-200" y="-80" width="400" height="1080" fill="url(#bg)" fill-opacity=".2" transform="translate(${500 + i * 3} 0) rotate(-15)"/>`).join('')
    }
    const out = {}
    for (const [k, body] of Object.entries(cases)) {
      const u = 'data:image/svg+xml;base64,' + btoa(head + '<defs>' + grad + gradA + rad + '</defs>' + body + '</svg>')
      const ts = []
      for (let i = 0; i < 7; i++) {
        const t = performance.now()
        const img = new Image(); img.src = u + '#' + i
        await new Promise((res) => (img.onload = res))
        const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 800
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, 1280, 800); cx.getImageData(0, 0, 1, 1)
        ts.push(performance.now() - t)
      }
      ts.sort((a, b) => a - b)
      out[k] = ts[0].toFixed(0) + ' / ' + ts[3].toFixed(0)
    }
    return out
  })
  console.log(r)
} finally { await browser.close() }
