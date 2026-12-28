/**
 * Water effects: spray, mist and droplets at waterfalls, bubbles (seabed streams, the swimmer, falls, vents), splashes and wakes.
 * Particles go into the shared sprite pool, rings into the ripple array the water shader draws.
 */
import {blocks} from "../blocks.js";
import {SHAPE} from "./sprites.js";
import {SITE} from "./sites.js";
import {PLUNGE_SLOTS, fallStrength} from "./ripples.js";

/** Plunge pools drawn at once is PLUNGE_SLOTS; the nearest falls this many also throw spray and mist (the rest only draw their foam, if a slot is free). */
const BUSY_FALLS = 8, BUSY_VENTS = 6;
/** The most seabed bubble streams active at once, and the distance range of a new one from the player. */
const STREAMS = 5, STREAM_NEAR = 3, STREAM_FAR = 13;
/** Most blocks scanned upward to find a water surface (a scan, so it needs a bound). */
const SURFACE_SCAN = 80;
/** Spray and mist colours (screen values, before the light tint). */
const FOAM = [0.93, 0.97, 1.0], MIST = [0.88, 0.94, 1.0], BUBBLE = [0.8, 0.93, 1.0];
/** Where a biome asks for a soft mist (`softMist`: Falls Reach), the fall makes no white spray, droplets or lip sparks (they read as speckle against dark rock) and its mist puffs come this many times as often. */
const SOFT_MIST_GAIN = 3;
/** Rates per second at full fall strength. */
const SPRAY_RATE = 30, MIST_RATE = 4.5, DROPLET_RATE = 5, FALL_MIST_RATE = 1.3, LIP_RATE = 3, POOL_BUBBLE_RATE = 7, VENT_RATE = 12, STREAM_RATE = 5;
/** Seconds between the breath bubbles of a swimmer under water, and bubbles per breath. */
const BREATH_EVERY = 2.6, BREATH_BUBBLES = 3;
/** A swimmer moving faster than this (blocks/s) leaves a bubble trail under water, and a wake on the surface. */
const TRAIL_SPEED = 2, WAKE_SPEED = 0.7;
/** Seconds between wake rings. */
const WAKE_EVERY = 0.28;
/** Droplets of a splash: at least SPLASH_DROPS[0], plus SPLASH_DROPS[1] at full strength. Bubbles carried under: the same way. */
const SPLASH_DROPS = [8, 44], ENTRY_BUBBLES = [3, 20];
/** A splash stronger than this also sends out a second, wider ring. */
const BIG_RING = 0.6;

const rand = (a, b) => a + Math.random() * (b - a);
/** Pure function. A whole number of events for an expected count (the fraction is a chance). @example spawnCount(2.5) // 2 or 3, 3 half the time */
const spawnCount = expected => Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);

export class WaterFx {
  /**
   * @param {import("../game.js").Game} game
   * @param {import("./sprites.js").Sprites} sprites
   * @param {import("./ripples.js").RippleSet} ripples
   * @param {import("./registry.js").SiteRegistry} sites
   */
  constructor(game, sprites, ripples, sites) {
    this.g = game; this.sprites = sprites; this.ripples = ripples; this.sites = sites;
    this.streams = []; this.streamTimer = 0;
    this.breathTimer = 0; this.wakeTimer = 0;
    this.ventCeil = new Map();
  }

  /** Query. Whether a block id is water. */
  isWater(id) { return id > 0 && blocks[id].liquid === "water"; }

  /**
   * Query. The height of the water surface above a water cell, or null where there is no water at the cell.
   * @param {number} x @param {number} y @param {number} z - integer cell
   */
  surfaceAbove(x, y, z) {
    const w = this.g.world;
    let yy = y;
    while (yy - y < SURFACE_SCAN && this.isWater(w.getBlock(x, yy, z))) yy++;
    if (yy === y) return null;
    const top = blocks[w.getBlock(x, yy - 1, z)];
    return yy - 1 + Math.min(0.9, top.level / 8 * 0.9);
  }

  /** Command. One bubble from a point, rising to the surface `ceil` and popping there. */
  bubble(x, y, z, ceil, big = 1) {
    const v = rand(0.9, 1.6);
    this.sprites.add({
      p: [x, y, z], v: [0, v, 0], rgb: BUBBLE, alpha: 0.9, size: rand(0.07, 0.14) * big, life: Math.min(8, (ceil - y) / v + 0.2),
      shape: SHAPE.BUBBLE, sway: 0.25, ceil,
    });
  }

  /** Command. What a popped bubble leaves: a few specks that hop off the surface. */
  pop(x, y, z, size) {
    for (let k = 0; k < 3; k++) this.sprites.add({p: [x, y, z], v: [rand(-0.5, 0.5), rand(0.6, 1.4), rand(-0.5, 0.5)], rgb: FOAM, alpha: 0.8, size: size * 0.4, life: rand(0.2, 0.4), grav: 9});
  }

  /**
   * Command. Where something lands in the water: a crown of droplets, rings on the surface and a puff of mist. A small strength is a plop (a few
   * droplets and one small ring), a full one a big splash (a tall crown, a second ring and a thick mist).
   *
   * @param {number} x @param {number} y @param {number} z - y is the water surface
   * @param {number} strength - 0..1 (effects/splashes.js `splashStrength`)
   * @param {number} [size] - scale of the ring and the droplets' reach: 1 for a body falling in, below 1 for a footstep (a ring that fits a puddle)
   */
  splash(x, y, z, strength, size = 1) {
    const tint = this.g.fx.tint(x, y, z);
    for (let k = 0, n = Math.round((SPLASH_DROPS[0] + SPLASH_DROPS[1] * strength) * size); k < n; k++) {
      const a = Math.random() * Math.PI * 2, out = rand(0.4, 1.6) * (0.4 + strength) * size;
      this.sprites.add({p: [x, y + 0.05, z], v: [Math.cos(a) * out, rand(2, 4.5) * (0.4 + strength), Math.sin(a) * out], rgb: FOAM.map(c => c * tint), alpha: 0.95, size: rand(0.05, 0.1), life: rand(0.5, 0.9), grav: 12});
    }
    this.ripples.ring([x, y, z], {strength: 0.4 + 0.6 * strength, radius: (0.9 + 2.2 * strength) * size, life: 1.1 + 0.5 * strength});
    if (strength > BIG_RING) this.ripples.ring([x, y, z], {strength: 0.4 * strength, radius: 1.6 + 3 * strength, life: 1.9});
    this.sprites.add({p: [x, y + 0.2, z], v: [0, 0.5, 0], rgb: MIST.map(c => c * tint), alpha: 0.12 + 0.12 * strength, size: (0.3 + strength * 0.7) * size, grow: 0.9, life: 0.9, shape: SHAPE.PUFF, drag: 1.5});
  }

  /** Command. Bubbles that a body brings under with it as it plunges into water: more and bigger for a harder entry. */
  entryBubbles(x, y, z, strength) {
    const surface = this.surfaceAbove(Math.floor(x), Math.floor(y), Math.floor(z)) ?? y + 0.5;
    for (let k = 0, n = Math.round(ENTRY_BUBBLES[0] + ENTRY_BUBBLES[1] * strength); k < n; k++) this.bubble(x + rand(-0.5, 0.5), y + rand(0, 1.2), z + rand(-0.5, 0.5), surface, 1.2);
  }

  /**
   * Command. Advances every water effect.
   * @param {number} dt - seconds
   * @param {{falls: boolean, bubbles: boolean, splash: boolean}} on - which effects are switched on
   */
  update(dt, on) {
    const g = this.g, cam = g.player.eye;
    const near = this.sites.near;
    if (on.falls) this.updateFalls(dt, near[SITE.FALL]);
    else this.ripples.setPools([]);
    if (on.bubbles) { this.updateVents(dt, near[SITE.VENT]); this.updateStreams(dt, cam); }
    this.updateSwimmer(dt, on);
  }

  /** Command. Spray, mist, droplets, pool foam and bubbles at the nearest falls. */
  updateFalls(dt, falls) {
    const w = this.g.world, pools = [], soft = this.g.deepBiome?.hit?.biome?.softMist === true;
    for (let n = 0; n < Math.min(falls.length, BUSY_FALLS); n++) {
      const f = falls[n], s = fallStrength(f.len), tint = this.g.fx.tint(f.x, f.y + 1, f.z);
      if (pools.length < PLUNGE_SLOTS) pools.push({x: f.x, y: f.y, z: f.z, strength: s});
      const foam = FOAM.map(c => c * tint), mist = MIST.map(c => c * tint);
      if (!soft) for (let k = spawnCount(SPRAY_RATE * s * dt); k-- > 0;) {
        const a = Math.random() * Math.PI * 2, out = rand(0.5, 2.2) * (0.6 + 0.8 * s), r = rand(0, 0.7);
        this.sprites.add({p: [f.x + Math.cos(a) * r, f.y + 0.1, f.z + Math.sin(a) * r], v: [Math.cos(a) * out, rand(1.5, 3.2 + 3 * s), Math.sin(a) * out], rgb: foam, alpha: 0.9, size: rand(0.045, 0.09), life: rand(0.45, 0.9), grav: 11});
      }
      for (let k = spawnCount(MIST_RATE * (soft ? SOFT_MIST_GAIN : 1) * s * dt); k-- > 0;) {
        this.sprites.add({p: [f.x + rand(-0.8, 0.8), f.y + 0.2, f.z + rand(-0.8, 0.8)], v: [rand(-0.3, 0.3), rand(0.35, 0.8), rand(-0.3, 0.3)], rgb: mist, alpha: 0.17 * (0.5 + 0.5 * s), size: rand(0.8, 1.4) * (0.7 + 0.6 * s), grow: 0.5, life: rand(2, 3.2), shape: SHAPE.PUFF, drag: 0.3, wind: 0.6});
      }
      if (!soft) for (let k = spawnCount(DROPLET_RATE * s * dt); k-- > 0;) {
        const a = Math.random() * Math.PI * 2;
        this.sprites.add({p: [f.x + Math.cos(a) * 0.55, f.y + rand(0.5, f.len), f.z + Math.sin(a) * 0.55], v: [Math.cos(a) * rand(0.3, 1), -rand(1, 3), Math.sin(a) * rand(0.3, 1)], rgb: foam, alpha: 0.9, size: 0.05, life: rand(0.5, 1), grav: 9});
      }
      if (f.len >= 4) for (let k = spawnCount(FALL_MIST_RATE * s * dt); k-- > 0;) {
        const a = Math.random() * Math.PI * 2;
        this.sprites.add({p: [f.x + Math.cos(a) * 0.6, f.y + rand(1, f.len - 0.5), f.z + Math.sin(a) * 0.6], v: [Math.cos(a) * 0.4, -0.5, Math.sin(a) * 0.4], rgb: mist, alpha: 0.1, size: 0.5, grow: 0.6, life: 1.5, shape: SHAPE.PUFF, wind: 0.6});
      }
      if (!soft) for (let k = spawnCount(LIP_RATE * s * dt); k-- > 0;) {
        this.sprites.add({p: [f.x + rand(-0.4, 0.4), f.y + f.len, f.z + rand(-0.4, 0.4)], v: [rand(-0.8, 0.8), rand(0.5, 1.6), rand(-0.8, 0.8)], rgb: foam, alpha: 0.8, size: 0.05, life: rand(0.3, 0.6), grav: 9});
      }
      if (this.isWater(w.getBlock(Math.floor(f.x), Math.floor(f.y) - 1, Math.floor(f.z)))) {
        for (let k = spawnCount(POOL_BUBBLE_RATE * s * dt); k-- > 0;) {
          this.bubble(f.x + rand(-0.9, 0.9), f.y - rand(0.3, 2.2), f.z + rand(-0.9, 0.9), f.y - 0.05, 0.9);
        }
      }
    }
    this.ripples.setPools(pools);
  }

  /** Command. Bubble columns over vents (hot rock under water). */
  updateVents(dt, vents) {
    for (let n = 0; n < Math.min(vents.length, BUSY_VENTS); n++) {
      const v = vents[n], key = `${v.x},${v.y},${v.z}`;
      let ceil = this.ventCeil.get(key);
      if (!ceil || ceil.until < performance.now()) {
        const surface = this.surfaceAbove(Math.floor(v.x), Math.floor(v.y), Math.floor(v.z));
        ceil = {y: surface, until: performance.now() + 5000};
        this.ventCeil.set(key, ceil);
      }
      if (ceil.y === null) continue;
      for (let k = spawnCount(VENT_RATE * dt); k-- > 0;) this.bubble(v.x + rand(-0.3, 0.3), v.y + rand(0, 0.3), v.z + rand(-0.3, 0.3), ceil.y, Math.random() < 0.15 ? 1.8 : 1);
    }
    if (this.ventCeil.size > 400) this.ventCeil.clear(); // vents seen long ago
  }

  /** Command. Under water: bubble streams that rise from the seabed around the player. */
  updateStreams(dt, cam) {
    const g = this.g, w = g.world;
    if (!g.player.underwater) { this.streams.length = 0; return; }
    this.streamTimer -= dt;
    if (this.streamTimer <= 0 && this.streams.length < STREAMS) {
      this.streamTimer = rand(0.4, 1.2);
      const a = Math.random() * Math.PI * 2, r = rand(STREAM_NEAR, STREAM_FAR);
      const x = Math.floor(cam[0] + Math.cos(a) * r), z = Math.floor(cam[2] + Math.sin(a) * r);
      for (let y = Math.floor(cam[1]) + 2; y > Math.floor(cam[1]) - 16; y--) {
        const id = w.getBlock(x, y, z);
        if (id < 0 || id === 0) break;
        if (!this.isWater(id)) {
          const ceil = this.isWater(w.getBlock(x, y + 1, z)) ? this.surfaceAbove(x, y + 1, z) : null;
          if (ceil !== null && blocks[id].solid) this.streams.push({x: x + 0.5, y: y + 1, z: z + 0.5, ceil, left: rand(1.5, 4)});
          break;
        }
      }
    }
    for (let i = this.streams.length - 1; i >= 0; i--) {
      const s = this.streams[i];
      s.left -= dt;
      for (let k = spawnCount(STREAM_RATE * dt); k-- > 0;) this.bubble(s.x + rand(-0.25, 0.25), s.y, s.z + rand(-0.25, 0.25), s.ceil);
      if (s.left <= 0) this.streams.splice(i, 1);
    }
  }

  /** Command. The player in water: breath bubbles and a trail under water, a wake on the surface (the splash on entering: splashes.js). */
  updateSwimmer(dt, on) {
    const g = this.g, p = g.player, b = p.body;
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (p.underwater && on.bubbles) {
      const surface = this.surfaceAbove(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z));
      this.breathTimer -= dt;
      if (this.breathTimer <= 0 && surface !== null) {
        this.breathTimer = BREATH_EVERY;
        const e = p.eye, d = p.dir;
        for (let k = 0; k < BREATH_BUBBLES; k++) this.bubble(e[0] + d[0] * 0.4 + rand(-0.1, 0.1), e[1] - 0.15 + k * 0.05, e[2] + d[2] * 0.4 + rand(-0.1, 0.1), surface);
      }
      if (speed > TRAIL_SPEED && surface !== null) for (let k = spawnCount(6 * dt); k-- > 0;) this.bubble(b.x + rand(-0.3, 0.3), b.y + rand(0.2, 1.4), b.z + rand(-0.3, 0.3), surface, 0.8);
    }
    if (p.inWater && !p.underwater && on.splash && Math.hypot(b.vx, b.vz) > WAKE_SPEED) {
      this.wakeTimer -= dt;
      if (this.wakeTimer <= 0) {
        this.wakeTimer = WAKE_EVERY;
        const surface = this.surfaceAbove(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z));
        if (surface !== null) {
          this.ripples.ring([b.x, surface, b.z], {strength: 0.55, radius: 1.5, life: 1.1});
          const tint = g.fx.tint(b.x, surface, b.z);
          for (let k = 0; k < 2; k++) this.sprites.add({p: [b.x + rand(-0.4, 0.4), surface + 0.03, b.z + rand(-0.4, 0.4)], rgb: FOAM.map(c => c * tint), alpha: 0.8, size: 0.07, life: 1.2});
        }
      }
    } else this.wakeTimer = 0;
  }
}
