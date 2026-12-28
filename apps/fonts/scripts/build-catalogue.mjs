/**
 * Command. Joins the Fontsource plan with Google's family metadata (designers, categories, popularity) and the files that
 * were really downloaded, keeps files by tier (regular, italic, bold, other weights) until the size budget is full, and
 * writes .fontcache/catalogue.json. The build copies exactly the files this catalogue lists.
 *
 * Run: node scripts/build-catalogue.mjs [budgetMB]
 */
import {readFile, writeFile, stat} from "node:fs/promises";
import {existsSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", ".fontcache");
const DEFAULT_BUDGET_MB = 140;  // the user's cap is 200 MB for docs/fonts; this leaves room for code and growth
const BYTES_PER_MB = 1e6;
const CATEGORY = {"Sans Serif": "sans", "Serif": "serif", "Display": "display", "Handwriting": "handwriting", "Monospace": "mono",
  "sans-serif": "sans", "serif": "serif", "display": "display", "handwriting": "handwriting", "monospace": "mono", "slab-serif": "serif", "other": "display"};

/** Pure function. Style key of a CSS weight and style: ("400", "normal") -> "400", (700, "italic") -> "700i". */
const styleKey = (weight, style) => `${weight}${style === "italic" ? "i" : ""}`;

/** Pure function. Compact axes from Fontsource's variable table: {wght: ["100", "900"]} -> {wght: [100, 900]}. */
const axesOf = entry => entry ? Object.fromEntries(Object.entries(entry.axes).map(([tag, axis]) => [tag, [Number(axis.min), Number(axis.max)]])) : null;

const {plan, variable} = JSON.parse(await readFile(join(ROOT, "plan.json"), "utf8"));
const google = new Map(JSON.parse(await readFile(join(ROOT, "google-meta.json"), "utf8")).map(entry => [entry.family, entry]));
const budget = (Number(process.argv[2]) || DEFAULT_BUDGET_MB) * BYTES_PER_MB;

const candidates = [];
for (const {family, files} of plan) {
  const hasVariable = files.some(file => file.fallbackFor && existsSync(join(ROOT, "fonts", `${family.id}-${file.fallbackFor}.woff2`)));
  for (const file of files) {
    if (file.fallbackFor && hasVariable) continue;
    const size = await stat(join(ROOT, "fonts", file.file)).then(info => info.size, () => 0);
    if (size) candidates.push({id: family.id, ...file, size, pop: google.get(family.family)?.popularity ?? 99999});
  }
}
candidates.sort((a, b) => a.tier - b.tier || a.pop - b.pop);
const kept = new Map();
let total = 0;
for (const candidate of candidates) {
  if (total + candidate.size > budget && candidate.tier > 1) continue;  // regular styles always stay: every family must be previewable
  total += candidate.size;
  if (!kept.has(candidate.id)) kept.set(candidate.id, {});
  kept.get(candidate.id)[candidate.key] = candidate;
}

const families = [];
let unmatched = 0;
for (const {family} of plan) {
  const files = kept.get(family.id);
  if (!files) continue;
  const meta = google.get(family.family);
  if (!meta) unmatched++;
  const styles = family.weights.flatMap(weight => family.styles.map(style => styleKey(weight, style)));
  families.push({
    id: family.id, name: family.family,
    cat: CATEGORY[meta?.category ?? family.category] ?? "display",
    designers: meta?.designers ?? [], added: meta?.dateAdded ?? family.lastModified, pop: meta?.popularity ?? 99999,
    subsets: family.subsets.filter(subset => !["menu"].includes(subset)), subset: Object.values(files)[0].subset,
    styles, axes: axesOf(variable[family.id]), lic: family.license,
    files: Object.fromEntries(Object.entries(files).map(([key, entry]) => [key, entry.file])),
    bytes: Object.values(files).reduce((sum, entry) => sum + entry.size, 0),
  });
}
families.sort((a, b) => a.pop - b.pop);
await writeFile(join(ROOT, "catalogue.json"), JSON.stringify({generated: new Date().toISOString().slice(0, 10), families}));
const fileCount = families.reduce((sum, family) => sum + Object.keys(family.files).length, 0);
console.log(`${families.length} families, ${fileCount} files, ${(total / BYTES_PER_MB).toFixed(1)} MB; ${unmatched} without Google designer metadata`);
