/**
 * Site registry: the water falls, vents, flames and lava surfaces the world worker found (effects/sites.js), kept per column, and the
 * ones near the camera as plain lists the effects read every frame. Rebuilt a few times a second, not every frame.
 */
import {CS, colKey} from "../constants.js";
import {SITE, SITE_STRIDE} from "./sites.js";

/** How far from the camera (blocks) each kind of site is looked at: a waterfall is seen from far, a torch only from close, and a smoke plume is the skyline of a works. */
export const SITE_RANGE = {[SITE.FALL]: 72, [SITE.VENT]: 40, [SITE.FIRE]: 30, [SITE.LAVA]: 30, [SITE.STACK]: 96};
/** Seconds between rebuilds of the near lists. */
const REFRESH_EVERY = 0.4;

export class SiteRegistry {
  constructor() {
    /** @type {Map<string, {x0: number, z0: number, arr: Float32Array}>} */
    this.columns = new Map();
    /** Near sites by kind: [{x, y, z, len, d}] with d the distance to the camera, nearest first. */
    this.near = {[SITE.FALL]: [], [SITE.VENT]: [], [SITE.FIRE]: [], [SITE.LAVA]: [], [SITE.STACK]: []};
    this.timer = 0;
  }

  /** Command. Stores the sites of a column (from the mesh result), replacing the older ones. */
  set(col, arr) { this.columns.set(colKey(col.cx, col.cz), {x0: col.cx * CS, z0: col.cz * CS, arr}); }

  /** Command. Forgets the sites of a column that unloaded. */
  remove(col) { this.columns.delete(colKey(col.cx, col.cz)); }

  /** Command. Forgets everything (a world stopped). */
  clear() { this.columns.clear(); for (const k of Object.keys(this.near)) this.near[k] = []; }

  /**
   * Command. Rebuilds the near lists when due.
   * @param {number} dt - seconds since the last call
   * @param {number[]} cam - camera [x, y, z]
   * @returns {boolean} whether the lists were rebuilt this call
   */
  refresh(dt, cam) {
    this.timer -= dt;
    if (this.timer > 0) return false;
    this.timer = REFRESH_EVERY;
    for (const k of Object.keys(this.near)) this.near[k] = [];
    for (const {x0, z0, arr} of this.columns.values()) {
      for (let i = 0; i < arr.length; i += SITE_STRIDE) {
        const kind = arr[i], x = x0 + arr[i + 1], y = arr[i + 2], z = z0 + arr[i + 3];
        const d = Math.hypot(x - cam[0], y - cam[1], z - cam[2]);
        if (d <= SITE_RANGE[kind]) this.near[kind].push({x, y, z, len: arr[i + 4], d});
      }
    }
    for (const list of Object.values(this.near)) list.sort((a, b) => a.d - b.d);
    return true;
  }
}
