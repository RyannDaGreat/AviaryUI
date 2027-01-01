/**
 * The big structures of the tall world (2.3): Undermere at full scale (a buried cavern city), the silo city Downhold and the starship
 * Hesper. Each lives in its own folder and is one KIND object; this file places them for the generator (terrain.js) and answers where they are.
 *
 * KIND contract (each folder's `kind.js`):
 *   name                     id ("undermere", "silo", "ship")
 *   cell, salt               a site grid: at most one site per cell of `cell` x `cell` blocks
 *   pick(seed, ix, iz, rnd, gen) -> site | null    the site of a cell (pure in seed, cell and the terrain): an object with x, z (its middle)
 *                            and `box` [x0, z0, x1, z1, yLo, yHi], which must lie inside the cell (so a column only looks at the cells it is in)
 *   draw(site, w, gen)       draws every block of the site that falls in the writer w (kit.js columnWriter: one column, one y range)
 *   top(site, x0, z0)        optional: the highest y the site needs in the surface band of the column at (x0, z0), or 0
 *   forcedKind, forced(gen, req)   optional: a structure request of the world spec ({kind: forcedKind, x, z, ...}, demos) places a site too
 *   zone(gen, ix, iz) -> [x0, z0, x1, z1] | null   optional: a rectangle the whole site lies in, a pure function of the seed (no terrain): a column that misses it never asks for the site (reserve first, design later: coasters/plan.js UNDERWORLD)
 *
 * Generation is a pure function of position: a deep slab and a surface column draw only their own cells, so they never depend on each other.
 */
import {CS} from "../constants.js";
import {hash3, rng} from "../noise.js";
import {columnWriter, boxesTouch, nearestSite} from "./kit.js";
import {UNDERMERE} from "./undermere/kind.js";
import {SILO} from "./silo/kind.js";
import {SHIP} from "./ship/kind.js";
import {ANNEX} from "./annex/kind.js";
import {FIELD_STAIR} from "../liminal/mall/kind.js";
import {SEAM} from "../liminal/seam.js";
import {DUNGEON} from "../dungeons/kind.js";
import {BEANSTALK} from "../giants/kind.js";
import {FRONT_SITE} from "../front/site.js";
import {HELL, HELL_UNDERWORLD} from "./hell/kind.js";

/** Every kind, in drawing order (a later kind draws over an earlier one where they meet, which their grids make rare). */
export const KINDS = [UNDERMERE, SILO, SHIP, ANNEX, DUNGEON, FIELD_STAIR, SEAM, BEANSTALK, FRONT_SITE, HELL, HELL_UNDERWORLD]; // the dungeons: dungeons/; the field stair mall and the seams into the Yellow Rooms: liminal/

/** How many rings of cells a "nearest site" search walks out from the asking point's cell. */
const NEAREST_RINGS = 3;

/**
 * Query. The big structures of one world.
 *
 * @param {number} seed - integer world seed
 * @param {object} gen - the terrain's queries: profile(x, z), surfaceY(x, z), biomeAt(x, z), seed
 * @returns {{columnTop: Function, surface: Function, deep: Function, site: Function, nearest: Function, sitesAt: Function, siteAt: Function, columnBoxes: Function}}
 */
export function createVast(seed, gen) {
  const memo = new Map(KINDS.map(k => [k.name, new Map()])), forcedMemo = new Map();
  const kindOf = name => { const k = KINDS.find(q => q.name === name); if (!k) throw new Error(`vast: no kind "${name}"`); return k; };

  /** Query (memoized). The site of a cell, checked to stay inside its cell. */
  function site(name, ix, iz) {
    const k = kindOf(name), m = memo.get(name), key = `${ix},${iz}`;
    if (!m.has(key)) {
      const s = k.pick(seed, ix, iz, rng(hash3(seed, ix, iz, k.salt)), gen);
      if (s && !(s.box[0] >= ix * k.cell && s.box[2] < (ix + 1) * k.cell && s.box[1] >= iz * k.cell && s.box[3] < (iz + 1) * k.cell))
        throw new Error(`vast: a ${name} site at ${s.x}, ${s.z} leaves its cell ${ix}, ${iz}`);
      m.set(key, s);
    }
    return m.get(key);
  }

  /** Query (memoized per request). The site a structure request places, or null. */
  function forcedSite(k, req) {
    const key = `${k.name}:${JSON.stringify(req)}`;
    if (!forcedMemo.has(key)) forcedMemo.set(key, k.forced(gen, req));
    return forcedMemo.get(key);
  }

  /** Query. The sites of every kind whose box touches a column (in KINDS order), then those of the structure requests. */
  function sitesOfColumn(cx, cz, extras = [], designZones = true) {
    const x0 = cx * CS, z0 = cz * CS, rect = [x0, z0, x0 + CS - 1, z0 + CS - 1], out = [];
    for (const k of KINDS) {
      const ix = Math.floor(x0 / k.cell), iz = Math.floor(z0 / k.cell), zone = k.zone?.(gen, ix, iz);
      if (k.zone && !(designZones && zone && boxesTouch(zone, rect))) continue; // a kind with a zone (the Underworld coaster: reserve first, design later) is not asked for its site by a column that misses the zone
      const s = site(k.name, ix, iz); // a column never straddles a cell: cells are multiples of CS
      if (s && boxesTouch(s.box, rect)) out.push([k, s]);
    }
    for (const req of extras) for (const k of KINDS) {
      if (k.forcedKind !== req.kind) continue;
      const s = forcedSite(k, req);
      if (s && boxesTouch(s.box, rect)) out.push([k, s]);
    }
    return out;
  }

  return {
    site,
    /** Query. Highest y any site needs in the surface band of the column at world (x0, z0), or 0. */
    columnTop(x0, z0) {
      let top = 0;
      for (const [k, s] of sitesOfColumn(Math.floor(x0 / CS), Math.floor(z0 / CS))) if (k.top) top = Math.max(top, k.top(s, x0, z0));
      return top;
    },
    /**
     * Command. Draws the sites of a surface column (`out`: colIndex layout, y 0 .. colH - 1); `extras` are the world's structure requests.
     * `meta` ({surf, biomes, spawns}: the column's ground heights, biomes and spawn points) is for a kind that replaces them too (`k.meta`).
     * Returns the heights [lo, hi] the drawn sites cover (for the after-pass), or null when none was drawn.
     */
    surface(out, cx, cz, colH, extras = [], meta = null) {
      const list = sitesOfColumn(cx, cz, extras);
      if (!list.length) return null;
      const w = columnWriter(out, cx, cz, 0, colH);
      let lo = Infinity, hi = -Infinity;
      for (const [k, s] of list) if (w.rows(s.box[4], s.box[5])) { k.draw(s, w, gen); if (meta) k.meta?.(s, cx, cz, meta); lo = Math.min(lo, s.box[4]); hi = Math.max(hi, s.box[5]); }
      return hi >= lo ? [lo, hi] : null;
    },
    /** Command. Draws the sites of a deep slab (`out`: ((y - y0) * CS + z) * CS + x for y0 <= y < y1); `extras` are the world's structure requests. */
    deep(out, cx, cz, y0, y1, extras = []) {
      const list = sitesOfColumn(cx, cz, extras);
      if (!list.length) return;
      const w = columnWriter(out, cx, cz, y0, y1);
      for (const [k, s] of list) if (w.rows(s.box[4], s.box[5])) k.draw(s, w, gen);
    },
    /** Query. The nearest site of a kind to (x, z) within a few cells, or null. */
    nearest(name, x, z) { const k = kindOf(name); return nearestSite((ix, iz) => site(name, ix, iz), k.cell, x, z, NEAREST_RINGS); },
    /**
     * Query. The boxes of the sites that touch one column, as plain data (it can cross from a worker): [[kindName, [x0, z0, x1, z1, yLo, yHi]], ...]. `extras` are the world's structure requests.
     * @example // vast.columnBoxes(0, 0) // [] where no site stands; [["silo", [-40, -40, 50, 60, -300, 40]]] in a column of Downhold
     */
    columnBoxes(cx, cz, extras = []) { return sitesOfColumn(cx, cz, extras).map(([k, s]) => [k.name, [...s.box]]); },
    /**
     * Query. The natural site of ONE kind whose box holds the world point (x, z) (and y when given), or null. Only that kind's cell is asked: `sitesAt` asks every kind, and a cold `pick`
     * of one kind can plan for seconds (the hell coaster's plans a whole great coaster), so a caller that wants one kind (a runtime that runs for every column that loads) asks for it by name.
     * The world's structure requests are not read (`sitesAt` reads them when it is given `extras`).
     * @example // vast.siteAt("undermere", 120, -300, -90) // the city's site when the point is inside its box, else null
     */
    siteAt(name, x, z, y) {
      const k = kindOf(name), s = site(name, Math.floor(x / k.cell), Math.floor(z / k.cell));
      return s && x >= s.box[0] && x <= s.box[2] && z >= s.box[1] && z <= s.box[3] && (y === undefined || (y >= s.box[4] && y <= s.box[5])) ? s : null;
    },
    /** Query. Every site [kindName, site] whose box holds the world point (x, z) (and y when given); `extras` are the world's structure requests, whose sites count too (a demo's forced coaster). The sites of a kind with a `zone` are left out: this is a question of the page's thread (the mobs, the calm places), which must not design a course (seconds); the workers that draw the columns design it. */
    sitesAt(x, z, y, extras = []) {
      return sitesOfColumn(Math.floor(x / CS), Math.floor(z / CS), extras, false).filter(([, s]) => x >= s.box[0] && x <= s.box[2] && z >= s.box[1] && z <= s.box[3] && (y === undefined || (y >= s.box[4] && y <= s.box[5]))).map(([k, s]) => [k.name, s]);
    },
  };
}
