// COHERENCE CHECKER (owner msg 261): does the generated world hang together? It generates many areas with the game's own generator and checks
//   rails (open ends, orphan segments, floating carts), structures (overlaps, cut-throughs, hanging, in water), doors and chests (reachable), block rules
//   (torches, ladders, doors with one half), spawns (not in solid), roads and bridges (connected), big sites (a ship on a village), coasters (pillars),
//   fishing piers (posts to the bed, head over water, head and keeper walkable).
// Run:  node tests/coherence.mjs [seed ...]            default seeds penguin (the universe seed, with its fixed sites), coh-a, coh-b; a few minutes
//       node tests/coherence.mjs --quick               one seed, three areas
//       node tests/coherence.mjs --at=SEED,X,Z[,HALF]  one area by hand, to reproduce a coordinate from a report (full list, no ranking cut)
//       node tests/coherence.mjs --json=PATH           also write the violations as JSON
//       node tests/coherence.mjs --update-baseline     rewrite tests/coherence_baseline.json from this run
// Exit code 1 when a violation kind has more cases than tests/coherence_baseline.json allows (the rule: do not increase counts), or a job crashes.
// Linked worlds (Ages, cube worlds: no structure plans) report under kinds prefixed "linked." so their counts stay apart from the surface world's.
// Code: tests/coherence/*.mjs (world, walk, blockchecks, plans, coaster, piers, run). More in agents/reports/coherence-261.md.
import {Worker, isMainThread, parentPort, workerData} from "node:worker_threads";
import fs from "node:fs";
import os from "node:os";
import {fileURLToPath} from "node:url";
import {runArea, anchorsOf, AREA_HALF, km2} from "./coherence/run.mjs";
import {columnsOfRect} from "./coherence/world.mjs";
import {CURRENT_ERA} from "../src/game/world/era.js";

const BASELINE = fileURLToPath(new URL("./coherence_baseline.json", import.meta.url));
/** Default seeds. The first is the universe seed: its world also holds the fixed sites (castle, theme park, arena...). */
const DEFAULT_SEEDS = ["penguin", "coh-a", "coh-b"];
/** Half width (blocks) of the area around a demo's start, and of a cube world's checked square. */
const DEMO_HALF = 128, CUBE_HALF = 128;
/** Samples shown per violation kind, and kinds shown in the ranking. */
const SAMPLES = 3, TOP_GROUPS = 6;
/** Threads at most (the machine is shared). */
const MAX_WORKERS = 8;

if (!isMainThread) {
  parentPort.on("message", async job => {
    try { parentPort.postMessage({ok: true, result: await runJob(job)}); } catch (e) { parentPort.postMessage({ok: false, job, error: e.stack}); }
  });
} else main(process.argv.slice(2));

/** Command. Runs one job in this thread: kinds "area" (a rectangle of a seed), "site" (a fixed site of the universe), "cube" (a cube world). */
async function runJob(job) {
  if (job.type === "area") return runArea(job);
  if (job.type === "site") {
    const {forcedPlan} = await import("../src/game/structures/kinds.js"), {CohWorld} = await import("./coherence/world.mjs");
    const plan = forcedPlan(new CohWorld(job.seed).terrain, job.req);
    if (!plan) throw new Error(`site ${JSON.stringify(job.req)} made no plan`);
    const r = plan.rect;
    return runArea({...job, label: `site:${job.req.kind}@${job.req.x},${job.req.z}${job.padsOnly ? "@era" + job.era : ""}`, rect: [r[0] - 32, r[1] - 32, r[2] + 32, r[3] + 32], budget: 1500});
  }
  if (job.type === "cube") {
    const rect = [-CUBE_HALF, -CUBE_HALF, CUBE_HALF - 1, CUBE_HALF - 1];
    return runArea({...job, rect, extras: [], noPlans: true, cols: columnsOfRect(rect)});
  }
  throw new Error(`unknown job type ${job.type}`);
}

/** Query. All the jobs of a run. */
async function jobsFor(seeds, quick) {
  const jobs = [];
  for (const seed of seeds) {
    const anchors = anchorsOf(seed).filter(a => !quick || ["settled", "country", "wild"].includes(a.label));
    for (const a of anchors) jobs.push({type: "area", seed, label: `${a.label}@${a.x},${a.z}`, rect: [a.x - AREA_HALF, a.z - AREA_HALF, a.x + AREA_HALF - 1, a.z + AREA_HALF - 1]});
  }
  if (quick) return jobs;
  const {FIXED_SITES, UNIVERSE_SEED, universeExtras} = await import("../src/game/universe/index.js"), {DEMOS} = await import("../src/game/demos.js"), {CUBE_WORLDS} = await import("../src/game/space/worlds.js");
  if (seeds.includes(UNIVERSE_SEED)) for (const req of FIXED_SITES) { jobs.push({type: "site", seed: UNIVERSE_SEED, req}); jobs.push({type: "site", seed: UNIVERSE_SEED, req, era: CURRENT_ERA, padsOnly: true}); } // the default world is era 1; a new world is the current era, so its pads are judged too (pads only: the other counts stay the era 1 counts)
  const seen = new Set();
  for (const d of DEMOS) {
    const p = d.spec.player, seed = d.spec.seed;
    if (!p || p.x === undefined || typeof seed !== "string" && typeof seed !== "number") continue;
    const k = `${seed}:${Math.round(p.x / DEMO_HALF)}:${Math.round(p.z / DEMO_HALF)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const rect = [Math.floor(p.x) - DEMO_HALF, Math.floor(p.z) - DEMO_HALF, Math.floor(p.x) + DEMO_HALF, Math.floor(p.z) + DEMO_HALF], linked = String(seed).startsWith("age:"); // a linked world (an Age) has its own generator: no structure plans, all its columns
    jobs.push({type: "area", seed: String(seed), label: `demo:${d.id}`, rect, extras: universeExtras(String(seed), d.spec.extras), budget: 500, ...(linked && {noPlans: true, cols: columnsOfRect(rect)})});
  }
  for (const w of CUBE_WORLDS) jobs.push({type: "cube", seed: `age:${w.id}:${UNIVERSE_SEED}`, label: `cube:${w.id}`});
  return jobs;
}

/** Command. Runs jobs on a pool of worker threads; resolves with the results, rejects (naming the job) when one crashes. */
function runPool(jobs) {
  const size = Math.min(MAX_WORKERS, Math.max(1, os.cpus().length - 2), jobs.length), results = [], queue = [...jobs];
  let done = 0;
  return new Promise((resolve, reject) => {
    const pool = [];
    const next = w => {
      const job = queue.shift();
      if (!job) { w.terminate(); if (++finished === size) resolve(results); return; }
      w.postMessage(job);
    };
    let finished = 0;
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL(import.meta.url), {workerData: null, resourceLimits: {maxOldGenerationSizeMb: 6144}});
      pool.push(w);
      w.on("message", m => {
        if (!m.ok) { pool.forEach(p => p.terminate()); reject(new Error(`job ${JSON.stringify({...m.job, req: m.job.req && m.job.req.kind})} crashed:\n${m.error}`)); return; }
        results.push(m.result); done++;
        const s = m.result.stats;
        console.log(`[${done}/${jobs.length}] ${m.result.job.seed} ${m.result.job.label}: ${m.result.violations.length} violations, ${s.columns} columns, ${s.plans} plans, ${(s.ms / 1000).toFixed(0)} s`);
        next(w);
      });
      w.on("error", e => { pool.forEach(p => p.terminate()); reject(e); });
      next(w);
    }
  });
}

/** Pure function. Aggregates results into per-kind rows: {kind, count, perKm2, samples, domain}. */
function summarise(results) {
  const rows = new Map();
  const planKm2 = results.reduce((s, r) => s + r.stats.km2Plans, 0), blockKm2 = results.reduce((s, r) => s + r.stats.km2Blocks, 0);
  for (const r of results) for (const v of r.violations) {
    if (!rows.has(v.kind)) rows.set(v.kind, {kind: v.kind, count: 0, samples: [], all: [], byPlan: {}, byHead: {}});
    const row = rows.get(v.kind);
    row.count++; row.all.push(v);
    const plan = v.plan.split("@")[0], head = v.note.split(" ")[0];
    row.byPlan[plan] = (row.byPlan[plan] ?? 0) + 1; row.byHead[head] = (row.byHead[head] ?? 0) + 1;
    if (row.samples.length < SAMPLES) row.samples.push(v);
  }
  const planLevel = k => /^(structures|roads|bridges)\./.test(k);
  for (const row of rows.values()) { row.domain = planLevel(row.kind) ? "plan" : "block"; row.perKm2 = row.count / (planLevel(row.kind) ? planKm2 : blockKm2); }
  return {rows: [...rows.values()].sort((a, b) => b.count - a.count), planKm2, blockKm2};
}

/** Command. Prints the ranked report. */
function printReport(sum, results, full) {
  const stat = k => results.reduce((s, r) => s + (r.stats[k] ?? 0), 0);
  console.log(`\n=== COHERENCE REPORT: ${results.length} areas, ${sum.planKm2.toFixed(1)} km2 of plans read, ${sum.blockKm2.toFixed(2)} km2 of blocks examined (${stat("columns")} columns), ${stat("plans")} plans, ${stat("rails")} rail cells, ${stat("doors")} door cells, ${stat("containers")} containers, ${stat("spawns")} spawns ===`);
  console.log("kind".padEnd(40), "count".padStart(6), "per km2".padStart(9), " examples (seed @ x,y,z [plan] note)");
  for (const row of sum.rows) {
    console.log(row.kind.padEnd(40), String(row.count).padStart(6), row.perKm2.toFixed(2).padStart(9), `(per km2 of ${row.domain === "plan" ? "plans" : "blocks"})`);
    const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, TOP_GROUPS).map(([k, n]) => `${k} ${n}`).join(", ");
    console.log(`    by structure: ${top(row.byPlan)}`);
    if (/^(blocks|spawn)\./.test(row.kind)) console.log(`    by first word of the note: ${top(row.byHead)}`);
    for (const v of full ? row.all : row.samples) console.log(`    ${v.seed} @ ${v.x},${v.y},${v.z} [${v.plan}] ${v.note}`);
  }
  if (!sum.rows.length) console.log("no violations");
}

/** Command. Writes the baseline file from a run. The `remainder` notes (why a count stays above zero: checker limit or real) of the file already there are kept. */
function writeBaseline(sum) {
  const remainder = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")).remainder : undefined;
  fs.writeFileSync(BASELINE, JSON.stringify({note: "violation counts of the default run (node tests/coherence.mjs); agents must not push them up", counts: Object.fromEntries(sum.rows.map(r => [r.kind, r.count])), remainder}, null, 1));
}

/** Command. Compares counts with the baseline file; returns the kinds that grew. */
function regressions(sum) {
  if (!fs.existsSync(BASELINE)) return [];
  const base = JSON.parse(fs.readFileSync(BASELINE, "utf8")).counts, grew = [];
  for (const row of sum.rows) if (row.count > (base[row.kind] ?? 0)) grew.push(`${row.kind}: ${base[row.kind] ?? 0} -> ${row.count}`);
  return grew;
}

async function main(args) {
  const opts = Object.fromEntries(args.filter(a => a.startsWith("--")).map(a => { const [k, v] = a.slice(2).split("="); return [k, v ?? true]; }));
  const seeds = args.filter(a => !a.startsWith("--"));
  const t0 = Date.now();
  let jobs, custom = false;
  if (opts.at) {
    const [seed, x, z, half = AREA_HALF] = opts.at.split(",");
    jobs = [{type: "area", seed, label: `at@${x},${z}`, rect: [+x - +half, +z - +half, +x + +half - 1, +z + +half - 1]}]; custom = true;
  } else {
    custom = seeds.length > 0 || !!opts.quick;
    jobs = await jobsFor(seeds.length ? seeds : opts.quick ? [DEFAULT_SEEDS[0]] : DEFAULT_SEEDS, !!opts.quick);
  }
  console.log(`${jobs.length} jobs on up to ${MAX_WORKERS} threads`);
  const results = await runPool(jobs), sum = summarise(results);
  printReport(sum, results, !!opts.at);
  if (opts.json) fs.writeFileSync(opts.json, JSON.stringify(results.flatMap(r => r.violations)));
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (opts["update-baseline"]) { writeBaseline(sum); console.log("baseline written"); return; }
  if (custom) return;
  const grew = regressions(sum);
  if (grew.length) { console.log(`REGRESSION against tests/coherence_baseline.json:\n  ${grew.join("\n  ")}`); process.exit(1); }
  console.log("no kind grew against the baseline");
}
void km2; void workerData;
