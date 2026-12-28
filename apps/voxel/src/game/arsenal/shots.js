/**
 * Everything the arsenal sends flying: bolts, seeker rockets, mortar shells and their bomblets, lance bolts and grenades. One list, stepped
 * in short sub-steps so a fast shot never passes through a thin wall; what happens on a hit depends on the kind.
 */
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {soundOf} from "../combat.js";
import {aimPoint} from "./sights.js";
import {bounceOff, burstVelocities, steer, clingPosition} from "./designs.js";
import {Clouds, mineTriggered, runEffect} from "../weapons/thrown.js";
import {turretStep} from "../weapons/deployables.js";

/** Longest sub-step of a flying shot (blocks), so it cannot skip a block or a small creature. */
const SUBSTEP = 0.4;
/** Seconds a shot may fly before it is dropped (it has left everything behind). */
const LIFETIME = 8;
/** Bomblets go off on their first touch, or after this many seconds in the air. */
const BOMBLET_FUSE = 1.1;
/** Below this speed (blocks/s) a bouncing grenade or shell stops bouncing and rolls to a stop. */
const REST_SPEED = 1.5;
/** Pitch of the knock a sticky grenade makes when it clings (a dull thud against the bounce's tink). */
const STICK_PITCH = 0.55;
/** Look of each kind of shot: box size [x, y, z] in blocks (z along the flight) and colour. */
const LOOK = {
  bolt: {size: [0.05, 0.05, 0.62], color: 0xc4c8cc},
  rocket: {size: [0.12, 0.12, 0.42], color: 0xd6dade},
  shell: {size: [0.2, 0.2, 0.26], color: 0x4a5a3a},
  bomblet: {size: [0.1, 0.1, 0.1], color: 0xe8c93e},
  lance: {size: [0.09, 0.09, 0.7], color: 0x9ff5ff},
  grenade: {size: [0.16, 0.18, 0.16], color: 0x4a5a3a},
};

export class Shots {
  /**
   * @param {object} game
   * @param {THREE.Group} group - where shot meshes live
   * @param {{pinBolt: Function, boltLanded: Function}} pins - the pin keeper (pins.js)
   */
  constructor(game, group, pins) {
    this.g = game; this.group = group; this.pins = pins;
    this.list = [];
    this.clouds = new Clouds(game); // smoke grenades (weapons/thrown.js)
    this.geos = {}; this.mats = {};
  }

  /** Query. A new mesh for a kind of shot (geometry and material shared per kind). */
  mesh(kind) {
    const l = LOOK[kind];
    this.geos[kind] ??= new THREE.BoxGeometry(...l.size);
    this.mats[kind] ??= new THREE.MeshBasicMaterial({color: l.color});
    const m = new THREE.Mesh(this.geos[kind], this.mats[kind]);
    this.group.add(m);
    return m;
  }

  /**
   * Command. Launches a shot.
   * @param {object} s - {kind, weapon (WEAPONS entry), pos, vel, gravity, damage, pierce?, fuse?, bounces?, light?, ghost? (another player's shot: a picture only)}
   */
  launch(s) {
    const shot = {age: 0, hits: new Set(), gravity: 0, pierce: 0, light: 0, ...s, pos: [...s.pos], vel: [...s.vel], mesh: this.mesh(s.kind)};
    shot.mesh.position.set(...shot.pos);
    this.list.push(shot);
    return shot;
  }

  /** Command. Steps every shot. */
  update(dt) {
    const g = this.g, p = g.player;
    this.clouds.update(dt);
    for (const s of [...this.list]) {
      s.age += dt;
      if (s.kind === "rocket" && s.age > s.weapon.arm) s.vel = steer(s.vel, aimPoint(g, p.eye, p.dir).map((v, i) => v - s.pos[i]), s.weapon.turn * dt);
      if (!s.stuck) s.vel[1] -= s.gravity * dt;
      if (s.fuse !== undefined) { s.fuse -= dt; if (s.fuse <= 0) { this.burst(s); continue; } }
      if (s.weapon.mine && s.stuck && !s.ghost && mineTriggered(g, s, dt)) { this.burst(s); continue; } // a Claymore Mine goes off when a hostile creature comes near (weapons/thrown.js)
      if (s.weapon.turret && s.stuck && !s.ghost && turretStep(g, s, dt)) { this.remove(s); continue; } // a Sentry Turret shoots what it sees until it is spent (weapons/deployables.js)
      if (s.stuck && this.cling(s)) { s.mesh.position.set(...s.pos); this.trail(s, dt); continue; }
      const speed = Math.hypot(...s.vel), steps = Math.max(1, Math.ceil(speed * dt / SUBSTEP)), h = dt / steps;
      let done = s.age > LIFETIME;
      for (let k = 0; k < steps && !done; k++) done = this.step(s, speed * h);
      if (done) { this.remove(s); continue; }
      s.mesh.position.set(...s.pos);
      if (speed > 0.01) s.mesh.lookAt(s.pos[0] + s.vel[0], s.pos[1] + s.vel[1], s.pos[2] + s.vel[2]);
      this.trail(s, dt);
    }
  }

  /** Command. Moves a shot one sub-step and resolves what it touches. Returns true when the shot is finished. */
  step(s, len) {
    const g = this.g, speed = Math.hypot(...s.vel);
    if (speed === 0) return false;
    const dir = s.vel.map(v => v / speed);
    const block = g.rayShot(s.pos, dir, len), reach = block ? Math.min(len, block.t) : len;
    if (g.portals.carryShot(s, dir, len, reach)) return false; // through an open portal (portals.js)
    const mob = s.kind === "grenade" && !(s.weapon.stick && !s.ghost) ? null : g.mobs.rayHit(s.pos, dir, reach);  // a grenade bounces past creatures (a sticky one clings to them); everything else strikes them
    if (mob && !s.hits.has(mob.mob.id)) {
      const at = s.pos.map((v, i) => v + dir[i] * mob.t);
      s.hits.add(mob.mob.id);
      return this.hitMob(s, mob.mob, at, dir);
    }
    if (block) {
      const at = s.pos.map((v, i) => v + dir[i] * block.t);
      return this.hitBlock(s, block, at, dir);
    }
    for (let i = 0; i < 3; i++) s.pos[i] += dir[i] * len;
    return false;
  }

  /** Command. A shot reaches a creature. Returns true when the shot is finished. */
  hitMob(s, mob, at, dir) {
    const g = this.g;
    if (s.ghost) { g.particles.burst(at, [1, 0.85, 0.5], 5, 2, 0.06, 0.3, 4); return true; } // online (netfx.js)
    s.pos = at;
    switch (s.kind) {
      case "bolt": this.pins.pinBolt(mob, at, dir, s.damage, s.weapon); return true;
      case "lance":
        g.damageMob(mob, s.damage, at, 2);
        g.particles.burst(at, [0.6, 0.95, 1], 10, 3, 0.07, 0.4, 0);
        g.sound("hit_marker", undefined, undefined, undefined, {volume: 0.5, pitch: 1.3});
        g.arsenal?.markHit();
        return s.pierce-- <= 0;
      case "bomblet": case "rocket": case "shell": this.burst(s); return true;
      case "grenade": this.stickTo(s, {mob, offset: at.map((v, i) => v - [mob.body.x, mob.body.y, mob.body.z][i])}); return false;
      default: return true;
    }
  }

  /** Command. A shot reaches a block. Returns true when the shot is finished. */
  hitBlock(s, block, at, dir) {
    const g = this.g, n = [block.nx, block.ny, block.nz];
    if (s.ghost && s.kind !== "shell" && s.kind !== "grenade") { g.particles.burst(at, [1, 0.85, 0.5], 5, 2, 0.06, 0.3, 4); return true; } // online (netfx.js)
    s.pos = at.map((v, i) => v + n[i] * 0.02);
    switch (s.kind) {
      case "bolt": this.pins.boltLanded(at, dir, block); return true;
      case "lance":
        g.particles.burst(at, [0.6, 0.95, 1], 12, 3, 0.06, 0.45, 2);
        g.sound(`dig_${soundOf(block.id)}`, at[0], at[1], at[2], {volume: 0.5});
        if (!block.asm && blocks[block.id].key.includes("glass")) g.interact.breakAt(block.x, block.y, block.z, false); // light through glass shatters it
        return true;
      case "shell": case "grenade": {
        if (s.weapon.stick || s.weapon.mine || s.weapon.turret) { this.stickTo(s, {cell: [block.x, block.y, block.z]}); return false; }
        s.vel = bounceOff(s.vel, n, s.weapon.bounce);
        if (Math.hypot(...s.vel) > REST_SPEED) g.sound(s.kind === "shell" ? "ars_skip" : "ars_tink", at[0], at[1], at[2], {volume: 0.6});
        if (s.kind === "shell" && (--s.bounces < 0 || Math.hypot(...s.vel) < REST_SPEED)) { this.burst(s); return true; }  // out of skips, or it came to rest
        if (Math.hypot(...s.vel) < REST_SPEED) s.vel = [0, 0, 0];  // it lies where it stopped (the fuse still runs)
        return false;
      }
      default: this.burst(s); return true;
    }
  }

  /** Command. A sticky grenade clings to what it touched: a creature (`to.mob`, at `to.offset` from its feet) or a block (`to.cell`). The fuse keeps running. */
  stickTo(s, to) {
    s.vel = [0, 0, 0]; s.stuck = to;
    this.g.sound("ars_tink", s.pos[0], s.pos[1], s.pos[2], {volume: 0.7, pitch: STICK_PITCH});
  }

  /**
   * Command. Holds a clinging grenade where it clings: it rides its creature, and lets go (it falls from there) when the creature is gone or the block under it is.
   * @returns {boolean} true while it still clings
   */
  cling(s) {
    const {mob, cell} = s.stuck, gone = mob ? mob.removed || mob.health <= 0 : this.g.world.getBlock(...cell) === 0;
    if (gone) { s.stuck = null; return false; }
    if (mob) s.pos = clingPosition(mob.body, s.stuck.offset);
    return true;
  }

  /** Command. A shell, rocket, bomblet or grenade goes off: a blast; a cluster shell scatters its bomblets. */
  burst(s) {
    const g = this.g, w = s.weapon;
    if (s.ghost) { g.particles.burst(s.pos, [1, 0.75, 0.3], 30, 4, 0.15, 0.6, 4); this.remove(s); return; } // online (netfx.js)
    if (runEffect(this, s)) { this.remove(s); return; } // smoke and flash grenades: no blast (weapons/thrown.js)
    if (s.kind === "shell") {
      g.explode(s.pos[0], s.pos[1], s.pos[2], 1.2, {owner: "player", damage: s.damage});
      for (const v of burstVelocities(w.bomblets, w.bombletSpeed, Math.random)) this.launch({kind: "bomblet", weapon: w, pos: s.pos, vel: v, gravity: w.gravity, damage: w.bombletDmg, fuse: BOMBLET_FUSE * (0.7 + Math.random() * 0.6)});
    } else if (s.kind === "bomblet") {
      g.sound("ars_bomblet", s.pos[0], s.pos[1], s.pos[2]);
      g.explode(s.pos[0], s.pos[1], s.pos[2], w.bombletBlast, {owner: "player", damage: s.damage});
    } else g.explode(s.pos[0], s.pos[1], s.pos[2], w.blast, {owner: "player", damage: s.damage});
    this.remove(s);
  }

  /** Command. Smoke and sparks behind a shot. */
  trail(s, dt) {
    const g = this.g, r = () => (Math.random() - 0.5) * 0.5;
    if (s.kind === "rocket") g.particles.add(s.pos, [r(), r() - 0.3, r()], Math.random() < 0.5 ? [1, 0.7, 0.25] : [0.62, 0.62, 0.64], 0.12, 0.6, -0.5);
    else if (s.kind === "lance" && Math.random() < dt * 60) g.particles.add(s.pos, [r(), r(), r()], [0.7, 0.95, 1], 0.06, 0.25, 0);
    else if ((s.kind === "grenade" || s.kind === "shell") && s.fuse !== undefined && Math.random() < dt * 12) g.particles.add(s.pos, [0, 0.6, 0], [1, 0.6, 0.2], 0.05, 0.3, -0.5);
  }

  /** Command. Removes a shot. */
  remove(s) {
    this.group.remove(s.mesh);
    const i = this.list.indexOf(s);
    if (i >= 0) this.list.splice(i, 1);
  }

  /** Query. Lights of glowing shots: [x, y, z, level]. */
  lights() { return this.list.filter(s => s.light).map(s => [s.pos[0], s.pos[1], s.pos[2], s.light]); }

  /** Command. Drops every shot (leaving a world). */
  clear() { for (const s of [...this.list]) this.remove(s); this.clouds.clear(); }
}
