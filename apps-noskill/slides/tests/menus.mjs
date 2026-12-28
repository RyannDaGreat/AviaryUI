import { launch, open, shot, click, sleep } from './lib.mjs'

const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await click(page, 'new-blank'); await sleep(400)
  for (const m of ['file', 'insert', 'arrange', 'demos', 'view']) {
    await click(page, 'menu-' + m); await sleep(150)
    await shot(page, 'menu-' + m)
  }
  await click(page, 'tool-shapes'); await sleep(150)
  await shot(page, 'menu-shapes')
  console.log(logs)
} finally { await browser.close() }
