// Renders every art scene to tests/shots/art-*.png (usage: node tests/demos/art.mjs [name] [seed] [portrait])
import fs from 'node:fs'
import { launch, OUT } from '../lib.mjs'
import art from '../../src/demos/art.js'

const only = process.argv[2], seed = +process.argv[3] || 3, portrait = process.argv[4] === 'portrait'
const browser = await launch()
try {
  const page = await browser.newPage()
  for (const name of art.all) {
    if (only && only !== name) continue
    const t0 = Date.now()
    const url = art[name](seed, { portrait })
    const kb = Math.round(((url.length - 26) * 3) / 4 / 1024)
    const [w, h] = portrait ? [1000, 1400] : [1600, 1000]
    await page.setViewport({ width: w, height: h })
    await page.setContent(`<body style="margin:0;background:#888"><img id=i src="${url}" width=${w} height=${h}></body>`)
    await page.evaluate(() => document.getElementById('i').decode())
    await new Promise((r) => setTimeout(r, 200))
    await page.screenshot({ path: OUT + `art-${name}${portrait ? '-p' : ''}.png` })
    console.log(name, kb + 'KB', Date.now() - t0 + 'ms')
  }
} finally { await browser.close() }
