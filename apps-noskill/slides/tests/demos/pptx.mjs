// Exports each demo through the real UI (File > Export PowerPoint), then validates the XML parts.
import fs from 'node:fs'
import JSZip from 'jszip'
import { XMLValidator } from 'fast-xml-parser'
import puppeteer from 'puppeteer'
import { open, sleep, click } from '../lib.mjs'
const dir = '/tmp/pptx-dl'
const b = await puppeteer.launch({ headless: true, protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  for (const id of (process.argv[2] ? [process.argv[2]] : ['photos', 'tour'])) {
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir)
    const { page, logs } = await open(b)
    const cdp = await page.createCDPSession()
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir })
    await click(page, 'demo-' + id)
    await sleep(1500)
    await click(page, 'menu-file')
    await sleep(300)
    for (const it of await page.$$('[data-testid="dd-file"] button')) {
      const t = await it.evaluate((e) => e.textContent)
      if (/Export PowerPoint/.test(t)) { await it.click(); break }
    }
    page.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 300)))
    for (let i = 0; i < 160 && !fs.readdirSync(dir).some((f) => f.endsWith('.pptx')); i++) await sleep(500)
    const f = fs.readdirSync(dir).find((x) => x.endsWith('.pptx'))
    if (!f) { console.log(id, 'NO FILE', logs, fs.readdirSync(dir), await page.evaluate(() => document.body.innerText.slice(0, 200))); continue }
    const zip = await JSZip.loadAsync(fs.readFileSync(dir + '/' + f))
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir)
    let bad = 0
    for (const n of names) if (/\.(xml|rels)$/.test(n)) { const r = XMLValidator.validate(await zip.file(n).async('string')); if (r !== true) { bad++; console.log('malformed', n) } }
    console.log(id, f, fs.statSync(dir + '/' + f).size, 'bytes,', names.filter((n) => /slides\/slide\d+\.xml$/.test(n)).length, 'slides, malformed parts:', bad, 'logs:', logs)
    await page.close()
  }
} finally { await b.close() }
