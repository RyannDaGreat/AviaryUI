// Production-build check: dist served from a nested sub-folder (PS_URL=http://host:port/a/b/ps/)
import { launch, open, shot, click, sleep } from './lib.mjs'
import fs from 'node:fs'
fs.rmSync('/tmp/ps-dl4', { recursive: true, force: true }); fs.mkdirSync('/tmp/ps-dl4', { recursive: true })

const base = process.env.PS_URL || 'http://localhost:49510/a/b/ps/'
const browser = await launch()
const ok = (n, c, e = '') => console.log(c ? 'PASS' : 'FAIL', n, e)
try {
  const { page, logs } = await open(browser, base)
  const cdp = await page.createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: '/tmp/ps-dl4' })
  const failed = []
  page.on('requestfailed', (r) => failed.push(r.url()))
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()) })
  await page.reload({ waitUntil: 'load' }); await sleep(800)
  ok('start screen renders from sub-folder', !!(await page.$('[data-testid=demo-photos]')))
  const fonts = await page.evaluate(async () => { const r = []; for (const f of ['Inter', 'Playfair Display', 'Space Grotesk', 'Caveat']) { const l = await document.fonts.load(`16px "${f}"`); r.push(l.length > 0 && l.every((x) => x.status === 'loaded')) } return r })
  ok('bundled fonts load', fonts.every(Boolean), fonts.join())
  const href = await page.$eval('[data-testid=suite-link]', (a) => a.getAttribute('href'))
  ok('Penguin Suite link', href === '../../' && /Penguin Suite/.test(await page.$eval('[data-testid=suite-link]', (a) => a.innerText)))
  for (const id of ['launch', 'science', 'photos', 'tour']) {
    await page.reload({ waitUntil: 'load' }); await sleep(600)
    await click(page, 'demo-' + id); await sleep(1500)
    ok('open demo ' + id, (await page.evaluate(() => window.__ps?.app.deck?.slides.length)) > 5)
  }
  await shot(page, 'dist-editor')
  // lazy pptx chunk loads from the sub-folder
  await page.evaluate(() => { window.__ps.app.fsa = false })
  await page.keyboard.press('Escape')
  const [dl] = await Promise.all([sleep(0)])
  await click(page, 'menu-file'); await sleep(100)
  const items = await page.$$('[data-testid="dd-file"] .it')
  for (const it of items) if ((await it.evaluate((x) => x.innerText)).includes('PowerPoint')) { await it.click(); break }
  await sleep(6000)
  const out = fs.readdirSync('/tmp/ps-dl4').filter((f) => f.endsWith('.pptx'))
  ok('pptx export works from build (lazy chunk)', out.length === 1 && fs.statSync('/tmp/ps-dl4/' + out[0]).size > 100000, out.join())
  ok('no failed requests', failed.length === 0, failed.join(' '))
  ok('no console errors', logs.length === 0, JSON.stringify(logs))
} finally { await browser.close() }
