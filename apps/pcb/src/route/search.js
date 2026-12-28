/**
 * A* maze search over (layer, node, heading) states with 8 headings, so tracks run at 0, 45 and 90 degrees. Costs are in grid
 * steps. It is a Lee-style router: it finds the cheapest path from any source node to any target node, where cheap means short,
 * few bends, few vias and (softly) running in each layer's preferred direction.
 */

const HEADINGS = 8;
const NO_HEADING = HEADINGS;  // the state right after a start or a via: any first move is free of bend cost
const STATES_PER_NODE = HEADINGS + 1;
const DX = [1, 1, 0, -1, -1, -1, 0, 1];  // E, SE, S, SW, W, NW, N, NE (y grows down); neighbours differ by 45 degrees
const DY = [0, 1, 1, 1, 0, -1, -1, -1];
const DIAGONAL = Math.SQRT2;
const MAX_TURN = 2;  // a turn of 3 or 4 headings (135 or 180 degrees) makes an acute spike: never allowed
const MAX_HUBS = 12;  // target bounding boxes the heuristic checks per node; more are merged (a bigger box only lowers the estimate)
const INITIAL_HEAP = 1 << 16;
const REACH_CHECK_NODES = 0.125;  // after this many states per grid node (once), the search asks a cheap flood fill whether any target can be reached at all

/** Pure function. Number of 45-degree steps between two headings. @example turnSteps(0, 7) // 1 */
export const turnSteps = (a, b) => { const d = Math.abs(a - b); return Math.min(d, HEADINGS - d); };

/** A binary min-heap of (key, value) pairs in typed arrays. */
class Heap {
  constructor() { this.keys = new Float64Array(INITIAL_HEAP); this.vals = new Int32Array(INITIAL_HEAP); this.size = 0; }
  /** Command. Add a value with a key. */
  push(key, val) {
    if (this.size === this.keys.length) this.grow();
    let k = this.size++;
    const {keys, vals} = this;
    while (k > 0) {
      const parent = (k - 1) >> 1;
      if (keys[parent] <= key) break;
      keys[k] = keys[parent]; vals[k] = vals[parent]; k = parent;
    }
    keys[k] = key; vals[k] = val;
  }
  /** Command. Remove the smallest key; returns its value (read `lastKey` for the key). */
  pop() {
    const {keys, vals} = this;
    const top = vals[0];
    this.lastKey = keys[0];
    const key = keys[--this.size], val = vals[this.size];
    let k = 0;
    const half = this.size >> 1;
    while (k < half) {
      let child = 2 * k + 1;
      if (child + 1 < this.size && keys[child + 1] < keys[child]) child++;
      if (keys[child] >= key) break;
      keys[k] = keys[child]; vals[k] = vals[child]; k = child;
    }
    keys[k] = key; vals[k] = val;
    return top;
  }
  /** Command. Double the capacity. */
  grow() {
    const keys = new Float64Array(this.keys.length * 2), vals = new Int32Array(this.vals.length * 2);
    keys.set(this.keys); vals.set(this.vals);
    this.keys = keys; this.vals = vals;
  }
}

/**
 * Pure function. Reduce target boxes to at most MAX_HUBS by merging neighbours (in column order).
 * @param {number[][]} boxes [[i1, j1, i2, j2], ...] in grid cells
 * @example mergeHubs([[0, 0, 1, 1], [5, 5, 6, 6]]).length // 2
 */
export function mergeHubs(boxes) {
  if (boxes.length <= MAX_HUBS) return boxes;
  const sorted = [...boxes].sort((a, b) => a[0] - b[0]), size = Math.ceil(sorted.length / MAX_HUBS), out = [];
  for (let k = 0; k < sorted.length; k += size) {
    const chunk = sorted.slice(k, k + size);
    out.push([Math.min(...chunk.map(b => b[0])), Math.min(...chunk.map(b => b[1])), Math.max(...chunk.map(b => b[2])), Math.max(...chunk.map(b => b[3]))]);
  }
  return out;
}

/**
 * Command. Make a searcher for one grid. It owns big typed arrays (9 states per node per layer) that every search reuses.
 * @param {{nx: number, N: number}} grid
 * @param {number} layerCount copper layers in the stack (2 or 4)
 * @returns {{run: Function}}
 */
export function createSearcher(grid, layerCount) {
  const {nx, N} = grid;
  const total = N * layerCount * STATES_PER_NODE;
  const g = new Float32Array(total).fill(Infinity);
  const parent = new Int32Array(total);
  const closed = new Uint8Array(total);
  const seen = new Uint8Array(N * layerCount), queue = new Int32Array(N * layerCount);  // scratch for the reachability flood fill
  const goalCost = new Float32Array(N * layerCount).fill(-1);  // per (layer, node): cost of ending here, -1 when not a target
  const heap = new Heap();
  let touched = new Int32Array(INITIAL_HEAP), touchedCount = 0;
  const touch = s => { if (touchedCount === touched.length) { const bigger = new Int32Array(touched.length * 2); bigger.set(touched); touched = bigger; } touched[touchedCount++] = s; };
  const deltas = DX.map((dx, d) => DY[d] * nx + dx);
  const stepCost = DX.map((dx, d) => (dx !== 0 && DY[d] !== 0 ? DIAGONAL : 1));

  /**
   * Query (uses the searcher's scratch arrays, leaves them clean). Cheapest path from any source to any target.
   * @param {object} job
   * @param {number} job.net net number (its own copper is passable)
   * @param {Uint16Array[]} job.fix per layer: static blocked mask for this track width
   * @param {Uint16Array[]} job.dyn per layer: routed-so-far blocked mask for this track width
   * @param {boolean} [job.ignoreDyn] pretend nothing has been routed yet (used to find what blocks a net)
   * @param {Uint16Array[]} job.viaFix per layer: static blocked mask for a via
   * @param {Uint16Array[]} job.viaDyn per layer: routed-so-far blocked mask for a via
   * @param {Uint8Array} job.noVia nodes where no via may stand
   * @param {boolean[]} job.allowed layers a track may run on
   * @param {boolean[]} job.horizontal per layer: preferred direction is horizontal (else vertical)
   * @param {{ls: number, cost: number}[]} job.sources start states: ls = layer * N + node, cost in steps
   * @param {{ls: number, cost: number}[]} job.targets
   * @param {Int32Array[]} job.areas node lists that are targets at cost 0 (copper pours), as ls values
   * @param {number[][]} job.hubs bounding boxes [i1, j1, i2, j2] of the targets, for the heuristic
   * @param {{via: number, bend: number, against: number}} job.costs steps
   * @returns {{path: number[]|null, expansions: number}} path is a list of ls values from a source to a target
   */
  function run(job) {
    const {net, fix, dyn, viaFix, viaDyn, noVia, allowed, horizontal, costs} = job;
    const hubs = mergeHubs(job.hubs);
    const ignoreDyn = !!job.ignoreDyn;
    const goalList = [];
    for (const area of job.areas) for (let k = 0; k < area.length; k++) goalCost[area[k]] = 0;
    for (const t of job.targets) { const best = goalCost[t.ls]; if (best < 0 || t.cost < best) { goalCost[t.ls] = t.cost; goalList.push(t.ls); } }
    const passable = (layer, cell) => { const a = fix[layer][cell]; if (a !== 0 && a !== net) return false; if (ignoreDyn) return true; const b = dyn[layer][cell]; return b === 0 || b === net; };
    const viaAllowed = cell => {
      if (noVia[cell]) return false;
      for (let q = 0; q < layerCount; q++) {
        const a = viaFix[q][cell]; if (a !== 0 && a !== net) return false;
        if (!ignoreDyn) { const b = viaDyn[q][cell]; if (b !== 0 && b !== net) return false; }
      }
      return true;
    };
    const weight = costs.weight;
    const estimate = (i, j) => {
      let best = Infinity;
      for (const [i1, j1, i2, j2] of hubs) {
        const ex = Math.max(i1 - i, 0, i - i2), ey = Math.max(j1 - j, 0, j - j2);
        const e = Math.max(ex, ey) + (DIAGONAL - 1) * Math.min(ex, ey);
        if (e < best) best = e;
      }
      return weight * best;
    };
    const set = (s, cost, from) => { if (g[s] === Infinity) touch(s); g[s] = cost; parent[s] = from; };
    for (const src of job.sources) {
      const layer = (src.ls / N) | 0, cell = src.ls - layer * N;
      if (!allowed[layer] || !passable(layer, cell)) continue;
      const s = src.ls * STATES_PER_NODE + NO_HEADING;
      if (src.cost >= g[s]) continue;
      set(s, src.cost, -1);
      heap.push(src.cost + estimate(cell % nx, (cell / nx) | 0), s);
    }
    /** Query. Whether any target is reachable from a source, ignoring headings, costs and the turn limit (so "no" is certain). */
    const reachable = () => {
      seen.fill(0);
      let head = 0, tail = 0;
      for (const src of job.sources) {
        const layer = (src.ls / N) | 0, cell = src.ls - layer * N;
        if (allowed[layer] && passable(layer, cell) && !seen[src.ls]) { seen[src.ls] = 1; queue[tail++] = src.ls; }
      }
      while (head < tail) {
        const ls = queue[head++], layer = (ls / N) | 0, cell = ls - layer * N;
        if (goalCost[ls] >= 0) return true;
        if (!allowed[layer]) continue;
        for (let d = 0; d < HEADINGS; d++) {
          const next = ls + deltas[d];
          if (!seen[next] && passable(layer, cell + deltas[d])) { seen[next] = 1; queue[tail++] = next; }
        }
        if (!viaAllowed(cell)) continue;
        for (let q = 0; q < layerCount; q++) {
          const other = q * N + cell;
          if (!seen[other] && (allowed[q] || goalCost[other] >= 0) && passable(q, cell)) { seen[other] = 1; queue[tail++] = other; }
        }
      }
      return false;
    };
    const reachCheckAt = Math.floor(REACH_CHECK_NODES * N);
    let expansions = 0, found = -1;
    const virtualBase = total;  // a heap value >= total means "finish at the real state value - total"
    while (heap.size) {
      const s = heap.pop();
      if (s >= virtualBase) { found = s - virtualBase; break; }
      if (closed[s]) continue;
      closed[s] = 1;
      if (++expansions === reachCheckAt && !reachable()) break;
      const heading = s % STATES_PER_NODE, ls = (s - heading) / STATES_PER_NODE;
      const layer = (ls / N) | 0, cell = ls - layer * N;
      const gs = g[s];
      if (goalCost[ls] >= 0) heap.push(gs + goalCost[ls], virtualBase + s);
      if (!allowed[layer]) continue;  // a layer tracks may not use (a plane): a via may land there, but the route ends
      const i = cell % nx, j = (cell / nx) | 0;
      const against = horizontal[layer] ? [2, 6] : [0, 4];
      for (let d = 0; d < HEADINGS; d++) {
        let turn = 0;
        if (heading !== NO_HEADING) { turn = turnSteps(heading, d); if (turn > MAX_TURN) continue; }
        const next = cell + deltas[d];
        if (!passable(layer, next)) continue;
        const cost = gs + stepCost[d] + turn * costs.bend + (d === against[0] || d === against[1] ? costs.against : 0);
        const ns = (layer * N + next) * STATES_PER_NODE + d;
        if (cost >= g[ns]) continue;
        set(ns, cost, s);
        heap.push(cost + estimate(i + DX[d], j + DY[d]), ns);
      }
      if (!viaAllowed(cell)) continue;
      for (let q = 0; q < layerCount; q++) {
        if (q === layer || (!allowed[q] && goalCost[q * N + cell] < 0) || !passable(q, cell)) continue;
        const cost = gs + costs.via, ns = (q * N + cell) * STATES_PER_NODE + NO_HEADING;
        if (cost >= g[ns]) continue;
        set(ns, cost, s);
        heap.push(cost + estimate(i, j), ns);
      }
    }
    let path = null;
    if (found >= 0) {
      path = [];
      for (let s = found; s >= 0; s = parent[s]) path.push((s - (s % STATES_PER_NODE)) / STATES_PER_NODE);
      path.reverse();
    }
    for (let k = 0; k < touchedCount; k++) { g[touched[k]] = Infinity; closed[touched[k]] = 0; }
    touchedCount = 0;
    heap.size = 0;
    for (const ls of goalList) goalCost[ls] = -1;
    for (const area of job.areas) for (let k = 0; k < area.length; k++) goalCost[area[k]] = -1;
    return {path, expansions};
  }
  return {run};
}
