// Sameness measurement, step 2: read the shards that variety295_collect.mjs wrote and print, per repeated place kind and per signature, how many
// distinct looks occur against how many instances, and a ranked table of the worst offenders.
// Usage: node variety295.mjs <dir with shard*.json> [--md out.md]
// repeat% = 1 - distinct / instances (0 = every instance is unlike all others, 100 = all the same); top% = share of the commonest look; looks = 2^entropy (the effective number of equally common looks).
import fs from "node:fs";
import path from "node:path";
import {rng} from "../src/game/noise.js";

const DIR = process.argv[2], MD = process.argv.includes("--md") ? process.argv[process.argv.indexOf("--md") + 1] : null;
const records = fs.readdirSync(DIR).filter(f => /^shard\d+\.json$/.test(f)).flatMap(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const seeds = new Set(records.map(r => r.seed).filter(s => s !== undefined)).size;
const TENT_COLOURS = ["red/white", "blue/white", "green/yellow", "orange/white", "purple/pink"]; // farms.js TENT_COLOURS, for the legacy camp recipe
const mode = list => { const c = new Map(); for (const x of list) c.set(x, (c.get(x) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0]; };
/** Pure function. {n, distinct, repeat, top, looks, topLook} of a list of labels. @example stats(["a", "a", "b", "b"]) // {n: 4, distinct: 2, repeat: 0.5, top: 0.5, looks: 2, topLook: "a"} */
export function stats(labels) {
  const c = new Map(); for (const l of labels) c.set(l, (c.get(l) ?? 0) + 1);
  const n = labels.length, H = [...c.values()].reduce((s, k) => s - (k / n) * Math.log2(k / n), 0);
  const [topLook, topN] = [...c].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  return {n, distinct: c.size, repeat: n ? 1 - c.size / n : 0, top: n ? topN / n : 0, looks: 2 ** H, topLook: String(topLook).slice(0, 60)};
}
const of = kind => records.filter(r => r.kind === kind);
const bucket = (v, w) => Math.floor(v / w) * w;
const multiset = list => JSON.stringify(list.map(x => JSON.stringify(x)).sort());
const camp = r => r.recipe ? JSON.stringify(r.recipe) : (() => { const q = rng(r.planSeed); const t = TENT_COLOURS[Math.floor(q() * 5)]; q(); return `${t}|${q() < 0.5 ? "maps" : "grocer"}`; })();

/** Each row: [place kind, signature name, instances' label list]. Signatures go from the coarse "what you notice" to the fine layout. */
const rows = [];
/** Command. Adds a table row; `primary` rows (the look of a whole place) are the ones the ranking is made from. */
const row = (place, sig, labels, primary = false) => rows.push({place, sig, primary, ...stats(labels)});
const V = of("village");
row("village", "style + landmarks + size class", V.map(v => `${v.style}|${v.landmarks}|${bucket(v.houses, 5)}`), true);
row("village", "footprints (house sizes, all houses)", V.map(v => multiset(v.homesList.map(h => [h[0], h[1]]))));
row("village", "roof + wall mix", V.map(v => multiset([...new Set(v.homesList.map(h => `${h[3]}/${h[4]}/${h[5]}`))])));
row("village", "skyline (storeys per house)", V.map(v => multiset(v.homesList.map(h => h[2]))));
const T = of("town");
row("town", "size K + culture + shop set", T.map(t => `${t.K}|${t.culture}|${t.shops}`), true);
row("town", "layout (civic blocks: plaza, hall, parks, yards)", T.map(t => `${t.K}|${JSON.stringify(t.blocks.filter(b => b[2] !== "rows"))}`), true);
row("town", "street grid (K only)", T.map(t => t.K));
row("town", "size K + house footprints", T.map(t => `${t.K}|${multiset(t.houses.map(h => [h[0], h[1]]))}`));
row("town", "name", T.map(t => t.name));
const C = of("city");
row("city", "layout (block kinds)", C.map(c => JSON.stringify(c.blocks?.map(b => [b.bi, b.bj, b.kind]))));
row("city", "skyline (tower floors + widths)", C.map(c => JSON.stringify(c.blocks?.filter(b => b.floors).map(b => [b.bi, b.bj, b.floors, b.hw]))));
row("city", "skyline (tallest, tower count)", C.map(c => { const f = c.blocks?.filter(b => b.floors) ?? []; return `${Math.max(...f.map(b => b.floors))}|${f.length}`; }), true);
row("city", "tower design (width + piers), per tower", C.flatMap(c => c.blocks?.filter(b => b.floors).map(b => `${b.hw}|${b.pier}`) ?? []));
row("city", "tower silhouette (width + floors), per tower", C.flatMap(c => c.blocks?.filter(b => b.floors).map(b => `${b.hw}|${b.floors}`) ?? []));
row("city", "block mix (count of each block kind)", C.map(c => JSON.stringify(Object.entries(c.blocks.reduce((m, b) => (m[b.kind] = (m[b.kind] ?? 0) + 1, m), {})).sort())));
const camps = of("camp");
row("camp", "tent colours + trader", camps.map(camp), true);
// strip fields already vary (fields/layout.js draws strips from the plan seed): left out. The other plots have no variation before this work, so their look is their type.
for (const type of ["orchard", "barnyard", "windmill"]) row("farm:" + type, "look", of("farm").filter(f => f.type === type).map(f => f.recipe ? JSON.stringify(f.recipe) : type), true);
row("homestead", "look", of("homestead").map(h => h.recipe ? JSON.stringify(h.recipe) : "homestead"), true);
const P = of("park"); // pk: "funfair" or "themepark"
row("park (funfair + theme park)", "theme + layout + rides", P.map(p => `${p.theme}|${p.layout}|${p.rides}`), true);
row("park (funfair + theme park)", "theme", P.map(p => p.theme));
const I = of("island");
row("sky island (natural)", "kind + size class + altitude band", I.map(i => `${i.ikind}|${bucket(i.R, 8)}|${bucket(i.top, 8)}`), true);
row("sky island (natural)", "height above the ground (8 blocks)", I.map(i => bucket(i.clearance, 8)));
row("sky island (natural)", "altitude band (8 blocks)", I.map(i => bucket(i.top, 8)));
row("sky island (natural)", "radius class (4 blocks)", I.map(i => bucket(i.R, 4)));
const S = of("skysite");
row("sky island (tethered)", "size + altitude + chains", S.map(s => `${s.big}|${s.radius}|${s.top}|${s.chains}`), true);
row("sky island (tethered)", "height above the ground (8 blocks)", S.map(s => bucket(s.clearance, 8)));
row("sky island (tethered)", "altitude band (8 blocks)", S.map(s => bucket(s.top, 8)));
const G = of("gnome");
row("gnome", "full look", G.map(g => JSON.stringify(g)));
row("gnome", "outfit + hat + top + cape", G.map(g => `${g.outfit}|${g.hat}|${g.top}|${g.cape}`), true);
row("gnome", "outfit", G.map(g => g.outfit));
const houses = [...V.flatMap(v => v.homesList.map(h => ({fp: `${h[0]}x${h[1]}`, roof: `${h[3]}/${h[4]}`, wall: h[5], storeys: h[2]}))), ...T.flatMap(t => t.houses.map(h => ({fp: `${h[0]}x${h[1]}`, roof: "town", wall: "town", storeys: 0})))];
row("house (village homes)", "footprint", houses.filter(h => h.roof !== "town").map(h => h.fp), true);
row("house (village homes)", "roof", houses.filter(h => h.roof !== "town").map(h => h.roof), true);
row("house (village homes)", "wall", houses.filter(h => h.roof !== "town").map(h => h.wall));
row("house (town houses)", "footprint (hw x depth)", houses.filter(h => h.roof === "town").map(h => h.fp), true);

const counts = {}; for (const r of records) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
const pct = x => (100 * x).toFixed(1).padStart(5);
/** Primary signatures: the first row of each place, in the ranking; the rest are shown for detail. */
const lines = [`seeds ${seeds}, records ${JSON.stringify(counts)}`, "", "place".padEnd(30) + "signature".padEnd(40) + "n".padStart(6) + "distinct".padStart(9) + "repeat%".padStart(9) + "top%".padStart(7) + "looks".padStart(8) + "  commonest look"];
for (const r of [...rows].sort((a, b) => b.repeat - a.repeat || b.top - a.top)) lines.push(r.place.padEnd(30) + r.sig.padEnd(40) + String(r.n).padStart(6) + String(r.distinct).padStart(9) + pct(r.repeat).padStart(9) + pct(r.top).padStart(7) + r.looks.toFixed(1).padStart(8) + "  " + r.topLook);
const rank = ["", "RANKED WORST OFFENDERS (primary signature of each place kind, fewest effective looks first; looks = 2^entropy)", "place".padEnd(30) + "signature".padEnd(52) + "n".padStart(6) + "looks".padStart(8) + "top%".padStart(7) + "repeat%".padStart(9)];
for (const r of rows.filter(r => r.primary).sort((a, b) => a.looks - b.looks)) rank.push(r.place.padEnd(30) + r.sig.slice(0, 50).padEnd(52) + String(r.n).padStart(6) + r.looks.toFixed(1).padStart(8) + pct(r.top).padStart(7) + pct(r.repeat).padStart(9));
lines.push(...rank);
console.log(lines.join("\n"));
if (MD) fs.writeFileSync(MD, lines.join("\n") + "\n");
