// API / determinism / size / no-filter sanity check of src/demos/art.js (node, no browser)
import art from '../../src/demos/art.js'
let bad = 0
for (const n of art.all) for (const seed of [1, 3, 8, 14]) for (const portrait of [false, true]) {
  const a = art[n](seed, { portrait }), b = art[n](seed, { portrait })
  const svg = Buffer.from(a.split(',')[1], 'base64').toString()
  const kb = Math.round(a.length * 0.75 / 1024)
  const issues = []
  if (a !== b) issues.push('not deterministic')
  if (!a.startsWith('data:image/svg+xml;base64,')) issues.push('bad url')
  if (/<filter|filter=|<mask|mask=|feTurbulence/.test(svg)) issues.push('filter/mask present')
  if (kb > 85) issues.push(kb + 'KB')
  if (!svg.includes(portrait ? 'viewBox="0 0 1000 1400"' : 'viewBox="0 0 1600 1000"')) issues.push('viewBox')
  if (issues.length) { bad++; console.log(n, seed, portrait, kb + 'KB', issues.join(',')) }
}
console.log(art.all.length, 'scenes checked,', bad, 'problems;', 'crop', JSON.stringify(art.crop(1.6, 400, 300, 0.5, 0.5, 1)), art.ASPECT_L, art.ASPECT_P.toFixed(3))
const d1 = art.dawnRidge(7), d2 = art.dawnRidge(8)
console.log('different seeds differ:', d1 !== d2, '; default-seed call ok:', typeof art.dawnRidge() === 'string')
