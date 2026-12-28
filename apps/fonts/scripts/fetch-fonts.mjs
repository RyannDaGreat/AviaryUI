/**
 * Command. Downloads the Google Fonts woff2 files the app bundles, from the Fontsource CDN, into .fontcache/fonts/.
 * Resumable: files that already exist are skipped. Writes .fontcache/plan.json (every family, every candidate file).
 * Network: api.fontsource.org (family list, variable axes), cdn.jsdelivr.net (files), fonts.google.com/metadata (designers).
 *
 * Run: node scripts/fetch-fonts.mjs
 */
import {mkdir, writeFile, stat, readFile} from "node:fs/promises";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", ".fontcache");
const FILES = join(ROOT, "fonts");
const CDN = "https://cdn.jsdelivr.net/fontsource/fonts";
const API = "https://api.fontsource.org/v1";
const GOOGLE_META = "https://fonts.google.com/metadata/fonts";
const CONCURRENCY = 24;  // polite but fast: the CDN is a public static host
const RETRIES = 4;
const REGULAR_WEIGHT = 400, BOLD_WEIGHT = 700;

/** Pure function. The CSS weight in `weights` closest to `target` (ties go to the lighter).
 * @example closestWeight([300, 600], 400) // 300  (distance 100 beats 200)
 */
const closestWeight = (weights, target) => [...weights].sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)[0];

/** Pure function. Static (one weight per file) candidates of a family. An italic-only family (Molle) uses its italic as the regular. tier 1 = regular, 2 = italic, 3 = bold, 4 = every other weight (the build drops the highest tiers first to fit the size budget).
 * @example staticCandidates({id: "abc", weights: [400, 700], styles: ["normal"], subsets: ["latin"], defSubset: "latin"}).map(c => c.key) // ["400", "700"]
 */
function staticCandidates(family) {
  const subset = family.subsets.includes("latin") ? "latin" : family.defSubset;
  const hasNormal = family.styles.includes("normal"), hasItalic = family.styles.includes("italic");
  const file = (weight, style) => ({key: `${weight}${style === "italic" ? "i" : ""}`, subset, path: `${family.id}@latest/${subset}-${weight}-${style}.woff2`});
  const regular = closestWeight(family.weights, REGULAR_WEIGHT);
  const out = [{tier: 1, ...file(regular, hasNormal ? "normal" : "italic")}];
  if (hasNormal && hasItalic) out.push({tier: 2, ...file(closestWeight(family.weights, regular), "italic")});
  if (hasNormal && family.weights.includes(BOLD_WEIGHT) && regular !== BOLD_WEIGHT) out.push({tier: 3, ...file(BOLD_WEIGHT, "normal")});
  if (hasNormal) for (const weight of family.weights) if (weight !== regular && weight !== BOLD_WEIGHT) out.push({tier: 4, ...file(weight, "normal")});
  return out;
}

/** Pure function. Candidate files of one family: {key, tier, subset, path, file, fallbackFor?}. key "400", "700", "400i", "var", "vari".
 * A family with a weight axis gets its variable files; its static files are marked fallbackFor: "var" and used only if the variable one does not exist on the CDN.
 */
function candidates(family, axes) {
  const subset = family.subsets.includes("latin") ? "latin" : family.defSubset;
  const out = [];
  if (axes?.wght) {
    out.push({key: "var", tier: 1, subset, path: `${family.id}:vf@latest/${subset}-wght-normal.woff2`});
    if (family.styles.includes("italic")) out.push({key: "vari", tier: 2, subset, path: `${family.id}:vf@latest/${subset}-wght-italic.woff2`});
    out.push(...staticCandidates(family).map(entry => ({...entry, fallbackFor: "var"})));
  } else out.push(...staticCandidates(family));
  return out.map(entry => ({...entry, file: `${family.id}-${entry.key}.woff2`}));
}

/** Query. GET with retries; throws after the last failure (a failure is reported, never hidden). */
async function get(url, asJson) {
  let last;
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    try {
      const response = await fetch(url);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return asJson ? await response.json() : Buffer.from(await response.arrayBuffer());
    } catch (error) { last = error; await new Promise(done => setTimeout(done, 500 * (attempt + 1))); }
  }
  throw new Error(`${url}: ${last.message}`);
}

/** Command. Runs `job` over `items` with CONCURRENCY workers. */
async function pool(items, job) {
  let next = 0, done = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      await job(item);
      if (++done % 200 === 0) console.log(`  ${done}/${items.length}`);
    }
  };
  await Promise.all(Array.from({length: CONCURRENCY}, worker));
}

await mkdir(FILES, {recursive: true});
const NOT_TYPEFACES = /^(material-|noto-color-emoji)/;  // icon fonts and colour emoji: huge, and not for specimens
const families = (await get(`${API}/fonts`, true)).filter(family => family.type === "google" && !NOT_TYPEFACES.test(family.id));
const variable = await get(`${API}/variable`, true);
const google = (await get(GOOGLE_META, true)).familyMetadataList;
await writeFile(join(ROOT, "google-meta.json"), JSON.stringify(google));
console.log(`${families.length} Google families on Fontsource, ${google.length} in Google metadata`);

const plan = families.map(family => ({family, files: candidates(family, variable[family.id]?.axes)}));
await writeFile(join(ROOT, "plan.json"), JSON.stringify({plan, variable}));
const jobs = plan.flatMap(({files}) => files);
const missing = [];
console.log(`${jobs.length} candidate files`);
await pool(jobs, async entry => {
  const target = join(FILES, entry.file);
  const exists = await stat(target).then(() => true, () => false);
  if (exists) return;
  if (entry.fallbackFor && !(await stat(join(FILES, `${entry.file.replace(/-[^-]+$/, "")}-${entry.fallbackFor}.woff2`)).then(() => false, () => true))) return;  // the variable file exists: no fallback needed
  const body = await get(`${CDN}/${entry.path}`, false);
  if (body === null) { missing.push(entry.path); return; }
  await writeFile(target, body);
});
await writeFile(join(ROOT, "missing.json"), JSON.stringify(missing, null, 1));
console.log(`done. ${missing.length} candidate files did not exist (see .fontcache/missing.json)`);
