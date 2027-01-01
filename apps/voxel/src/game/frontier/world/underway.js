/**
 * Construction of the Frontier demo, block by block. A building the sim is building (its project has days done of days needed) is drawn as the first k blocks of its
 * finished model in the order a crew could lay them (sequence.js): the floor, then footing, frame, walls, roof, openings and fittings. At pct percent of the labor done
 * exactly floor(total * pct / 100) blocks stand: computed from the number, never replayed, so a time jump or fast speed shows the right building at once. Scaffolding
 * (scaffold.js) stands only while the exterior is being laid and only as high as the work needs; it comes down when the next blocks are fittings.
 *
 * Glossary: site = a staked lot with a plank stack and nothing built (pct 0); model = the finished building's blocks in laying order; work face = the next block to lay.
 * Every rule here is derived from the finished model; the only numbers are the reach of a builder standing on the ground (BUILDER_REACH) and the scaffold's deck heights (scaffold.js).
 */
import {GROUND_Y, paintLot} from "./paint.js";
import {buildSequence} from "./sequence.js";
import {homeSig} from "./layout.js";
import {finishedKind} from "./lotledger.js";
export {finishedKind}; // the lot kind a project finishes as (lotledger.js)
import {paintScaffold, materialStack, LIFT_DECK, TRESTLE_DECK} from "./scaffold.js";

/** Blocks a builder standing on the ground reaches up (over the floor level): above this the work needs a platform. */
const BUILDER_REACH = 2;
/** Phases whose blocks are laid from inside or after the exterior is finished: the scaffolding is down by then. */
const SCAFFOLD_DOWN_PHASES = new Set(["fittings", "loose"]);
/** Memo of models by building (a model is a pure function of the lot and its finished kind; the sequence is expensive to compute). */
const MODELS = new Map();
/** Memo of the models lifted to a lot's own level on the varied land (the same blocks as MODELS, in the world's cells). */
const LIFTED = new Map();

/**
 * Pure function. Which scaffolding stands (scaffold.js: 1 low trestle, 2 first lift, 3 both lifts) when the highest block laid is `top` blocks over the floor level and the next ones are
 * in phase `nextPhase`: 0 (none) while the work is within reach from the ground or the exterior is done.
 * @param {number} top - height of the highest laid block over the floor level (0 = nothing above the floor)
 * @param {string|undefined} nextPhase - phase of the next block to lay (undefined when all are laid)
 * @returns {number} 0 (no scaffold), 1, 2 or 3
 * @example scaffoldStage(1, "walls") // 0
 * @example scaffoldStage(3, "walls") // 1
 * @example scaffoldStage(4, "roof") // 2
 * @example scaffoldStage(6, "roof") // 3
 * @example scaffoldStage(7, "fittings") // 0
 */
export function scaffoldStage(top, nextPhase) {
  if (nextPhase === undefined || SCAFFOLD_DOWN_PHASES.has(nextPhase) || top < BUILDER_REACH) return 0;
  if (top <= LIFT_DECK[0]) return 1; // the trestle: work at the top of a three-block wall
  return top < LIFT_DECK[1] - BUILDER_REACH + 1 ? 2 : 3; // the first lift reaches BUILDER_REACH over its deck; past that the second lift is needed
}

/**
 * Pure function. Blocks written `dy` higher (a model drawn at the flat level, standing on a lot's own level on the varied land). Extra fields of a block (a take flag) are kept.
 * @param {number[][]} blocks - [x, y, z, id] @param {number} dy
 * @returns {number[][]}
 * @example liftBlocks([[3, 40, 4, 7]], 5) // [[3, 45, 4, 7]]
 * @example liftBlocks([[3, 40, 4, 7]], 0)[0][1] // 40
 */
export const liftBlocks = (blocks, dy) => (dy === 0 ? blocks : blocks.map(b => [b[0], b[1] + dy, b[2], ...b.slice(3)]));

/**
 * Query (runs the painter, memoised). The model of a building under way: the blocks of the finished building in laying order (the floor first, then sequence.js steps flattened), the phase of each,
 * and `tops[k]` = the height over the floor level of the highest of the first k blocks. The blocks are where they stand in the world: a lot with its own level (`y`, the varied land) has its model
 * lifted to it (the builders' ops, the holes of a repair and the painters all use these cells); the phases and tops are the same at any level.
 *
 * @param {{biome: string}} town @param {{kind: string, x0: number, z0: number, x1: number, z1: number, face: string, y?: number}} lot - the lot (its kind is ignored) @param {string} name - the project's name
 * @returns {{blocks: number[][], phases: string[], tops: number[]}} blocks [x, y, z, id]
 * @example modelOf({biome: "plains"}, {kind: "underway:house:0", x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "house").blocks.length > 100 // true
 * @example modelOf({biome: "plains"}, {kind: "house", x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: GROUND_Y + 5}, "house").blocks[0][1] // GROUND_Y + 5 (the floor of a lot five blocks up)
 */
export function modelOf(town, lot, name) {
  const {y, ...flat} = lot, dy = y === undefined ? 0 : y - GROUND_Y, model = flatModelOf(town, flat, name);
  if (dy === 0) return model;
  const key = `${town.biome}|${finishedKind(name)}|${flat.x0},${flat.z0},${flat.x1},${flat.z1},${flat.face}|${flat.home ? homeSig(flat.home) : ""}|${dy}`;
  if (!LIFTED.has(key)) LIFTED.set(key, {...model, blocks: liftBlocks(model.blocks, dy)});
  return LIFTED.get(key);
}

/** Query (runs the painter, memoised). The model of a lot drawn at the flat level (GROUND_Y): see modelOf. @param {{biome: string}} town @param {object} lot - no `y` @param {string} name @returns {{blocks: number[][], phases: string[], tops: number[]}} */
function flatModelOf(town, lot, name) {
  const finished = {...lot, kind: finishedKind(name)}, key = `${town.biome}|${finished.kind}|${lot.x0},${lot.z0},${lot.x1},${lot.z1},${lot.face}|${lot.home ? homeSig(lot.home) : ""}`; // a house's interior follows who lives in it
  if (MODELS.has(key)) return MODELS.get(key);
  const written = new Map();
  paintLot((x, y, z, id) => written.set(`${x},${y},${z}`, id), town, finished);
  const groundId = written.get(`${lot.x0 - 1},${GROUND_Y},${lot.z0 - 1}`); // the margin is ground: whatever a floor cell holds beyond it is a floor
  const floor = [...written].filter(([k, id]) => id !== 0 && id !== groundId && k.split(",")[1] === String(GROUND_Y)).map(([k, id]) => [...k.split(",").map(Number), id]).sort((a, b) => a[2] - b[2] || a[0] - b[0]);
  const steps = buildSequence(put => paintLot(put, town, finished));
  const blocks = [...floor], phases = floor.map(() => "footing"), standing = new Set(floor.map(b => b.slice(0, 3).join()));
  for (const s of steps) {
    for (const b of nearSupportFirst(s.blocks, standing)) { blocks.push(b); phases.push(s.phase); standing.add(b.slice(0, 3).join()); }
  }
  const tops = [0];
  for (const b of blocks) tops.push(Math.max(tops[tops.length - 1], b[1] - GROUND_Y));
  const model = {blocks, phases, tops};
  MODELS.set(key, model);
  return model;
}

/**
 * Pure function. The blocks of one course in an order that never lets a run of blocks hang further from a support than it must: a block resting on the ground or on a laid block comes first
 * (in the given order), then the blocks beside those, and so on, so a beam or slab row is laid from its supported ends inwards. Blocks that never reach a support keep their place at the end.
 *
 * @param {number[][]} course - [x, y, z, id] blocks of one step @param {Set<string>} standing - "x,y,z" of the blocks already laid
 * @returns {number[][]}
 * @example nearSupportFirst([[1, 44, 0, 5], [0, 44, 0, 5]], new Set(["0,43,0"])).map(b => b[0]) // [0, 1] (the block over the post first, then its neighbour)
 */
export function nearSupportFirst(course, standing) {
  const held = b => b[1] - 1 <= GROUND_Y || standing.has(`${b[0]},${b[1] - 1},${b[2]}`), dist = new Map(), key = b => b.slice(0, 3).join();
  const queue = course.filter(held);
  for (const b of queue) dist.set(key(b), 0);
  for (let i = 0; i < queue.length; i++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = course.find(c => c[0] === queue[i][0] + dx && c[2] === queue[i][2] + dz && c[1] === queue[i][1]);
    if (n && !dist.has(key(n))) { dist.set(key(n), dist.get(key(queue[i])) + 1); queue.push(n); }
  }
  const order = new Map(course.map((b, i) => [key(b), i]));
  return [...course].sort((a, b) => (dist.get(key(a)) ?? Infinity) - (dist.get(key(b)) ?? Infinity) || order.get(key(a)) - order.get(key(b)));
}

/**
 * Pure function. How many of a model's blocks stand at pct percent of the labor done.
 * @param {number} total - blocks in the model @param {number} pct - 0 to 99
 * @returns {number}
 * @example placedAt(400, 37) // 148
 * @example placedAt(400, 0) // 0
 */
export const placedAt = (total, pct) => Math.floor(total * pct / 100);

/**
 * Command (draws through `put`; the lot was cleared by paintLot). A building under way at pct percent: a staked site at 0, else the first k blocks of the finished model and the scaffolding the work needs.
 *
 * @param {Function} put - (x, y, z, id) @param {{biome: string}} town @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} name - the project's name @param {number} pct - 0 to 99
 * @param {number|number[][]} [laid] - blocks of the model the builders have laid: a count (the first blocks of the model), or the blocks themselves when the builders laid them in another order (a refused block was put off); default: what the percent says (placedAt), which is what the world generator draws
 */
export function paintUnderway(put, town, lot, name, pct, laid) {
  const model = modelOf(town, lot, name), stood = Array.isArray(laid) ? laid : model.blocks.slice(0, laid ?? placedAt(model.blocks.length, pct)), k = stood.length;
  if (k === 0) { paintScaffold(put, lot, null, 0); return; }
  const stage = scaffoldStage(model.tops[k], model.phases[k]);
  if (stage === 0) { if (!SCAFFOLD_DOWN_PHASES.has(model.phases[k] ?? "fittings")) materialStack(put, lot); } else paintScaffold(put, lot, null, stage);
  for (const b of stood) put(b[0], b[1], b[2], b[3]);
}

/**
 * Pure function. What the non-model part of a building under way looks like with k blocks laid: "site" (stakes and rope, nothing built), "s1".."s3" (a scaffold stage), "stack" (the builders'
 * plank stack) or "down" (scaffold taken down, fittings). The lot has to be repainted when this changes and not when only blocks are added (the builders set those themselves).
 * @param {{phases: string[], tops: number[]}} model - modelOf result @param {number} k - blocks laid
 * @returns {string}
 * @example scaffoldKey({phases: ["footing", "walls"], tops: [0, 0, 3]}, 0) // "site"
 * @example scaffoldKey({phases: ["footing", "walls"], tops: [0, 0, 3]}, 1) // "stack"
 * @example scaffoldKey({phases: ["footing", "fittings"], tops: [0, 0, 3]}, 1) // "down"
 */
export function scaffoldKey(model, k) {
  if (k === 0) return "site";
  const stage = scaffoldStage(model.tops[k], model.phases[k]);
  if (stage > 0) return "s" + stage;
  return SCAFFOLD_DOWN_PHASES.has(model.phases[k] ?? "fittings") ? "down" : "stack";
}

/**
 * Query. The work face of a building under way, for the people who build it: how many blocks stand of how many, the next block to lay, the cell outside the lot to stand on to lay it, the plank stack to fetch from,
 * and the height of the deck to stand on (the floor level when no scaffold is up).
 *
 * @param {{biome: string}} town @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} name @param {number} pct
 * @returns {{placed: number, total: number, next: number[]|null, phase: string|null, stand: number[], standY: number, pile: number[]}} next [x, y, z] (null when all stand), stand [x, z], pile [x, z]
 * @example siteOf({biome: "plains"}, {x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "house", 0).placed // 0
 */
export function siteOf(town, lot, name, pct) {
  const model = modelOf(town, lot, name), k = placedAt(model.blocks.length, pct), next = model.blocks[k] ?? null;
  const stage = scaffoldStage(model.tops[k], model.phases[k]), standY = GROUND_Y + 1 + [0, TRESTLE_DECK, LIFT_DECK[0], LIFT_DECK[1]][stage];
  const near = next ? standCell(lot, next[0], next[2]) : [lot.x0 - 1, lot.z0 - 1];
  return {placed: k, total: model.blocks.length, next: next ? next.slice(0, 3) : null, phase: model.phases[k] ?? null, stand: near, standY, pile: [lot.x0 + 2, lot.z0 + 2]};
}

/**
 * Pure function. The cell in the margin ring round a lot nearest to a block [x, z] of the building.
 * @example standCell({x0: 0, z0: 0, x1: 6, z1: 6}, 3, 6) // [3, 7]
 * @example standCell({x0: 0, z0: 0, x1: 6, z1: 6}, 0, 2) // [-1, 2]
 */
export function standCell({x0, z0, x1, z1}, x, z) {
  const gaps = [[x - x0, [x0 - 1, z]], [x1 - x, [x1 + 1, z]], [z - z0, [x, z0 - 1]], [z1 - z, [x, z1 + 1]]];
  return gaps.reduce((best, g) => (g[0] < best[0] ? g : best))[1];
}
