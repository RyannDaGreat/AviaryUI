// after `vite build --config tests/pptx/vite.check.config.js`: run the browser bundle in node
import { exportPptx } from '/tmp/pptx-vite-check/pptx.js'
import { buildSampleDeck } from './sample-deck.mjs'
const w = []
const b = await exportPptx(buildSampleDeck(), { warnings: w })
console.log('bundle export bytes', b.byteLength, 'warnings', w.length)
