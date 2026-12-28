/**
 * The carriers (owner msg 279): villagers that walk the goods from the town's store at the plaza to the doors of the shops, a basket on the arm, rest at the
 * door while the shopkeeper takes the delivery, and walk back empty. They are the visible end of the supply chain (shops/chain.js): the farmers, bakers and
 * smiths that make the goods are numbers in the town's ledger; the carriers show the goods arriving.
 *
 * Every position is a pure function of the world clock (finds/motion.js `roundTrip`), so nothing is saved. Only the carriers of shops within RADIUS of the
 * player have figures; the rest cost a distance test once a second.
 */
import {cellLightAt} from "../shaders/mob.js";
import * as THREE from "three";
import {personFigure, disposeFigure, carryParts, poseGnome} from "../finds/figures.js";
import {figureAppearance} from "../people/index.js";
import {cumulative, alongPolyline, roundTrip, hash01} from "../finds/motion.js";
import {workingHours} from "../work/rules.js";
import {groundTopY} from "../footing.js";

/** Distance (blocks) from the player within which a carrier has a figure, and the margin before a figure goes (so it does not flicker at the edge). */
export const HAUL_RADIUS = 40, DROP_MARGIN = 1.15;
/** Walking speed (blocks per second), seconds at rest at each end, seconds between looks over the shops, between ground lookups, between light lookups. */
const SPEED = 1.5, DWELL = 6, SCAN_PERIOD = 1, GROUND_PERIOD = 0.5, LIGHT_PERIOD = 0.4;
/** Leg swing (radians) and the rate of a stride (radians per block walked). */
const LEG_SWING = 0.5, STRIDE_PER_BLOCK = 2.2;
/** Tunic colours of the carriers, picked by the job whose goods they carry. */
/** A click talks to a carrier within this distance (blocks). */
export const TALK_REACH = 5;

export class Haulers {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    /** @type {Map<string, object>} one per shop door: {id, pts, cum, len, phase, tunic, title, line, live, y, yT, light, lightT, near} */
    this.walks = new Map();
    this.scanT = 0;
  }

  /**
   * Command. Sets the carriers of a town: one for each shop door that has none yet.
   *
   * @param {Array<{id: string, pts: number[][], tunic: string, title: string, line: string}>} specs
   */
  add(specs) {
    for (const s of specs) {
      if (this.walks.has(s.id)) continue;
      const cum = cumulative(s.pts);
      this.walks.set(s.id, {...s, cum, len: cum[cum.length - 1], phase: hash01(s.pts[0][0] * 7 + s.pts[s.pts.length - 1][1]) * 1000, live: null, y: null, yT: 0, lightT: 0, near: false});
    }
  }

  /** Command. Frees the figure of a walk. */
  release(w) {
    if (!w.live) return;
    this.group.remove(w.live.group);
    w.live.dispose();
    w.live = null;
  }

  /** Command. Builds the carrier of a walk: a gnome with a basket. */
  build(w) {
    const fig = personFigure(figureAppearance("carter", w.id ?? w.pts?.[0]?.join(",")), {tool: false, extra: carryParts()});
    return {group: fig.group, fig, dispose() { disposeFigure(fig); }};
  }

  /**
   * Command. One frame.
   *
   * @param {number} dt @param {number} clock - world seconds @param {number} tod - time of day 0..1 @param {{x: number, z: number}} player
   * @param {{topY: Function}} world
   */
  update(dt, clock, tod, player, world) {
    if ((this.scanT -= dt) <= 0) {
      this.scanT = SCAN_PERIOD;
      for (const w of this.walks.values()) { const end = w.pts[w.pts.length - 1]; w.near = Math.hypot(end[0] - player.x, end[1] - player.z) < HAUL_RADIUS * 1.5; if (!w.near) this.release(w); }
    }
    for (const w of this.walks.values()) if (w.near) this.step(w, dt, clock, tod, player, world);
  }

  /** Command. One walk: place from the clock, ground under it, pose, light. */
  step(w, dt, clock, tod, player, world) {
    if (!workingHours(tod)) { this.release(w); return; }
    const t = roundTrip(w.len, clock + w.phase, SPEED, DWELL), p = alongPolyline(w.pts, w.cum, t.s);
    if (Math.hypot(p.x - player.x, p.z - player.z) > HAUL_RADIUS * (w.live ? DROP_MARGIN : 1)) { this.release(w); return; }
    if (!w.live) { w.live = this.build(w); this.group.add(w.live.group); }
    if ((w.yT -= dt) <= 0 || w.y === null) {
      w.yT = GROUND_PERIOD;
      const top = groundTopY(world, Math.floor(p.x), Math.floor(p.z));
      w.y = top >= 0 ? top + 1 : w.y;
    }
    const {group, fig} = w.live, dirx = p.dx * t.dir, dirz = p.dz * t.dir;
    group.position.set(p.x, w.y ?? 0, p.z);
    if (!t.resting) group.rotation.y = Math.atan2(-dirx, -dirz);
    poseGnome(fig.parts, {swing: t.resting ? 0 : Math.sin(t.s * STRIDE_PER_BLOCK) * LEG_SWING, carry: t.dir > 0 ? "basket" : null});
    w.lightT -= dt;
    if (w.lightT <= 0) { w.lightT = LIGHT_PERIOD; cellLightAt(fig.lit, world, p.x, (w.y ?? 0) + 1, p.z); }
    fig.bright.color.setScalar(1);
  }

  /** Query. The carriers that are drawn and can be talked to: [{x, y, z, key, title, line}]. */
  talkers() {
    const out = [];
    for (const w of this.walks.values()) if (w.live) { const q = w.live.group.position; out.push({x: q.x, y: q.y, z: q.z, key: w.id, title: w.title, line: w.line}); }
    return out;
  }

  /** Command. Removes everything (leaving a world). */
  clear() { for (const w of this.walks.values()) this.release(w); this.walks.clear(); }
}
