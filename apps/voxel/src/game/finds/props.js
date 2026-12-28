/**
 * The prop manager: keeps the moving parts of the world (see propkinds.js) that the generator dropped at places. Records arrive from the
 * world workers with each column; an object is built only while the player is within the kind's radius, and the records of a column go
 * when the column unloads (they come back, identical, when it loads again).
 */
import * as THREE from "three";
import {PROP_KINDS} from "./propkinds.js";
import {minLightScale} from "../brightness.js";
import {lightFigure} from "../shaders/mob.js";

/** Seconds between light samples of one prop (light changes slowly; sampling every frame would cost for nothing). */
const LIGHT_PERIOD = 0.4;
/** Daylight scale at midnight (finds/index.js sets the scale to SKY_FLOOR + (1 - SKY_FLOOR) * daylight); `env.day` gives daylight 0..1 back, free of lamp light. */
const SKY_FLOOR = 0.15;
/** A prop is dropped when the player is this much further than its radius (a margin so it does not flicker at the edge). */
const DROP_MARGIN = 1.15;
/** Darkest a prop is drawn (0..1 of full light), like the creatures. */
const MIN_LIGHT = 0.12;

/** Pure function. A key for a prop record: its kind and position. @example propKey({prop: "sails", x: 1, y: 2, z: 3}) // "sails:1,2,3" */
export const propKey = s => `${s.prop}:${Math.round(s.x * 10)},${Math.round(s.y * 10)},${Math.round(s.z * 10)}`;

export class Props {
  /**
   * @param {THREE.Scene} scene
   * @param {object} world - World (getLight)
   */
  constructor(scene, world) {
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    /** @type {Map<string, {spec: object, col: number, live: object|null, light: number, lightT: number}>} */
    this.records = new Map();
    this.byColumn = new Map();
    this.skyScale = 1;
    /** The objects that have words on them (live props with `getSignText`): what the sign reader aims at (signs/runtime.js). */
    this.readables = new Set();
  }

  /** Command. Registers prop records from a generated column (those already known are kept). */
  add(specs, colKey) {
    for (const spec of specs) {
      const key = propKey(spec);
      if (this.records.has(key)) continue;
      if (!PROP_KINDS[spec.prop]) throw new Error(`props: unknown prop kind "${spec.prop}"`);
      this.records.set(key, {spec, col: colKey, live: null, light: 1, lightT: 0});
      if (!this.byColumn.has(colKey)) this.byColumn.set(colKey, []);
      this.byColumn.get(colKey).push(key);
    }
  }

  /** Command. Drops one record (and its object) by key (propKey), as a Tardis box does when it is broken. */
  remove(key) { this.release(this.records.get(key)); this.records.delete(key); }

  /** Command. Drops the records (and objects) of an unloaded column. */
  removeColumn(colKey) {
    for (const key of this.byColumn.get(colKey) ?? []) { this.release(this.records.get(key)); this.records.delete(key); }
    this.byColumn.delete(colKey);
  }

  /** Command. Frees the object of a record. */
  release(rec) {
    if (!rec?.live) return;
    this.readables.delete(rec.live);
    this.group.remove(rec.live.group);
    rec.live.group.traverse(o => o.geometry?.dispose());
    rec.live.lit?.dispose(); rec.live.bright?.dispose(); rec.live.dispose?.();
    rec.live = null;
  }

  /** Command. Removes everything (leaving a world). */
  clear() { for (const rec of this.records.values()) this.release(rec); this.records.clear(); this.byColumn.clear(); this.readables.clear(); }

  /**
   * Command. Builds the objects near the player, animates them from the clock and lights them.
   *
   * @param {number} dt - seconds
   * @param {number} clock - world clock in seconds
   * @param {{x: number, y: number, z: number}} player - feet position
   * @param {{x: number, z: number, strength: number}} [wind] - the weather's wind (weather/index.js `wind`): strings of lights sway with it
   */
  update(dt, clock, player, wind) {
    for (const rec of this.records.values()) {
      const s = rec.spec, kind = PROP_KINDS[s.prop], d = Math.hypot(s.x - player.x, s.z - player.z);
      if (!rec.live) {
        if (d > kind.radius) continue;
        rec.live = kind.make(s);
        if (rec.live.getSignText) this.readables.add(rec.live);
        this.group.add(rec.live.group);
        rec.lightT = 0;
      } else if (d > kind.radius * DROP_MARGIN) { this.release(rec); continue; }
      rec.lightT -= dt;
      if (rec.lightT <= 0) { rec.lightT = LIGHT_PERIOD; rec.light = this.lightAt(s.x, s.y + 1, s.z); }
      rec.live.update?.(clock, dt, {light: rec.light, day: Math.min(1, Math.max(0, (this.skyScale - SKY_FLOOR) / (1 - SKY_FLOOR))), wind});
      if (rec.live.lit) lightFigure(rec.live.lit, this.world, s.x, s.y + 1, s.z, rec.light);
      rec.live.bright?.color.setScalar(1);
    }
  }

  /** Query. Brightness 0..1 at a world point, like creatures: sky light scaled by the time of day, or block light. */
  lightAt(x, y, z) {
    const l = this.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    return Math.min(1, Math.max(MIN_LIGHT * minLightScale(), Math.max(l.sky * this.skyScale, l.block) / 15));
  }

  /** Command. How bright daylight is now (0 night .. 1 noon). */
  setSkyScale(v) { this.skyScale = v; }

  /** Query. How many objects exist right now (for tests and the debug line). */
  get liveCount() { let n = 0; for (const r of this.records.values()) if (r.live) n++; return n; }
}
