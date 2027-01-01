/**
 * Logs by hand: the way a player with no axe gets wood (main's ruling, not approved by the owner: a thing a player gets with his own hands, and no seller, he gets himself).
 * Without an axe a log is only a block that breaks (blockwork.js fellsOnBreak): the player breaks the foot of a trunk and the logs above it one by one at his bare-hand break time, and the logs drop.
 * The tree does not fall. He picks the logs up where they lie. Stone is different: a block of stone breaks only with a pick (items.js), so a pickless player gets no rubble by hand;
 * a farmer's rubble comes from his crates, a loose heap or a purchase, and his hoe is a wooden one when that fails (farm/hoechain.js).
 *
 * Glossary: foot = the lowest log of a trunk; trunk cells = the logs of one trunk above its foot, bottom to top.
 */
import {ActorRefusal} from "../actor/actor.js";
import {dropCellNear, madeSince, pickUp, SETTLE_SLACK} from "../actor/errands.js";
import {PICKUP_DELAY} from "../droplist.js";

/**
 * Pure function. The cells of a trunk to break for `logs` logs: from the foot up, while a log stands there.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell
 * @param {(id: number) => boolean} isLog
 * @param {{x: number, y: number, z: number}} foot - the lowest log
 * @param {number} logs - logs wanted
 * @returns {Array<{x: number, y: number, z: number}>} fewer than `logs` when the trunk is shorter
 *
 * @example trunkCells((x, y, z) => (y < 4 ? 1 : 0), id => id === 1, {x: 5, y: 1, z: 5}, 2) // [{x: 5, y: 1, z: 5}, {x: 5, y: 2, z: 5}]
 * @example trunkCells((x, y, z) => (y < 2 ? 1 : 0), id => id === 1, {x: 5, y: 1, z: 5}, 3) // [{x: 5, y: 1, z: 5}] (only one log stands)
 */
export function trunkCells(get, isLog, foot, logs) {
  const cells = [];
  for (let y = foot.y; cells.length < logs && isLog(get(foot.x, y, foot.z)); y++) cells.push({x: foot.x, y, z: foot.z});
  return cells;
}

/**
 * Pure function. Game seconds the by-hand rung takes for `logs` logs: the walk to the tree and back, the logs broken one by one with the bare hands, and the wait for the drops to settle once. What a person waits for a purchase at most
 * (he would not wait longer for the market than the logs cost him by hand; invented, not approved by the owner).
 *
 * @param {{distance: number, logs: number, walkSpeed: number, secondsPerLog: number, settle: number}} o - distance in blocks to the tree, walkSpeed in blocks a second
 * @returns {number}
 *
 * @example handRouteSeconds({distance: 100, logs: 2, walkSpeed: 4, secondsPerLog: 3, settle: 1}) // 57 (50 s there and back at 4 blocks a second, 6 s of breaking, 1 s settling)
 * @example handRouteSeconds({distance: 0, logs: 1, walkSpeed: 4, secondsPerLog: 3, settle: 1}) // 4 (the tree stands at his feet)
 */
export const handRouteSeconds = ({distance, logs, walkSpeed, secondsPerLog, settle}) => 2 * distance / walkSpeed + logs * secondsPerLog + settle;

/**
 * Pure function. Whether the land under a tree plot is not loaded: the world answers a negative id for a cell of a column that is not ready (world.js getBlock), so no villager can tell a tree from no tree there.
 * @param {(x: number, y: number, z: number) => number} get @param {{x: number, z: number, h: number}} tree - a plot (painter's tree or grove plot) @returns {boolean}
 * @example isUnloaded(() => -1, {x: 5, z: 5, h: 40}) // true
 * @example isUnloaded(() => 0, {x: 5, z: 5, h: 40}) // false
 */
export const isUnloaded = (get, tree) => get(tree.x, tree.h + 1, tree.z) < 0;

/**
 * Pure function. The last place on the straight line from `from` toward `to` whose column the world has loaded (getBlock >= 0): where a walk toward something on unloaded land can still go.
 * Hard technical reason: a column that answers -1 has no ground to stand on, so the walk cannot go on past it (bodies.js refuses a spot on such land).
 * @param {(x: number, y: number, z: number) => number} get @param {{x: number, z: number}} from - where the walk starts (loaded) @param {{x: number, z: number}} to - the far spot @param {number} y - a height to read the columns at
 * @returns {{x: number, z: number}|null} the cell centre of the last loaded column on the line; null when the first column on the line is not loaded (no step can be made)
 * @example loadedEdgeToward((x, y, z) => (x > 10 ? -1 : 0), {x: 0.5, z: 0.5}, {x: 100.5, z: 0.5}, 40) // {x: 10.5, z: 0.5}
 * @example loadedEdgeToward(() => -1, {x: 0.5, z: 0.5}, {x: 9.5, z: 0.5}, 40) // null
 */
export function loadedEdgeToward(get, from, to, y) {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z));
  let last = null;
  for (let i = 1; i <= steps; i++) {
    const x = from.x + (to.x - from.x) * i / steps, z = from.z + (to.z - from.z) * i / steps;
    if (get(Math.floor(x), y, Math.floor(z)) < 0) break;
    last = {x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5};
  }
  return last;
}

/**
 * Pure function. Whether two sets hold the same keys: two tree searches that skip the same keys, over the same world, give the same answer.
 * @param {Set<string>} a @param {Set<string>} b @returns {boolean}
 * @example sameKeys(new Set(["far1,2", "far3,4"]), new Set(["far3,4", "far1,2"])) // true
 * @example sameKeys(new Set(["far1,2"]), new Set(["far1,2", "far3,4"])) // false
 */
export const sameKeys = (a, b) => a.size === b.size && [...a].every(key => b.has(key));

/**
 * Pure function. Whether every column a feller could stand in to reach a cell answers a block id (>= 0): the square of columns within `span` of the cell. Hard technical reason: a column the world has not loaded answers -1,
 * has no ground to stand on and no route through it, so a tree whose standing columns are partly unloaded cannot be walked to or cut (the errand would fail "no place to stand within reach"). It says nothing about where the player is.
 * @param {(x: number, y: number, z: number) => number} get @param {{x: number, y: number, z: number}} cell - the cell to reach (a log of the foot) @param {number} span - columns round the cell a standing place may lie in
 * @returns {boolean}
 * @example standColumnsLoaded(() => 0, {x: 5, y: 40, z: 5}, 4) // true
 * @example standColumnsLoaded((x, y, z) => (x > 8 ? -1 : 0), {x: 5, y: 40, z: 5}, 4) // false (the column at x 9 is not loaded)
 */
export function standColumnsLoaded(get, cell, span) {
  for (let dx = -span; dx <= span; dx++) for (let dz = -span; dz <= span; dz++) if (get(cell.x + dx, cell.y, cell.z + dz) < 0) return false;
  return true;
}

/**
 * Pure function. The words of a tree search that found nothing: land that is not loaded is not "no tree stands" (a villager must not claim there are no trees where he cannot look).
 * @param {{unloaded?: number}} report - the search's report (tradeerrands.js farTree: `unloaded` counts the tree plots on unloaded land)
 * @returns {string}
 * @example noTreeWords({unloaded: 3}) // "the land out there is not loaded yet"
 * @example noTreeWords({}) // "no tree stands within reach"
 */
export const noTreeWords = report => report.unloaded ? "the land out there is not loaded yet" : "no tree stands within reach";

/** Blocks of head room a standing body needs over the cell it stands in (the body box is 1.8 high: the cell and the one above it must be free). */
const HEAD_ROOM_CELLS = 2;

/**
 * Pure function. The leaf blocks that stand in the head room of a cell (the cell and the one above it): what a player breaks to stand where a canopy leaves no room.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell
 * @param {(id: number) => boolean} isLeaf
 * @param {{x: number, y: number, z: number}} cell - the cell to stand in
 * @returns {Array<{x: number, y: number, z: number}>} leaf cells, lowest first
 *
 * @example leavesOver((x, y, z) => (y === 6 ? 9 : 0), id => id === 9, {x: 1, y: 5, z: 1}) // [{x: 1, y: 6, z: 1}]
 * @example leavesOver(() => 0, id => id === 9, {x: 1, y: 5, z: 1}) // []
 */
export const leavesOver = (get, isLeaf, cell) => Array.from({length: HEAD_ROOM_CELLS}, (_, i) => ({x: cell.x, y: cell.y + i, z: cell.z})).filter(c => isLeaf(get(c.x, c.y, c.z)));

/** Levels of a trunk cell (the cell and the one above it) whose neighbouring leaves hem a body in: the eye of a standing body is at the level above the cell's own, so a leaf there stands in the line of sight to the trunk. */
const HUG_LEVELS = 2;

/**
 * Pure function. The leaf blocks that hug a trunk cell: the eight columns round it, at the cell's level and the one above. A short trunk with a canopy down to its foot has no spot from which the foot is in sight
 * (every sight line passes a leaf), so a player breaks those leaves first.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell
 * @param {(id: number) => boolean} isLeaf
 * @param {{x: number, y: number, z: number}} cell - a trunk cell
 * @returns {Array<{x: number, y: number, z: number}>} leaf cells, lowest first
 *
 * @example leavesAround((x, y, z) => (y === 6 && x === 4 ? 9 : 0), id => id === 9, {x: 5, y: 5, z: 5}) // [{x: 4, y: 6, z: 4}, {x: 4, y: 6, z: 5}, {x: 4, y: 6, z: 6}]
 * @example leavesAround(() => 0, id => id === 9, {x: 5, y: 5, z: 5}) // []
 */
export const leavesAround = (get, isLeaf, cell) => Array.from({length: HUG_LEVELS}, (_, i) => i).flatMap(up => [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dz => ({x: cell.x + dx, y: cell.y + up, z: cell.z + dz}))))
  .filter(c => (c.x !== cell.x || c.z !== cell.z) && isLeaf(get(c.x, c.y, c.z)));

/**
 * Command (the steps read and change the world when they run). Errand steps that break `logs` logs of one trunk with the bare hands and pick the drops up.
 * Refuses in words when fewer logs than wanted came into the pack.
 *
 * @param {object} o
 * @param {Array<{x: number, y: number, z: number}>} o.cells - trunk cells to break, bottom first (trunkCells)
 * @param {(cell) => Array} o.near - walk steps to within reach of a cell
 * @param {(cell) => Array} o.onto - walk steps onto a cell
 * @param {string} [o.goods] - the spec counted in the pack
 * @param {(cell) => Array} [o.leaves] - leaf cells in a cell's head room (leavesOver): a drop he cannot stand beside is first cleared of them by hand
 * @param {(cell) => Array} [o.hug] - leaf cells hugging a trunk cell (leavesAround): when no spot has the trunk cell in sight they are broken by hand first (each one optional: a leaf out of reach is skipped)
 * @param {(text: string) => void} [o.say] - says a line on his card
 * @returns {Array} errand steps
 *
 * @example handLogSteps({cells: [{x: 5, y: 1, z: 5}], near: c => [], onto: c => []}).map(s => s.label)[0] // "note what lies here"
 */
export function handLogSteps({cells, near, onto, goods = "#log", leaves = () => [], hug = () => [], say = () => {}}) {
  let before = new Map(), packBefore = 0;
  const wanted = (a, d) => a.inv.matches(d.stack.id, goods) && (a.pickTag() === null || d.tag === a.pickTag()); // only the goods he came for (not the sticks and acorns of the leaves he broke) and, as the actor's pick-up takes only his own tag, only drops of his own tag (not a neighbour's logs that lie within the errand's time)
  const skipped = new Set(), cleared = new Set(), keyOf = c => `${c.x},${c.y},${c.z}`, cellOfDrop = d => ({x: Math.floor(d.body.x), y: Math.floor(d.body.y), z: Math.floor(d.body.z)});
  const gather = {label: "pick up the logs", steps: a => {
    const work = madeSince(before), at = dropCellNear(a.realm.drops, {x: a.body.x, z: a.body.z}, d => work(d) && wanted(a, d) && !skipped.has(keyOf(cellOfDrop(d))));
    if (!at) return [];
    if (onto(at)[0]?.walk?.(a) !== null) return [...onto(at), {label: "pick it up", job: pickUp}, gather]; // a spot beside it
    const clear = cleared.has(keyOf(at)) ? [] : leaves(at);
    cleared.add(keyOf(at));
    if (clear.length) { say("the log lies under leaves with no room to stand: breaks them by hand"); return [...clear.flatMap(c => [...near(c), {label: `break the leaves at ${c.x},${c.y},${c.z} by hand`, job: b => b.breakJob(c)}]), gather]; }
    skipped.add(keyOf(at)); say("cannot get to a log that lies out of reach: leaves it"); // the drop is left, not the errand failed
    return [gather];
  }};
  const clearHugging = (cell, a) => { // no spot has the trunk cell in sight: the leaves hugging it go first (a leaf he cannot reach is skipped; if the trunk is still out of sight the walk to it refuses in words)
    const clear = hug(cell);
    if (clear.length) say("the trunk is hemmed in by leaves with no spot to see it from: breaks them by hand");
    return [...clear.flatMap(c => [...near(c), {label: `break the leaves at ${c.x},${c.y},${c.z} by hand`, job: b => b.breakJob(c)}].map(s => ({...s, optional: true}))), ...near(cell)];
  };
  return [
    {label: "note what lies here", job: a => ({verb: "check", seconds: 0, finish: () => { before = new Map(a.realm.drops.list.map(d => [d, d.stack.n])); packBefore = a.count(goods); return {}; }})},
    ...cells.flatMap(cell => [{label: `get at the log at ${cell.x},${cell.y},${cell.z}`, steps: a => near(cell)[0]?.walk?.(a) !== null ? near(cell) : clearHugging(cell, a)}, {label: `break the log at ${cell.x},${cell.y},${cell.z} by hand`, job: a => a.breakJob(cell)}]),
    {label: "wait for the logs to settle", job: () => ({verb: "wait", seconds: PICKUP_DELAY + SETTLE_SLACK, finish: () => ({})})},
    gather,
    {label: "count the logs", job: a => ({verb: "check", seconds: 0, finish: () => {
      const got = a.count(goods) - packBefore;
      if (got < cells.length) throw new ActorRefusal(`picked up ${got} of the ${cells.length} logs he broke${skipped.size ? ` (${skipped.size} lay out of reach)` : ""}`); // the errand is refused at its end, after the drops he could reach were taken: a caller that skips a failed tree (pitdig.js, tradeerrands.js) needs the refusal, or it sends him to the same broken tree again
      return {};
    }})},
  ];
}
