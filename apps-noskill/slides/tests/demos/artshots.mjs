// Renders every scene (landscape + portrait) at 800px wide to tests/demos/out/art-<tag>-<scene>[-p].png
// usage: node tests/demos/artshots.mjs orig|new [scene] [width]
import { launch, sleep } from '../lib.mjs'
import path from 'node:path'
const tag = process.argv[2] === 'orig' ? 'orig' : 'new'
const only = process.argv[3], W = +process.argv[4] || 800
const mod = tag === 'orig' ? '/tests/demos/art.orig.js' : '/src/demos/art.js'
const out = new URL('./out/', import.meta.url).pathname
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:49510/', { waitUntil: 'load' })
  await sleep(1500)
  const urls = await page.evaluate(async (mod, only, clipOnly) => {
    const art = (await import(/* @vite-ignore */ mod + '?t=' + Date.now())).default
    const o = {}
    for (const n of art.all) if (!only || only === n) for (const p of (clipOnly ? [false] : [false, true])) o[n + (p ? '-p' : '')] = art[n](3, { portrait: p })
    return o
  }, mod, only, !!process.env.CLIP)
  for (const [k, url] of Object.entries(urls)) {
    const p = k.endsWith('-p'), h = p ? W : Math.round(W * 0.625), w = p ? Math.round(W / 1.4) : W
    const pg = await browser.newPage()
    await pg.setViewport({ width: w, height: h })
    await pg.setContent(`<body style="margin:0"><img id=i src="${url}" style="width:${w}px;height:${h}px;display:block"></body>`)
    await pg.evaluate(() => document.getElementById('i').decode())
    await sleep(100)
    const cl = process.env.CLIP && process.env.CLIP.split(',').map(Number)
    await pg.screenshot({ path: path.join(out, `art-${tag}-${k}${cl ? '-crop' : ''}.png`), ...(cl ? { clip: { x: cl[0], y: cl[1], width: cl[2], height: cl[3] } } : {}) })
    await pg.close()
  }
  console.log('done', Object.keys(urls).length)
} finally { await browser.close() }
