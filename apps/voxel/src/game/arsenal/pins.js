/**
 * The rivet bow's signature: a heavy bolt that strikes a creature carries it on to the wall, tree or floor behind and nails it there. A living
 * creature hangs and struggles until it tears free; one the bolt kills stays pinned, limp, for a while, then sinks away. Bolts that miss
 * stick in the block they hit; walk past a stuck bolt to take it back.
 *
 * A pinned creature is `held` (mobs.js skips its thinking and moving), and this keeper places its body and model every frame.
 */
import * as THREE from "three";
import {ITEM} from "../items.js";
import {blocks} from "../blocks.js";
import {soundOf} from "../combat.js";
import {pinPosition} from "./designs.js";

/** Speed (blocks/s) at which the bolt carries a creature to the surface behind it. */
const CARRY_SPEED = 34;
/** Seconds a pinned body (killed by the bolt) hangs before it sinks away, and how long the sinking takes. */
const CORPSE_TIME = 24, SINK_TIME = 1.2;
/** A stuck bolt is taken back when the player's body comes this close (blocks). */
const PICKUP_REACH = 1.6;
/** How far a stuck bolt sits into the block (share of its length), and its look. */
const BOLT_SINK = 0.35, BOLT_SIZE = [0.05, 0.05, 0.62], BOLT_COLOR = 0xc4c8cc, FLETCH_COLOR = 0xc84a3a;
/** Struggle of a living pinned creature: how fast and how far (radians) it twists. */
const STRUGGLE_RATE = 17, STRUGGLE_ANGLE = 0.22;
/** Limbs of a limp body hang this far (radians) and sway this much. */
const LIMP_ANGLE = 0.9, LIMP_SWAY = 0.08;
/** Model part names that hang limp on a pinned body. */
const LIMB = /leg|arm|flip|wing|tail|ear|claw|fin/i;

/**
 * Pure function. The yaw that turns a model (facing -z at yaw 0) to face along a horizontal direction.
 * @example Math.round(faceAlong([0, 0, -1]) * 100) / 100 // 0
 * @example Math.round(faceAlong([1, 0, 0]) * 100) / 100 // -1.57
 */
export const faceAlong = d => Math.atan2(-d[0], -d[2]);

export class Pins {
  /**
   * @param {object} game
   * @param {THREE.Group} group - where corpses and stuck bolts live
   */
  constructor(game, group) {
    this.g = game; this.group = group;
    this.pinned = [];   // {mob, from, to, t, carry, left, bolt, yaw, corpse?: {group, parts, age}}
    this.bolts = [];    // stuck bolts: {mesh, cell: [x, y, z], pin?}
    this.boltGeo = new THREE.BoxGeometry(...BOLT_SIZE);
    this.boltMat = new THREE.MeshBasicMaterial({color: BOLT_COLOR});
    this.fletchGeo = new THREE.BoxGeometry(0.12, 0.02, 0.1);
    this.fletchMat = new THREE.MeshBasicMaterial({color: FLETCH_COLOR});
  }

  /** Command. A bolt mesh stuck along `dir` with its tip at `tip`; the fletching shows at the back. */
  stickBolt(tip, dir, cell) {
    const mesh = new THREE.Mesh(this.boltGeo, this.boltMat), fletch = new THREE.Mesh(this.fletchGeo, this.fletchMat);
    fletch.position.z = -BOLT_SIZE[2] / 2 + 0.06; mesh.add(fletch);
    const centre = tip.map((v, i) => v - dir[i] * BOLT_SIZE[2] * (0.5 - BOLT_SINK));
    mesh.position.set(...centre); mesh.lookAt(centre[0] + dir[0], centre[1] + dir[1], centre[2] + dir[2]);
    this.group.add(mesh);
    const bolt = {mesh, cell, tip: [...tip], dir: [...dir]};
    this.bolts.push(bolt);
    return bolt;
  }

  /**
   * Command. A bolt that struck nothing living lands in a block: it sticks there, a thunk and chips.
   * @param {number[]} at - point on the face @param {number[]} dir - unit flight direction @param {{x, y, z, id}} block
   */
  boltLanded(at, dir, block) {
    const g = this.g;
    this.stickBolt(at, dir, [block.x, block.y, block.z]);
    g.sound("ars_pin", at[0], at[1], at[2], {volume: 0.7});
    g.sound(`dig_${soundOf(block.id)}`, at[0], at[1], at[2], {volume: 0.5});
    g.particles.burst(at, g.interact.chipColor(blocks[block.id]), 6, 2.4, 0.06, 0.4, 8);
  }

  /**
   * Command. A bolt strikes a creature: damage, then the creature (or its body, if the bolt killed it) is carried along the flight to the
   * surface behind it within the weapon's pin reach and nailed there. With nothing behind, it is only knocked back.
   *
   * @param {object} mob - mobs.js Mob
   * @param {number[]} at - where the bolt struck its body
   * @param {number[]} dir - unit flight direction
   * @param {number} damage
   * @param {object} w - the WEAPONS entry
   */
  pinBolt(mob, at, dir, damage, w) {
    const g = this.g, b = mob.body, hitHeight = at[1] - b.y;
    const behind = g.world.raycast(at, dir, w.pinReach + b.w);
    const group = mob.model.group, parts = mob.model.parts;
    g.damageMob(mob, damage, at, behind ? 0 : 4);
    g.sound("hit_marker", undefined, undefined, undefined, {volume: 0.5});
    g.arsenal?.markHit();
    g.particles.burst(at, mob.def?.blood ?? [0.85, 0.16, 0.12], 8, 2.6, 0.07, 0.5, 8);
    if (!behind) { g.drops.spawn({id: ITEM.heavy_bolt, n: 1}, at); return; }
    const surface = at.map((v, i) => v + dir[i] * behind.t), normal = [behind.nx, behind.ny, behind.nz];
    const to = pinPosition(surface, normal, hitHeight, b), from = [b.x, b.y, b.z];
    const bolt = this.stickBolt(surface, dir, [behind.x, behind.y, behind.z]);
    const dist = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const pin = {mob, from, to, t: 0, carry: Math.max(0.02, dist / CARRY_SPEED), left: w.pinTime, bolt, yaw: faceAlong([-dir[0], 0, -dir[2]]), hitHeight, surface, age: 0};
    bolt.pin = pin;
    if (mob.removed) this.makeCorpse(pin, group, parts);
    else mob.held = true;
    this.pinned.push(pin);
    g.sound("ars_pin", surface[0], surface[1], surface[2]);
  }

  /** Command. Turns a pin into a limp body: the dead creature's model goes back into the world, hung on the bolt. */
  makeCorpse(pin, group, parts) {
    this.group.add(group);  // mobs.js removed it from its own group when the creature died
    pin.corpse = {group, parts, age: 0};
    pin.mob = null;
  }

  /** Command. Steps pins (carry, struggle, release, corpses sinking) and takes back stuck bolts the player walks over. */
  update(dt) {
    const g = this.g;
    for (const pin of [...this.pinned]) {
      pin.t = Math.min(pin.carry, pin.t + dt); pin.age += dt;
      const k = pin.t / pin.carry, pos = pin.from.map((v, i) => v + (pin.to[i] - v) * k);
      if (pin.mob && pin.mob.removed) { const m = pin.mob; this.makeCorpse(pin, m.model.group, m.model.parts); }  // shot dead while it hung
      if (pin.corpse) { if (this.updateCorpse(pin, pos, dt)) this.unpin(pin); continue; }
      const m = pin.mob, b = m.body;
      b.x = pos[0]; b.y = pos[1]; b.z = pos[2]; b.vx = b.vy = b.vz = 0;
      m.model.group.position.set(...pos);
      m.model.group.rotation.set(0, pin.yaw, Math.sin(pin.age * STRUGGLE_RATE) * STRUGGLE_ANGLE * (k >= 1 ? 1 : 0));
      pin.left -= dt;
      if (pin.left <= 0) { m.held = false; this.unpin(pin); g.sound(m.def.snd.hurt, b.x, b.y + 0.5, b.z); }  // it tears free; the bolt stays in the wall
    }
    if (g.player.mode === "spectator") return;
    const pb = g.player.body;
    for (const bolt of [...this.bolts]) {
      if (bolt.pin) continue;
      if (g.world.getBlock(...bolt.cell) <= 0) { this.removeBolt(bolt); g.drops.spawn({id: ITEM.heavy_bolt, n: 1}, bolt.tip); continue; }  // the block it was in is gone: it falls out
      if (Math.hypot(bolt.tip[0] - pb.x, bolt.tip[1] - (pb.y + 0.9), bolt.tip[2] - pb.z) > PICKUP_REACH) continue;
      if (g.inventory.add(ITEM.heavy_bolt, 1) > 0) continue;  // the pack is full: it stays
      this.removeBolt(bolt); g.sound("pickup");
    }
  }

  /** Command. Places and poses a pinned body: flat against the surface, limbs hanging; after its time it sinks. Returns true when it is gone. */
  updateCorpse(pin, pos, dt) {
    const c = pin.corpse; c.age += dt;
    const sink = Math.max(0, c.age - CORPSE_TIME) / SINK_TIME;
    c.group.position.set(pos[0], pos[1], pos[2]);
    c.group.rotation.set(0, pin.yaw, 0.15);
    c.group.scale.setScalar(Math.max(0.001, 1 - sink));
    for (const [name, part] of Object.entries(c.parts)) if (LIMB.test(name)) part.rotation.set(LIMP_ANGLE + Math.sin(c.age * 2 + name.length) * LIMP_SWAY, 0, 0);
    return sink >= 1;
  }

  /** Command. Ends a pin: a body is freed from memory; the bolt stays in the wall to be taken back. */
  unpin(pin) {
    if (pin.corpse) { this.group.remove(pin.corpse.group); pin.corpse.group.traverse(o => o.geometry?.dispose()); }
    pin.bolt.pin = null;
    this.pinned.splice(this.pinned.indexOf(pin), 1);
  }

  /** Command. Removes a stuck bolt. */
  removeBolt(bolt) { this.group.remove(bolt.mesh); this.bolts.splice(this.bolts.indexOf(bolt), 1); }

  /** Command. Frees everything (leaving a world). */
  clear() {
    for (const pin of [...this.pinned]) { if (pin.mob) pin.mob.held = false; this.unpin(pin); }
    for (const bolt of [...this.bolts]) this.removeBolt(bolt);
  }
}
