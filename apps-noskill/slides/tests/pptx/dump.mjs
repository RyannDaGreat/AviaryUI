// node tests/pptx/dump.mjs <slideNo> [part=timing|transition|all]  - pretty-print parts of a slide XML from out/sample.pptx
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
const here = path.dirname(fileURLToPath(import.meta.url))
const zip = await JSZip.loadAsync(fs.readFileSync(path.join(here, 'out', 'sample.pptx')))
const n = process.argv[2] || '1'
const part = process.argv[3] || 'all'
let x = await zip.file(`ppt/slides/slide${n}.xml`).async('string')
if (part === 'timing') x = x.slice(x.indexOf('<p:timing>'))
if (part === 'transition') x = x.slice(x.indexOf('<mc:Alt'), x.indexOf('</mc:AlternateContent>') + 30)
console.log(x.replace(/(<p:par>|<p:seq|<p:set>|<p:anim |<p:animEffect|<p:sp>|<p:pic>|<p:graphicFrame>)/g, '\n$1'))
