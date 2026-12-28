import puppeteer from 'puppeteer'
import fs from 'node:fs'

export const BASE = process.env.PS_URL || 'http://localhost:49510/'
export const OUT = new URL('./shots/', import.meta.url).pathname
fs.mkdirSync(OUT, { recursive: true })

export async function launch(extra = []) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...extra]
  })
  return browser
}

export async function open(browser, url = BASE, vp = { width: 1500, height: 900 }) {
  const page = await browser.newPage()
  await page.setViewport(vp)
  const logs = []
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()) })
  page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message))
  page.on('dialog', (d) => d.accept())
  await page.goto(url, { waitUntil: 'load' })
  await new Promise((r) => setTimeout(r, 500))
  return { page, logs }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const shot = (page, name) => page.screenshot({ path: OUT + name + '.png' })
export const $ = (page, t) => page.$(`[data-testid="${t}"]`)
export async function click(page, t) {
  const h = await $(page, t)
  if (!h) throw new Error('missing testid ' + t)
  await h.click()
}

// build a small 3-slide test deck in the page (dev server only) and open it
export async function loadQuick(page) {
  await page.evaluate(async () => {
    const { DeckBuilder, bullets } = await import('/src/demos/kit.js')
    const D = new DeckBuilder({ title: 'Quick sample', theme: 'Arctic', master: 'clean' })
    const s1 = D.slide('Title Slide', { notes: 'Welcome everyone.' })
    s1.ph('title', 'Hello, Penguin Slides'); s1.ph('subtitle', 'A tiny deck to test the editor')
    const s2 = D.slide('Title and Content', { transition: { type: 'fade' } })
    s2.ph('title', 'Why it works')
    s2.ph('body', bullets(['Rich text with <b>bold</b> and <i>italic</i>', ['Nested bullet', 'Another one'], 'Shapes, charts, tables']))
    const box = s2.shape('roundRect', 760, 400, 360, 160, { text: 'Rounded shape', shadow: true })
    s2.anim(box, 'in', 'fly', { dir: 'right' })
    const s3 = D.slide('Title Only')
    s3.ph('title', 'A chart')
    s3.chart({ ctype: 'column', cats: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: 'North', vals: [12, 19, 15, 24] }, { name: 'South', vals: [8, 11, 17, 14] }], title: 'Sales' }, 140, 170, 1000, 480)
    window.__ps.loadDeckObject(D.build(), 'Quick sample')
  })
  await new Promise((r) => setTimeout(r, 500))
}
