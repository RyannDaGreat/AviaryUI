/**
 * The Glint Beam: while the trigger is held, a straight beam from the muzzle to the first thing on the aim line, bouncing off mirror blocks.
 * It burns creatures steadily and slowly cuts through the block it rests on (harder blocks take longer). Drawn as glowing square bars, with
 * a light where it lands. Each frame casts at most `reflections + 1` rays.
 */
import * as THREE from "three";
import {blocks, ID} from "../blocks.js";
import {reflect} from "./designs.js";

/** Beam look: bar thickness (blocks), core and glow colours. */
const BEAM_THICK = 0.035, GLOW_THICK = 0.09, CORE = 0xeaffff, GLOW = 0x4ae0ff;
/** Seconds of beam per point of block hardness before the block gives way. */
const CUT_SECONDS_PER_HARDNESS = 0.9;
/** Damage is dealt in packets this far apart (seconds), so creatures flinch and sound a few times a second, not every frame. */
const BURN_TICK = 0.12;
/** Pure function. Whether a block is a mirror the beam bounces off. @example isMirror({key: "beam_mirror"}) // true */
export const isMirror = def => def.key.includes("mirror");

export class Beam {
  /** @param {object} game @param {THREE.Group} group */
  constructor(game, group) {
    this.g = game; this.group = group;
    this.bars = [];  // pooled [core, glow] mesh pairs, one per segment
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.coreMat = new THREE.MeshBasicMaterial({color: CORE, depthWrite: false});
    this.glowMat = new THREE.MeshBasicMaterial({color: GLOW, transparent: true, opacity: 0.45, depthWrite: false});
    this.on = false; this.end = null; this.burn = new Map(); this.tick = 0; this.cut = null;
  }

  /**
   * Command. One frame of beam from `muzzle`, aimed at the crosshair point: casts, bounces, burns, cuts and draws. Returns the path drawn.
   * @param {number[]} muzzle @param {number[]} eye @param {number[]} dir - unit view direction
   * @param {object} w - the WEAPONS entry
   * @param {number} dt
   */
  fire(muzzle, eye, dir, w, dt) {
    const g = this.g, points = [muzzle];
    // the first leg goes along the view from the eye (so it lands under the crosshair) and is drawn from the muzzle
    let from = eye, d = dir, left = w.range, hitMob = null, hitBlock = null;
    for (let leg = 0; leg <= w.reflections && left > 0; leg++) {
      const block = g.world.raycast(from, d, left), reach = block ? block.t : left;
      const mob = g.mobs.rayHit(from, d, reach);
      if (mob) { const at = from.map((v, i) => v + d[i] * mob.t); points.push(at); hitMob = {mob: mob.mob, at}; break; }
      const at = from.map((v, i) => v + d[i] * reach);
      points.push(at);
      if (!block) break;
      if (!isMirror(blocks[block.id]) || leg === w.reflections) { hitBlock = {block, at}; break; }
      d = reflect(d, [block.nx, block.ny, block.nz]); from = at.map((v, i) => v + d[i] * 0.01); left -= reach;
    }
    this.draw(points);
    this.end = points[points.length - 1];
    this.on = true;
    this.tick -= dt;
    if (hitMob) {
      const key = hitMob.mob.id;
      this.burn.set(key, (this.burn.get(key) ?? 0) + w.dps * dt);
      if (this.tick <= 0) { for (const m of g.mobs.list) { const dmg = this.burn.get(m.id); if (dmg) g.damageMob(m, dmg, eye, 0.5); } this.burn.clear(); }
      g.particles.burst(hitMob.at, [0.6, 0.95, 1], 2, 2.5, 0.06, 0.3, 0);
    }
    if (hitBlock) this.cutBlock(hitBlock.block, hitBlock.at, dt);
    else this.cut = null;
    if (this.tick <= 0) this.tick = BURN_TICK;
    return points;
  }

  /** Command. Heats the block the beam rests on; it breaks once it has had enough (bedrock and liquids never do). */
  cutBlock(block, at, dt) {
    const g = this.g, def = blocks[block.id], cell = `${block.x},${block.y},${block.z}`;
    g.particles.burst(at, [1, 0.8, 0.45], 1, 2.2, 0.05, 0.3, 4);
    if (block.id === ID.bedrock || def.liquid) return;
    if (this.cut?.cell !== cell) this.cut = {cell, heat: 0};
    this.cut.heat += dt;
    if (this.cut.heat >= Math.max(dt, def.hardness * CUT_SECONDS_PER_HARDNESS)) { g.interact.breakAt(block.x, block.y, block.z, true); this.cut = null; }
  }

  /** Command. Shows one glowing bar per segment of the polyline (pooled meshes). */
  draw(points) {
    for (let i = 0; i < points.length - 1; i++) {
      const pair = this.bars[i] ?? this.addBar(), a = points[i], b = points[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), mid = a.map((v, k) => (v + b[k]) / 2);
      for (const [m, thick] of [[pair[0], BEAM_THICK], [pair[1], GLOW_THICK]]) {
        m.visible = true; m.position.set(...mid); m.lookAt(...b); m.scale.set(thick, thick, Math.max(len, 0.001));
      }
    }
    for (let i = points.length - 1; i < this.bars.length; i++) { this.bars[i][0].visible = false; this.bars[i][1].visible = false; }
  }

  /** Command. A new pooled bar pair. */
  addBar() {
    const pair = [new THREE.Mesh(this.geo, this.coreMat), new THREE.Mesh(this.geo, this.glowMat)];
    for (const m of pair) { m.renderOrder = 4; m.frustumCulled = false; this.group.add(m); }
    this.bars.push(pair);
    return pair;
  }

  /** Command. The trigger is up: the beam goes dark. */
  stop() {
    if (!this.on) return;
    this.on = false; this.end = null; this.cut = null; this.burn.clear();
    for (const pair of this.bars) { pair[0].visible = false; pair[1].visible = false; }
  }

  /** Query. The light where the beam lands, or none. */
  lights(w) { return this.on && this.end ? [[this.end[0], this.end[1], this.end[2], w.light]] : []; }
}
