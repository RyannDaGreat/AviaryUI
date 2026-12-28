/**
 * Path planner shared by the Ages playtests: the page-side walker (nav.js) and the node-side reachability check (tests/ages_reach.mjs).
 * It plans over the REAL collision boxes the game's physics uses (`boxesIn`), so slabs, fences, doors and blocks placed by machines count.
 * A world here is any object with `getBlock(x, y, z)`.
 */

/** Player body size (player.js PLAYER) and the highest ledge a jump clears (a jump rises 1.54 blocks; a margin is kept). */
const WIDTH = 0.6, HEIGHT = 1.8, MAX_STEP_UP = 1.1, MAX_DROP = 4;
/** Skin so a box that only touches the body does not count as overlapping. */
const SKIN = 0.02;
/** Upper bound of search nodes before the planner gives up (a search for an unreachable target ends here). */
const MAX_NODES = 400000;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const groundKey = (x, z, level) => `${x},${z},${Math.round(level * 2)}`;
const nodeKey = n => n.ladder ? `L${n.x},${n.z},${n.level}` : groundKey(n.x, n.z, n.level);

/** Command. Binary min-heap push on `f`. */
function heapPush(heap, item) {
  heap.push(item);
  for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
}
/** Command. Binary min-heap pop on `f`. */
function heapPop(heap) {
  const top = heap[0], last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].f < heap[m].f) m = l; if (r < heap.length && heap[r].f < heap[m].f) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
  }
  return top;
}

/**
 * Query. Makes a planner over a physics module (`boxesIn`) and the block table.
 *
 * @param {{boxesIn: Function}} physics - src/game/physics.js
 * @param {Array<{climb?: boolean}>} blocks - the block definitions by id
 * @param {number} [maxNodes] - search budget (a flood of open ground needs more than the default)
 * @returns {{plan: Function, levels: Function}}
 */
export function makePlanner(physics, blocks, maxNodes = MAX_NODES) {
  const boxes = [];

  /** Query. Whether the body box (centre x, z; feet at y) is free of collision boxes. */
  function fits(world, x, y, z) {
    const lo = [x - WIDTH / 2, y, z - WIDTH / 2], hi = [x + WIDTH / 2, y + HEIGHT, z + WIDTH / 2];
    physics.boxesIn(world, lo, hi, boxes);
    for (const b of boxes) if (b[0] < hi[0] - SKIN && b[3] > lo[0] + SKIN && b[1] < hi[1] - SKIN && b[4] > lo[1] + SKIN && b[2] < hi[2] - SKIN && b[5] > lo[2] + SKIN) return false;
    return true;
  }

  /** Query. Standing levels (feet y) a body can have in a column cell between `from` and `to`: tops of collision boxes under the footprint with room above. */
  function levels(world, x, z, from, to) {
    const cx = x + 0.5, cz = z + 0.5, lo = [cx - WIDTH / 2, from - 1, cz - WIDTH / 2], hi = [cx + WIDTH / 2, to, cz + WIDTH / 2];
    physics.boxesIn(world, lo, hi, boxes);
    const tops = new Set();
    for (const b of boxes) if (b[4] >= from && b[4] <= to && b[0] < hi[0] - SKIN && b[3] > lo[0] + SKIN && b[2] < hi[2] - SKIN && b[5] > lo[2] + SKIN) tops.add(Math.round(b[4] * 16) / 16);
    return [...tops].filter(t => fits(world, cx, t + 0.001, cz) && !wet(world, x, t, z)).sort((a, b) => a - b);
  }

  /** Query. Whether a body standing with its feet at `y` in column (x, z) is in a liquid: the planner keeps to dry ground, as a puzzle walker does (swimming is how a test falls in the lake and drowns). */
  const wet = (world, x, y, z) => { const id = world.getBlock(x, Math.floor(y + 0.01), z); return id > 0 && !!blocks[id].liquid; };
  const isClimb = (world, x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 && blocks[id].climb === true; };

  /**
   * Query. A path of nodes {x, z, level, ladder} from `from` to the target column (and standing level when given), or {path: null, nearest}
   * when there is none. Moves: a step to a side column up to MAX_STEP_UP higher or MAX_DROP lower, and ladders.
   *
   * @param {object} world - {getBlock}
   * @param {{x: number, z: number, level: number}} from
   * @param {{x: number, z: number, level?: number}} to
   */
  function plan(world, from, to) {
    const best = new Map(), parent = new Map(), heap = [];
    const h = n => Math.hypot(n.x - to.x, n.z - to.z) + (to.level === undefined ? 0 : Math.abs(n.level - to.level) * 0.5);
    const push = (n, g0, par) => { const k = nodeKey(n); if (best.has(k) && best.get(k) <= g0) return; best.set(k, g0); parent.set(k, par); heapPush(heap, {n, g: g0, f: g0 + h(n), k}); };
    push(from, 0, null);
    let nearest = from, nearestD = h(from), nodes = 0;
    const goal = n => n.x === to.x && n.z === to.z && (to.level === undefined || Math.abs(n.level - to.level) <= MAX_STEP_UP);
    while (heap.length) {
      const {n, g: g0, k} = heapPop(heap);
      if (g0 > best.get(k)) continue;
      if (++nodes > maxNodes) break;
      if (goal(n)) return {path: rebuild(k, parent, n), nodes};
      const d = h(n); if (d < nearestD) { nearestD = d; nearest = n; }
      if (n.ladder) {
        for (const dy of [1, -1]) if (isClimb(world, n.x, n.level + dy, n.z)) push({...n, level: n.level + dy}, g0 + 1, {k, n});
        for (const [dx, dz] of DIRS) for (const L of levels(world, n.x + dx, n.z + dz, n.level - 0.2, n.level + MAX_STEP_UP)) push({x: n.x + dx, z: n.z + dz, level: L}, g0 + 1.2, {k, n});
        continue;
      }
      for (const [dx, dz] of DIRS) {
        const nx = n.x + dx, nz = n.z + dz;
        for (const L of levels(world, nx, nz, n.level - MAX_DROP, n.level + MAX_STEP_UP)) push({x: nx, z: nz, level: L}, g0 + 1 + Math.abs(L - n.level) * 0.3, {k, n});
        const fy = Math.floor(n.level + 0.01);
        if (isClimb(world, nx, fy, nz)) push({x: nx, z: nz, level: fy, ladder: true}, g0 + 1, {k, n});
      }
      for (const [dx, dz] of DIAGONALS) { // a diagonal step cuts the corner: both cells beside the corner must let the body through at the higher of the two levels
        const nx = n.x + dx, nz = n.z + dz;
        for (const L of levels(world, nx, nz, n.level - MAX_DROP, n.level + MAX_STEP_UP)) {
          const y = Math.max(L, n.level) + 0.001;
          if (fits(world, n.x + dx + 0.5, y, n.z + 0.5) && fits(world, n.x + 0.5, y, n.z + dz + 0.5)) push({x: nx, z: nz, level: L}, g0 + 1.45 + Math.abs(L - n.level) * 0.3, {k, n});
        }
      }
    }
    return {path: null, nearest, nodes, visited: best};
  }

  return {plan, levels};
}

/** Query. The node list from the parent links. */
function rebuild(k, parent, last) {
  const nodes = [last];
  for (let p = parent.get(k); p; p = parent.get(p.k)) nodes.unshift(p.n);
  return nodes;
}
