// Grain statistics (std + autocorrelation at lags 1..4) of the old feTurbulence grain vs the new tile, on flat grey.
import { launch, sleep } from '../lib.mjs'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await sleep(2000)
  const r = await page.evaluate(async (OP, IR) => {
    const art = (await import('/src/demos/art.js?g=' + Date.now())).default
    // pull the tile + pattern out of a real scene
    const svg = atob(art.dunes(1).split(',')[1])
    const pat = svg.match(/<pattern id="grp".*?<\/pattern>/)[0].replace(/patternTransform="[^"]*"/, '').replace('<image ', '<image ' + IR + ' ')
    const old = `<filter id="grn" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0"/><feComponentTransfer><feFuncR type="discrete" tableValues="0 1"/><feFuncG type="discrete" tableValues="0 1"/><feFuncB type="discrete" tableValues="0 1"/><feFuncA type="table" tableValues="0.9 0 0.9"/></feComponentTransfer></filter>`
    const mk = (kind, op) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1600" height="1000" viewBox="0 0 1600 1000"><defs>${old}${pat}</defs><rect width="1600" height="1000" fill="#808080"/>` +
      (kind === 'old' ? `<rect width="1600" height="1000" filter="url(#grn)" opacity="${op}"/>` : `<rect width="1600" height="1000" fill="url(#grp)" fill-opacity="${op}"/>`) + '</svg>'
    const out = {}
    for (const kind of ['old', 'new']) for (const w of [640, 1280, 1920]) {
      const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(mk(kind, kind === 'old' ? 0.3 : OP))
      await new Promise((res) => (img.onload = res))
      const cv = document.createElement('canvas'); cv.width = w; cv.height = w * 0.625
      const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cv.width, cv.height)
      const d = cx.getImageData(100, 100, 300, 300).data, N = 300
      const g = (x, y) => d[(y * N + x) * 4] - 128
      let s = 0, s2 = 0
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = g(x, y); s += v; s2 += v * v }
      const m = s / (N * N), sd = Math.sqrt(s2 / (N * N) - m * m)
      const ac = []
      for (let lag = 1; lag <= 4; lag++) { let c = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N - lag; x++) c += (g(x, y) - m) * (g(x + lag, y) - m); ac.push(Math.round((c / (N * (N - lag)) / (sd * sd)) * 100) / 100) }
      out[kind + '@' + w] = 'std ' + sd.toFixed(2) + ' ac ' + ac.join(' ')
    }
    return out
  }, +process.argv[2] || 0.45, process.argv[3] || '')
  console.log(r)
} finally { await browser.close() }
