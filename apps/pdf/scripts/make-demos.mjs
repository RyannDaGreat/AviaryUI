// Builds the demo PDFs into public/demos/ and writes public/demos/index.json.
// Usage: node scripts/make-demos.mjs [report application magazine review]   (no names = build all and write index.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveDocument } from './demos/pdfkit.mjs';

const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/demos');
const DEMOS = ['report', 'application', 'magazine', 'review'];
const MAX_BYTES = 4 * 1024 * 1024; // each demo must stay small enough to bundle and load quickly

/**
 * Command. Builds one demo document, writes it to OUT_DIR and logs name, size, pages and time.
 *
 * @param {string} name - Module name under scripts/demos/
 * @returns {Promise<{id: string, file: string, title: string, description: string, pages: number, bytes: number}>}
 */
async function buildDemo(name) {
  const t0 = Date.now();
  console.log(`building ${name}`);
  const demo = await import(`./demos/${name}.mjs`);
  const doc = await demo.build();
  const bytes = await saveDocument(doc, path.join(OUT_DIR, demo.META.file));
  if (bytes > MAX_BYTES) throw new Error(`${demo.META.file} is ${bytes} bytes, over the ${MAX_BYTES} byte limit`);
  const pages = doc.getPageCount();
  console.log(`  ${demo.META.file}: ${(bytes / 1024).toFixed(0)} KB, ${pages} pages, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return { id: demo.META.id, file: demo.META.file, title: demo.META.title, description: demo.META.description(pages), pages, bytes };
}

const requested = process.argv.slice(2);
const names = requested.length ? requested : DEMOS;
fs.mkdirSync(OUT_DIR, { recursive: true });
const start = Date.now();
const entries = [];
for (const name of names) entries.push(await buildDemo(name));
if (requested.length) {
  console.log('index.json not updated (only some demos were built)');
} else {
  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(entries, null, 2) + '\n');
  console.log(`wrote index.json (${entries.length} demos)`);
}
console.log(`done in ${((Date.now() - start) / 1000).toFixed(1)} s`);
