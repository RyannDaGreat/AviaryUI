// Flat detail check, no browser: no creature, person or figure may build surface detail (an eye, a spot, a belt, a nostril) as a box that sits on another part's surface
// and sticks out of it by less than a texel. Such a part is paint (skins/flatdetail.js has the rule and the conversion). Written after the owner's words: "using geometry to
// make what could have been and should have been a texture ... the cow's spots pop out of its body, that's stupid as hell".
//
// What this checks:
//   1. the rule itself, on small synthetic models (an eye is flat, a snout is not, a glowing part and a swinging part never are, a floating glint is);
//   2. every creature kind, designer person and scenery figure: the flat parts the SOURCE still authors as plain boxes, ranked per kind. A kind may not author more of them
//      than tests/flat_detail_baseline.json lists (each entry has its written reason); a new one fails with the part names. Author a flat marking with DECAL
//      (animals.js; bestiary/kit.js `flatEyes`), or give the part a shape that sticks out;
//   3. the conversion: the model the game builds (`flatten`) has no flat part left but the glowing ones, each marking paints at least one texel of its host, and a part marked
//      DECAL really is flat (flatten throws when not);
//   4. no part that code shows, hides, scales or turns by name at run time was turned into paint (a static scan of src/game for `P.name` / `set("name"`, with the kinds written
//      in the same file; the few false hits are listed with their reasons).
// Usage: node apps/voxel/tests/flat_detail.mjs [--table] [--write-baseline]   (exit code 1 when a check fails)
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {MODELS, KINDS} from "../src/game/mobs.js";
import {ENEMIES, enemyVariant} from "../src/game/enemies/index.js";
import {animalVariant, ANIMAL_MODELS, part, DECAL} from "../src/game/animals.js";
import {flatDetails, flatten, bumpLimit, BUMP_ABS, shareOf, showsAsPaint, detailClass} from "../src/game/skins/flatdetail.js";
import {decalCovers, texels, TEXELS_PER_BLOCK} from "../src/game/skins/paint.js";
import {tintRatio} from "../src/game/skins/tint.js";
import {HUMANOID_KINDS} from "../src/game/people/index.js";
import {designParts} from "../src/game/people/designer.js";
import {gnomeParts, robedParts, wagonParts, horseParts, lampPostParts, carryParts, pickParts} from "../src/game/finds/figures.js";
import {dogParts, oxPlowParts} from "../src/game/work/figures.js";
import {humanParts, LOOKS as VIGNETTE_LOOKS} from "../src/game/vignettes/models.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), GAME = path.join(HERE, "../src/game"), BASELINE_FILE = path.join(HERE, "flat_detail_baseline.json");
const WRITE = process.argv.includes("--write-baseline"), TABLE = process.argv.includes("--table");
/** Looks drawn per kind to meet its variants (random ones: hues, looks, patterns). The draws are seeded below, so the same ones every run. */
const DRAWS = 24, LOOKS_PER_PERSON_KIND = 8;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Seeded random numbers (mulberry32) so the variants drawn are the same every run: the baseline is a list of part names, and a rare look must not come and go. */
let seed = 20261226;
Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- 1. the rule ---------- */
{
  const box = (name, parent, size, pivot, hex = "#888888", o = {}) => part(name, parent, size, pivot, [0, 0, 0], hex, o);
  const head = box("head", "root", [0.3, 0.3, 0.3], [0, 1, 0]);
  const flats = parts => flatDetails(parts).map(f => f.part);
  check("rule: an eye box a few hundredths proud of the face is flat", flats([head, box("eyeL", "head", [0.06, 0.06, 0.03], [-0.08, 0.05, -0.15])]).join() === "eyeL");
  check("rule: a snout that sticks out 0.1 is not flat", flats([head, box("snout", "head", [0.16, 0.12, 0.2], [0, 0, -0.2])]).length === 0);
  check("rule: an ear plate that sticks out sideways is not flat", flats([head, box("earL", "head", [0.08, 0.14, 0.1], [-0.2, 0.1, 0])]).length === 0);
  check("rule: a glowing part stays a box", flatten([head, box("eyeL", "head", [0.06, 0.06, 0.03], [-0.08, 0.05, -0.15], "#ff0", {glow: true})]).every(p => !p.flat));
  check("rule: a part that swings about its pivot is a limb", flats([head, part("jaw", "head", [0.2, 0.05, 0.2], [0, -0.1, -0.1], [0, 0, -0.1], "#000")]).length === 0);
  check("rule: a part the code shows and hides stays a box (solid)", flatten([head, box("eyeL", "head", [0.06, 0.06, 0.03], [-0.08, 0.05, -0.15], "#000", {solid: "test"})]).every(p => !p.flat));
  check("rule: a glint floating a texel off the face is flat", flats([head, box("glint", "head", [0.03, 0.03, 0.02], [0, 0.05, -0.17])]).join() === "glint");
  check("rule: a glint on a flat eye is painted on the head", flatDetails([head, box("eyeL", "head", [0.06, 0.06, 0.03], [-0.08, 0.05, -0.15]), box("glint", "eyeL", [0.03, 0.03, 0.02], [0, 0, -0.02])]).every(f => f.host === "head"));
  check("rule: a rounded eyeball (a cube sticking out 0.07) stays a box", flats([head, box("eyeL", "head", [0.14, 0.14, 0.14], [-0.08, 0.1, -0.15])]).length === 0);
  check("rule: on a finch-sized head the allowance is smaller than a texel", bumpLimit([0.12, 0.12, 0.12]) < BUMP_ABS);
  check("rule: DECAL on a part that is not flat throws", (() => { try { flatten([head, box("snout", "head", [0.16, 0.12, 0.2], [0, 0, -0.2], "#000", DECAL)]); return false; } catch (e) { return /marked decal/.test(e.message); } })());
  check("rule: DECAL on a flat part is accepted and the host carries the paint", (() => { const out = flatten([head, box("eyeL", "head", [0.06, 0.06, 0.03], [-0.08, 0.05, -0.15], "#000", DECAL)]); return out[1].flat && out[0].decals.length === 1; })());
  check("rule: a marking smaller than half a texel is dropped, not painted as a whole texel", !showsAsPaint([0.025, 0.025, 0.02]) && showsAsPaint([0.05, 0.06, 0.03]));
  check("paint: an eye 0.05 across is exactly one texel of the front face", (() => { const d = shareOf([0.3, 0.3, 0.3], [0, 0, 0], [0.05, 0.06, 0.03], [-0.08, 0.05, -0.15]), n = [5, 5, 5]; let c = 0; for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) for (let z = 0; z < 5; z++) if (z === 0 && decalCovers(d, [x, y, z], n)) c++; return c === 1; })());
  check("tint: the texel that shows the base colour is the neutral grey", tintRatio("#e8c8a0", "#e8c8a0") === "#bcbcbc");
}

/* ---------- 2. what the sources author ---------- */
/** Pure function. The flat parts of one part list that are authored as plain boxes (not marked DECAL, not glowing): what the baseline limits. */
const unmarked = parts => { const by = new Map(parts.map(p => [p.name, p])); return flatDetails(parts).filter(f => !f.glow && !by.get(f.part).decal); };

/** Every kind's authored part lists, over its variants: {name: [part lists]}. A bestiary entry is read before `bake` folds its decorations in (entry.raw). */
const sources = new Map();
for (const kind of Object.keys(MODELS)) {
  if (kind === "gnome") continue; // a designer person: below
  const raw = ENEMIES[kind]?.raw ?? MODELS[kind], lists = [];
  for (let i = 0; i < DRAWS; i++) lists.push(raw(ANIMAL_MODELS[kind] ? animalVariant(kind) : enemyVariant(kind)));
  sources.set(kind, lists);
}
for (const [kind, make] of Object.entries(HUMANOID_KINDS)) sources.set(`person:${kind}`, Array.from({length: LOOKS_PER_PERSON_KIND}, (_, i) => designParts(make(i))));
const figures = {
  gnome: [gnomeParts({tunic: "#7a8a3a"})], robed: [robedParts()], wagon: [wagonParts()], horse: [horseParts("chestnut")], lamp: [lampPostParts()], gear: [carryParts()], pick: [pickParts()],
  dog: [dogParts("tan")], ox: [oxPlowParts("b")], ...Object.fromEntries(Object.entries(VIGNETTE_LOOKS).map(([name, look]) => [`vignette ${name}`, [humanParts(look)]])),
};
for (const [name, lists] of Object.entries(figures)) sources.set(`figure:${name}`, lists);

/** Per kind: the names of the flat parts authored as boxes (all variants together; a person's parts are numbered per look, so those count by how many a look has). */
const authored = new Map();
for (const [kind, lists] of sources) {
  const per = lists.map(unmarked);
  authored.set(kind, kind.startsWith("person:") ? {count: Math.max(...per.map(l => l.length)), names: []} : {count: new Set(per.flat().map(f => f.part)).size, names: [...new Set(per.flat().map(f => f.part))].sort()});
}

const LEGACY = "legacy source: the box is still authored, the model builder (skins/flatdetail.js flatten) paints it";
if (WRITE) {
  const out = {};
  for (const [kind, a] of [...authored].filter(([, a]) => a.count).sort(([x], [y]) => x.localeCompare(y))) out[kind] = {count: a.count, parts: a.names, reason: kind.startsWith("person:") ? "designer clothes are layered boxes a few hundredths proud of the body; the tint skin cannot paint a new colour per outfit without atlas texels per look (skins/tint.js)" : LEGACY};
  fs.writeFileSync(BASELINE_FILE, JSON.stringify(out, null, 1) + "\n");
  console.log(`wrote ${BASELINE_FILE}: ${Object.keys(out).length} kinds`);
}
const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8"));
for (const [kind, entry] of Object.entries(baseline)) if (!entry.reason || entry.reason.length < 20) throw new Error(`flat_detail_baseline.json: ${kind} has no written reason`);
{
  const worse = [];
  for (const [kind, a] of authored) {
    const allowed = baseline[kind];
    if (!a.count) continue;
    const newNames = allowed ? a.names.filter(n => !allowed.parts.includes(n)) : a.names;
    if (!allowed || a.count > allowed.count || (a.names.length && newNames.length)) worse.push(`${kind}: ${a.count} flat parts authored as boxes (allowed ${allowed?.count ?? 0})${newNames.length ? `, new: ${newNames.join(", ")}` : ""}`);
  }
  check(`sources: no kind authors more flat parts as plain boxes than its baseline entry (${authored.size} kinds)`, worse.length === 0, "\n  " + worse.join("\n  ") + (worse.length ? "\n  author them with DECAL (animals.js) or flatEyes (bestiary/kit.js), or give them a shape that sticks out; a part the code shows or moves by name takes {solid: \"reason\"}" : ""));
  const stale = Object.keys(baseline).filter(k => !authored.has(k) || authored.get(k).count < baseline[k].count);
  check("sources: the baseline has no stale room (re-run with --write-baseline after converting a kind)", stale.length === 0, stale.slice(0, 8).join(", ") + (stale.length > 8 ? ` and ${stale.length - 8} more` : ""));
}

/* ---------- 3. the conversion ---------- */
{
  /** Blocks. A DECAL may stick out of its host by at most this much less than the limit: trig differs in the last digits (1e-16) between node and the browser, and a part exactly at the limit (the deer's nose, 0.04) passed here and threw in the page. */
  const LIMIT_MARGIN = 1e-6;
  const leftovers = [], unpainted = [], solidFlat = [], tight = [];
  let marks = 0;
  for (const [kind, lists] of sources) {
    if (kind.startsWith("person:") || kind.startsWith("figure:")) continue;
    for (const raw of lists.slice(0, 3)) {
      const authored = new Map(raw.map(p => [p.name, p]));
      for (const f of flatDetails(raw)) if (authored.get(f.part).decal && f.out > bumpLimit(authored.get(f.host).size) - LIMIT_MARGIN) tight.push(`${kind}.${f.part} (${f.out.toFixed(4)} of ${bumpLimit(authored.get(f.host).size).toFixed(4)})`);
      const parts = flatten(raw), left = flatDetails(parts.filter(p => !p.flat)).filter(f => !f.glow);
      if (left.length) leftovers.push(`${kind}: ${left.map(f => f.part).join(",")}`);
      for (const p of parts) {
        if (p.flat) { marks++; if (p.solid) solidFlat.push(`${kind}.${p.name}`); }
        const dims = p.size.map(l => texels(l, TEXELS_PER_BLOCK));
        for (const d of p.decals ?? []) {
          let hit = 0;
          for (let x = 0; x < dims[0]; x++) for (let y = 0; y < dims[1]; y++) for (let z = 0; z < dims[2]; z++) if (decalCovers(d, [x, y, z], dims)) hit++;
          if (!hit) unpainted.push(`${kind}.${p.name} (a ${d.c} marking)`);
        }
      }
    }
  }
  check(`conversion: after flatten no creature part is still a flat marking (${marks} markings painted in the first 3 looks of each kind)`, leftovers.length === 0, leftovers.slice(0, 6).join("; "));
  check("conversion: no DECAL part sits within 1e-6 block of the bump limit (it would throw in a browser where it passes in node)", tight.length === 0, tight.slice(0, 6).join("; "));
  check("conversion: every painted marking covers at least one texel of its host", unpainted.length === 0, unpainted.slice(0, 6).join("; "));
  check("conversion: a part marked solid stays a box", solidFlat.length === 0, solidFlat.join(", "));
}

/* ---------- 4. parts the code moves by name ---------- */
{
  /** Names code looks up on a model's parts: `P.name`, `parts.name`, `P["name"]`, `set("name"`. */
  const ACCESS = /(?:\bP\.|\bparts\.|\bP\["|\bparts\["|\bset\(")([A-Za-z_]\w*)/g;
  const files = [];
  (function walk(dir) { for (const e of fs.readdirSync(dir, {withFileTypes: true})) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith(".js")) files.push(f); } })(GAME);
  const touched = [];
  for (const f of files) { const text = fs.readFileSync(f, "utf8"), names = new Set([...text.matchAll(ACCESS)].map(m => m[1])); if (names.size) touched.push({f, text, names}); }
  /** Hits the scan makes for a kind whose file mentions it but does not touch that kind's part (each checked by reading the file). */
  const NOT_THE_KIND = {
    "deer.tail": "animals.js moves the horse's tail (set tail in ANIMATE.horse), not the deer's",
    "cavefin.belly": "enemies/caves.js scales the belly of the magma kind (a glowing part), not the cavefin's",
    "gloam_slug.belly": "enemies/caves.js only names the kind in a table; its P.belly is another kind's (a glowing belly that heats up)",
    "brute.jaw": "space/aliens.js moves the alien's jaw; the plague brute is another kind that only shares the word",
  };
  const hits = [];
  for (const kind of Object.keys(MODELS)) {
    if (kind === "gnome") continue;
    const flat = new Set(flatten(sources.get(kind)[0]).filter(p => p.flat).map(p => p.name)), word = new RegExp(`["'\\s{,]${kind}["':\\s,}(]`);
    for (const {text, names} of touched) if (word.test(text)) for (const n of flat) if (names.has(n) && !NOT_THE_KIND[`${kind}.${n}`]) hits.push(`${kind}.${n}`);
  }
  check("run time: no part the code touches by name was turned into paint", new Set(hits).size === 0, [...new Set(hits)].join(", ") + (hits.length ? "\n  mark the part {solid: \"reason\"} in its model, or list it as not touched with the reason in tests/flat_detail.mjs" : ""));
}

/* ---------- the ranked table ---------- */
{
  const rows = [];
  for (const [kind, lists] of sources) {
    if (kind.startsWith("person:")) continue;
    const names = new Set(), marked = new Set(), glow = new Set(), solid = new Set();
    for (const raw of lists) {
      const by = new Map(raw.map(p => [p.name, p]));
      for (const f of flatDetails(raw)) { if (f.glow) glow.add(f.part); else { names.add(f.part); if (by.get(f.part).decal) marked.add(f.part); } }
      for (const p of raw) if (p.solid) solid.add(p.name);
    }
    if (names.size || glow.size) rows.push({kind, flat: names.size, marked: marked.size, glow: glow.size, solid: solid.size, classes: [...names].reduce((c, n) => (c[detailClass(n)] = (c[detailClass(n)] ?? 0) + 1, c), {})});
  }
  rows.sort((a, b) => b.flat - a.flat || a.kind.localeCompare(b.kind));
  const total = rows.reduce((t, r) => ({flat: t.flat + r.flat, marked: t.marked + r.marked, glow: t.glow + r.glow}), {flat: 0, marked: 0, glow: 0});
  console.log(`\nflat parts per kind (rule: one texel, ${BUMP_ABS} blocks): ${rows.length} kinds, ${total.flat} parts, ${total.marked} authored as DECAL, ${total.glow} glowing parts kept as boxes`);
  if (TABLE) console.log(rows.map(r => `${r.kind.padEnd(28)} flat ${String(r.flat).padStart(3)}  authored DECAL ${String(r.marked).padStart(3)}  glow kept ${String(r.glow).padStart(2)}  ${JSON.stringify(r.classes)}`).join("\n"));
  else console.log(rows.slice(0, 12).map(r => `  ${r.kind.padEnd(28)} flat ${String(r.flat).padStart(3)}  DECAL ${String(r.marked).padStart(3)}  glow ${String(r.glow).padStart(2)}`).join("\n") + "\n  (--table for all)");
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
