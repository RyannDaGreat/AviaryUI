/**
 * The woods of the Frontier: one grove of real trees out in the landscape for every town (like its pond, lakes.js). The woodcutters of the town fell them one by one.
 * What stands in the grove is a PURE FUNCTION of the sim's cumulative wood of the town (`produced.wood`, units since day 0): `felledOf(wood)` says how many trees have come down
 * and how far the next one is cut, `stageOf` says what each tree plot shows. So after a jump in time the right trees are stumps at once, and watching the same stretch
 * gives the same picture block by block (workview.js acts the change out, stroke by stroke). Nothing here is random decoration: no tree falls unless the sim made wood.
 *
 * THE FOREST IS AN UNLIMITED TAP in the sim (wood has no stock of trees that runs out), so the grove must never run out either: the n plots are felled in a fixed round, and each plot
 * grows back (stump, shoot, young tree, full tree) while the other plots are felled. Regrowth is only the picture of that endless supply; the sim has no regrowth and none is added to it.
 *
 * Runs in the world workers and on the main thread: no DOM, no three.js. Every size, distance, count and share here is invented and not approved by owner.
 *
 * Glossary: grove = {town, x, z, r, trees}; plot = one place a tree grows (index p in felling order: nearest the town first); felled count q = trees felled so far (the sim's wood / UNITS_PER_TREE);
 * stage = what a plot shows: full (standing tree), logs (the tree just felled: a stump and its logs lying on the ground), stump, shoot (stump with a leaf), young (small tree);
 * stroke = one blow of an axe; cut = strokes done on the tree being felled; fall direction = the way a tree comes down (a cardinal direction, clear of the other trees).
 */
import {hash3, rand01} from "../../noise.js";
import {roadPoints} from "./lakes.js";
import {AXE_REACH} from "./workacts.js";

/** Sim units of wood that one tree stands for (a trunk of 4 to 6 logs, about one unit a log). */
export const UNITS_PER_TREE = 6;
/** Axe strokes that fell one tree. */
export const STROKES_PER_TREE = 8;
/** Mean radius of a grove (blocks), the gap between a town's reach and the grove's near edge, and the blocks of free land wanted round it from roads, lakes and other towns. */
export const GROVE = {radius: 13, gap: 8, clearance: 6};
/** Grid step (blocks) the trees of a grove are laid on, the jitter either way, and the least Chebyshev distance between two trees so their crowns (cells +-2) never overlap. */
export const TREE_STEP = 5, TREE_JITTER = 1, TREE_APART = 5;
/** Crown radius (blocks) of a full tree, and of a young tree. A full tree's trunk is TRUNK_RANGE logs: at least 5, so the lowest leaf (trunk - 2 above the base) clears the head of a gnome at the trunk (about 1.7 blocks tall). */
export const CROWN_R = 2.5, YOUNG_CROWN_R = 1.2, TRUNK_RANGE = [5, 7];
/** A felled plot shows a stump for this share of the trees felled before it is needed again (n - 2: the one before its turn), a shoot until SHOOT, a young tree until YOUNG, then a full tree again. */
export const REGROW = {stump: 0.25, shoot: 0.5, young: 0.75};
/** Fewest trees a grove may have. Technical: REGROW needs 4 plots to tell its stages apart. */
export const MIN_TREES = 4;
/** The block that lies for each standing log (the registry has the lying logs of the oak and pine only: an acacia trunk lies as oak). */
export const LYING = {oak_log: "oak_log", pine_log: "pine_log", acacia_log: "oak_log"};
/** The cells round a tree that must be as high as its foot, so the woodcutter's feet are level with the trunk base on any side. */
const FLAT_CELLS = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** The stages a plot can show. */
export const STAGES = ["full", "logs", "stump", "shoot", "young"];
/** Directions of the 16 candidate places for a grove round a town. */
const GROVE_DIRECTIONS = 16;
/** Blocks from a trunk's middle to where the woodcutter stands (feet): half a block of trunk plus the reach of the axe head at the blow, so the edge lands on the face and goes no further. */
export const STAND_DISTANCE = 0.5 + AXE_REACH;
/** Cardinal directions a tree may fall in: [dx, dz]. */
export const FALL_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/**
 * Pure function. How far the town's wood has felled its trees.
 *
 * @param {number} wood - cumulative wood units (sim `produced.wood`)
 * @returns {{q: number, frac: number, strokes: number}} q = whole trees felled; frac = how far the next tree is cut (0 up to but not including 1); strokes = whole strokes done on it
 * @example felledOf(15) // {q: 2, frac: 0.5, strokes: 4}
 * @example felledOf(0) // {q: 0, frac: 0, strokes: 0}
 */
export function felledOf(wood) {
  const trees = Math.max(0, wood) / UNITS_PER_TREE, q = Math.floor(trees), frac = trees - q;
  return {q, frac, strokes: Math.floor(frac * STROKES_PER_TREE)};
}

/**
 * Pure function. The total strokes done by a town's wood: whole trees times STROKES_PER_TREE plus the strokes into the next. One monotone number for "how far the cutting has gone".
 * @param {number} wood @returns {number}
 * @example strokesOf(15) // 20 (two trees of 8 strokes and 4 strokes into the third)
 */
export function strokesOf(wood) { const f = felledOf(wood); return f.q * STROKES_PER_TREE + f.strokes; }

/**
 * Pure function. What plot `p` of a grove of `n` plots shows once `q` trees have been felled (the plots are felled in turn: tree i stands on plot i mod n).
 *
 * @param {number} p - plot index 0..n-1 @param {number} n - plots in the grove @param {number} q - trees felled
 * @returns {"full"|"logs"|"stump"|"shoot"|"young"}
 * @example stageOf(0, 8, 0) // "full" (nothing felled yet)
 * @example stageOf(0, 8, 1) // "logs" (the tree of plot 0 has just come down)
 * @example stageOf(0, 8, 2) // "stump" (1 tree since)
 * @example stageOf(0, 8, 3) // "shoot" (2 trees since)
 * @example stageOf(0, 8, 5) // "young" (4 trees since)
 * @example stageOf(0, 8, 7) // "full" again (6 trees since = n - 2: ready when the tree before its turn is cut)
 * @example stageOf(0, 8, 9) // "logs" (its second tree comes down)
 */
export function stageOf(p, n, q) {
  if (q <= p) return "full"; // its turn has not come
  const last = p + n * Math.floor((q - 1 - p) / n), age = q - 1 - last; // the last tree felled on this plot, and the trees felled since it
  if (age === 0) return "logs";
  const share = age / (n - 2); // the plot is full again by the time the tree before its turn is being cut (age n - 2): it is the one the second group waits at
  return share < REGROW.stump ? "stump" : share < REGROW.shoot ? "shoot" : share < REGROW.young ? "young" : "full";
}

/**
 * Pure function. The cells a tree's blocks can fill, over all stages: what a plot clears before it is drawn again. Exactly the cells treeBlocks writes at some stage, so clearing a plot
 * never touches another tree's blocks.
 * @param {{x: number, z: number, h: number, trunk: number, dir: number[], log: string, leaves: string}} tree @param {(x: number, z: number) => number} heightAt @returns {number[][]} [x, y, z], each once
 * @example footprint({x: 0, z: 0, h: 40, trunk: 4, dir: [1, 0], log: "oak_log", leaves: "oak_leaves"}, () => 40).some(([x, y, z]) => x === 3 && y === 41 && z === 0) // true (a log lying where it fell)
 */
export function footprint(tree, heightAt) {
  const seen = new Set(), out = [];
  for (const stage of STAGES) for (const [x, y, z] of treeBlocks(tree, stage, heightAt)) if (!seen.has(`${x},${y},${z}`)) { seen.add(`${x},${y},${z}`); out.push([x, y, z]); }
  return out;
}

/** Pure function. Cells of a ball of radius r round a point, as [dx, dy, dz] offsets (the painter's `c.ball`). @example ballOffsets(1).length // 7 */
export function ballOffsets(r) {
  const out = [], R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy + dz * dz <= r * r) out.push([dx, dy, dz]);
  return out;
}

/**
 * Pure function. The cell of the k-th lying log of a felled tree (k = 1 is next to the stump), on the ground.
 * @param {{x: number, z: number, dir: number[]}} tree @param {number} k @param {(x: number, z: number) => number} heightAt @returns {number[]} [x, y, z]
 * @example logCell({x: 10, z: 5, dir: [1, 0]}, 2, () => 40) // [12, 41, 5]
 */
export const logCell = (tree, k, heightAt) => { const x = tree.x + tree.dir[0] * k, z = tree.z + tree.dir[1] * k; return [x, heightAt(x, z) + 1, z]; };

/**
 * Pure function. How many of the `logs` lying logs of the last felled tree are carried off once `strokes` strokes of the next tree are struck: they go one after another while the next tree is
 * cut, all gone by its last stroke (so the logs of one tree are never still lying when the next comes down). Invented rule, not approved by owner.
 * @param {number} strokes - 0..STROKES_PER_TREE-1 @param {number} logs
 * @returns {number} 0..logs
 * @example haulTarget(0, 4) // 0
 * @example haulTarget(7, 4) // 4 (all gone by the last stroke)
 * @example haulTarget(3, 4) // 1
 */
export const haulTarget = (strokes, logs) => Math.min(logs, Math.floor(strokes * logs / (STROKES_PER_TREE - 1)));

/**
 * Pure function. The blocks of a tree at a stage, as [x, y, z, key] (block keys; the painter resolves them with idOf).
 * Leaves are written first and logs after (as the generator's trees), so the trunk runs up through the crown.
 *
 * @param {{x: number, z: number, h: number, trunk: number, dir: number[], log: string, leaves: string}} tree
 * @param {"full"|"logs"|"stump"|"shoot"|"young"} stage
 * @param {(x: number, z: number) => number} heightAt - ground height under a cell (logs lie on it)
 * @returns {Array<[number, number, number, string]>}
 * @example treeBlocks({x: 0, z: 0, h: 40, trunk: 4, dir: [1, 0], log: "oak_log", leaves: "oak_leaves"}, "stump", () => 40) // [[0, 41, 0, "oak_log"]]
 * @example treeBlocks({x: 0, z: 0, h: 40, trunk: 4, dir: [1, 0], log: "oak_log", leaves: "oak_leaves"}, "full", () => 40).filter(b => b[3] === "oak_log").length // 4
 */
export function treeBlocks(tree, stage, heightAt, hauled = 0) {
  const {x, z, h, trunk, dir, log, leaves} = tree, out = [];
  if (stage === "full") {
    for (const [dx, dy, dz] of ballOffsets(CROWN_R)) out.push([x + dx, h + trunk + dy, z + dz, leaves]);
    for (let y = h + 1; y <= h + trunk; y++) out.push([x, y, z, log]);
  } else if (stage === "young") {
    for (const [dx, dy, dz] of ballOffsets(YOUNG_CROWN_R)) out.push([x + dx, h + 2 + dy, z + dz, leaves]);
    out.push([x, h + 1, z, log], [x, h + 2, z, log]);
  } else if (stage === "shoot") {
    out.push([x, h + 2, z, leaves], [x, h + 1, z, log]);
  } else if (stage === "logs") { // the trunk lies along the fall direction on the ground and the crown lies over its far end, as the tree came down (workfx.js: the ball keeps its shape)
    const axis = dir[0] !== 0 ? "x" : "z", lying = new Set();
    for (let k = 1; k <= trunk - 1; k++) lying.add(`${k},0,0`); // [along, up, across] of the lying logs
    const crownAt = trunk - 1; // the crown's middle is as far along as the trunk's last log
    for (const [along, dy, across] of ballOffsets(CROWN_R).map(([dx, dy, dz]) => [crownAt + dx, dy, dz])) {
      if (dy < 0 || lying.has(`${along},${dy},${across}`) || along < 1) continue; // the lower half of the ball is in the ground; the stump and the logs keep their cells
      const cx = x + dir[0] * along + dir[1] * across, cz = z + dir[1] * along + dir[0] * across;
      out.push([cx, heightAt(cx, cz) + 1 + dy, cz, leaves]);
    }
    out.push([x, h + 1, z, log]);
    for (let k = hauled + 1; k <= trunk - 1; k++) { const [cx, cy, cz] = logCell(tree, k, heightAt); out.push([cx, cy, cz, `${LYING[log]}_${axis}`]); } // the first `hauled` logs (nearest the stump) are carried off
  } else out.push([x, h + 1, z, log]);
  return out;
}

/**
 * Pure function. The place the woodcutter stands to fell a tree and the point they face: straight back from the fall direction (sideways for the second and third woodcutter),
 * so the tree never falls on them.
 *
 * @param {{x: number, z: number, dir: number[]}} tree @param {number} [slot] - 0 stands behind the cut (opposite the fall), 1 and 2 on either side
 * @returns {{stand: number[], face: number[]}} [x, z] points (the stand is STAND_DISTANCE from the trunk's middle)
 * @example standAt({x: 10, z: 20, dir: [1, 0]}, 0) // {stand: [9.2, 20.5], face: [10.5, 20.5]}
 */
export function standAt(tree, slot = 0) {
  const mid = [tree.x + 0.5, tree.z + 0.5], d = tree.dir, back = [-d[0], -d[1]], side = [-d[1], d[0]];
  const way = slot % 3 === 0 ? back : slot % 3 === 1 ? side : [-side[0], -side[1]];
  return {stand: [mid[0] + way[0] * STAND_DISTANCE, mid[1] + way[1] * STAND_DISTANCE], face: mid};
}

/** Pure function. The key of a cell. @example cellKey(1, 2, 3) // "1,2,3" */
const cellKey = (x, y, z) => `${x},${y},${z}`;

/**
 * Pure function. The cells a tree fills at every stage but lying (standing tree, stump, shoot, young tree): the same whatever way it falls.
 * @param {object} tree @param {(x: number, z: number) => number} heightAt @returns {string[]} cell keys
 * @example staticCells({x: 0, z: 0, h: 40, trunk: 4, dir: [1, 0], log: "oak_log", leaves: "oak_leaves"}, () => 40).includes("0,41,0") // true (the stump)
 */
export const staticCells = (tree, heightAt) => ["full", "stump", "shoot", "young"].flatMap(s => treeBlocks(tree, s, heightAt).map(([x, y, z]) => cellKey(x, y, z)));

/**
 * Pure function. The cells a woodcutter may stand in beside a tree (the four cells touching the trunk, two blocks of body height): no other tree ever falls on them.
 * @param {{x: number, z: number, h: number}} tree @returns {string[]} cell keys
 * @example workRing({x: 0, z: 0, h: 40}).includes("1,41,0") // true
 */
export const workRing = tree => [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dz]) => [1, 2].map(up => cellKey(tree.x + dx, tree.h + up, tree.z + dz)));

/**
 * Pure function. The fall direction of a tree: the first of the four cardinal directions (starting from one picked by the plot's hash) in which the felled trunk and its leaves lie on level ground, on cells that
 * nothing else of the grove ever uses (no other tree's blocks at any stage, no other trunk's resting place). So drawing one plot again never touches another's blocks.
 *
 * @param {object} tree @param {Set<string>} taken - cell keys in use @param {(x: number, z: number) => number} heightAt @param {number} pick - 0..3
 * @returns {{dir: number[], cells: string[]}|null} null when every direction is blocked (the tree is not planted)
 * @example treeDirection({x: 0, z: 0, h: 40, trunk: 4, log: "oak_log", leaves: "oak_leaves"}, new Set(["3,41,0"]), () => 40, 0).dir // [0, 1] (not +x: a log would lie on a taken cell)
 */
export function treeDirection(tree, taken, heightAt, pick) {
  for (let i = 0; i < FALL_DIRS.length; i++) {
    const dir = FALL_DIRS[(pick + i) % FALL_DIRS.length], lying = treeBlocks({...tree, dir}, "logs", heightAt).filter(([cx, cy, cz]) => !(cx === tree.x && cy === tree.h + 1 && cz === tree.z));
    const cells = lying.map(([x, y, z]) => cellKey(x, y, z)), level = lying.every(([x, , z]) => heightAt(x, z) === tree.h); // it comes down on level ground: the falling picture (workfx.js) ends exactly where the lying one is drawn
    if (level && !cells.some(k => taken.has(k))) return {dir, cells};
  }
  return null;
}

/**
 * Pure function. The trees of a grove: a jittered grid inside its radius, kept off water, roads and other towns, with no two crowns touching, nearest the town first (the order they are felled in).
 *
 * @param {{x: number, z: number, r: number}} g - grove middle and radius @param {{id: number, cx: number, cz: number}} town
 * @param {{heightAt: Function, waterAt: Function, road: Function, nearTown: Function}} ground @param {number} salt @param {string} biome
 * @returns {Array<{p: number, x: number, z: number, h: number, trunk: number, dir: number[], log: string, leaves: string}>}
 */
export function treesOf(g, town, ground, salt, biome) {
  const wood = biome === "desert" ? ["acacia_log", "acacia_leaves"] : biome === "snow" ? ["pine_log", "pine_leaves"] : ["oak_log", "oak_leaves"];
  const cand = [], span = Math.ceil(g.r / TREE_STEP), crownEdges = [[0, 0], [CROWN_R, 0], [-CROWN_R, 0], [0, CROWN_R], [0, -CROWN_R]];
  for (let gz = -span; gz <= span; gz++) for (let gx = -span; gx <= span; gx++) {
    const h0 = hash3(salt, town.id * 1000 + gx, 61, gz), jx = (h0 % (2 * TREE_JITTER + 1)) - TREE_JITTER, jz = ((h0 >>> 8) % (2 * TREE_JITTER + 1)) - TREE_JITTER;
    const x = Math.round(g.x + gx * TREE_STEP + jx), z = Math.round(g.z + gz * TREE_STEP + jz);
    if (Math.hypot(x - g.x, z - g.z) > g.r) continue;
    const dry = crownEdges.every(([dx, dz]) => !ground.waterAt(Math.round(x + dx), Math.round(z + dz)) && !ground.road(Math.round(x + dx), Math.round(z + dz)));
    const h = ground.heightAt(x, z), flat = FLAT_CELLS.every(([dx, dz]) => ground.heightAt(x + dx, z + dz) === h); // a woodcutter stands level with the foot of the trunk on any side
    if (!dry || !flat || ground.nearTown(x, z).out < GROVE.clearance / 3) continue;
    cand.push({x, z, h, trunk: TRUNK_RANGE[0] + (hash3(salt, x, 62, z) % (TRUNK_RANGE[1] - TRUNK_RANGE[0] + 1)), pick: hash3(salt, x, 63, z) % 4, d: Math.hypot(x - town.cx, z - town.cz)});
  }
  cand.sort((a, b) => a.d - b.d || a.x - b.x || a.z - b.z);
  const chosen = [];
  for (const c of cand) if (chosen.every(o => Math.max(Math.abs(o.x - c.x), Math.abs(o.z - c.z)) >= TREE_APART)) chosen.push(c);
  const trees = chosen.map(c => ({x: c.x, z: c.z, h: c.h, trunk: c.trunk, dir: FALL_DIRS[0], log: wood[0], leaves: wood[1], pick: c.pick})), taken = new Set(trees.flatMap(t => [...staticCells(t, ground.heightAt), ...workRing(t)])), out = [];
  for (const t of trees) {
    const own = workRing(t); // a tree may fall over its own ring (the cell it falls along), never over another's
    for (const k of own) taken.delete(k);
    const fall = treeDirection(t, taken, ground.heightAt, t.pick);
    for (const k of own) taken.add(k);
    if (!fall) continue; // no way to fall clear of the others: this tree is not planted
    for (const k of fall.cells) taken.add(k);
    const {pick, ...tree} = t;
    out.push({...tree, p: out.length, dir: fall.dir});
  }
  return out;
}

/**
 * Pure function. The groves of a plan: for each town the direction (round the town) with the most free land, and the trees there. A town whose grove would hold fewer than MIN_TREES gets none.
 *
 * @param {{towns: Array<{id: number, cx: number, cz: number, reach: number, biome: string}>, roads: object[]}} plan
 * @param {{heightAt: Function, waterAt: Function, road: Function, nearTown: Function, lakes: Array<{x: number, z: number, r: number}>}} ground @param {number} salt
 * @returns {Array<{town: number, x: number, z: number, r: number, trees: object[]}>}
 */
export function grovesOf(plan, ground, salt) {
  const roads = roadPoints(plan.roads), r = GROVE.radius, out = [];
  for (const t of plan.towns) {
    const far = t.reach + GROVE.gap + r, first = rand01(hash3(salt, t.id, 64, 7)) * 2 * Math.PI;
    const clearance = (x, z) => Math.min(...plan.towns.filter(o => o.id !== t.id).map(o => Math.hypot(x - o.cx, z - o.cz) - o.reach - r), ...roads.map(p => Math.hypot(x - p[0], z - p[1]) - r),
      ...ground.lakes.map(l => Math.hypot(x - l.x, z - l.z) - l.r * 1.3 - r));
    const spots = Array.from({length: GROVE_DIRECTIONS}, (_, i) => {
      const a = first + i / GROVE_DIRECTIONS * 2 * Math.PI, x = Math.round(t.cx + Math.cos(a) * far), z = Math.round(t.cz + Math.sin(a) * far);
      return {x, z, c: Math.min(clearance(x, z), GROVE.clearance), i};
    }).sort((p, q) => q.c - p.c || p.i - q.i); // most free land first; ties keep the first direction round the town
    for (const spot of spots) { // the freest direction whose ground holds enough trees (a town with water or hills in the freest direction is not left without a grove)
      const trees = treesOf({x: spot.x, z: spot.z, r}, t, ground, salt, t.biome);
      if (trees.length >= MIN_TREES) { out.push({town: t.id, x: spot.x, z: spot.z, r, trees}); break; }
    }
  }
  return out;
}

/**
 * Pure function. Whether a cell lies in a grove (its trees and the crowns' reach): the generator's own random trees keep out of it.
 * @param {Array<{x: number, z: number, r: number}>} groves @param {number} x @param {number} z @returns {boolean}
 * @example groveCovers([{x: 0, z: 0, r: 10}], 11, 0) // true (within r + the crown reach)
 */
export const groveCovers = (groves, x, z) => groves.some(g => Math.hypot(x - g.x, z - g.z) <= g.r + CROWN_R + 1);

/**
 * Command. Draws one tree of a grove at a stage: clears what the tree can occupy, then writes its blocks.
 * @param {Function} put - (x, y, z, id) @param {object} tree @param {string} stage @param {(x: number, z: number) => number} heightAt @param {(key: string) => number} idOf - block key to id
 * @param {boolean} [clear] - false on a column the generator has just made empty
 */
export function paintTree(put, tree, stage, heightAt, idOf, clear = true, hauled = 0) {
  if (clear) for (const [x, y, z] of footprint(tree, heightAt)) put(x, y, z, 0);
  for (const [x, y, z, key] of treeBlocks(tree, stage, heightAt, hauled)) put(x, y, z, idOf(key));
}

/**
 * Pure function. The plots of a grove as live-world items (live.js): one per plot, drawn again only when its stage changes.
 *
 * @param {{town: number, trees: object[]}} grove @param {number} q - trees felled @param {Set<number>|null} falling - plots whose tree is in the air right now (drawn as a stump until it lands)
 * @param {(x: number, z: number) => number} heightAt @param {(key: string) => number} idOf
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>}
 */
export function groveItems(grove, q, falling, heightAt, idOf, hauled = 0) {
  const n = grove.trees.length;
  return grove.trees.map(tree => {
    let stage = stageOf(tree.p, n, q);
    if (falling?.has(tree.p) && stage === "logs") stage = "stump";
    const gone = stage === "logs" ? hauled : 0, cells = footprint(tree, heightAt), xs = cells.map(c => c[0]), zs = cells.map(c => c[2]);
    return {id: `tree:${grove.town}:${tree.p}`, sig: gone ? `${stage}:${gone}` : stage, isBase: stage === "full", rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], paint: put => paintTree(put, tree, stage, heightAt, idOf, true, gone)};
  });
}
