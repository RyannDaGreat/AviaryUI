/**
 * A* over miner nodes (moves.js): the cheapest list of moves, with the blocks each breaks and places, from a start node to any node a goal function accepts.
 * Pure: it reads the grid through ctx and never changes it; the caller carries the plan out (headless runner or a body) and searches again.
 */
import {Heap} from "../walk.js";
import {movesFrom, nodeKey, T} from "./moves.js";

/**
 * Largest number of nodes one search expands. Hard reasons: a search must end at all in a grid with no way to the goal, and it costs CPU time: measured 88 microseconds per node in node on this
 * machine (agents/.scratchpad/dig1/scratchpad2.mjs, 60,000 nodes = 5.3 s), so 20,000 nodes is about 1.8 s. That is fine once per gallery leg for the headless runner; a watched miner in the browser must run the
 * search sliced over frames (not built yet). When it is hit the miner logs "search budget reached" and plans again inside a smaller box (miner.js planTo).
 */
export const MAX_NODES = 20000;
/**
 * Weight on the heuristic (weighted A*: the plan may cost up to this times the best, in return for far fewer nodes searched; Baritone does the same). Invented, not approved by owner:
 * without it a goal 20 blocks off through rock exhausts MAX_NODES.
 */
export const HEURISTIC_WEIGHT = 2;

/**
 * Query. The cheapest plan from `start` to a node where `goal(node)` holds.
 * @param {object} ctx - see moves.js
 * @param {{x: number, y: number, z: number}} start
 * @param {(n: {x: number, y: number, z: number}) => boolean} goal
 * @param {{hint?: {x: number, y: number, z: number}, maxNodes?: number, within?: (n: object) => boolean}} [o] - `hint`: a point the goal lies near; the search leans to it (a block there costs at least a walking step); `within`: only nodes it accepts are used (a gallery is dug along its own line)
 * @returns {{ok: true, steps: object[], cost: number, nodes: number} | {ok: false, reason: "no route"|"budget", nodes: number}}
 * @example // on a flat stone floor, findPlan(ctx, {x: 0, y: 1, z: 0}, n => n.x === 3).steps.map(s => s.name) // ["traverse", "traverse", "traverse"]
 */
export function findPlan(ctx, start, goal, o = {}) {
  const maxNodes = o.maxNodes ?? MAX_NODES, hint = o.hint;
  const h = n => hint ? HEURISTIC_WEIGHT * (T.walk * (Math.abs(n.x - hint.x) + Math.abs(n.z - hint.z)) + T.fall * Math.abs(n.y - hint.y)) : 0; // a block of distance costs at least T.walk sideways, T.fall vertically
  const best = new Map([[nodeKey(start), 0]]), from = new Map(), heap = new Heap();
  heap.push({n: start, g: 0, f: h(start)});
  let nodes = 0;
  while (heap.size) {
    const cur = heap.pop(), key = nodeKey(cur.n);
    if (cur.g > best.get(key)) continue;
    if (goal(cur.n)) return {ok: true, steps: unwind(from, key), cost: cur.g, nodes};
    if (++nodes > maxNodes) return {ok: false, reason: "budget", nodes};
    for (const m of movesFrom(ctx, cur.n)) {
      if (o.within && !o.within(m.to)) continue;
      const k = nodeKey(m.to), g = cur.g + m.cost;
      if (g >= (best.get(k) ?? Infinity)) continue;
      best.set(k, g); from.set(k, {prev: key, move: m});
      heap.push({n: m.to, g, f: g + h(m.to)});
    }
  }
  return {ok: false, reason: "no route", nodes};
}

/** Pure function. The moves along the `from` links back to the start, in order. */
function unwind(from, key) {
  const steps = [];
  for (let l = from.get(key); l; l = from.get(l.prev)) steps.push(l.move);
  return steps.reverse();
}
