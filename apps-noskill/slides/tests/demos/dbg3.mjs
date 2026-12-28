import { launch, open, sleep, click } from '../lib.mjs'
const b = await launch()
try {
  const { page, logs } = await open(b)
  page.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 300)))
  await click(page, 'demo-' + (process.argv[2] || 'tour'))
  await sleep(1500)
  const r = await page.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((r) => r.name)
    const fu = urls.find((n) => /lib\/files\.js/.test(n))
    const su = urls.find((n) => /store\.svelte\.js/.test(n))
    const files = await import(fu)
    const st = await import(su)
    const { exportPptx } = await import('/src/lib/pptx.js')
    const log = []
    const t0 = performance.now()
    const calls = []
    const res = await Promise.race([
      exportPptx(st.deckWithAssets(), { warnings: [], rasterize: (u, w, h) => { calls.push([w, h, performance.now() - t0 | 0]); return files.rasterize(u, w, h).then((x) => { calls.push(['done', w, h, performance.now() - t0 | 0]); return x }) } }).then((b) => b.byteLength),
      new Promise((r) => setTimeout(() => r('TIMEOUT'), 20000))
    ])
    return { res, calls, ms: performance.now() - t0 }
  })
  console.log(JSON.stringify(r))
} finally { await b.close() }
