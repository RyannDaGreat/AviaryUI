import { launch, open, sleep, click } from '../lib.mjs'
const b = await launch()
try {
  const { page, logs } = await open(b)
  await click(page, process.argv[2] ? 'demo-' + process.argv[2] : 'demo-tour')
  await sleep(1500)
  await page.evaluate(() => {
    window.__t = []
    setInterval(() => { for (const t of window.__ps.app.toasts) if (!window.__t.includes(t.msg)) window.__t.push(t.msg) }, 100)
  })
  await click(page, 'menu-file')
  await sleep(300)
  for (const it of await page.$$('[data-testid="dd-file"] button')) {
    const t = await it.evaluate((e) => e.textContent)
    if (/Export PowerPoint/.test(t)) { await it.click(); break }
  }
  const t0 = Date.now()
  for (let i = 0; i < 80; i++) {
    await sleep(1000)
    const t = await page.evaluate(() => window.__t)
    if (t.some((m) => /Exported|failed/.test(m))) { console.log('done after', Date.now() - t0, t); break }
  }
  console.log(await page.evaluate(() => window.__t), logs)
} finally { await b.close() }
