// HOUSE HOLE CHECKER (owner msg 307): do the houses of the generated places hold together? It plans the villages (all seven styles), towns, cities, farms, homesteads,
// works and other housed kinds of many seeds, generates their columns with the game's own generator, and judges the blocks (rules in tests/house_holes/scan.mjs):
//   house.leak     a room (floor, roof and four walls round it) whose air reaches the open sky: a hole in a wall, roof or floor (doors and window panes are walls)
//   house.floating a piece of solid blocks joined to nothing, built by a structure
//   house.overlap  two different house parts of one structure write different solid blocks into one cell above the ground (an eave on an eave, a roof through a wall)
// Every finding names the generator: plan kind and style, part number, and the function names that drew it (read from the stack of the part's first write).
// Run:  node tests/house_holes.mjs                  default: 3 seeds, 6 plans per kind and seed, forced village styles at 3 places per seed and style, the demo areas (about 500 jobs; 20 to 40 minutes)
//       node tests/house_holes.mjs --quick          2 seeds, 4 plans per kind
//       node tests/house_holes.mjs --seeds=a,b,c    named seeds      --per=N plans per kind and seed      --demos=0 skip the demo areas      --kinds=town,village only these      --json=PATH write findings
// Exit code 1 when any finding exists that is not in KNOWN, or a job crashes.
import {Worker, isMainThread, parentPort} from "node:worker_threads";
import fs from "node:fs";
import os from "node:os";
import {fileURLToPath} from "node:url";
import {CohWorld, blocks} from "./coherence/world.mjs";
import {BARRIER, scanBox, bboxOf} from "./house_holes/scan.mjs";
import {selfTest} from "./house_holes/selftest.mjs";

/** Natural kinds with houses (or other roofed rooms) in them. Ruins are left out on purpose: their holes are the design. Towers are left out: tests/grounding.mjs judges their footings. */
const HOUSED = ["village", "town", "city", "farm", "homestead", "works", "wizard", "story", "library", "gun_shop", "police_station", "checkpoint", "army_camp", "keep"];
const DEFAULT_SEEDS = ["penguin", "hh-a", "hh-b"], QUICK_SEEDS = ["penguin", "hh-a"];
/** Plans per kind and seed (natural), places per seed and style (forced villages), half width of the search square, and plans of a kind per seed that are cities (they are huge). */
const PER_KIND = 6, QUICK_PER_KIND = 4, FORCED_PER_STYLE = 3, SEARCH_HALF = 5000, CITY_PER_SEED = 1;
/** Spacing of the forced village places, and the half width of the area round a demo start. */
const FORCED_SPACING = 777, DEMO_HALF = 128;
/** Tiles that cut a plan's rectangle for the scan: side and overlap (blocks), blocks of air kept above the highest block, and blocks kept below the lowest ground. */
const TILE = 72, TILE_OVERLAP = 14, AIR_ABOVE = 2, GROUND_BELOW = 4;
/** Generator names (see generatorNames) that make a part a house for the overlap rule, and the innermost names that make it street furniture instead. */
const HOUSE_GENERATOR = /House|Home|Barn|Hall|Hearth|Mound|Roof|Cottage|Tower/, FURNITURE_GENERATOR = /Lamp|Street|Plaza|Park|Garden|Yard|Market|Pier|Stall/;
/** A part is a building when it writes at least this many solid blocks more than one block above the ground: only buildings overlapping buildings is a finding (a lamp or a path under a wall is not). */
const BUILDING_BLOCKS = 40;
/** Threads at most (the machine is shared). */
const MAX_WORKERS = 8;
/**
 * Findings that are reported but do not fail the run. The dungeon rooms of a keep are dug into rock behind a one block shell: a natural cave or
 * ravine that the terrain carves next to the shell opens it (seen: a lush cave sharing air with the B1 guardroom). That is the cave carver meeting a
 * dungeon, not a hole in a house; keeps are in the run for their surface halls and towers, which are held to every rule.
 * The command tent of an army camp has an open entrance on purpose (military/camp.js tent: ENTRANCE_HALF, ENTRANCE_HEIGHT); a tent has no door.
 * Each entry: finding kind, a regex for the generator (the innermost function names), a regex for the plan label.
 */
const KNOWN = [{kind: "house.leak", generator: /drawDungeon/, plan: /^keep@/}, {kind: "house.leak", generator: /^\?$/, plan: /^army_camp@/}];
/** Findings printed per kind and generator, and generator rows printed. */
const SAMPLES_PER_GENERATOR = 2;

/* ---------------- recording who wrote what ---------------- */

/** The job being generated: {owners: Map cellKey -> tag index, tags: [{label, gen, tall}], partTags: Map part -> tag index, overlaps: Map pairKey -> finding}. Part draws report into it. Module state of one worker. */
let recorder = null;

/** Pure function. A number that names a cell (x, z within +-2^20, y within 0..1023). @example cellKey(1, 2, 3) === cellKey(1, 2, 3) // true */
const cellKey = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 1024 + y;

/** Pure function. The drawing functions named in a stack text, innermost last, skipping the harness and the builder. @example generatorNames("at drawItem (/a/items.js:1:1)\n at drawHome (/a/homes.js:2:2)") // "drawItem>drawHome" */
export function generatorNames(stack) {
  const names = [...stack.matchAll(/at (?:async )?([A-Za-z_$][\w$.]*) \(file:\/\/[^)]*\/src\/game\//g)].map(m => m[1]).filter(n => !/^(set|fill|mb|get|spawn|prop|makeBuilder|wrapped|note|Object\.|CohWorld|placeStructures|draw$|topY|generateColumn|surface|levelTerrain|planAt)/.test(n));
  return names.reverse().slice(-4).join(">");
}

/** Command. Wraps every part of a plan so its writes are recorded by part (once per plan). The part keeps its place in the plan; the wrapper swaps the column's `ctx.set` while it draws. */
function tagPlan(plan, label) {
  plan.parts.forEach((part, i) => {
    if (part.tagged) return;
    part.tagged = true;
    const draw = part.draw;
    part.draw = b => {
      const rec = recorder, orig = b.ctx.set;
      if (!rec) return draw(b);
      if (!rec.partTags.has(part)) { rec.partTags.set(part, rec.tags.length); rec.tags.push({label: `${label}#${i}`, gen: null, tall: 0}); } // one tag per part, whatever columns it is drawn in
      const tag = rec.partTags.get(part), tagOf = rec.tags[tag];
      b.ctx.set = (x, y, z, id) => {
        tagOf.gen ??= generatorNames(new Error().stack);
        const key = cellKey(x, y, z), prev = rec.owners.get(key), old = b.ctx.get(x, y, z), ground = b.groundAt(x, z);
        if (BARRIER[id] && y > ground + 1) tagOf.tall++;
        if (prev !== undefined && prev !== tag && id !== 0 && old !== id && BARRIER[id] && BARRIER[old] && y > ground) noteOverlap(rec, prev, tag, [x, y, z], old, id);
        rec.owners.set(key, tag);
        orig(x, y, z, id);
      };
      try { draw(b); } finally { b.ctx.set = orig; }
    };
  });
}

/** Command. Counts one overwritten cell for the pair (first owner, second owner). */
function noteOverlap(rec, a, b, cell, old, id) {
  const key = `${a}>${b}`;
  const o = rec.overlaps.get(key);
  if (o) o.cells++; else rec.overlaps.set(key, {a, b, cells: 1, cell, old, id});
}

/* ---------------- jobs ---------------- */

/** Query. The plans a job covers: [{label, kind, plan}]. A job is {seed, natural: {kind, ix, iz}} or {seed, req} (a forced request) or {seed, demo: {id, rect, extras}}. */
async function plansOfJob(job, world) {
  const {planAt} = await import("../src/game/structures.js"), {forcedPlan} = await import("../src/game/structures/kinds.js");
  if (job.natural) { const p = planAt(world.terrain, job.natural.kind, job.natural.ix, job.natural.iz); return p ? [{label: labelOf(job.natural.kind, p, job.natural.ix, job.natural.iz), kind: job.natural.kind, plan: p}] : []; }
  if (job.req) { const p = forcedPlan(world.terrain, job.req); return p ? [{label: labelOf(job.req.kind, p, job.req.x, job.req.z), kind: job.req.kind, plan: p}] : []; }
  const {gatherPlans} = await import("./coherence/plans.mjs");
  return gatherPlans(world.terrain, job.demo.rect, world.extras).filter(p => HOUSED.includes(p.name) && p.plan.parts?.length).map(p => ({label: labelOf(p.name, p.plan, p.plan.rect[0], p.plan.rect[1]), kind: p.name, plan: p.plan}));
}

/** Pure function. A label for a plan: kind, style or type, and where. @example labelOf("village", {style: "tangle"}, 3, 4) // "village:tangle@3,4" */
export const labelOf = (kind, plan, a, b) => `${kind}${plan.style || plan.type ? ":" + (plan.style ?? plan.type) : ""}@${a},${b}`;

/** Command. Runs one job: plans, generates, scans. Returns its findings. */
export async function runJob(job) {
  const {universeExtras} = await import("../src/game/universe/index.js");
  const extras = job.req ? [job.req] : job.demo ? universeExtras(job.seed, job.demo.extras) : universeExtras(job.seed);
  const world = new CohWorld(job.seed, extras), t0 = performance.now(), found = [];
  recorder = {owners: new Map(), tags: [], partTags: new Map(), overlaps: new Map()};
  const plans = await plansOfJob(job, world);
  for (const p of plans) tagPlan(p.plan, p.label);
  let columns = 0;
  const seen = new Set(); // tiles overlap: a finding seen in two tiles counts once
  const fresh = (kind, cell) => { const k = `${kind}:${cell.join(",")}`; if (seen.has(k)) return false; seen.add(k); return true; };
  for (const p of plans) for (const rect of tilesOf(p.plan.rect)) {
    const heights = [];
    for (let z = rect[1]; z <= rect[3]; z++) for (let x = rect[0]; x <= rect[2]; x++) heights.push(world.topY(x, z));
    columns += heights.length;
    const lo = Math.max(world.minY, Math.min(...heights.filter(h => h >= 0)) - GROUND_BELOW), hi = Math.max(...heights) + AIR_ABOVE;
    if (!isFinite(lo) || hi < lo) continue;
    const builtBy = (x, y, z) => { const t = recorder.owners.get(cellKey(x, y, z)); return t === undefined ? null : recorder.tags[t]; };
    const scan = scanBox((x, y, z) => world.getBlock(x, y, z), [rect[0], lo, rect[1], rect[2], hi, rect[3]], {made: (x, y, z) => builtBy(x, y, z) !== null, building: (x, y, z) => (builtBy(x, y, z)?.tall ?? 0) >= BUILDING_BLOCKS});
    for (const l of scan.leaks.filter(l => fresh("leak", l.bbox))) found.push({kind: "house.leak", plan: p.label, at: l.exit, room: l.bbox, note: `a room of ${l.size} cells opens to the sky through the ${l.via} (${l.steps} steps), exit ${l.exit.join(",")}`, tag: ownerNear(l.bbox), pos: roomCentre(l.bbox)});
    for (const f of scan.floaters.filter(f => fresh("floating", f.cell))) found.push({kind: "house.floating", plan: p.label, at: f.cell, note: `${f.size} solid blocks joined to nothing, ${f.bbox.join(",")}`, tag: ownerNear(f.bbox, f.cell), pos: f.cell});
  }
  for (const o of recorder.overlaps.values()) {
    const A = recorder.tags[o.a], B = recorder.tags[o.b];
    const isHouse = t => t.tall >= BUILDING_BLOCKS && HOUSE_GENERATOR.test(t.gen ?? "") && !FURNITURE_GENERATOR.test((t.gen ?? "").split(">").pop());
    if (!isHouse(A) || !isHouse(B)) continue;
    found.push({kind: "house.overlap", plan: A.label.split("#")[0], at: o.cell, note: `${B.label} wrote over ${A.label}: ${o.cells} cells, first ${blocks[o.old].key} -> ${blocks[o.id].key}`, tag: o.b, tagA: o.a, pos: o.cell});
  }
  const tags = recorder.tags;
  for (const f of found) { f.generator = [tags[f.tag]?.gen, f.tagA !== undefined ? tags[f.tagA]?.gen : null].filter(Boolean).join(" over ") || "?"; f.part = tags[f.tag]?.label ?? "?"; f.seed = job.seed; }
  recorder = null;
  return {job: {seed: job.seed, label: job.label}, found, stats: {plans: plans.length, columns, ms: Math.round(performance.now() - t0)}};
}

/** Pure function. The tag index that wrote most of the solid cells round a box (the part that drew the room's walls), as tracked by the current recorder; -1 when none. */
function ownerNear(bbox, around) {
  const counts = new Map(), [x0, y0, z0, x1, y1, z1] = bbox;
  for (let y = y0 - 1; y <= y1 + 1; y++) for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const t = recorder.owners.get(cellKey(x, y, z));
    if (t !== undefined) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  void around;
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
}

/** Pure function. The middle cell of a box. @example roomCentre([0, 0, 0, 4, 2, 4]) // [2, 1, 2] */
const roomCentre = b => [(b[0] + b[3]) >> 1, (b[1] + b[4]) >> 1, (b[2] + b[5]) >> 1];

/** Pure function. The tiles [x0, z0, x1, z1] that cover a rectangle, overlapping by TILE_OVERLAP. @example tilesOf([0, 0, 99, 99]).length // 4 */
export function tilesOf(r) {
  const out = [], step = TILE - TILE_OVERLAP;
  for (let z = r[1]; z <= r[3]; z += step) for (let x = r[0]; x <= r[2]; x += step) out.push([x, z, Math.min(x + TILE - 1, r[2]), Math.min(z + TILE - 1, r[3])]);
  return out;
}

/* ---------------- the job list ---------------- */

/** Query. All the jobs of a run. `kinds` limits the natural kinds (and the forced villages when it names "village"). */
async function jobsFor(seeds, per, demos, kinds) {
  const {createTerrain} = await import("../src/game/terrain.js"), {NATURAL, planAt, cellsAround} = await import("../src/game/structures.js"), {STYLES} = await import("../src/game/structures/villages/index.js");
  const jobs = [];
  for (const seed of seeds) {
    const gen = createTerrain(seed);
    for (const name of kinds ?? HOUSED) {
      const kind = NATURAL.find(k => k.name === name);
      if (!kind) throw new Error(`house_holes: HOUSED names no natural kind "${name}"`);
      const cells = cellsAround(kind, [-SEARCH_HALF, -SEARCH_HALF, SEARCH_HALF, SEARCH_HALF]).map(([ix, iz]) => [ix, iz, planAt(gen, name, ix, iz)]).filter(c => c[2]);
      cells.sort((a, b) => Math.hypot(a[0] * kind.cell, a[1] * kind.cell) - Math.hypot(b[0] * kind.cell, b[1] * kind.cell));
      for (const [ix, iz] of takeSpread(cells, name === "city" ? CITY_PER_SEED : per, name === "village" ? p => p[2].style ?? "ring" : p => p[2].style ?? p[2].type ?? "-")) jobs.push({type: "natural", seed, label: `${name}@${ix},${iz}`, natural: {kind: name, ix, iz}});
    }
    if (!kinds || kinds.includes("village")) for (const style of ["ring", ...Object.keys(STYLES).filter(s => s !== "ring")]) for (let k = 0; k < (per === QUICK_PER_KIND ? 1 : FORCED_PER_STYLE); k++) {
      const req = {kind: "village", style, x: Math.round((k % 3 - 1) * FORCED_SPACING + k * 53), z: Math.round((Math.floor(k / 3) - 1) * FORCED_SPACING - k * 29)};
      jobs.push({type: "forced", seed, label: `forced ${style}@${req.x},${req.z}`, req});
    }
  }
  if (demos) {
    const {DEMOS} = await import("../src/game/demos.js"), seen = new Set();
    for (const d of DEMOS) {
      const p = d.spec.player, seed = d.spec.seed;
      if (!p || p.x === undefined || typeof seed !== "string" && typeof seed !== "number" || String(seed).startsWith("age:")) continue;
      const k = `${seed}:${Math.round(p.x / DEMO_HALF)}:${Math.round(p.z / DEMO_HALF)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      jobs.push({type: "demo", seed: String(seed), label: `demo:${d.id}`, demo: {id: d.id, extras: d.spec.extras, rect: [Math.floor(p.x) - DEMO_HALF, Math.floor(p.z) - DEMO_HALF, Math.floor(p.x) + DEMO_HALF, Math.floor(p.z) + DEMO_HALF]}});
    }
  }
  return jobs;
}

/** Pure function. Up to `n` items of a sorted list, taking round-robin over the groups `groupOf` names, so each style or type gets its share. @example takeSpread([[1, "a"], [2, "a"], [3, "b"]], 2, x => x[1]).map(x => x[0]) // [1, 3] */
export function takeSpread(list, n, groupOf) {
  const groups = new Map();
  for (const item of list) { const g = groupOf(item); (groups.get(g) ?? groups.set(g, []).get(g)).push(item); }
  const out = [];
  for (let round = 0; out.length < n; round++) {
    let any = false;
    for (const g of groups.values()) if (round < g.length && out.length < n) { out.push(g[round]); any = true; }
    if (!any) break;
  }
  return out;
}

/* ---------------- pool and report ---------------- */

/** Command. Runs jobs on worker threads; resolves with the results, rejects (naming the job) when one crashes. */
function runPool(jobs) {
  const size = Math.min(MAX_WORKERS, Math.max(1, os.cpus().length - 2), jobs.length), results = [], queue = [...jobs];
  let done = 0, finished = 0;
  return new Promise((resolve, reject) => {
    const pool = [];
    const next = w => {
      const job = queue.shift();
      if (!job) { w.terminate(); if (++finished === size) resolve(results); return; }
      w.postMessage(job);
    };
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL(import.meta.url), {resourceLimits: {maxOldGenerationSizeMb: 6144}});
      pool.push(w);
      w.on("message", m => {
        if (!m.ok) { pool.forEach(p => p.terminate()); reject(new Error(`job ${JSON.stringify(m.job)} crashed:\n${m.error}`)); return; }
        results.push(m.result); done++;
        console.log(`[${done}/${jobs.length}] ${m.result.job.seed} ${m.result.job.label}: ${m.result.found.length} findings, ${m.result.stats.columns} cells, ${(m.result.stats.ms / 1000).toFixed(1)} s`);
        next(w);
      });
      w.on("error", e => { pool.forEach(p => p.terminate()); reject(e); });
      next(w);
    }
  });
}

/** Command. Prints findings grouped by kind and generator (plan kind and style), with samples. */
function printReport(results) {
  const all = results.flatMap(r => r.found), byKind = new Map();
  for (const f of all) {
    const group = byKind.get(f.kind) ?? byKind.set(f.kind, new Map()).get(f.kind), gen = `${f.plan.split("@")[0]}  [${f.generator}]`;
    (group.get(gen) ?? group.set(gen, []).get(gen)).push(f);
  }
  console.log(`\n=== HOUSE HOLES: ${results.length} jobs, ${results.reduce((s, r) => s + r.stats.plans, 0)} plans, ${all.length} findings ===`);
  for (const [kind, group] of byKind) {
    console.log(`${kind}: ${[...group.values()].reduce((s, l) => s + l.length, 0)}`);
    for (const [gen, list] of [...group].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`  ${String(list.length).padStart(4)}  ${gen}`);
      for (const f of list.slice(0, SAMPLES_PER_GENERATOR)) console.log(`        ${f.seed} @ ${f.pos.join(",")} [${f.part}] ${f.note}`);
    }
  }
  if (!all.length) console.log("no findings");
  return all;
}

async function main(args) {
  const opts = Object.fromEntries(args.filter(a => a.startsWith("--")).map(a => { const [k, v] = a.slice(2).split("="); return [k, v ?? true]; }));
  selfTest();
  console.log("self test of the geometry rules: ok");
  const seeds = opts.seeds ? opts.seeds.split(",") : opts.quick ? QUICK_SEEDS : DEFAULT_SEEDS, per = opts.per ? +opts.per : opts.quick ? QUICK_PER_KIND : PER_KIND;
  const jobs = await jobsFor(seeds, per, opts.demos !== "0" && !opts.quick && !opts.kinds, opts.kinds?.split(",")), t0 = Date.now();
  console.log(`${jobs.length} jobs on up to ${MAX_WORKERS} threads`);
  const results = await runPool(jobs), all = printReport(results);
  const known = all.filter(f => KNOWN.some(k => k.kind === f.kind && k.generator.test(f.generator ?? "") && k.plan.test(f.plan))), failing = all.length - known.length;
  if (opts.json) fs.writeFileSync(opts.json, JSON.stringify(all));
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s: ${failing} failing findings, ${known.length} known (see KNOWN)`);
  if (failing) process.exit(1);
}
void bboxOf;

Error.stackTraceLimit = 60; // a part draws through a dozen helpers
if (!isMainThread) parentPort.on("message", async job => {
  try { parentPort.postMessage({ok: true, result: await runJob(job)}); } catch (e) { parentPort.postMessage({ok: false, job, error: e.stack}); }
});
else if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2)); // run by hand, not imported by a debug script
