// STRUCTURE OVERLAP (owner msg 342): does one structure's footprint (levelling, clearing, yards, fences) overlap another and delete its blocks,
// and does anything hang in the air afterwards (signs with no wall, shops with no roof, attached blocks with no support)?
// For many seeds it reads the areas of the coherence checker (settled, country, wild, desert, snow) and every Land of Giants it finds, and reports:
//   1. plan overlaps:   pairs of structures whose drawing parts meet (excluding roads, which cross by design, and underground kinds), by pair of kinds
//   2. tight:           pairs that do not meet but sit closer than the claim margin (structures/claims.js CLAIM_MARGIN), if any exist
//   3. replaced blocks: blocks one structure drew and a LATER structure replaced (deleted = set to air, overwritten = set to another block), by pair
//   4. orphans:         shop signs and wall boards with no wall behind them, shop keepers with no roof, attached blocks with no support
//   5. after-pass:      what the generator's own after-pass (structures/afterpass.js) fixed in the columns it generated
// Run:  node tests/structure_overlap.mjs [--seeds=N] [--areas=quick|all] [--giants=N] [--json=PATH]
// Exit code 1 when any natural pair overlaps, any block of one structure was replaced by another, or any orphan sign or roofless keeper is left.
import fs from "node:fs";
import {CohWorld, FLAGS, F, SOFT, CS, blocks} from "./coherence/world.mjs";
import {anchorsOf, AREA_HALF} from "./coherence/run.mjs";
import {gatherPlans} from "./coherence/plans.mjs";
import {NATURAL} from "../src/game/structures.js";
import {makeBuilder, rectsOverlap, growRect, STEP} from "../src/game/structures/kit.js";
import {siteOfCell, GIANT_GRID} from "../src/game/giants/site.js";
import {REACH} from "../src/game/giants/plan.js";
import {Sim} from "../src/game/sim.js";
import {KIND} from "../src/game/shops/kinds.js";
import {CLAIM_MARGIN, marginFor, pairMayOverlap, priorityOf, yieldStats} from "../src/game/structures/claims.js";
import {afterPassStats, resetAfterPassStats} from "../src/game/structures/afterpass.js";

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v = "1"] = a.replace(/^--/, "").split("="); return [k, v]; }));
/** Seeds scanned by default (the first is the universe seed, whose world also holds the fixed sites). */
const SEEDS = ["penguin", "coh-a", "coh-b", "ov-1", "ov-2", "ov-3", "ov-4", "ov-5", "ov-6", "ov-7"].slice(0, Number(args.seeds ?? 6));
/** Giant sites examined per seed at most, and the margin (blocks) round a giant's meadow that is read for neighbours. */
const GIANTS_PER_SEED = Number(args.giants ?? 4), GIANT_LOOK = 40;
/** Columns replayed per area at most (each costs about 25 ms to generate and replay). The replay reads the overlap zones first. */
const REPLAY_COLUMNS = 260;
/** Shop keepers are roofless when no solid block lies within this many cells above them. */
const ROOF_REACH = 14;
const indexOf = new Map(NATURAL.map((k, i) => [k.name, i]));
/** Pure function. The claim priority of a kind (lower wins); forced sites (the fixed sites of the universe) outrank every natural kind. */
const rankOf = name => priorityOf(name, indexOf) ?? -2;
/** Pure function. The winner and the loser of a pair of kinds (structures/claims.js priority). @example ordered("town", "giantland") // ["giantland", "town"] */
const ordered = (a, b) => rankOf(a) <= rankOf(b) ? [a, b] : [b, a];
/** Pure function. Whether the later of two kinds may overlap the earlier by design (structures/claims.js). @example exempt("town", "road") // true */
const exempt = (a, b) => pairMayOverlap(...ordered(a, b));
const bump = (map, key, n = 1) => map.set(key, (map.get(key) ?? 0) + n);

/** Pure function. The parts of a plan that draw something bigger than a marker cell; a plan that lists its own claim (`plan.claim`: what stands on the surface) counts by that list. */
const bodyParts = plan => (plan.claim ? plan.claim.map(rect => ({rect})) : plan.parts ?? []).filter(p => p.rect && (p.rect[2] - p.rect[0] + 1) * (p.rect[3] - p.rect[1] + 1) > 1);

/** Query. Overlapping pairs of plans of an area: [{a, b, first (cells), sum}] with a the earlier kind. `margin` grows the later plan's parts. */
function overlapsOf(plans, margin) {
  const out = [];
  const list = plans.filter(p => bodyParts(p.plan).length);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [a, b] = rankOf(list[i].name) <= rankOf(list[j].name) ? [list[i], list[j]] : [list[j], list[i]];
    const m = margin && marginFor(a.name); // the margin of the kind with priority (margin 0: only plans that meet)
    if (a.plan === b.plan || a.name === b.name || exempt(a.name, b.name) || !rectsOverlap(growRect(a.plan.rect, m), b.plan.rect)) continue;
    let first = null, sum = 0;
    for (const p of bodyParts(a.plan)) for (const q of bodyParts(b.plan)) if (rectsOverlap(growRect(p.rect, m), q.rect)) { first ??= q.rect; sum++; }
    if (first) out.push({a, b, first, sum});
  }
  return out;
}

/** Query (generates columns). Replays the structure drawing of one column over a copy of its final blocks, and counts what a later structure replaced of an earlier one's. */
function replayColumn(world, cx, cz, plans, byPair) {
  const base = Uint16Array.from(world.surface(cx, cz)), H = base.length / (CS * CS), x0 = cx * CS, z0 = cz * CS;
  const writer = new Int16Array(base.length).fill(-1), here = plans.filter(p => rectsOverlap(p.plan.rect, [x0, z0, x0 + CS - 1, z0 + CS - 1]));
  let cur = -1;
  const idx = (x, y, z) => (y * CS + (z - z0)) * CS + (x - x0);
  const inside = (x, y, z) => x >= x0 && x < x0 + CS && z >= z0 && z < z0 + CS && y >= 0 && y < H;
  const ctx = {gen: world.terrain, cx, cz, seed: world.seed, extras: world.extras, spawns: [], top: H - 1,
    get: (x, y, z) => inside(x, y, z) ? base[idx(x, y, z)] : -1,
    set: (x, y, z, id) => {
      if (!inside(x, y, z)) return;
      const i = idx(x, y, z), w = writer[i], old = base[i];
      if (w >= 0 && w !== cur && old !== 0 && old !== id && !exempt(here[w].name, here[cur].name)) {
        const [early, late] = ordered(here[w].name, here[cur].name);
        bump(byPair, `${early} <- ${late} ${id === 0 ? "deleted" : "overwritten"}`);
      }
      base[i] = id; writer[i] = cur;
    }};
  const b = makeBuilder(ctx);
  here.forEach((p, i) => { cur = i; for (const part of p.plan.parts) if (b.hits(part.rect)) part.draw(b); });
}

/** Pure function. Whether an attached block is decoration the terrain grew (a plant, a cave crystal): the after-pass fixes it only where a structure wrote, so elsewhere it is not a structure's orphan. */
const NATURAL_DECOR = d => d.cat === "plants" || d.key.startsWith("xtal_");

/** Query. Whether the block at a cell is a wall a board can hang on. */
const wallAt = (world, x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 && blocks[id].solid && !blocks[id].liquid; };

/** Query. Orphans of the columns: boards with no wall, keepers with no roof, attached blocks with no support. Pushes {kind, x, y, z, note}. */
function orphansOf(world, cols, push) {
  const sim = {world};
  for (const [cx, cz] of cols) {
    const col = world.surface(cx, cz), H = col.length / (CS * CS), x0 = cx * CS, z0 = cz * CS;
    for (const s of world.spawnsOf(cx, cz)) {
      const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z);
      if (s.front) continue; // a shop front (shops/fronts.js) stands on its own posts and is checked by tests/shopfronts.mjs; the after-pass leaves it alone too
      if (s.kind === "@prop" && s.lean !== undefined && s.rot !== undefined) {
        const [dx, dz] = STEP[s.rot];
        if (!wallAt(world, x - dx, y, z - dz)) push({kind: `orphan.board_${s.prop}`, x, y, z, note: `${s.prop} "${s.text ?? s.town ?? ""}" faces ${"nesw"[s.rot]} with no wall behind it`});
      } else if (s.kind === "gnome" && KIND[s.shop]) {
        let roofed = false;
        for (let yy = y + 2; yy < Math.min(H, y + ROOF_REACH) && !roofed; yy++) roofed = wallAt(world, x, yy, z);
        if (!roofed) push({kind: "orphan.keeper_no_roof", x, y, z, note: `shop keeper (${s.shop}) stands in the open`});
      }
    }
    for (let y = 0; y < H; y++) for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const id = col[(y * CS + lz) * CS + lx];
      if (!id || !(FLAGS[id] & F.ATTACHED) || FLAGS[id] & F.RAIL) continue;
      const d = blocks[id], x = x0 + lx, z = z0 + lz;
      if (!Sim.prototype.supported.call(sim, x, y, z, d)) push({kind: `${NATURAL_DECOR(d) ? "natural.decor_unsupported" : "orphan.attached"}_${d.attached}`, x, y, z, note: `${d.key} attached to ${d.attached}`}); // plants and cave crystals of the terrain itself (outside the height a structure wrote, where the after-pass does not look) are counted apart, not failed
    }
  }
}

/** Pure function. The columns [[cx, cz]] of the rectangles, without repeats, at most `cap`. */
function columnsOf(rects, cap) {
  const seen = new Map();
  for (const r of rects) for (let cz = r[1] >> 4; cz <= r[3] >> 4; cz++) for (let cx = r[0] >> 4; cx <= r[2] >> 4; cx++) if (seen.size < cap) seen.set(`${cx},${cz}`, [cx, cz]);
  return [...seen.values()];
}

/** Query (generates columns). Examines one area: plan overlaps, replayed columns, orphans. Adds to the totals. */
function examine(seed, label, rect, extras, tot) {
  const world = new CohWorld(seed, extras), plans = gatherPlans(world.terrain, rect, world.extras);
  const ov = overlapsOf(plans, 0), tight = overlapsOf(plans, CLAIM_MARGIN).filter(o => !ov.some(p => p.a === o.a && p.b === o.b));
  for (const o of ov) { bump(tot.overlap, `${o.a.name} x ${o.b.name}`); tot.samples.push(`${seed} ${label} ${o.a.name}@${o.a.plan.rect.slice(0, 2)} x ${o.b.name}@${o.b.plan.rect.slice(0, 2)} first overlap ${o.first.join(",")}`); }
  for (const o of tight) bump(tot.tight, `${o.a.name} x ${o.b.name}`);
  const overlapRects = ov.map(o => growRect(o.first, 0)), townRects = plans.filter(p => p.name === "town" || p.name === "city").map(p => p.plan.rect);
  const cols = columnsOf([...overlapRects.map(r => growRect(r, 8)), ...townRects], REPLAY_COLUMNS);
  for (const [cx, cz] of cols) replayColumn(world, cx, cz, plans, tot.replaced);
  orphansOf(world, cols, v => { bump(tot.orphans, v.kind); if (tot.orphanSamples.length < 400) tot.orphanSamples.push(`${seed} ${label} ${v.kind} @ ${v.x},${v.y},${v.z} ${v.note}`); });
  for (const p of plans) bump(tot.kinds, p.name);
  tot.areas++; tot.plans += plans.length; tot.columns += cols.length;
}

/** Query. The areas of a seed: the coherence anchors (quick: settled, country, wild) and the neighbourhood of each Land of Giants near the spawn. */
function areasOf(seed) {
  const gen = new CohWorld(seed).terrain, out = [];
  for (const a of anchorsOf(seed).filter(a => args.areas === "all" || ["settled", "country", "wild"].includes(a.label))) out.push({label: a.label, rect: [a.x - AREA_HALF, a.z - AREA_HALF, a.x + AREA_HALF - 1, a.z + AREA_HALF - 1]});
  const sites = [];
  for (let iz = -2; iz <= 2; iz++) for (let ix = -2; ix <= 2; ix++) { const s = siteOfCell(gen, ix, iz); if (s) sites.push(s); }
  sites.sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z));
  for (const s of sites.slice(0, GIANTS_PER_SEED)) out.push({label: `giants@${s.x},${s.z}`, rect: [s.x - REACH - GIANT_LOOK, s.z - REACH - GIANT_LOOK, s.x + REACH + GIANT_LOOK, s.z + REACH + GIANT_LOOK]});
  return out;
}

/** Command. Prints a counted table (descending), at most `n` rows. */
function table(title, map, n = 12) {
  console.log(`\n${title}: ${[...map.values()].reduce((s, v) => s + v, 0)}`);
  for (const [k, v] of [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`  ${String(v).padStart(7)}  ${k}`);
}

const tot = {kinds: new Map(), overlap: new Map(), tight: new Map(), replaced: new Map(), orphans: new Map(), samples: [], orphanSamples: [], areas: 0, plans: 0, columns: 0};
resetAfterPassStats();
const t0 = performance.now();
for (const seed of SEEDS) for (const a of areasOf(seed)) {
  examine(seed, a.label, a.rect, undefined, tot);
  console.log(`[${tot.areas}] ${seed} ${a.label}: ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
console.log(`\n=== STRUCTURE OVERLAP: ${SEEDS.length} seeds, ${tot.areas} areas, ${tot.plans} plans, ${tot.columns} columns replayed ===`);
table("plan overlaps (parts meet), earlier kind x later kind", tot.overlap);
table(`tight pairs (closer than ${CLAIM_MARGIN} blocks, not meeting)`, tot.tight);
table("blocks of an earlier structure replaced by a later one", tot.replaced);
table("orphans left in the final blocks", tot.orphans);
const fixed = new Map(Object.entries(afterPassStats()));
table("after-pass: what the generator fixed or removed itself", fixed);
table("plans that exist, by kind (after the claims)", tot.kinds, 40);
table("plans that yielded to an earlier structure (later <- earlier)", new Map(Object.entries(yieldStats())));
console.log("\nsamples:"); for (const s of [...tot.samples.slice(0, 8), ...tot.orphanSamples.slice(0, 8)]) console.log("  " + s);
if (args.json) fs.writeFileSync(args.json, JSON.stringify({overlap: [...tot.overlap], tight: [...tot.tight], replaced: [...tot.replaced], orphans: [...tot.orphans], afterpass: [...fixed], samples: tot.samples, orphanSamples: tot.orphanSamples}, null, 1));
const bad = tot.overlap.size + tot.replaced.size + [...tot.orphans].filter(([k]) => k.startsWith("orphan.")).reduce((s, [, n]) => s + n, 0);
console.log(bad ? "\nFAIL: structures overlap or leave orphans (see above)" : "\nPASS: no structure overlaps another, no orphan sign or roofless keeper");
process.exit(bad ? 1 : 0);
