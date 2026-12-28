// Coasters and buildings (owner R233): a generated great coaster must not bore through a structure, and where a bore meets a building anyway the tunnel is lined.
// Part A: natural coasters of many seeds, their bores against the footprints of every standing structure (era 14).  Part B: a coaster forced through a city, built, then scanned for holes.
// Run: node tests/coaster_fit.mjs [seeds=6] [cells=1]     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {planAt, plansOverlapping, NATURAL} from "../src/game/structures.js";
import {rectsOverlap} from "../src/game/structures/kit.js";
import {trackOfCourse} from "./course_track.mjs";
import {CROSSABLE, collides} from "../src/game/coasters/fit.js";
import {ERA_COASTER_FIT, ERA_PADS} from "../src/game/world/era.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {CohWorld} from "./coherence/world.mjs";
import {boreReach} from "../src/game/coasters/fit.js";
import {boreRadius, roofOver, undersideOf} from "../src/game/coasters/tunnels.js";
import {blocks} from "../src/game/blocks.js";
import {isBuildingBlock, isOpen} from "../src/game/coasters/buildingblock.js";
/** Query. Whether a cell of a bore is filled: not open, and not one of the course's own posts (oak logs: a post under a falling stretch of track stands in the bore of the sample before it). */
const filled = id => !isOpen(id) && blocks[id].key !== "oak_log";

const SEEDS = Number(process.argv[2] ?? 6), CELLS = Number(process.argv[3] ?? 1), TILE = 16, SEED_STEP = 37, SEED_BASE = 1000;
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const KINDS = NATURAL.map(k => k.name).filter(name => !CROSSABLE.has(name));

/** Query. The part rectangles of every standing structure near the tile of (x, z), grown by `reach`. */
const partsFor = (gen, tiles, reach) => (x, z) => {
  const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), key = `${tx},${tz}`;
  if (!tiles.has(key)) {
    const rect = [tx * TILE - reach, tz * TILE - reach, tx * TILE + TILE + reach, tz * TILE + TILE + reach];
    tiles.set(key, KINDS.flatMap(kind => plansOverlapping(gen, kind, rect).map(plan => ({kind, plan}))).flatMap(({kind, plan}) => (plan.parts?.length ? plan.parts.map(p => p.rect) : [plan.rect]).filter(r => r && rectsOverlap(r, rect)).map(r => Object.assign([...r], {kind}))));
  }
  return tiles.get(key);
};

/* ---- A: natural coasters ---- */
for (const [label, era] of [["old world (era 10, no rule)", ERA_PADS], ["new world (era " + ERA_COASTER_FIT + ")", ERA_COASTER_FIT]]) {
  let plansSeen = 0, samples = 0, hits = 0, bad = 0;
  const byKind = {};
  for (let s = 0; s < SEEDS; s++) {
    const gen = createTerrain(SEED_BASE + s * SEED_STEP, era);
    for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
      const plan = planAt(gen, "greatcoaster", ix, iz);
      if (!plan) continue;
      plansSeen++;
      const track = trackOfCourse(plan.coaster.course), tiles = new Map(), hit = collides(track, partsFor(gen, tiles, 6));
      samples += Math.ceil(track.n / 8); hits += hit.length; if (hit.length) bad++;
      for (const i of hit) for (const r of partsFor(gen, tiles, 6)(track.P[i][0], track.P[i][2])) if (r.kind) byKind[r.kind] = (byKind[r.kind] ?? 0) + 1;
    }
  }
  console.log(`${label}: ${plansSeen} natural coasters, ${bad} touch a structure (${hits} samples) by kind ${JSON.stringify(byKind)}`);
  if (era === ERA_COASTER_FIT && SEEDS > 0) check(`${plansSeen} natural coasters over ${SEEDS} seeds: none touches a standing structure`, plansSeen > 0 && hits === 0, `${hits} touching samples`);
}
/* ---- B: a coaster forced through a city (a forced request keeps clear of nothing), built, and scanned for holes ---- */
/** The city stands at the origin; the coaster starts START_BACK blocks west of it and runs east: WAYS headings are tried until the bore meets a building. */
const START_BACK = 150, WAYS = (process.env.COASTER_FIT_WAYS ?? "0,0.1,-0.1,0.2,-0.2").split(",").map(Number), VILLAGE_SEED = 1234, SCAN_STEP = 0.5;
/** The test's Track is respaced from the packed course (course_track.mjs), a little off the segment Tracks the game draws: cells within this many blocks of the lining's outer rim, or of the bore's rim, are not judged. */
const RIM = 0.3;
/** Query. The cells of the ring round the bore (R to R + lining) and the floor under it, in columns that hold a building block at or over them (judged in `base`, the same world without the coaster): the holes the bore leaves in `world`. */
function holesOf(world, base, track, parts) {
  const R = boreRadius(track), R2 = boreReach(track) - RIM, Rcore = R - RIM, candidates = new Set(), bored = new Set(), inside = new Set();
  let closed = 0; // bore cells that are not open: a lining that fills the tunnel. bored: every cell of every pass of the bore (a cell that another pass of the track clears is open on purpose)
  const topBuilding = (x, z, from, to) => { for (let y = from; y >= to; y--) if (isBuildingBlock(base.getBlock(x, y, z))) return y; return -Infinity; }; // the world without the coaster: the coaster's own lining is not a building
  for (let i = 0; i < track.n; i++) { // every sample's bore, a little wide: the game draws its own Tracks, so a cell of a neighbouring pass may fall between this test's samples
    const p = track.P[i], y0 = Math.floor(undersideOf(track, i)), y1 = Math.floor(p[1] + roofOver(track));
    for (let z = Math.floor(p[2] - R - RIM); z <= Math.floor(p[2] + R + RIM); z++) for (let x = Math.floor(p[0] - R - RIM); x <= Math.floor(p[0] + R + RIM); x++) if ((x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2 <= (R + RIM) ** 2) for (let y = y0; y <= y1; y++) bored.add(`${x},${y},${z}`);
  }
  for (let i = 0; i < track.n; i += Math.max(1, Math.round(SCAN_STEP / track.h))) {
    const p = track.P[i], y0 = Math.floor(undersideOf(track, i)), y1 = Math.floor(p[1] + roofOver(track));
    for (let z = Math.floor(p[2] - R2); z <= Math.floor(p[2] + R2); z++) for (let x = Math.floor(p[0] - R2); x <= Math.floor(p[0] + R2); x++) {
      const d2 = (x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2;
      if (d2 > R2 * R2) continue;
      if (!parts.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3])) continue; // only the city's own footprint (the wild places and the like may be crossed)
      const top = topBuilding(x, z, y1 + 40, y0 - 1);
      if (top === -Infinity) continue;
      const bore = d2 <= Rcore * Rcore;
      if (!bore && d2 <= (R + RIM) ** 2) continue; // the rim between the bore and its lining is judged by neither
      for (let y = y0 - 1; y <= Math.min(y1 + 1, top + 1); y++) {
        if (bore && y >= y0 && y <= y1) { inside.add(`${x},${z}`); if (filled(world.getBlock(x, y, z))) { closed++; if (process.env.COASTER_FIT_DEBUG) console.log("filled bore cell", x, y, z, blocks[world.getBlock(x, y, z)]?.key, "base", blocks[base.getBlock(x, y, z)]?.key, "sample", i); } continue; } // the bore itself is open
        if (isOpen(world.getBlock(x, y, z))) candidates.add(`${x},${y},${z}`);
      }
    }
  }
  const holes = new Set([...candidates].filter(c => !bored.has(c)));
  if (process.env.COASTER_FIT_DEBUG) for (const h of [...holes].slice(0, 5)) { const [x, y, z] = h.split(",").map(Number); console.log("column", [-3, -2, -1, 0, 1, 2, 3].map(dz => [...Array(8)].map((_, k) => blocks[world.getBlock(x, y - 5 + k, z + dz)]?.key?.slice(0, 5) ?? "?").join(",")).join(" | ")); console.log("hole", h, "top", topBuilding(x, z, 300, 1), blocks[world.getBlock(x, topBuilding(x, z, 300, 1), z)]?.key, blocks[world.getBlock(x, y - 1, z)]?.key, "around", [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => blocks[world.getBlock(x + dx, y, z + dz)]?.key).join(" ")); }
  return {holes: holes.size, boreColumns: inside.size, closed};
}
for (const era of (process.env.COASTER_FIT_ERAS ?? `${ERA_PADS},${ERA_COASTER_FIT}`).split(",").filter(Boolean).map(Number)) {
  let best = null;
  const base = new CohWorld(VILLAGE_SEED, [{kind: "city", x: 0, z: 0}], era);
  for (const heading of WAYS) {
    const extras = [{kind: "city", x: 0, z: 0}], terrain = new CohWorld(VILLAGE_SEED, extras, era).terrain;
    const req = {kind: "greatcoaster", x: -START_BACK, z: 0, heading, style: "ridge", steps: 24}, plan = forcedPlan(terrain, req);
    if (!plan) continue;
    const world = new CohWorld(VILLAGE_SEED, [...extras, req], era), village = forcedPlan(terrain, extras[0]), r = holesOf(world, base, trackOfCourse(plan.coaster.course), village.parts.map(p => p.rect).filter(Boolean));
    console.log(`  heading ${heading}: ${r.boreColumns} bore columns in the city, ${r.holes} open ring cells`);
    if (!best || r.boreColumns > best.boreColumns) best = {...r, heading};
  }
  console.log(`B era ${era}: best heading ${best?.heading}: ${best?.boreColumns} bore columns inside buildings, ${best?.holes} open cells in the ring round the bore`);
  if (era === ERA_PADS) check("B (old world): the scan finds the bore inside buildings (the test is meaningful)", best?.boreColumns > 0, `${best?.boreColumns} columns`);
  else check("B (new world): the bore inside buildings is lined (no open cell round it) and open (no lining in the bore)", best?.boreColumns > 0 && best.holes === 0 && best.closed === 0, `${best?.holes} holes and ${best?.closed} filled bore cells in ${best?.boreColumns} columns`);
}
/* ---- C: a coaster through a city's corridor (owner R234): built, then every building block of the city must be as it was ---- */
/** How many blocks over the district's level the rails are in the street at the least (plan.js CITY_CLEAR), and the share of samples in the street the test asks for. */
const CITY_CLEAR_MIN = 9;
{
  const city = {kind: "city", x: 0, z: 0}, base = new CohWorld(VILLAGE_SEED, [city], ERA_COASTER_FIT), terrain = base.terrain;
  /* the course is a pure function of the request: ask east and west with a few walk lengths until one fits (the ground at the start and a loop in the street can refuse one) */
  const asks = [1, -1].flatMap(dir => Array.from({length: 12}, (_, t) => ({kind: "greatcoaster", city: [0, 0], dir, u: 0.1 + 0.07 * t, try: t})));
  const req = asks.find(ask => forcedPlan(terrain, ask)), plan = req && forcedPlan(terrain, req), cityPlan = forcedPlan(terrain, city), corridor = cityPlan.corridor;
  check("C: a city course is planned through the corridor", !!plan && !!corridor, plan ? `${plan.coaster.length} blocks` : "no plan");
  if (plan) {
    const track = trackOfCourse(plan.coaster.course), world = new CohWorld(VILLAGE_SEED, [city, req], ERA_COASTER_FIT), R2 = boreReach(track) - RIM;
    const inStreet = [];
    for (let i = 0; i < track.n; i++) if (track.P[i][0] >= corridor.x0 && track.P[i][0] <= corridor.x1) inStreet.push(i);
    check("C: the course runs the length of the street", inStreet.length * track.h > (corridor.x1 - corridor.x0) * 0.9, `${(inStreet.length * track.h).toFixed(0)} blocks of ${corridor.x1 - corridor.x0}`);
    check("C: in the street the rails stay on the centre line", inStreet.every(i => Math.abs(track.P[i][2] - corridor.z) <= corridor.half), `max offset ${Math.max(...inStreet.map(i => Math.abs(track.P[i][2] - corridor.z))).toFixed(2)}`);
    const L = cityPlan.level;
    check("C: in the street the rails are over the cleared air of the road", inStreet.every(i => track.P[i][1] >= L + CITY_CLEAR_MIN - 1), `lowest ${(Math.min(...inStreet.map(i => track.P[i][1])) - L).toFixed(1)} over L`);
    let broken = 0, looked = 0, filledCells = 0;
    for (let i = 0; i < track.n; i += Math.max(1, Math.round(SCAN_STEP / track.h))) {
      const p = track.P[i], y0 = Math.floor(undersideOf(track, i)), y1 = Math.floor(p[1] + roofOver(track));
      if (p[0] < corridor.exempt[0] || p[0] > corridor.exempt[2]) continue;
      for (let z = Math.floor(p[2] - R2); z <= Math.floor(p[2] + R2); z++) for (let x = Math.floor(p[0] - R2); x <= Math.floor(p[0] + R2); x++) {
        if ((x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2 > R2 * R2) continue;
        if ((x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2 <= (boreRadius(track) - RIM) ** 2) for (let y = y0; y <= y1; y++) if (filled(world.getBlock(x, y, z))) { filledCells++; if (process.env.COASTER_FIT_DEBUG) console.log("C filled", x, y, z, blocks[world.getBlock(x, y, z)]?.key, "base", blocks[base.getBlock(x, y, z)]?.key, "sample", i, "d", Math.sqrt((x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2).toFixed(2)); }
        for (let y = y0 - 1; y <= y1 + 1; y++) { const was = base.getBlock(x, y, z); if (isBuildingBlock(was)) { looked++; if (world.getBlock(x, y, z) !== was) broken++; } }
      }
    }
    check("C: the bore itself is open (nothing fills the tunnel)", filledCells === 0, `${filledCells} filled bore cells`);
    check("C: no building block of the city is changed by the bore or its lining", broken === 0, `${broken} of ${looked} building blocks in reach changed`);
  }
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
