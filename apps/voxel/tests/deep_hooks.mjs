// Checks of the engine hooks that the underground biomes use (src/game/deep/), with fake biomes put into the registry in place of real ones:
//  - underworld numbers per column (underworld.js, column.js): dunes, ridges, roof gap, drips, falls and curtains, needles, rib ranges, sea level, water sea;
//  - the same numbers through the whole generator: a dry sea leaves no lava, a water sea leaves no lava, no biome leaves today's blocks (see also
//    agents/.scratchpad/underground/slab_hash.mjs, which proves that on fixed columns).
// Run: node tests/deep_hooks.mjs     Exit code 1 when a check fails.
import {CS, MIN_Y} from "../src/game/constants.js";
import {ID} from "../src/game/blocks.js";
import {makeNoise, lerp} from "../src/game/noise.js";
import {createDeep} from "../src/game/deep/index.js";
import {UW_PROBE} from "../src/game/deep/column.js";
import {underworldColumn, seaLevel, SEA_Y, lavaFallAt, ribGallery, spireOfCell, SPIRES, NEEDLES, RIB_MAX, dripAt} from "../src/game/deep/underworld.js";
import {installBiomes, deepInside as insideAt} from "./fixtures/deep_fake.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const SEED = 12345, TOP = -864, SIDE = 160, STEP = 4;
const N = Object.fromEntries(["uw_roof", "uw_drip", "uw_isl", "uw_bed", "uw_hole"].map(k => [k, makeNoise(SEED, `deep_${k}`)]));
const column = (x, z, u) => underworldColumn(SEED, N, x, z, TOP, {land: 0.16, ...u}, false);
/** Pure function of the noise. Every column of a SIDE x SIDE square (every STEP blocks) with the numbers u. */
const square = u => { const out = []; for (let x = 0; x < SIDE; x += STEP) for (let z = 0; z < SIDE; z += STEP) out.push(column(x, z, u)); return out; };
const share = (cols, f) => cols.filter(f).length / cols.length;
const base = square({});

/* ---------- underworld numbers (pure) ---------- */
check("numbers: no keys is today's column", JSON.stringify(square({})) === JSON.stringify(square({land: 0.16})));
check("numbers: land -9 covers everything, 9 nothing", share(square({land: -9}), c => c.land > -Infinity) === 1 && share(square({land: 9}), c => c.land > -Infinity) === 0);
check("numbers: gap lifts the roof", square({gap: 18}).every((c, i) => c.roof >= base[i].roof && c.roof - base[i].roof <= 18) && square({gap: 18}).some((c, i) => c.roof - base[i].roof === 18));
check("numbers: scale 46 makes more, smaller islands", (() => { const edges = cols => cols.reduce((n, c, i) => n + ((c.land > -Infinity) !== (cols[i + 1]?.land > -Infinity) ? 1 : 0), 0); return edges(square({scale: 46})) > 1.5 * edges(base); })());
check("numbers: terrace 0 gives smooth slopes", (() => { const heights = new Set(square({land: -9, terrace: 0}).map(c => c.land)), steps = new Set(square({land: -9, terrace: 4}).map(c => c.land)); return heights.size > steps.size; })());
check("numbers: dune ripples add up to the dune height", (() => { const flat = square({land: -9, terrace: 0}), dunes = square({land: -9, terrace: 0, dune: 6}); return dunes.every((c, i) => c.land - flat[i].land >= 0 && c.land - flat[i].land <= 6) && dunes.some((c, i) => c.land - flat[i].land >= 5) && dunes.some((c, i) => c.land === flat[i].land); })());
check("numbers: ridge 1 makes channels (less land at the same threshold)", share(square({ridge: 1, land: 0.16}), c => c.land > -Infinity) !== share(base, c => c.land > -Infinity));
check("numbers: peak sets the island height", Math.max(...square({land: -9, peak: [3, 9], terrace: 0}).map(c => c.land)) <= SEA_Y + 2 + 9 + 1);
check("numbers: drip chance 0 hangs no drips", dripAt(SEED, 5, 5, 1, 0) === 0 && dripAt(SEED, 7, 9, 1, 1, 2) >= dripAt(SEED, 7, 9, 1, 1, 1));
check("numbers: fall chance 0 has no falls, 1 has some", (() => { let none = 0, some = 0; for (let x = 0; x < 200; x += 2) for (let z = 0; z < 200; z += 2) { if (lavaFallAt(SEED, x, z, 0)) none++; if (lavaFallAt(SEED, x, z, 1)) some++; } return none === 0 && some > 0; })());
check("numbers: curtains are 12 wide", (() => { let widest = 0; for (let z = 0; z < 44; z++) { let run = 0; for (let x = 0; x < 44; x++) { run = lavaFallAt(SEED, x, z, 1, 1) ? run + 1 : 0; widest = Math.max(widest, run); } } return widest === 12; })());
check("numbers: needles stand on their own finer grid", (() => { const n = spireOfCell(SEED, 3, 4, () => 1, NEEDLES), s = spireOfCell(SEED, 3, 4, () => 1, SPIRES); return n.r <= NEEDLES.radius[1] && n.r >= NEEDLES.radius[0] && s.r >= SPIRES.radius[0] && n.waist === 0.4 && spireOfCell(SEED, 3, 4, () => 0, NEEDLES) === null; })());
check("numbers: rib ranges and the reach they need", (() => { const g = ribGallery(SEED, 1, 1, () => ({arches: 1, ribs: [12, 12], ribSpacing: [12, 12], ribSpan: [44, 44], ribThick: [5.2, 5.2]})); return g.ribs.length === 12 && g.span === 44 && ((g.ribs.length - 1) / 2) * 12 + g.span + g.thick * 2 <= ((RIB_MAX.ribs - 1) / 2) * RIB_MAX.spacing + RIB_MAX.span + RIB_MAX.thick * 2; })());
check("numbers: sea level", seaLevel({}) === SEA_Y && seaLevel({sea: -40}) === MIN_Y && seaLevel({sea: 3.4}) === SEA_Y + 3);

/* ---------- the numbers through the generator ---------- */
const UW_GROUP = {id: "t_uw", cell: 240, none: 0.0001};
const fakeUnderworld = (id, uw) => ({id, name: id, layer: "underworld", place: {group: "t_uw", weight: 1, radius: [240, 240], half: [200, 200], y: [UW_PROBE, UW_PROBE], clip: [-864, -1024]}, uw});

/** Query. A column deep inside the one fake biome at height y (fixtures/deep_fake.mjs). */
const deepInside = (rim, y = UW_PROBE, skip = 0) => insideAt(SEED, rim, y, skip);
/** Query. Counts of lava, water and air cells of the underworld part of a column (from MIN_Y up to SEA_Y + 64), from the generator. */
function counts(cx, cz) {
  const deep = createDeep(SEED, {}), n = {lava: 0, water: 0, air: 0, solid: 0};
  for (let y0 = MIN_Y; y0 < SEA_Y + 64; y0 += 64) { // only slabs wholly in the underworld: the Basalt Deep above has its own lava
    const out = new Uint16Array(CS * CS * 64);
    deep.generate(cx, cz, y0, y0 + 64, out);
    for (const id of out) { if (id === ID.lava_8) n.lava++; else if (id === ID.water_8) n.water++; else if (id === 0) n.air++; else n.solid++; }
  }
  return n;
}

for (const [name, numbers, want] of [
  ["a dry sea leaves no lava and no water", {land: 9, fall: 0, sea: -40}, n => n.lava === 0 && n.water === 0 && n.air > 0],
  ["a water sea leaves no lava", {land: 9, fall: 0, water: 1}, n => n.lava === 0 && n.water > 0],
  ["the plain sea is lava", {land: 9, fall: 0}, n => n.lava > 0 && n.water === 0],
]) {
  installBiomes([UW_GROUP], [fakeUnderworld(name, (u, w) => ({...u, ...Object.fromEntries(Object.entries(numbers).map(([k, v]) => [k, typeof v === "number" && k === "sea" ? lerp(0, v, w) : v]))}))]);
  const [cx, cz] = deepInside(60), n = counts(cx, cz);
  check(`generator: ${name}`, want(n), JSON.stringify(n));
}
installBiomes([], []);

/* ---------- shaper plans, dry, water block, pool level (the Flooded Deep) ---------- */
const FL_GROUP = {id: "t_fl", cell: 400, none: 0.0001}, FL_Y = -80, SPAN = [-120, -40], INSIDE_RIM = 150;
const fakeFlooded = (id, hooks) => ({id, name: id, layer: "flooded", place: {group: "t_fl", weight: 1, radius: [400, 400], half: [70, 70], y: [FL_Y, FL_Y], clip: [-1, -155]}, keepLayer: true, ...hooks}); // keepLayer: without it the layer's own decorations (seaweed, kelp) do not grow in the biome
/** Query. The blocks of y -192 to -1 of the column (cx, cz) from a fresh generator, index ((y + 192) * CS + z) * CS + x. */
function flooded(cx, cz) {
  const deep = createDeep(SEED, {}), out = new Uint16Array(CS * CS * 192);
  deep.generate(cx, cz, -192, 0, out);
  return out;
}
/** Pure function. The rows y0 .. y1 - 1 of flooded()'s blocks. */
const rows = (blocks, y0, y1) => blocks.subarray((y0 + 192) * CS * CS, (y1 + 192) * CS * CS);
const tally = (blocks, id, [y0, y1] = SPAN) => { let n = 0; for (const b of rows(blocks, y0, y1)) if (b === id) n++; return n; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

installBiomes([], []);
/** The first columns inside the fake Flooded biome that hold standing water without it (a column with water is needed to see a dry biome). */
installBiomes([FL_GROUP], [fakeFlooded("t_probe", {})]);
const spots = [0, 1, 2, 3, 4, 5].map(k => deepInside(INSIDE_RIM, FL_Y, 4 * k));
installBiomes([], []);
const plain = spots.map(([cx, cz]) => flooded(cx, cz)), wet = plain.findIndex(b => tally(b, ID.water_8) > 200);
check("hooks: a column with standing water was found", wet >= 0, spots.map((s, i) => `${s} water ${tally(plain[i], ID.water_8)}`).join("; "));
if (wet >= 0) {
  const [cx, cz] = spots[wet], base = plain[wet], waterBase = tally(base, ID.water_8), airBase = tally(base, 0);
  const run = hooks => { installBiomes([FL_GROUP], [fakeFlooded("t_hook", hooks)]); const b = flooded(cx, cz); installBiomes([], []); return b; };
  check("hooks: a biome with no hooks changes nothing", same(run({}), base));
  const dry = run({dry: true});
  check("hooks: dry drops the layer's water, which becomes air", tally(dry, ID.water_8) === 0 && tally(dry, 0) >= airBase + 0.95 * waterBase, `(plants that grew in the water are the rest) water ${waterBase} -> ${tally(dry, ID.water_8)}, air ${airBase} -> ${tally(dry, 0)}`);
  const HALF_SPAN = [-150, -40], half = run({dry: 0.5});
  check("hooks: dry 0.5 lowers the table, not to nothing", tally(half, ID.water_8, HALF_SPAN) < tally(base, ID.water_8, HALF_SPAN) && tally(half, ID.water_8, HALF_SPAN) > 0, `water ${tally(base, ID.water_8, HALF_SPAN)} -> ${tally(half, ID.water_8, HALF_SPAN)}`);
  const clay = run({waterBlock: "clay"});
  check("hooks: waterBlock paints the biome's water as another block", tally(clay, ID.water_8) === 0 && tally(clay, ID.clay) === tally(base, ID.clay) + waterBase, `water ${waterBase} -> ${tally(clay, ID.water_8)}`);
  let threw = "";
  try { run({waterBlock: "no_such_block"}); } catch (e) { threw = e.message; }
  installBiomes([], []);
  check("hooks: an unknown water block throws", /unknown block no_such_block/.test(threw), threw);
  // plans: called once per column and biome, handed to shaper and to pool.top with the cell's index; the output equals the same numbers given plainly
  let planCalls = 0, shaperPlans = new Set(), badIndex = 0;
  const planned = run({
    plan: (ctx, D, code) => { planCalls++; return {code, up: new Int16Array(ctx.bio.start.length - 1).fill(-3)}; },
    shaper: (v, x, y, z, w, col, i, D, plan, k) => { shaperPlans.add(plan); if (!(k >= 0 && k < plan.up.length)) badIndex++; return v; },
    pool: {liquid: "water", top: (plan, k) => plan.up[k]},
  });
  const plainPool = run({pool: {liquid: "water", top: -3}});
  check("hooks: a plan is built once per column and reaches every cell's shaper", planCalls === 1 && shaperPlans.size === 1 && badIndex === 0, `${planCalls} plan calls, ${shaperPlans.size} plan objects, ${badIndex} bad indexes`);
  check("hooks: pool.top as a function of the plan equals the same number", same(planned, plainPool) && tally(plainPool, ID.water_8) >= waterBase);
}

console.log(failed ? `${failed} checks FAILED` : "all deep hook checks passed");
process.exit(failed ? 1 : 0);
