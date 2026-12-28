/**
 * Reactive effects: the things that make the small ambient effects answer to what happens around them.
 *   - every frame it tells the Disturbances table (disturb.js) where the player, nearby creatures, vehicles, shots and rotor craft are, so leaves,
 *     petals and dust motes are blown aside and settle again; blasts blow them radially;
 *   - petals and leaf litter on the ground fly up when walked through (the block stays: the world is not edited by decoration);
 *   - ten times a second it looks at vehicles, helicopters and shots over water: a hull pushes rings out, a hard entry splashes by its size and speed,
 *     a helicopter low over water whips rings under it.
 * Creatures and items entering water are handled by splashes.js (`watch`); the player's own wake by water.js (`updateSwimmer`).
 * The whole thing is decoration, so it measures the frame time and steps itself down (`reactiveLevel`) before it could ever cost a frame.
 */
import {ID, blocks} from "../blocks.js";
import {hexRgb} from "../color.js";
import {Disturbances, reactiveLevel} from "./disturb.js";
import {splashStrength} from "./splashes.js";

/** Bodies this close to the player (blocks) are registered: the particles that react live within the leaf and dust radius (18) of the player, a push reaches a little beyond it. */
const NEAR = 30;
/** Seconds between looks at vehicles and shots over water. */
const WATER_PERIOD = 0.1;
/** Smoothing of the frame time (share of the new frame): about the last 30 frames. */
const FRAME_SMOOTH = 0.03;
/** Ground litter that flies up when walked through (block keys). */
const LITTER_KEYS = ["petals_pink", "petals_white", "litter_oak", "litter_maple", "litter_gold", "pine_needles"];
/** Walking speed (blocks/s) from which litter is kicked up, pieces per second at a sprint (6.6), their size (blocks), life (s), the lift and sideways spread (blocks/s). */
const KICK_SPEED = 1.2, KICK_RATE = 14, KICK_SIZE = 0.06, KICK_LIFE = [1.2, 2.4], KICK_UP = [1.5, 3.2], KICK_SIDE = 1.4;
/** A craft this fast (blocks/s) or slower on water makes no wake; the seconds between its rings at 1 block/s of speed (shorter when faster); blocks above the water a helicopter still stirs it. */
const HULL_WAKE_SPEED = 0.8, HULL_RING_EVERY = 0.9, WASH_HEIGHT = 14;
/** Seconds between the rings under a helicopter's rotors. */
const WASH_RING_EVERY = 0.35;
/** Size of a shot in water (of 1): a plain bolt, and one that blows up. */
const SHOT_SIZE = 0.25, BLAST_SHOT_SIZE = 0.7;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = x => Math.max(0, Math.min(1, x));

export class Reactive {
  /**
   * @param {import("../game.js").Game} game
   * @param {import("./sprites.js").Sprites} sprites
   * @param {import("./splashes.js").Splashes} splashes
   * @param {import("./ripples.js").RippleSet} ripples
   */
  constructor(game, sprites, splashes, ripples) {
    this.g = game; this.sprites = sprites; this.splashes = splashes; this.ripples = ripples;
    this.disturb = new Disturbances();
    this.level = 0; this.frame = 1 / 60; this.last = 0; this.timer = 0;
    /** Tests on software GL (a frame takes a second) switch the automatic step-down off. */
    this.auto = true;
    this.litter = new Set(LITTER_KEYS.map(k => ID[k]));
  }

  /** Command. A blast: leaves and motes near it are thrown outward for a moment. */
  blast(x, y, z, radius) { if (this.g.settings.fxReactive && this.level < 2) this.disturb.blast(x, y, z, radius); }

  /** Command. Advances the reactive effects once per frame. @param {number} dt - seconds */
  update(dt) {
    const g = this.g, now = performance.now();
    if (this.last && this.auto) { this.frame += ((now - this.last) / 1000 - this.frame) * FRAME_SMOOTH; this.level = reactiveLevel(this.frame, this.level); }
    this.last = now;
    const d = this.disturb;
    d.begin(dt);
    if (!g.settings.fxReactive || this.level >= 2) { d.blasts.length = 0; return; }
    const p = g.player, b = p.body;
    d.body(b.x, b.y + b.h / 2, b.z, b.w / 2, b.vx, b.vy, b.vz, p.sprinting ? 1.4 : 1);
    this.kickLitter(dt);
    for (const a of g.assemblies?.list ?? []) this.registerAssembly(a, b);
    if (this.level === 0) {
      for (const m of g.mobs?.list ?? []) { const mb = m.body; if (this.near(mb, b)) d.body(mb.x, mb.y + mb.h / 2, mb.z, mb.w / 2, mb.vx, mb.vy, mb.vz, Math.sqrt(mb.w * mb.h)); }
      for (const s of g.projectiles?.list ?? []) if (this.near({x: s.pos[0], y: s.pos[1], z: s.pos[2]}, b)) d.body(s.pos[0], s.pos[1], s.pos[2], 0.15, s.vel[0], s.vel[1], s.vel[2], 0.4);
    }
    this.timer += dt;
    if (this.timer >= WATER_PERIOD) { this.timer = 0; this.overWater(); }
  }

  /** Query. Whether a body is within NEAR of the player. */
  near(q, b) { return Math.abs(q.x - b.x) < NEAR && Math.abs(q.z - b.z) < NEAR && Math.abs(q.y - b.y) < NEAR; }

  /** Command. Registers one assembly (vehicle, ship, craft): a moving body, and a rotor wash when it has rotors. */
  registerAssembly(a, playerBody) {
    const c = a.sphereCentre, r = a.sphereRadius;
    if (!c || !this.near({x: c[0], y: c[1], z: c[2]}, playerBody)) return;
    this.disturb.body(c[0], c[1], c[2], r * 0.5, a.speed[0], a.speed[1], a.speed[2], 1.5);
    if (a.washRadius) this.disturb.wash(c[0], a.pos[1], c[2], a.washRadius, 0.35 + 0.65 * clamp01(a.controller?.throttle ?? 0));
  }

  /** Command. A player moving through petals or leaf litter kicks some of it into the air (sprites that react, so they scatter further when a body passes again). */
  kickLitter(dt) {
    const g = this.g, b = g.player.body, speed = Math.hypot(b.vx, b.vz);
    if (speed < KICK_SPEED || !b.onGround) return;
    const id = g.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.05), Math.floor(b.z));
    if (!this.litter.has(id)) return;
    const rgb = hexRgb(blocks[id].color), tint = g.fx.tint(b.x, b.y, b.z), expected = KICK_RATE * (speed / 6.6) * dt;
    for (let k = Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0); k-- > 0;) {
      this.sprites.add({
        p: [b.x + rand(-0.4, 0.4), b.y + 0.1, b.z + rand(-0.4, 0.4)], v: [b.vx * 0.4 + rand(-KICK_SIDE, KICK_SIDE), rand(...KICK_UP), b.vz * 0.4 + rand(-KICK_SIDE, KICK_SIDE)],
        rgb: rgb.map(c => Math.min(1, c * tint * rand(0.85, 1.1))), alpha: 1, size: KICK_SIZE * rand(0.8, 1.4), life: rand(...KICK_LIFE), grav: 6, drag: 1.6, sway: 0.7, wind: 1.2, react: 1,
      });
    }
  }

  /** Command. Vehicles, rotor craft and shots over water: wakes, splashes and rotor rings. */
  overWater() {
    const g = this.g, b = g.player.body, s = this.splashes, w = s.water, now = performance.now();
    if (!g.settings.fxSplash) return;
    for (const a of g.assemblies?.list ?? []) {
      const c = a.sphereCentre; if (!c || !this.near({x: c[0], y: c[1], z: c[2]}, b)) continue;
      const hSpeed = Math.hypot(a.speed[0], a.speed[2]), size = clamp01(a.sphereRadius / 6), bottom = c[1] - a.sphereRadius * 0.4;
      const surface = s.surfaceAt(c[0], bottom, c[2]), wet = surface !== null;
      if (wet && a.fxWet === false && a.speed[1] < -1) s.at(c[0], bottom, c[2], splashStrength(a.speed[1], hSpeed) * Math.max(0.3, size));
      a.fxWet = wet;
      if (wet && hSpeed > HULL_WAKE_SPEED && (a.fxRing ?? 0) <= now) {
        a.fxRing = now + 1000 * HULL_RING_EVERY / Math.max(1, hSpeed);
        this.ripples.ring([c[0], surface, c[2]], {strength: 0.3 + 0.4 * size, radius: 1 + 3 * size, life: 1.2});
      }
      if (a.washRadius && (a.fxWash ?? 0) <= now) {
        const throttle = clamp01(a.controller?.throttle ?? 0);
        for (let dy = 0; dy <= WASH_HEIGHT; dy++) {
          const y = Math.floor(a.pos[1]) - dy, id = g.world.getBlock(Math.floor(c[0]), y, Math.floor(c[2]));
          if (id === 0) continue;
          const surf = w.isWater(id) ? w.surfaceAbove(Math.floor(c[0]), y, Math.floor(c[2])) : null;
          if (surf !== null) {
            a.fxWash = now + 1000 * WASH_RING_EVERY;
            const near = 1 - dy / WASH_HEIGHT;
            this.ripples.ring([c[0], surf, c[2]], {strength: (0.2 + 0.5 * near) * (0.4 + 0.6 * throttle), radius: a.washRadius * (0.8 + near), life: 0.9});
          }
          break;
        }
      }
    }
    if (this.level > 0) return;
    for (const p of g.projectiles?.list ?? []) {
      const wet = w.isWater(g.world.getBlock(Math.floor(p.pos[0]), Math.floor(p.pos[1]), Math.floor(p.pos[2])));
      if (wet && p.fxWet === false) s.at(p.pos[0], p.pos[1], p.pos[2], splashStrength(p.vel[1], Math.hypot(p.vel[0], p.vel[2])) * (p.extra?.blast ? BLAST_SHOT_SIZE : SHOT_SIZE));
      p.fxWet = wet;
    }
  }
}
