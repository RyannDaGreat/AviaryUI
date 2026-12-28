/**
 * The parade figure of the mall under the field stair: a faded papier-mache penguin mascot twice your height, on a wheeled cart, made for a
 * parade nobody remembers. Original to this game. It never moves while you look at it, and it only comes while you walk: stand still
 * and it stands still too, so the mall can be explored at your own pace. Walk with your back to it and it rolls after you, a little slower
 * than you walk, along the floor you are on; when you are far it is waiting at the end of the next hall. If it reaches you unseen, the
 * lights stutter and you are standing in the field again, at the top of the stair. It does no harm.
 *
 * Drawn with the creature material (shaders/mob.js), lit by the light of its cell like a creature. Main thread only.
 */
import * as THREE from "three";
import {mobMaterial, cellLight} from "../../shaders/mob.js";
import {shadedBox} from "../../animals.js";
import {blocks} from "../../blocks.js";
import {M, floors, spots} from "./plan.js";

/** Model parts [w, h, d, x, y, z, colour] in blocks, feet at y 0, front toward +z. */
const PARTS = [
  [2.2, 0.35, 2.2, 0, 0.45, 0, "#6c6a66"], // the cart
  ...[[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]].map(([x, z]) => [0.18, 0.42, 0.42, x * 1.05, 0.21, z, "#26262a"]), // wheels
  [1.5, 2.3, 1.2, 0, 1.8, 0, "#2c2c34"], // body
  [1.1, 1.8, 0.1, 0, 1.75, 0.62, "#e6e0cc"], // belly
  [0.28, 1.4, 0.7, -0.88, 2.0, 0, "#2c2c34"], [0.28, 1.4, 0.7, 0.88, 2.0, 0, "#2c2c34"], // flippers
  [1.3, 1.7, 1.2, 0, 3.8, 0, "#2c2c34"], // the head, too tall
  [1.0, 0.9, 0.1, 0, 3.75, 0.62, "#e6e0cc"], // face
  [0.22, 0.22, 0.05, -0.26, 3.95, 0.68, "#101014"], [0.22, 0.22, 0.05, 0.26, 3.95, 0.68, "#101014"], // painted eyes
  [0.5, 0.22, 0.5, 0, 3.55, 0.8, "#d88a3a"], // beak
  [0.6, 0.12, 0.6, 0, 4.72, 0, "#b84a4a"], [0.3, 0.3, 0.3, 0, 4.92, 0, "#e8c04a"], // a faded parade hat
];
/** Seconds between moves, blocks per move, how near it gets before it has you, and the half angle (radians) of "being looked at". */
const MOVE_EVERY = 0.6, STEP = 2, CATCH = 2.4, SEEN_HALF_ANGLE = 0.95;
/** It moves only when the player went at least WALKED blocks since its last move (walking), and not when they went more than JUMPED
 *  (a teleport or a Places visit; walking, sprinting and plain flying for MOVE_EVERY seconds stay under it). */
const WALKED = 0.5, JUMPED = 8;
/** Past this many blocks (unseen) it waits at the end of the next hall instead: this far from you along the concourse. */
const FAR = 26, AHEAD = 20;
/** Head room it needs (rows over the floor). */
const ROOM = 4;

export class ParadeFigure {
  /** @param {object} game @param {object} site - the mall (plan.js) */
  constructor(game, site) {
    this.g = game; this.site = site; this.moveIn = MOVE_EVERY; this.caught = false;
    const b = game.player.body; this.last = {x: b.x, z: b.z};
    this.material = mobMaterial();
    this.group = new THREE.Group();
    for (const [w, h, d, x, y, z, c] of PARTS) { const m = new THREE.Mesh(shadedBox([w, h, d], c, false), this.material); m.position.set(x, y, z); this.group.add(m); }
    game.renderer.scene.add(this.group);
    const {yL} = floors(site.yU), mid = (M.CONCOURSE[0] + M.CONCOURSE[1]) / 2;
    this.pos = {x: site.x0 + M.SHOPS[1] + 0.5, y: yL + 1, z: site.zS - mid + 0.5}; // first seen far off, at the anchor end of the lower concourse
    this.place();
  }

  /** Query. Whether the cells at (x, y, z) are floor under open room for the figure. */
  fits(x, y, z) {
    const w = this.g.world, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    if (!blocks[w.getBlock(X, Y - 1, Z)]?.solid) return false;
    for (let k = 0; k < ROOM; k++) { const id = w.getBlock(X, Y + k, Z); if (id < 0 || blocks[id].solid) return false; }
    return true;
  }

  /** Query. Whether the player is looking toward the figure. */
  seen() {
    const p = this.g.player, e = p.eye, dx = this.pos.x - e[0], dy = this.pos.y + 2 - e[1], dz = this.pos.z - e[2], d = Math.hypot(dx, dy, dz) || 1;
    return (dx * p.dir[0] + dy * p.dir[1] + dz * p.dir[2]) / d > Math.cos(SEEN_HALF_ANGLE);
  }

  /** Command. Puts the model at its position, facing the player, lit by its cell. */
  place() {
    const b = this.g.player.body, l = this.g.world.getLight(Math.floor(this.pos.x), Math.floor(this.pos.y + 1), Math.floor(this.pos.z));
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.y = Math.atan2(b.x - this.pos.x, b.z - this.pos.z);
    cellLight(this.material, l, 0);
  }

  /** Command. One frame: maybe roll closer (only unseen, only while the player walks), maybe catch the player. */
  update(dt) {
    if (this.caught || this.g.loading) return; // while the world loads the player cannot look round, so nothing counts as unseen
    const b = this.g.player.body, dist = Math.hypot(b.x - this.pos.x, b.z - this.pos.z);
    if ((this.moveIn -= dt) <= 0) {
      this.moveIn = MOVE_EVERY;
      const walked = Math.hypot(b.x - this.last.x, b.z - this.last.z); this.last = {x: b.x, z: b.z};
      if (walked >= WALKED && walked <= JUMPED && !this.seen()) {
        if (dist < CATCH && Math.abs(b.y - this.pos.y) < 2) { this.catchPlayer(); return; }
        if (dist > FAR || Math.abs(b.y - this.pos.y) >= 2) this.waitAhead(); else this.rollToward(b, dist);
      }
    }
    this.place();
  }

  /** Command. Rolls up to STEP blocks toward the player, trying a little to each side when the way is blocked. */
  rollToward(b, dist) {
    const a0 = Math.atan2(b.z - this.pos.z, b.x - this.pos.x), step = Math.min(STEP, dist - 1);
    for (const da of [0, 0.6, -0.6, 1.2, -1.2]) {
      const x = this.pos.x + Math.cos(a0 + da) * step, z = this.pos.z + Math.sin(a0 + da) * step;
      if (this.fits(x, this.pos.y, z)) { this.pos.x = x; this.pos.z = z; this.g.sound("lim_scrape", x, this.pos.y, z, {volume: 0.35}); return; }
    }
  }

  /** Command. Waits at the end of the hall: AHEAD blocks from the player along the concourse, on the player's floor. */
  waitAhead() {
    const s = this.site, b = this.g.player.body, {yL, yU} = floors(s.yU), y = b.y >= yU ? yU + 1 : yL + 1;
    const u = Math.floor(b.x) - s.x0, mid = (M.CONCOURSE[0] + M.CONCOURSE[1]) / 2;
    for (const du of [AHEAD, -AHEAD]) {
      const x = s.x0 + Math.min(M.SHOPS[1], Math.max(M.SHOPS[0], u + du)) + 0.5, z = s.zS - mid + 0.5;
      if (this.fits(x, y, z) && !this.seenAt(x, y, z)) { this.pos = {x, y, z}; return; }
    }
  }

  /** Query. Whether a spot is in view (so the figure does not appear where the player is looking). */
  seenAt(x, y, z) { const keep = this.pos; this.pos = {x, y, z}; const s = this.seen(); this.pos = keep; return s; }

  /** Command. It has you: a stutter of sound, and you stand at the top of the stair in the field. */
  catchPlayer() {
    const [x, y, z, yaw] = spots(this.site).field, p = this.g.player;
    this.caught = true;
    this.g.sound("lim_noclip");
    p.teleport(x, y, z); p.yaw = yaw; p.pitch = 0; this.g.loading = true;
    this.g.say("You are standing in the field. The stair is still there.");
  }

  /** Command. Removes the model. */
  dispose() { this.g.renderer.scene.remove(this.group); this.group.traverse(o => o.geometry?.dispose()); this.material.dispose(); }
}
