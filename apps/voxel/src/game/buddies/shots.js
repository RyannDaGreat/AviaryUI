/**
 * Shots between creatures: when a creature that fights a Buddy (or a Buddy itself) fires through the `shoot` hook, the shot flies here instead
 * of in combat.js (whose creature shots only look for the player). It hits its target creature or a block.
 */
import * as THREE from "three";
import {ENEMY_LOOKS} from "../enemies/looks.js";

/** Colour and size of the looks the older creatures fire (combat.js keeps its own table private); the new enemies' looks come from enemies/looks.js. */
const LOOKS = {spore: {color: "#8a5ac8", size: 0.16}, pebble: {color: "#c4c8cc", size: 0.07}, ...ENEMY_LOOKS};
/** Look of a shot whose look is in neither table. */
const PLAIN = {color: "#e0e0e0", size: 0.1};
/** Seconds a shot lives; extra reach of the target's box (blocks) so a fast shot does not slip past a small creature. */
const LIFETIME = 5, HIT_SLACK = 0.15;
/** Shot gravity when the shot does not say (combat.js default for creature shots). */
const SHOT_GRAVITY = 9;

export class CreatureShots {
  /** @param {object} game @param {(stand: object, damage: number, fx: number, fz: number) => void} strike - the runtime's hit */
  constructor(game, strike) {
    this.g = game; this.strike = strike;
    this.list = [];
    this.group = new THREE.Group();
    game.renderer.scene.add(this.group);
    this.cache = new Map();
  }

  /**
   * Command. Fires a shot at the creature in a stand-in (ai.js standIn).
   * @param {{x, y, z, vx, vy, vz, damage, kind, gravity?}} s - the `shoot` hook's spec
   * @param {{mob: object, by: object}} stand
   */
  fire(s, stand) {
    const look = LOOKS[s.kind] ?? PLAIN;
    if (!this.cache.has(look)) this.cache.set(look, [new THREE.BoxGeometry(look.size, look.size, look.long ?? look.size), new THREE.MeshBasicMaterial({color: look.color})]);
    const mesh = new THREE.Mesh(...this.cache.get(look));
    mesh.position.set(s.x, s.y, s.z);
    this.group.add(mesh);
    this.list.push({pos: [s.x, s.y, s.z], vel: [s.vx, s.vy, s.vz], gravity: s.gravity ?? SHOT_GRAVITY, damage: s.damage, stand, mesh, age: 0});
  }

  /** Command. Moves the shots; a shot that reaches its target hits it, one that meets a block ends there. */
  update(dt) {
    const w = this.g.world;
    for (const s of [...this.list]) {
      s.age += dt; s.vel[1] -= s.gravity * dt;
      const speed = Math.hypot(...s.vel), dir = s.vel.map(v => v / (speed || 1)), step = speed * dt, t = s.stand.mob, b = t.body;
      const block = w.raycast(s.pos, dir, step);
      const reach = block ? block.t : step;
      let hit = false;
      for (let k = 0; k <= reach && !hit; k += 0.2) {
        const x = s.pos[0] + dir[0] * k, y = s.pos[1] + dir[1] * k, z = s.pos[2] + dir[2] * k, h = b.w / 2 + HIT_SLACK;
        hit = !t.removed && Math.abs(x - b.x) < h && Math.abs(z - b.z) < h && y > b.y - HIT_SLACK && y < b.y + b.h + HIT_SLACK;
      }
      if (hit) { this.strike(s.stand, s.damage, s.pos[0], s.pos[2]); this.remove(s); continue; }
      if (block || s.age > LIFETIME) {
        if (block) this.g.particles.burst(s.pos.map((v, i) => v + dir[i] * block.t), [0.8, 0.8, 0.8], 5, 2, 0.07, 0.4, 8);
        this.remove(s); continue;
      }
      for (let i = 0; i < 3; i++) s.pos[i] += dir[i] * step;
      s.mesh.position.set(...s.pos);
    }
  }

  /** Command. Removes one shot. */
  remove(s) { this.group.remove(s.mesh); this.list.splice(this.list.indexOf(s), 1); }

  /** Command. Removes every shot and the shared meshes. */
  clear() {
    for (const s of [...this.list]) this.remove(s);
    for (const [geo, mat] of this.cache.values()) { geo.dispose(); mat.dispose(); }
    this.cache.clear();
    this.g.renderer.scene.remove(this.group);
  }
}
