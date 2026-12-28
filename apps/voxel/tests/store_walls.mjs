// The grown Nookery's outer shell has no hole: after generating the real columns, every shell wall cell outside the declared openings (entrance, exit, roof ramp mouth) is a block.
// Cause of the old defect (owner R247, "some of the walls on this IKEA are missing"): the fixed store site of the universe world (universe/home.js, the Superstore demo) said its plan
// reaches 70 blocks, the grown store reaches 96, so columns past 70 never drew the store and the outer walls there stayed air. World era 19 (ERA_STORE_REACH) fixes it; older worlds keep their store.
// Run: node tests/store_walls.mjs     Exit code 1 on failure. Lists every missing cell (grouped per wall, with the first few cells).
import {createTerrain} from "../src/game/terrain.js";
import {CS, colIndex, SEA} from "../src/game/constants.js";
import {forcedStoreSpec, storeFrameOf, planStore, GRAND_REACH} from "../src/game/superstore/index.js";
import {forcedReach} from "../src/game/structures/kinds.js";
import {universeExtras, UNIVERSE_SEED} from "../src/game/universe/index.js";
import {ERA_STORE, ERA_STORE_REACH, CURRENT_ERA} from "../src/game/world/era.js";
import {HALF, DEPTH, PL, RF, RAIL_TOP, ENTRANCE, EXIT, ROOF_RAMP, PARK} from "../src/game/superstore/grand/layout.js";

let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };

/** Rows (y over the ground level L) of the front wall that are open at the entrance and the exit: the glass rows reach y 5 (shell.js GLASS_ROWS). */
const DOOR_TOP = 5;
/** First block of the deck rail row above the ramp mouth (the mouth is cut from RF + 1 up to RAIL_TOP). */
const MOUTH_FROM = RF + 1;

/**
 * Pure function. The shell wall cells [u, v, y, wall] the plan draws, minus the declared openings: the four outer walls from y 1 to the trim row RAIL_TOP.
 *
 * @example shellWallCells().length > 10000 // true
 * @example shellWallCells().some(([u, v, y]) => u === ENTRANCE.u0 && v === 0 && y === 1) // false (the entrance is open)
 */
export function shellWallCells() {
  const cells = [], open = (u, y) => (u >= ENTRANCE.u0 && u <= ENTRANCE.u1 || u >= EXIT.u0 && u <= EXIT.u1) && y <= DOOR_TOP || u >= ROOF_RAMP.u0 && u <= ROOF_RAMP.u1 && y >= MOUTH_FROM;
  for (let y = 1; y <= RAIL_TOP; y++) {
    for (let u = -HALF; u <= HALF; u++) { if (!open(u, y)) cells.push([u, 0, y, "front"]); cells.push([u, DEPTH, y, "back"]); }
    for (let v = 1; v < DEPTH; v++) { cells.push([-HALF, v, y, "west"]); cells.push([HALF, v, y, "east"]); }
  }
  return cells;
}

/**
 * Query. Generates the real columns over a store and lists the wall cells that are air. rot 3 (side 1) maps store-local (u, v) to world (ox + v, oz - u), rot 1 (side -1) to (ox - v, oz + u).
 *
 * @param {object} terrain - generator @param {object[]} extras - forced requests of the world @param {{x: number, z: number, side: number}} site - middle of the front wall, side
 * @returns {{L: number, missing: Array<number[]>}} missing cells [u, v, y, wall]
 */
function missingWalls(terrain, extras, {x, z, side}) {
  const spec = forcedStoreSpec({x, z, side}), {ox, oz, rot} = storeFrameOf(spec.cx, spec.cz, side), L = Math.max(SEA + 1, terrain.surfaceY(x, z));
  const plan = planStore(terrain, {...spec, L}), cols = new Map(), [r0, s0, r1, s1] = plan.rect;
  for (let cz = Math.floor(s0 / CS); cz <= Math.floor(s1 / CS); cz++) for (let cx = Math.floor(r0 / CS); cx <= Math.floor(r1 / CS); cx++) cols.set(`${cx},${cz}`, terrain.generateColumn(cx, cz, extras).blocks);
  const world = (u, v) => rot === 3 ? [ox + v, oz - u] : [ox - v, oz + u];
  const at = (u, y, v) => { const [wx, wz] = world(u, v), c = cols.get(`${Math.floor(wx / CS)},${Math.floor(wz / CS)}`); return c ? c[colIndex(wx & 15, L + y, wz & 15)] : undefined; };
  const missing = [];
  for (const [u, v, y, wall] of shellWallCells()) { const id = at(u, y, v); if (id === undefined) throw new Error(`column of the store wall cell ${u},${v},${y} was not generated`); if (id === 0) missing.push([u, v, y, wall]); }
  return {L, missing};
}

/** Command. Prints the missing cells grouped per wall (u, v and y ranges, first cells). */
function report(label, missing) {
  const by = {};
  for (const c of missing) (by[c[3]] ||= []).push(c);
  for (const [wall, list] of Object.entries(by)) {
    const range = i => `${Math.min(...list.map(c => c[i]))}..${Math.max(...list.map(c => c[i]))}`;
    console.log(`     ${label}: ${wall} wall, ${list.length} air cells, u ${range(0)} v ${range(1)} y ${range(2)}, first ${JSON.stringify(list.slice(0, 5).map(c => c.slice(0, 3)))}`);
  }
}

// the reach rule: the era 19 reach holds the whole grown plan, older worlds keep the hint of 70
check(forcedReach({era: ERA_STORE_REACH}, {kind: "superstore", reach: 70}) === GRAND_REACH, `era ${ERA_STORE_REACH}: the store's reach is GRAND_REACH (${GRAND_REACH})`);
check(forcedReach({era: ERA_STORE_REACH - 1}, {kind: "superstore", reach: 70}) === 70, `era ${ERA_STORE_REACH - 1}: the store keeps its old reach of 70`);
check(forcedReach({era: ERA_STORE_REACH}, {kind: "castle", reach: 45}) === 45, "other sites keep their reach");
check(GRAND_REACH >= Math.max(HALF, DEPTH, PARK) + 12, "GRAND_REACH holds the half width, the depth and the car park, with the terrain blend");

// the plan really stays inside its reach (the old test, tests/universe.mjs, only looked at the old store)
const universe = createTerrain(UNIVERSE_SEED, CURRENT_ERA), fixed = universeExtras(UNIVERSE_SEED, []).find(r => r.kind === "superstore");
{
  const plan = planStore(universe, {...forcedStoreSpec(fixed), L: Math.max(SEA + 1, universe.surfaceY(fixed.x, fixed.z))}), [x0, z0, x1, z1] = plan.rect;
  const far = Math.max(fixed.x - x0, x1 - fixed.x, fixed.z - z0, z1 - fixed.z);
  check(far <= GRAND_REACH, `the grown plan reaches ${far} blocks from the site, within GRAND_REACH ${GRAND_REACH}`);
}

// the fixed site of the universe world (the Superstore demo): a world of era 19 draws every wall
const fixedSite = {x: fixed.x, z: fixed.z, side: 1};
const now = missingWalls(universe, universeExtras(UNIVERSE_SEED, []), fixedSite);
check(now.missing.length === 0, `universe store, era ${CURRENT_ERA}: no shell wall cell is air (${now.missing.length} missing)`);
report(`universe era ${CURRENT_ERA}`, now.missing);

// an older world keeps its store walls exactly: the pinned hash of the blocks over the store area was taken from the code before agents/reports/nookerywalls295.md; re-recorded by names295 (owner R301: saves are disposable) because the facade sign now spells IKEA, not NOOKERY, in every world
const OLD_ERA = ERA_STORE_REACH - 1, OLD_HASH = 2470131300;
{
  const old = createTerrain(UNIVERSE_SEED, OLD_ERA), extras = universeExtras(UNIVERSE_SEED, []);
  const oldWalls = missingWalls(old, extras, fixedSite);
  console.log(`     (era ${OLD_ERA} keeps its store: ${oldWalls.missing.length} wall cells still air there, as before)`);
  report(`universe era ${OLD_ERA} (old world, kept)`, oldWalls.missing);
  let h = 2166136261;
  for (let cz = Math.floor((-480 - 110) / CS); cz <= Math.floor((-480 + 110) / CS); cz++) for (let cx = Math.floor((1160 - 60) / CS); cx <= Math.floor((1160 + 110) / CS); cx++) {
    const col = old.generateColumn(cx, cz, extras).blocks;
    for (let i = 0; i < col.length; i++) h = Math.imul(h ^ col[i], 16777619) >>> 0;
  }
  check(h === OLD_HASH, `era ${OLD_ERA} blocks over the universe store area are unchanged (hash ${h}, pinned ${OLD_HASH})`);
}

// a store with no reach hint (a forced request) draws everywhere: both sides (rotations 3 and 1), several seeds, the grown store's first era and the current one
const SITES = [["wall-a", 300, 700], ["wall-b", -2500, 1300], ["wall-c", 3100, -2200], ["wall-d", 700, 4400]];
for (const [seed, x, z] of SITES) for (const side of [1, -1]) for (const era of [ERA_STORE, CURRENT_ERA]) {
  const terrain = createTerrain(seed, era), got = missingWalls(terrain, [{kind: "superstore", x, z, side}], {x, z, side});
  check(got.missing.length === 0, `seed ${seed} at ${x},${z} side ${side} era ${era}: no shell wall cell is air (${got.missing.length} missing)`);
  report(`${seed} side ${side} era ${era}`, got.missing);
}
process.exit(failed ? 1 : 0);
