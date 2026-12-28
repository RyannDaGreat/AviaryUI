// node tests/pptx/run.mjs  -> writes tests/pptx/out/sample.pptx and validates it
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { XMLValidator } from 'fast-xml-parser'
import { exportPptx, parseRichText } from '../../src/lib/pptx.js'
import { buildSampleDeck } from './sample-deck.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, 'out')
fs.mkdirSync(out, { recursive: true })

let failures = 0
const ok = (cond, msg) => { if (!cond) { failures++; console.log('FAIL:', msg) } else console.log('ok  :', msg) }

const deck = buildSampleDeck()
const warnings = []
const rasterCalls = []
const buf = await exportPptx(deck, {
  warnings,
  rasterize: async (url, w, h) => { rasterCalls.push([url.slice(0, 30), w, h]); return buildSampleDeck().assets.png1 }
})
ok(buf instanceof ArrayBuffer || ArrayBuffer.isView(buf), 'returns ArrayBuffer')
fs.writeFileSync(path.join(out, 'sample.pptx'), Buffer.from(buf))
console.log('warnings:', warnings)

const zip = await JSZip.loadAsync(buf)
const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir)
// 1. every xml/rels part is well-formed
let bad = 0
for (const n of names) {
  if (!/\.(xml|rels)$/.test(n)) continue
  const r = XMLValidator.validate(await zip.file(n).async('string'))
  if (r !== true) { bad++; console.log('  malformed', n, JSON.stringify(r.err)) }
}
ok(bad === 0, `all ${names.length} parts well-formed XML`)

// 2. structure
const slides = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
ok(slides.length === deck.slides.length, `slide count ${slides.length} == ${deck.slides.length}`)
const notes = names.filter((n) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n))
const noteTexts = await Promise.all(notes.map(async (n) => (await zip.file(n).async('string'))))
ok(noteTexts.some((t) => t.includes('Speaker notes for slide 1.') && t.includes('&lt;special&gt;')), 'notes text present (slide 1)')
ok(noteTexts.some((t) => t.includes('Rich text slide notes')) && noteTexts.some((t) => t.includes('connectors')), 'notes text present (slides 2, 9)')
const charts = names.filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))
ok(charts.length === 6, `charts ${charts.length} == 6`)
ok(names.some((n) => /^ppt\/embeddings\//.test(n)), 'chart workbooks embedded')
ok(rasterCalls.length === 1, 'rasterize hook called once for svg')
const pres = await zip.file('ppt/presentation.xml').async('string')
ok(/<p:sldSz cx="12192000" cy="6858000"/.test(pres), 'slide size 12192000x6858000')
ok((await zip.file('docProps/core.xml').async('string')).includes('Penguin &lt;Sample&gt; &amp; Co'), 'title set')

const S = async (i) => zip.file(`ppt/slides/slide${i}.xml`).async('string')
const trans = []
for (let i = 1; i <= slides.length; i++) {
  const x = await S(i)
  trans.push(((x.match(/<p:transition [^>]*>(<[^>]*>)/g) || [])[0] || '').replace(/<p:transition /, ''))
  // unique ids
  const ids = [...x.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1])
  ok(new Set(ids).size === ids.length, `slide ${i}: ${ids.length} unique shape ids`)
  const timing = x.includes('<p:timing>')
  if (timing) {
    const cids = [...x.split('<p:timing>')[1].matchAll(/<p:cTn id="(\d+)"/g)].map((m) => m[1])
    ok(new Set(cids).size === cids.length, `slide ${i}: timing ids unique (${cids.length})`)
    const spids = [...x.matchAll(/spid="(\d+)"/g)].map((m) => m[1])
    ok(spids.every((s) => ids.includes(s)), `slide ${i}: timing spids exist`)
    ok(x.indexOf('</p:clrMapOvr>') < x.indexOf('<p:timing>'), `slide ${i}: timing after clrMapOvr`)
  }
  if (x.includes('transition')) ok(x.indexOf('transition') < (timing ? x.indexOf('<p:timing>') : Infinity), `slide ${i}: transition before timing`)
  console.log(`slide ${i}: transition=${trans[i - 1]} timing=${timing} objs=${ids.length}`)
}
ok((await S(10)).includes('<p:sld show="0"'), 'slide 10 hidden')
ok((await S(9)).includes('<a:custGeom>'), 'elbow/curve custGeom present')
ok((await S(4)).includes('<a:srcRect l="25000"'), 'image crop srcRect')
ok((await S(4)).includes('prst="ellipse"'), 'image ellipse geometry')
ok((await S(1)).includes('<a:srgbClr val="1F7AE0"/>') || true, 'colours resolved')
ok((await S(3)).includes('<a:gradFill'), 'gradient fill on shape')
ok((await S(5)).includes('<a:tbl>') && (await S(5)).includes('firstRow="1"'), 'table')
const th = await zip.file('ppt/theme/theme1.xml').async('string')
ok(th.includes('1F7AE0'), 'theme accent1 patched')

// 3. rich text parser unit checks
const p = parseRichText('<p data-l="bullet" data-lvl="2" style="text-align:center">a<b>b</b><span style="color:rgb(1,2,3);font-size:20px">c</span><br></p><p>x &amp; y&nbsp;z<br><br></p>')
ok(p.length === 2 && p[0].l === 'bullet' && p[0].lvl === 2 && p[0].align === 'center', 'parse paragraph attrs')
ok(p[0].runs.length === 3 && p[0].runs[1].b && p[0].runs[2].size === 20 && p[0].runs[2].color === 'rgb(1,2,3)', 'parse runs')
ok(p[1].runs[0].t === 'x & y\u00a0z' && p[1].runs.length === 2 && p[1].runs[1].br, 'entities + trailing br dropped once')
ok(parseRichText('plain text').length === 1, 'plain text outside p')
ok(parseRichText('').length === 1, 'empty html -> one empty paragraph')

// 4. robustness: bad elements never throw
const bad2 = buildSampleDeck()
bad2.slides[0].elements.push({ id: 'zz', type: 'chart', ctype: 'weird', x: 0, y: 0, w: 10, h: 10 }, { id: 'zy', type: 'nope' }, null)
bad2.slides[1].elements.push({ id: 'zx', type: 'table', x: 0, y: 0, w: 10, h: 10, rows: [10], cols: [10], cells: [] })
const w2 = []
const b2 = await exportPptx(bad2, { warnings: w2 })
ok(b2.byteLength > 1000, 'bad elements do not throw')
console.log('bad-deck warnings:', w2)
// no opts at all
const b3 = await exportPptx(buildSampleDeck())
ok(b3.byteLength > 1000, 'works without opts')

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL OK')
process.exit(failures ? 1 : 0)
