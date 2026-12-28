import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import puppeteer from 'puppeteer'
import { open, sleep, click, shot } from '../lib.mjs'
const b = await puppeteer.launch({ headless: true, protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const { page, logs } = await open(b)
  const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'pptx-'))
  const cdp = await page.createCDPSession()
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl })
  await click(page, 'demo-' + (process.argv[2] || 'tour'))
  await sleep(1500)
  await click(page, 'menu-file')
  await sleep(300)
  for (const it of await page.$$('[data-testid="dd-file"] button')) {
    const t = await it.evaluate((e) => e.textContent)
    if (/Export PowerPoint/.test(t)) { console.log('clicking', t.trim()); await it.click(); break }
  }
  await sleep(1000)
  console.log(await page.evaluate(() => JSON.stringify(window.__ps.app.toasts)))
  await sleep(3500); console.log(await page.evaluate(() => JSON.stringify(window.__ps.app.toasts))); await sleep(5000)
  console.log(fs.readdirSync(dl), logs)
} finally { await b.close() }
