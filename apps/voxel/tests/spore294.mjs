// Checks of the Spore Maze (deep/biomes/spore_maze.js, maze_geom.js, spore_blocks.js, spore_watch.js, bestiary/underground/maze.js).
//  - the maze itself (pure): every cell is reached from the entrance, the walls are closed but for the gate, the court has one door, dead ends and a long way round;
//  - the blocks, the keeper kind, the haze flag, the biome record and its profile declarations;
//  - the generated world: the heart's chunk holds the chest and the keeper's spawn point, the gate is open and has its lintel, and a player can WALK from outside the gate to the chest
//    on the real blocks (a flood fill over floor cells, the haze passable); a slab is the same alone or in halves; a maze slab costs about what a plain cave slab costs.
// Run: node tests/spore294.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {blocks, ID} from "../src/game/blocks.js";
import {CS, DEEP_SLAB} from "../src/game/constants.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {KINDS} from "../src/game/mobs.js";
import {TABLES} from "../src/game/loot.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {PITCH, RADIUS, WALL_H, GATE_H, SIDES, CELL, buildMaze, wallOpen, inDisc, inCourt, cellIndex, cellOffset, hedgeCell, oldCapCell, cacheAt, OLD_CAP} from "../src/game/deep/biomes/maze_geom.js";
import {SPORE_MAZE, mazeWorld, gatePoint, hallShare} from "../src/game/deep/biomes/spore_maze.js";
import {needleSway, DAZE_HAZE} from "../src/game/deep/biomes/spore_watch.js";
import {guardFactor, MAZE_KEEPER} from "../src/game/bestiary/underground/maze.js";

/** A maze slab may cost at most this many times the mean of the plain-cave slabs beside it. Timing noise on a busy machine needs the margin. */
const SLAB_COST_RATIO = 3, SLAB_MS_FAIL = 40;
/** The fewest dead ends and the least number of cells of the way from the gate to the court a maze must have to be a maze (a pure tree of this size has about two thirds as many dead ends as it has cells / 10). */
const MIN_DEAD_ENDS = 40, MIN_WAY = 60;
/** The player's size for the walk: it must fit a passage of PASSAGE blocks and pass under the lintel. */
const HEAD_ROOM = 2;

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- the maze (pure) ---------- */
const SEED = 1;
for (const key of [5, 6, 7, 8, 9, 10]) {
  const m = buildMaze(SEED, key), cells = [];
  for (let j = -RADIUS; j <= RADIUS; j++) for (let i = -RADIUS; i <= RADIUS; i++) if (inDisc(i, j)) cells.push([i, j]);
  const dist = new Map([[`${m.entrance.i},${m.entrance.j}`, 0]]), queue = [[m.entrance.i, m.entrance.j]];
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q];
    for (const [dx, dz] of SIDES) {
      const k = i + dx, l = j + dz, id = `${k},${l}`;
      if (inDisc(k, l) && !dist.has(id) && wallOpen(m, i, j, k, l)) { dist.set(id, dist.get(`${i},${j}`) + 1); queue.push([k, l]); }
    }
  }
  const reached = cells.filter(([i, j]) => dist.has(`${i},${j}`)).length;
  const way = Math.min(...[...dist].filter(([id]) => { const [i, j] = id.split(",").map(Number); return inCourt(i, j); }).map(([, d]) => d));
  check(`maze ${key}: every cell of the disc is reached from the entrance`, reached === cells.length, `${reached} of ${cells.length}`);
  check(`maze ${key}: a long way round (${way} cells) and many dead ends (${m.deadEnds.length})`, way >= MIN_WAY && m.deadEnds.length >= MIN_DEAD_ENDS);
  const [dx, dz] = SIDES[m.entrance.side];
  const closed = cells.every(([i, j]) => SIDES.every(([sx, sz]) => inDisc(i + sx, j + sz) || (i === m.entrance.i && j === m.entrance.j && sx === dx && sz === dz) === wallOpen(m, i, j, i + sx, j + sz)));
  check(`maze ${key}: the outer wall is closed but for the gate`, closed);
  const doors = []; // walls between the court and the maze that are open
  for (const [i, j] of cells) if (inCourt(i, j)) for (const [sx, sz] of SIDES) if (!inCourt(i + sx, j + sz) && wallOpen(m, i, j, i + sx, j + sz)) doors.push([i, j]);
  check(`maze ${key}: the court has one door`, doors.length === 1);
  check(`maze ${key}: a pure function of its seed and key`, JSON.stringify([...buildMaze(SEED, key).east]) === JSON.stringify([...m.east]));
}
check("cellOffset: the heart is the middle of cell (0, 0)", cellOffset(0).cell === 0 && cellOffset(0).at === 2 && cellOffset(-2).at === 0 && cellOffset(2).cell === 1);
{
  const m = buildMaze(SEED, 5);
  check("hedgeCell: nothing in the court's open floor, a hedge in the outer wall's post, none outside the disc", hedgeCell(m, 0, 0, 0, 0.5) === CELL.none && hedgeCell(m, 200, 3, 0, 0.5) === CELL.none
    && hedgeCell(m, -2 + PITCH * 0, -2 + PITCH * -RADIUS, 0, 0.5) === CELL.hedge);
  check("hedgeCell: hedges are WALL_H high", hedgeCell(m, -2, -2 + PITCH * -RADIUS, WALL_H - 1, 0.5) === CELL.hedge && hedgeCell(m, -2, -2 + PITCH * -RADIUS, WALL_H + 1, 0.5) === CELL.none);
  const d = m.deadEnds.find(e => e.cache);
  check("cacheAt: the middle floor block of a dead end with a cache", !!d && cacheAt(m, PITCH * d.i, PITCH * d.j) && !cacheAt(m, PITCH * d.i + 1, PITCH * d.j));
  check("oldCapCell: stalk, doorway, chest, cap", oldCapCell(5, 0, 6, 0.5) === CELL.stem && oldCapCell(5, 0, 1, 0.5) === CELL.none && oldCapCell(0, 0, 0, 0.5) === CELL.chest && oldCapCell(0, 0, OLD_CAP.height, 0.5) === CELL.capLow);
}
check("hallShare: none at the rim, whole inside", hallShare(0) === 0 && hallShare(1000) === 1);
check("needleSway: still when clear, bounded when dazed", needleSway(0, 3) === 0 && Math.abs(needleSway(5, 1)) <= 1.8 && DAZE_HAZE > 0);

/* ---------- blocks, creature, record ---------- */
check("blocks: hedge, haze, cache", ["spore_hedge", "spore_haze", "spore_cache"].every(k => ID[k] > 0));
check("hedge is solid and opaque; haze is passable, blended, slows and daze-flagged", blocks[ID.spore_hedge].solid && blocks[ID.spore_hedge].opaque && !blocks[ID.spore_haze].solid && blocks[ID.spore_haze].alpha === "blend"
  && blocks[ID.spore_haze].slow < 1 && blocks[ID.spore_haze].daze === true);
check("cache: a container with a loot table that exists", blocks[ID.spore_cache].container > 0 && !!TABLES.maze_cache);
check("maze keeper: a kind, declared, hostile, one at a time, drops that exist, spit look", !!KINDS.maze_keeper && isDeclared("creature:maze_keeper") && KINDS.maze_keeper.hostile && KINDS.maze_keeper.cap === 1
  && KINDS.maze_keeper.drops.every(([k]) => k), JSON.stringify(KINDS.maze_keeper?.drops.map(d => d[0])));
check("maze keeper: takes more while resting; its spit is the haze spore", guardFactor("rest") > 1 && guardFactor("chase") === 1 && MAZE_KEEPER.spit.look === "haze_spore");
const biome = BIOMES.find(b => b.id === "spore_maze");
check("biome record is the maze, with a blurb, a bed that exists and the first-wins flag", biome === SPORE_MAZE && biome.blurb && !!BEDS[biome.bed] && biome.place.first === true, biome.bed);
check("the name says maze (the Warp search finds it)", /maze/i.test(biome.name) && /maze/i.test(biome.blurb));

/* ---------- the generated world ---------- */
const gen = createTerrain("penguin"), code = BIOMES.findIndex(b => b.id === "spore_maze") + 1;
const blob = blobsOfBiome(gen.seed, code, 0, 0, 14)[0], world = mazeWorld(gen.seed, blob), {heart, maze} = world;
const GROUND_REL = -6, floorY = heart.mid + GROUND_REL;
const hcx = Math.floor(heart.cx / CS), hcz = Math.floor(heart.cz / CS);
const slabCache = new Map();
const slabAt = (cx, cz, y0) => { const k = `${cx},${cz},${y0}`; if (!slabCache.has(k)) slabCache.set(k, gen.generateDeep(cx, cz, y0, y0 + DEEP_SLAB)); return slabCache.get(k); };
const blockAt = (x, y, z) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS), y0 = Math.floor(y / DEEP_SLAB) * DEEP_SLAB; return slabAt(cx, cz, y0).blocks[((y - y0) * CS + (z - cz * CS)) * CS + (x - cx * CS)]; };
{
  const slab0 = Math.floor(floorY / DEEP_SLAB) * DEEP_SLAB, s = slabAt(hcx, hcz, slab0);
  check("the heart's chunk holds the chest (a hoard chest at the heart's floor)", blockAt(heart.cx, floorY, heart.cz) === ID.hoard_chest);
  const keepers = s.spawns.filter(p => p.kind === "maze_keeper");
  check("the keeper has a spawn point in the chamber", keepers.length === 1 && Math.abs(keepers[0].x - (heart.cx + 2.5)) < 1e-9, JSON.stringify(keepers[0]));
  const [dx, dz] = SIDES[maze.entrance.side];
  const perp = (k) => dx ? [heart.cx + PITCH * maze.entrance.i + dx * 2, heart.cz + PITCH * maze.entrance.j + k] : [heart.cx + PITCH * maze.entrance.i + k, heart.cz + PITCH * maze.entrance.j + dz * 2];
  const gap = [-1, 0, 1].map(k => { const [x, z] = perp(k); return [0, 1, 2, 3, 4].every(h => blocks[blockAt(x, floorY + h, z)].solid === false) && blockAt(x, floorY + GATE_H, z) === ID.lumstem; });
  check("the gate is open three wide, five high, with its lintel", gap.every(Boolean), JSON.stringify(gap));
  const total = world.maze.deadEnds.filter(d => d.cache).length;
  const found = world.maze.deadEnds.filter(d => d.cache && blockAt(heart.cx + PITCH * d.i, floorY, heart.cz + PITCH * d.j) === ID.spore_cache).length;
  check("every cache of a dead end is in the world", total > 0 && found === total, `${found} of ${total}`);
}
{
  // the walk: a flood fill over floor cells (feet at floorY, HEAD_ROOM free, the haze passable) from outside the gate to the cell beside the chest
  const [px, pz] = gatePoint(world), start = [Math.floor(px), Math.floor(pz)], free = (x, z) => [...Array(HEAD_ROOM).keys()].every(h => !blocks[blockAt(x, floorY + h, z)].solid) && blocks[blockAt(x, floorY - 1, z)].solid;
  const seen = new Set([`${start[0]},${start[1]}`]), queue = [start], goal = `${heart.cx + 1},${heart.cz}`, limit = PITCH * RADIUS + 30;
  let reachedGoal = false;
  for (let q = 0; q < queue.length && !reachedGoal; q++) {
    const [x, z] = queue[q];
    for (const [dx, dz] of SIDES) {
      const nx = x + dx, nz = z + dz, id = `${nx},${nz}`;
      if (seen.has(id) || Math.abs(nx - heart.cx) > limit || Math.abs(nz - heart.cz) > limit || !free(nx, nz)) continue;
      seen.add(id); queue.push([nx, nz]);
      if (id === goal) reachedGoal = true;
    }
  }
  check("the way in: a walk from outside the gate to the chest over the real blocks", reachedGoal, `${seen.size} floor cells reached`);
}
{
  // slab independence in the heart's chunk: two half slabs against the whole
  const slab0 = Math.floor(floorY / DEEP_SLAB) * DEEP_SLAB, whole = gen.generateDeep(hcx, hcz, slab0, slab0 + DEEP_SLAB).blocks, half = DEEP_SLAB / 2;
  const lo = gen.generateDeep(hcx, hcz, slab0, slab0 + half).blocks, hi = gen.generateDeep(hcx, hcz, slab0 + half, slab0 + DEEP_SLAB).blocks;
  let differ = 0;
  for (let i = 0; i < lo.length; i++) if (lo[i] !== whole[i]) differ++;
  for (let i = 0; i < hi.length; i++) if (hi[i] !== whole[lo.length + i]) differ++;
  check("the heart's chunk is the same in a whole slab and in halves", differ === 0, `${differ} cells differ`);
  // and a chunk of walls, a few chunks out
  const wcx = hcx + 2, whole2 = gen.generateDeep(wcx, hcz, slab0, slab0 + DEEP_SLAB).blocks, lo2 = gen.generateDeep(wcx, hcz, slab0, slab0 + half).blocks, hi2 = gen.generateDeep(wcx, hcz, slab0 + half, slab0 + DEEP_SLAB).blocks;
  let differ2 = 0;
  for (let i = 0; i < lo2.length; i++) if (lo2[i] !== whole2[i]) differ2++;
  for (let i = 0; i < hi2.length; i++) if (hi2[i] !== whole2[lo2.length + i]) differ2++;
  check("a chunk of hedges is the same in a whole slab and in halves", differ2 === 0 && whole2.includes(ID.spore_hedge), `${differ2} cells differ`);
}
{
  // cost: maze slabs round the heart against plain cave slabs of the same layer, far from any biome
  const slab0 = Math.floor(floorY / DEEP_SLAB) * DEEP_SLAB, time = (cx, cz) => { const t0 = performance.now(); gen.generateDeep(cx, cz, slab0, slab0 + DEEP_SLAB); return performance.now() - t0; };
  const maze = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { time(hcx + 3 + dx, hcz + dz); maze.push(time(hcx + 3 + dx, hcz + dz)); }
  const plain = [];
  for (let i = 0; i < 9; i++) { const cx = hcx + 200 + 7 * i, cz = hcz + 190; time(cx, cz); plain.push(time(cx, cz)); }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  check("a maze slab costs about what a plain slab costs", mean(maze) < SLAB_MS_FAIL && mean(maze) < SLAB_COST_RATIO * Math.max(mean(plain), 1), `maze ${mean(maze).toFixed(1)} ms, plain ${mean(plain).toFixed(1)} ms`);
}

console.log(failed ? `${failed} checks FAILED` : "all spore294 checks passed");
process.exit(failed ? 1 : 0);
