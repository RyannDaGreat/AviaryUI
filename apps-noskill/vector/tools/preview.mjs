// Usage: node tools/preview.mjs src/demos/foo.js out/dir
// Renders every artboard of the demo document to SVG + PNG so you can LOOK at the artwork.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer';
import { svgForArtboard } from '../src/lib/render.js';
import { FONT_LIST } from '../src/lib/fontlist.js';

const [file, outDir = 'out/preview'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const mod = await import(pathToFileURL(path.resolve(file)).href);
const doc = (mod.default || mod.build)();

// embed all fonts straight from node_modules
let css = '';
for (const f of FONT_LIST) {
  const slug = f.family.toLowerCase().replace(/ /g, '-');
  for (const [w, i] of f.faces) {
    const p = `node_modules/@fontsource/${slug}/files/${slug}-latin-${w}-${i ? 'italic' : 'normal'}.woff`;
    const b64 = fs.readFileSync(p).toString('base64');
    css += `@font-face{font-family:'${f.family}';font-weight:${w};font-style:${i ? 'italic' : 'normal'};src:url(data:font/woff;base64,${b64}) format('woff');}\n`;
  }
}
const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  let k = 0;
  for (const ab of doc.artboards) {
    const svg = svgForArtboard(doc, ab, { fontCss: css });
    const name = `${String(++k).padStart(2, '0')}-${ab.name.replace(/[^a-z0-9]+/gi, '_')}`;
    fs.writeFileSync(path.join(outDir, name + '.svg'), svg);
    const scale = Math.min(1, 1600 / ab.w, 1400 / ab.h);
    await page.setViewport({ width: Math.round(ab.w * scale), height: Math.round(ab.h * scale) });
    await page.setContent(`<body style="margin:0;background:#888"><div style="width:${ab.w * scale}px;height:${ab.h * scale}px">${svg.replace(/^<\?xml[^>]*>/, '').replace(/width="[\d.]+" height="[\d.]+"/, `width="100%" height="100%"`)}</div></body>`);
    await new Promise((r) => setTimeout(r, 300));
    await page.screenshot({ path: path.join(outDir, name + '.png') });
    console.log('wrote', name);
  }
} finally {
  await browser.close();
}
