/**
 * Changing a cube world's chart while the world runs (cube.js explains charts). When the player walks onto another face the chart is
 * re-centred there; near the player nothing changes, far away some columns now show other parts of the cube. This module finds those columns
 * and regenerates them, moves saved edits to where the new chart lays their cells, and moves assemblies (a parked ship) the same way.
 *
 * Job results already on their way for a forgotten column may land after the new job's result (another worker can be faster); `ChartChange`
 * forgets such columns once more when the workers are idle, so stale land never stays.
 */
import {CS, colIndex} from "../constants.js";
import {columnKey, columnFromKey} from "../world.js";
import {locate, moveBetween, chartToExtra} from "./cube.js";
import {quatFromYaw} from "../assembly/math.js";

/** Pure function. Whether two charts lay a chart cell on the same cube cell, turned the same way. */
function sameCell(a, b, x, z) {
  const p = locate(a, x + 0.5, z + 0.5), q = locate(b, x + 0.5, z + 0.5);
  return p.face === q.face && Math.abs(p.u - q.u) < 1e-6 && Math.abs(p.v - q.v) < 1e-6 && p.rot === q.rot;
}

/**
 * Pure function. Whether a whole column shows the same land under two charts. Region borders of a chart are lines through face corners,
 * which lie on column corners, so a column that changes changes at one of its corner cells (or its middle, checked for safety).
 *
 * @example // columnSame(chartA, chartA, 3, 4) === true
 */
export function columnSame(a, b, cx, cz) {
  const x0 = cx * CS, z0 = cz * CS, L = CS - 1;
  return [[0, 0], [L, 0], [0, L], [L, L], [CS / 2, CS / 2]].every(([dx, dz]) => sameCell(a, b, x0 + dx, z0 + dz));
}

/**
 * Pure function. Saved edits (world.js format: column key -> cell index -> block id) moved from one chart to another: each edited cell keeps its
 * place on the cube. Cells whose column shows the same land under both charts are kept as they are.
 *
 * @param {Map<number, Map<number, number>>} edits
 * @param {object} from @param {object} to - charts
 * @returns {Map<number, Map<number, number>>}
 */
export function remapEdits(edits, from, to) {
  const out = new Map();
  const putCell = (x, y, z, id) => {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = columnKey(cx, cz);
    if (!out.has(key)) out.set(key, new Map());
    out.get(key).set(colIndex(x - cx * CS, y, z - cz * CS), id);
  };
  for (const [key, cells] of edits) {
    const [cx, cz] = columnFromKey(key);
    if (columnSame(from, to, cx, cz)) { if (!out.has(key)) out.set(key, new Map()); for (const [i, id] of cells) out.get(key).set(i, id); continue; }
    for (const [i, id] of cells) {
      const y = Math.floor(i / (CS * CS)), rest = i - y * CS * CS, lz = Math.floor(rest / CS), lx = rest - lz * CS; // a cube world has no cells under y = 0, so i >= 0
      const m = moveBetween(from, to, cx * CS + lx + 0.5, cz * CS + lz + 0.5);
      putCell(Math.floor(m.x), y, Math.floor(m.z), id);
    }
  }
  return out;
}

/**
 * Command. Drops loaded columns from a world as if they had gone out of range (they regenerate on the next update), with the creatures and drops
 * standing in them.
 *
 * @param {object} g - the Game
 * @param {object[]} cols - Column objects of g.world
 */
export function forgetColumns(g, cols) {
  const w = g.world, gone = new Set(cols.map(c => columnKey(c.cx, c.cz)));
  for (const col of cols) {
    w.columns.delete(columnKey(col.cx, col.cz));
    for (const fn of w.listeners.unload) fn(col);
  }
  w.lastLookup = {key: NaN, col: null};
  w.cullVersion++;
  const inGone = b => gone.has(columnKey(Math.floor(b.x / CS), Math.floor(b.z / CS)));
  for (const m of [...g.mobs.list]) if (!m.friend && inGone(m.body)) g.mobs.remove(m);
  for (const d of [...g.drops.list]) if (inGone(d.body)) g.drops.remove(d);
}

/** Tracks one chart change until its stale job results can no longer land. */
export class ChartChange {
  /**
   * Command. Applies a new chart to the running world: extras (so jobs and saves carry it), the main thread's terrain, saved edits, changed
   * columns, assemblies. Returns the change, whose `settle()` the runtime calls each frame until it returns true.
   *
   * @param {object} g - the Game
   * @param {object} from @param {object} to - the old and the new chart
   * @param {{all?: boolean}} [o] - all: forget every loaded column (a jump to another place of the cube)
   */
  constructor(g, from, to, {all = false} = {}) {
    this.g = g;
    const w = g.world;
    const extras = [...(w.extras ?? []).filter(e => e.kind !== "cube_chart"), chartToExtra(to)];
    w.extras = extras; g.spec.extras = extras;
    w.terrain.chart = to;
    const edits = remapEdits(w.edits, from, to);
    w.edits.clear(); for (const [k, v] of edits) w.edits.set(k, v); // the same Map object: the save snapshot and the multiplayer code hold it
    const changed = [...w.columns.values()].filter(c => all || !columnSame(from, to, c.cx, c.cz));
    this.inFlight = changed.filter(c => c.requested && !c.ready).map(c => [c.cx, c.cz]);
    forgetColumns(g, changed);
    for (const asm of g.assemblies?.list ?? []) {
      if (asm.owner) continue;
      const m = moveBetween(from, to, asm.pos[0], asm.pos[2], asm.yaw);
      if (Math.abs(m.x - asm.pos[0]) < 1e-9 && Math.abs(m.z - asm.pos[2]) < 1e-9 && Math.abs(m.yaw - asm.yaw) < 1e-9) continue;
      asm.setPose([m.x, asm.pos[1], m.z], quatFromYaw(m.yaw));
      if (asm.controller?.yaw !== undefined) asm.controller.yaw = m.yaw;
    }
    this.changed = changed.length;
  }

  /** Command. Once the workers are idle, forgets again the columns that were being generated during the change. True when done. */
  settle() {
    const w = this.g.world;
    if (!this.inFlight.length) return true;
    if (w.stats.pending > 0) return false;
    forgetColumns(this.g, this.inFlight.map(([cx, cz]) => w.column(cx, cz)).filter(Boolean));
    this.inFlight = [];
    return true;
  }
}
