import fs from 'node:fs';
import { launch, openPage, sleep, tid } from './lib.mjs';
fs.mkdirSync('out/pdf', { recursive: true });
const b = await launch();
try {
  const { page, errors } = await openPage(b);
  await sleep(500);
  await page.click(tid('start-blank'));
  for (const id of ['logos', 'poster', 'icons', 'scene', 'lab']) {
    const res = await page.evaluate(async (id) => {
      const demos = await import('/src/demos/index.js');
      const ex = await import('/src/lib/exporter.js');
      const doc = await demos.buildDemo(id);
      const out = [];
      for (const ab of doc.artboards) {
        const t0 = performance.now();
        const blob = await ex.pdfBlob(doc, ab);
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
        out.push({ name: ab.name, b64: btoa(s), ms: Math.round(performance.now() - t0) });
      }
      return out;
    }, id);
    res.forEach((r, i) => { fs.writeFileSync(`out/pdf/${id}-${i}.pdf`, Buffer.from(r.b64, 'base64')); console.log(id, i, r.name, r.ms + 'ms', Math.round(r.b64.length * 0.75 / 1024) + 'KB'); });
  }
  console.log('errors', errors);
} finally { await b.close(); }
