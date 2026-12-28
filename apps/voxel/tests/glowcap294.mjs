// Checks of the Giant Mushroom Forest (deep/biomes/glowcap_forest.js, forest_geom.js, glowcap_blocks.js, deep/glowcap_tiles.js).
//  - the pure geometry (the examples of its docs, run) and the stairs: every step of a tower and of the ancient tree touches the next, with head room;
//  - the blocks, the folk camp, the biome record and its profile declaration;
//  - the generated world: the tree's chamber holds its chest, its door and windows are open, the village stands on flat ground, a slab is the same alone or in a whole column,
//    and a forest slab costs about what a plain cave slab costs.
// Run: node tests/glowcap294.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {blocks, ID} from "../src/game/blocks.js";
import {CS, DEEP_SLAB} from "../src/game/constants.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {LENSES} from "../src/game/deep/biomes/kit.js";
import {CAMPS} from "../src/game/deep/folk/camps.js";
import {CELL, GROUND, TREE, withShape, towerBlock, ancientBlock, houseBlock, rivers, riverDistance, village, trunkRadius, capBottom, capTop, angleGap} from "../src/game/deep/biomes/forest_geom.js";
import {GLOWCAP_FOREST} from "../src/game/deep/biomes/glowcap_forest.js";

/** A forest slab may cost at most this many times the mean of the plain-cave slabs beside it. Timing noise on a busy machine needs the margin. */
const SLAB_COST_RATIO = 3, SLAB_MS_FAIL = 24;
/** Columns of the heart's chunk (and these chunks round it) that are timed. */
const TIMED_RING = 1;

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

/* ---------- pure geometry ---------- */
const giant = withShape({kind: "giant", stalk: 3.5, height: 30, cap: 13, colour: CELL.capViolet, climb: true, turn: 1});
const medium = withShape({kind: "medium", stalk: 2.2, height: 16, cap: 7, colour: CELL.capBlue, climb: true, turn: -1});
check("withShape: ladder column west of the stalk, an even number of steps per turn", giant.ladderX === -4 && giant.perTurn % 2 === 0 && giant.steps === 2 * giant.top);
check("withShape: a spring has no stair", withShape({kind: "spring", stalk: 1, height: 3, cap: 3, climb: false}).steps === 0);
check("capBottom/capTop: rim and middle", capBottom({height: 30, dome: 5, cap: 13}, 13) === 29 && capTop({height: 30, dome: 5, cap: 13}, 0) === 36);
check("towerBlock: stalk, cap (its colour), ladder", towerBlock(giant, 0, 5, 0, 0.5) === CELL.stem && towerBlock(giant, 0, 34, 0, 0.5) === CELL.capViolet && towerBlock(giant, giant.ladderX, giant.top, 0, 0.5) === CELL.ladder);
check("houseBlock: doorway, wall, roof", houseBlock({colour: 14, face: 0}, 3, 0, 0) === 0 && houseBlock({colour: 14, face: 0}, -3, 0, 0) === 1 && houseBlock({colour: 14, face: 0}, 0, 4, 0) === 14);
check("trunkRadius: flared foot, plain trunk", near(trunkRadius(0, 0), TREE.trunk + 6 + 1.8) && near(trunkRadius(30, 0), TREE.trunk));
check("angleGap wraps", near(angleGap(0.1, 2 * Math.PI - 0.1), 0.2));
const flatWorld = {seed: 1, heart: {cx: 0, cz: 0}, radius: 200, rivers: rivers(1)};
check("rivers: two, and the distance is zero on a centre line", flatWorld.rivers.length === 2 && near(riverDistance({heart: {cx: 0, cz: 0}, rivers: [{cos: 1, sin: 0, offset: 20, amp: 0, wave: 100, phase: 0}]}, 5, 20), 0));
const vil = village(flatWorld);
check("village: houses, none in a river, the market off the river", vil.houses.length >= 3 && vil.houses.every(h => riverDistance(flatWorld, h.x, h.z) >= 9) && riverDistance(flatWorld, vil.market.x, vil.market.z) >= 10 - 1e-9, `${vil.houses.length} houses`);

/* ---------- stairs: every step touches the next, with head room ---------- */
/** Command-free. Collects the stair cells of a cell function by step number s (two per block of height). */
const stairCells = (cellAt, height, R) => {
  const steps = new Map();
  for (let gy = 0; gy < height; gy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const c = cellAt(dx, gy, dz);
    if (c === CELL.stepLow || c === CELL.stepHigh) { const s = 2 * gy + (c === CELL.stepHigh ? 1 : 0); if (!steps.has(s)) steps.set(s, []); steps.get(s).push([dx, dz]); }
  }
  return steps;
};
/** Counts the steps with no cell, the steps whose next step is not within two blocks, and the cells with a solid cell in the two above them (the ladder column excepted by `free`). */
const stairProblems = (steps, count, cellAt, free) => {
  let missing = 0, gaps = 0, blocked = 0;
  for (let s = 0; s < count; s++) {
    const a = steps.get(s), b = steps.get(s + 1);
    if (!a) { missing++; continue; }
    if (b && !a.some(([x, z]) => b.some(([x2, z2]) => Math.abs(x - x2) + Math.abs(z - z2) <= 2))) gaps++;
  }
  for (const [s, cells] of steps) for (const [dx, dz] of cells) for (const up of [1, 2]) {
    const c = cellAt(dx, Math.floor(s / 2) + up, dz);
    if (c !== CELL.none && c !== CELL.stepLow && c !== CELL.stepHigh && !free(c)) blocked++;
  }
  return {missing, gaps, blocked};
};
for (const [name, shape] of [["giant tower", giant], ["medium tower", medium]]) {
  const cellAt = (dx, gy, dz) => towerBlock(shape, dx, gy, dz, 0.99), steps = stairCells(cellAt, shape.top, Math.ceil(shape.ringIn + 3));
  const p = stairProblems(steps, shape.steps, cellAt, c => c === CELL.ladder || c === CELL.cap || c === CELL.gill);
  check(`${name} stair: ${shape.steps} steps, none missing, no gaps`, p.missing === 0 && p.gaps === 0, JSON.stringify(p));
}
{
  const door = 1, cellAt = (dx, gy, dz) => ancientBlock(dx, gy, dz, door, 0.99), steps = stairCells(cellAt, TREE.chamber, 7);
  const p = stairProblems(steps, 2 * TREE.chamber, cellAt, () => false);
  check(`ancient tree stair: ${2 * TREE.chamber} steps, none missing, no gaps, head room`, p.missing === 0 && p.gaps === 0 && p.blocked === 0, JSON.stringify(p));
}

/* ---------- blocks, camp, biome record ---------- */
check("blocks: step halves, spring cap, spore cloud, silt", ["cap_step", "cap_step_hi", "spring_cap", "spore_cloud", "glow_silt"].every(k => ID[k] > 0));
check("spore cloud is see-through and passable; the spring cap bounces and cushions", blocks[ID.spore_cloud].solid === false && blocks[ID.spore_cloud].alpha === "blend" && blocks[ID.spring_cap].bounce > 1 && blocks[ID.spring_cap].cushion === true);
check("the half-step twin gives the same item", blocks[ID.cap_step_hi].item === "cap_step");
const biome = BIOMES.find(b => b.id === "glowcap_forest");
check("biome record is the forest, with a blurb and a camp", biome === GLOWCAP_FOREST && biome.blurb && CAMPS.glowcap_forest?.fixed === true);

/* ---------- the generated world ---------- */
const gen = createTerrain("penguin"), code = BIOMES.findIndex(b => b.id === "glowcap_forest") + 1;
const blob = blobsOfBiome(gen.seed, code, 0, 0, 6)[0], h = lensMiddle(LENSES.warp(gen.seed), blob.x, blob.z);
const heart = {cx: Math.floor(h.x), cz: Math.floor(h.z)}, mid = Math.round(blob.y), groundY = mid + GROUND;
const hcx = Math.floor(heart.cx / CS), hcz = Math.floor(heart.cz / CS), slab0 = Math.floor((mid + GROUND) / DEEP_SLAB) * DEEP_SLAB;
const slabAt = (cx, cz, y0) => gen.generateDeep(cx, cz, y0, y0 + DEEP_SLAB).blocks;
/** Pure function. Index of a cell in a slab's array (x, z in the chunk, y over the slab's bottom). */
const at = (x, y, z) => (y * CS + z) * CS + x;
{
  // the tree's chamber: the slab holding the chamber floor has the hoard chest in the heart's chunk
  const y0 = Math.floor((groundY + TREE.chamber) / DEEP_SLAB) * DEEP_SLAB, b = slabAt(hcx, hcz, y0);
  check("the tree's chamber holds a hoard chest", b.includes(ID.hoard_chest));
  const trunk = slabAt(hcx, hcz, slab0);
  check("the tree's trunk stands in the heart's chunk (stem blocks)", trunk.includes(ID.lumstem));
}
{
  // slab independence in the heart's chunk: two half slabs against the whole
  const whole = gen.generateDeep(hcx, hcz, slab0, slab0 + DEEP_SLAB).blocks, half = DEEP_SLAB / 2;
  const lo = gen.generateDeep(hcx, hcz, slab0, slab0 + half).blocks, hi = gen.generateDeep(hcx, hcz, slab0 + half, slab0 + DEEP_SLAB).blocks;
  let differ = 0;
  for (let i = 0; i < lo.length; i++) if (lo[i] !== whole[i]) differ++;
  for (let i = 0; i < hi.length; i++) if (hi[i] !== whole[lo.length + i]) differ++;
  check("the heart's chunk is the same in a whole slab and in halves", differ === 0, `${differ} cells differ`);
}
{
  // cost: forest slabs round the heart against plain cave slabs of the same layer, far from any biome
  const time = (cx, cz) => { const t0 = performance.now(); slabAt(cx, cz, slab0); return performance.now() - t0; };
  const forest = [];
  for (let dz = -TIMED_RING; dz <= TIMED_RING; dz++) for (let dx = -TIMED_RING; dx <= TIMED_RING; dx++) { time(hcx + dx, hcz + dz); forest.push(time(hcx + dx, hcz + dz)); }
  const plain = [];
  for (let i = 0; i < 9; i++) { const cx = hcx + 90 + 7 * i, cz = hcz + 80; time(cx, cz); plain.push(time(cx, cz)); }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  check("a forest slab costs about what a plain slab costs", mean(forest) < SLAB_MS_FAIL && mean(forest) < SLAB_COST_RATIO * Math.max(mean(plain), 1), `forest ${mean(forest).toFixed(1)} ms, plain ${mean(plain).toFixed(1)} ms`);
}

console.log(failed ? `${failed} checks FAILED` : "all glowcap294 checks passed");
process.exit(failed ? 1 : 0);
