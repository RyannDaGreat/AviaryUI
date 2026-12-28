/**
 * The Heave Gauntlet: right click lifts the creature or the block under the crosshair and holds it floating in front of you; left click
 * throws it along the view, or, with nothing held, shoves the creatures in front away. A thrown creature flies until it strikes something
 * and takes damage by how fast it hit; a thrown block lands as a block (or drops, when there is no room).
 *
 * A lifted or flying creature is `held` (mobs.js skips its thinking and moving) and placed here every frame.
 */
import * as THREE from "three";
import {blocks, ID} from "../blocks.js";
import {ITEM, items} from "../items.js";
import {soundOf} from "../combat.js";
import {WEAPONS} from "./designs.js";

/** How quickly a held load follows the point in front of you (1 / seconds). */
const FOLLOW_RATE = 14;
/** Gravity on a thrown load (blocks/s²). */
const GRAVITY = 18;
/** A thrown creature hurts things it strikes and is hurt itself at `impact` damage per block/s; below this speed it is just set down. */
const MIN_IMPACT_SPEED = 6;
/** Longest sub-step of a flying load (blocks). */
const SUBSTEP = 0.35;
/** Seconds a thrown load may fly before it simply drops. */
const FLIGHT_TIME = 5;
/** A lifted block is drawn this size (blocks): a little smaller than a block so it reads as an object. */
const BLOCK_SIZE = 0.8;
/** Half-angle cosine of the shove cone in front of you. */
const SHOVE_CONE = 0.75;

export class Kinetic {
  /** @param {object} game @param {THREE.Group} group */
  constructor(game, group) {
    this.g = game; this.group = group;
    this.load = null;     // the held thing: {mob} or {blockId, mesh, pos}
    this.flying = [];     // thrown things: {mob | blockId+mesh, pos, vel, age}
  }

  /** Query. A display name of what is held, or "". */
  get loadName() { return this.load ? (this.load.mob ? this.load.mob.def.name ?? this.load.mob.kind : blocks[this.load.blockId].name) : ""; }

  /**
   * Command. Right click: drops what is held, else lifts the creature or block under the crosshair within reach. Returns whether it did anything.
   * @param {object} w - the WEAPONS entry
   */
  grab(w) {
    const g = this.g, p = g.player, eye = p.eye, dir = p.dir;
    if (this.load) { this.release([0, 0, 0]); return true; }
    const block = g.world.raycast(eye, dir, w.reach), reach = block ? block.t : w.reach;
    const mob = g.mobs.rayHit(eye, dir, reach);
    if (mob && !mob.mob.held && !mob.mob.def.boss) { mob.mob.held = true; this.load = {mob: mob.mob}; g.sound("ars_grab", ...mob.mob.centre); return true; }  // a boss is too heavy to lift
    if (!block || !this.liftable(block.id)) return false;
    const mesh = this.blockMesh(block.id), pos = [block.x + 0.5, block.y + 0.5, block.z + 0.5];
    g.sim.set(block.x, block.y, block.z, 0);
    mesh.position.set(...pos);
    this.load = {blockId: block.id, mesh, pos};
    g.sound("ars_grab", ...pos);
    return true;
  }

  /**
   * Query. Whether a block can be lifted. Not bedrock (the floor of the world), not liquids (they are not objects), not containers (their
   * contents live with their place in the world) and not the moving parts of doors (they belong to a larger whole).
   */
  liftable(id) {
    const def = blocks[id];
    return id !== ID.bedrock && !def.liquid && !def.container && def.shape !== "door" && !def.multi;
  }

  /** Command. A small block model for a lifted block (its block item's model, cloned). */
  blockMesh(id) {
    const itemId = ITEM[blocks[id].item], obj = itemId && items[itemId] ? this.g.hand.build(itemId).obj.clone() : new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({color: 0x888888}));
    const holder = new THREE.Group(), size = this.g.hand.poses.block.size;
    obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.scale.setScalar(BLOCK_SIZE / size);
    holder.add(obj); this.group.add(holder);
    return holder;
  }

  /**
   * Command. Left click: throws what is held along the view, else shoves the creatures in front.
   * @param {object} w - the WEAPONS entry
   */
  push(w) {
    const g = this.g, p = g.player, dir = p.dir;
    if (this.load) { this.release(dir.map(v => v * w.throwSpeed)); g.sound("ars_heave", ...p.eye); return; }
    g.sound("ars_shove", ...p.eye);
    const eye = p.eye;
    for (const m of g.mobs.near(eye, w.shoveReach)) {
      const to = m.centre.map((v, i) => v - eye[i]), d = Math.hypot(...to) || 1;
      if (to.reduce((s, v, i) => s + v * dir[i], 0) / d < SHOVE_CONE) continue;
      g.damageMob(m, 2, eye, w.shove * (1 - d / (w.shoveReach + 1)));
    }
    g.particles.burst(eye.map((v, i) => v + dir[i] * 1.2), [0.55, 0.85, 1], 10, 4, 0.06, 0.3, 0);
  }

  /** Command. Lets go of the load with a velocity (zero: it is set down where it floats). */
  release(vel) {
    const l = this.load;
    this.load = null;
    const pos = l.mob ? [l.mob.body.x, l.mob.body.y, l.mob.body.z] : l.pos;
    this.flying.push({...l, pos: [...pos], vel: [...vel], age: 0});
  }

  /**
   * Command. Steps the held load (it floats in front of the player) and the thrown loads (gravity, impacts, landing).
   * @param {number} dt @param {object|null} w - the gauntlet's WEAPONS entry while it is in hand, else null (the load is set down)
   */
  update(dt, w) {
    const g = this.g, p = g.player;
    if (this.load && (!w || p.dead)) this.release([0, 0, 0]);
    if (this.load) {
      const target = p.eye.map((v, i) => v + p.dir[i] * w.hold), k = Math.min(1, dt * FOLLOW_RATE);
      if (this.load.mob) {
        const m = this.load.mob, b = m.body;
        if (m.removed) this.load = null;
        else { b.x += (target[0] - b.x) * k; b.y += (target[1] - b.h / 2 - b.y) * k; b.z += (target[2] - b.z) * k; b.vx = b.vy = b.vz = 0; m.model.group.position.set(b.x, b.y, b.z); m.model.group.rotation.z = Math.sin(performance.now() / 120) * 0.2; }
      } else {
        const l = this.load;
        l.pos = l.pos.map((v, i) => v + (target[i] - v) * k);
        l.mesh.position.set(...l.pos); l.mesh.rotation.y += dt * 1.5; l.mesh.rotation.x += dt * 0.7;
      }
    }
    for (const f of [...this.flying]) this.fly(f, dt);
  }

  /** Command. One frame of a thrown load. */
  fly(f, dt) {
    const g = this.g;
    f.age += dt; f.vel[1] -= GRAVITY * dt;
    const speed = Math.hypot(...f.vel), steps = Math.max(1, Math.ceil(speed * dt / SUBSTEP)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      const len = speed * h, dir = speed > 0 ? f.vel.map(v => v / speed) : [0, -1, 0];
      const centre = f.mob ? [f.pos[0], f.pos[1] + f.mob.body.h / 2, f.pos[2]] : f.pos;
      const block = g.world.raycast(centre, dir, Math.max(len, 0.05) + (f.mob ? f.mob.body.w / 2 : BLOCK_SIZE / 2));
      const other = g.mobs.rayHit(centre, dir, Math.max(len, 0.05) + 0.3);
      const struck = other && other.mob !== f.mob ? other.mob : null;
      if (block || struck || f.age > FLIGHT_TIME) { this.land(f, speed, block, struck); return; }
      for (let i = 0; i < 3; i++) f.pos[i] += dir[i] * len;
    }
    if (f.mob) { const b = f.mob.body; b.x = f.pos[0]; b.y = f.pos[1]; b.z = f.pos[2]; f.mob.model.group.position.set(...f.pos); f.mob.model.group.rotation.x += dt * 8; }
    else { f.mesh.position.set(...f.pos); f.mesh.rotation.x += dt * 9; f.mesh.rotation.z += dt * 5; }
  }

  /** Command. A thrown load strikes a block, a creature, or simply stops: damage by impact speed; a creature walks again, a block lands. */
  land(f, speed, block, struck) {
    const g = this.g, hurt = speed >= MIN_IMPACT_SPEED ? speed * WEAPONS.heave_gauntlet.impact : 0;
    this.flying.splice(this.flying.indexOf(f), 1);
    if (struck && hurt) g.damageMob(struck, hurt, f.pos, speed * 0.3);
    if (hurt) g.sound("ars_shove", f.pos[0], f.pos[1], f.pos[2], {volume: Math.min(1, speed / 30)});
    if (f.mob) {
      const m = f.mob; m.held = false; m.model.group.rotation.set(0, m.yaw, 0);
      if (!m.removed && hurt) g.damageMob(m, hurt, f.pos, 0);
      return;
    }
    this.group.remove(f.mesh);
    const cell = f.pos.map(Math.floor);
    if (block) { cell[0] = block.x + block.nx; cell[1] = block.y + block.ny; cell[2] = block.z + block.nz; }
    if (g.world.getBlock(cell[0], cell[1], cell[2]) === 0) g.sim.set(cell[0], cell[1], cell[2], f.blockId);
    else g.dropBlock(cell[0], cell[1], cell[2], f.blockId);
    g.sound(`place_${soundOf(f.blockId)}`, cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5, {volume: 0.6});
  }

  /** Command. Sets everything down (leaving a world): creatures walk again, blocks are dropped. */
  clear() {
    if (this.load?.mob) this.load.mob.held = false;
    if (this.load?.mesh) this.group.remove(this.load.mesh);
    for (const f of this.flying) { if (f.mob) f.mob.held = false; if (f.mesh) this.group.remove(f.mesh); }
    this.load = null; this.flying = [];
  }
}
