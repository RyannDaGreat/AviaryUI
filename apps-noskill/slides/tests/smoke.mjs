import { launch, open, shot, click, sleep } from './lib.mjs'

const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await shot(page, 'start')
  await click(page, 'demo-tour')
  await sleep(600)
  await shot(page, 'editor')
  console.log('logs', logs)
} finally {
  await browser.close()
}
