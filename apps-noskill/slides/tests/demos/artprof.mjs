// Per-element cost profile of one scene at 1280px. usage: node tests/demos/artprof.mjs orig|new scene [portrait]
import { launch, sleep } from '../lib.mjs'
const mod = process.argv[2] === 'orig' ? '/tests/demos/art.orig.js' : '/src/demos/art.js'
const scene = process.argv[3], portrait = process.argv[4] === 'portrait'
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await sleep(2500)
  const r = await page.evaluate(async (mod, scene, portrait) => {
    const art = (await import(/* @vite-ignore */ mod + '?p=' + Date.now())).default
    const svg = atob(art[scene](3, { portrait }).split(',')[1])
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    const root = doc.documentElement
    const kids = [...root.children].filter((k) => k.tagName !== 'defs')
    const defs = root.querySelector('defs')
    const head = svg.slice(0, svg.indexOf('>') + 1)
    const ser = new XMLSerializer()
    const defsS = ser.serializeToString(defs)
    const W = portrait ? 1280 : 1280, Hh = portrait ? 1792 : 800
    const time = async (body) => {
      const u = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(head + defsS + body + '</svg>')))
      const ts = []
      for (let i = 0; i < 5; i++) {
        const t = performance.now()
        const img = new Image(); img.src = u + '#' + i + Math.random()
        await new Promise((res) => (img.onload = res))
        const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cv.width, cv.height); cx.getImageData(0, 0, 1, 1)
        ts.push(performance.now() - t)
      }
      ts.sort((a, b) => a - b); return ts[0]
    }
    const base = await time('')
    const res = []
    for (let i = 0; i < kids.length; i++) {
      const s = ser.serializeToString(kids[i]).replace(/ xmlns(:xlink)?="[^"]*"/g, '')
      const t = await time(s)
      res.push({ i, ms: Math.round(t - base), s: s.slice(0, 110) })
    }
    return { base: Math.round(base), total: Math.round(res.reduce((a, b) => a + b.ms, 0)), res }
  }, mod, scene, portrait)
  console.log('empty svg base', r.base, 'sum of children', r.total)
  for (const x of r.res.sort((a, b) => b.ms - a.ms).slice(0, 16)) console.log(String(x.ms).padStart(4), x.i, x.s.replace(/d="[^"]{20,}"/g, 'd="…"'))
} finally { await browser.close() }
