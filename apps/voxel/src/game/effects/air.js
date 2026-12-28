/**
 * Air effects: leaves that fall off tree crowns, embers and smoke over fires and lava, dust motes in lit air indoors, cold breath.
 * All spawn into the shared sprite pool, near the player only.
 */
import {blocks} from "../blocks.js";
import {hexRgb} from "../color.js";
import {SHAPE} from "./sprites.js";
import {SITE, PLUME} from "./sites.js";
import {flueDepth} from "../chimneys/heat.js";

/** Leaves per second near the player, and the tries per second to find a crown that can shed (a try scans a column of blocks). */
const LEAF_RATE = 2.5, LEAF_TRIES = 40;
/** Radius around the player (blocks) where leaves fall, and how far above and below the player a crown is looked for. */
const LEAF_RADIUS = 18, LEAF_UP = 12, LEAF_DOWN = 4;
/** Fall speed of a leaf (blocks/s): the drag below slows its fall to about this. */
const LEAF_FALL = 0.75, LEAF_DRAG = 2.2, LEAF_GRAVITY = LEAF_FALL * LEAF_DRAG, LEAF_SWAY = 0.7, LEAF_WIND = 1.2;
/** Longest a leaf lives (seconds). */
const LEAF_LIFE_MAX = 9;
/** Embers per second from a campfire at flame size 1 (a torch scales by its flame size, lava surface sites give LAVA_EMBER_RATE each). */
const CAMPFIRE_EMBERS = 7, LAVA_EMBER_RATE = 0.35, SMOKE_RATE = 1.6;
/** Embers are thrown from this many of the nearest flames and lava sites per frame. */
const FLAME_SOURCES = 10;
/** Dust motes per second near the player and the tries per second to find lit air, the radius and vertical range around the player, and how far up a roof is looked for. */
const MOTE_RATE = 7, MOTE_TRIES = 30, MOTE_RADIUS = 9, MOTE_ROOF = 20;
/** Full sky light (0..15) from which a lit roofed cell counts as a light shaft (cave mouth, skylight) and gets twice the motes. */
const SHAFT_SKY = 13;
/** Motes are blown about this much as much as a leaf (they weigh nothing), and slow down by this much per second so they settle again after a push. */
const MOTE_REACT = 1.6, MOTE_DRAG = 0.9;
/** Sky and block light levels (0..15) from which air is lit enough for motes (sky light needs a roof above: sun through a window, a canopy). */
const MOTE_SKY = 9, MOTE_BLOCK = 10;
/** Breath: seconds between breaths, puffs per breath and the share of cold (0..1) from which breath shows. */
const BREATH_EVERY = 3.4, BREATH_PUFFS = 3, BREATH_COLD = 0.3;
/** Chimneys (smokestack, boiler vent) that puff at once: the nearest ones, so a works with many stacks costs the same as one. */
const STACK_SOURCES = 8;
/** Seconds between looks down the shaft of a stack (a fire is lit or put out rarely; a look reads up to MAX_FLUE blocks). */
const FLUE_EVERY = 1.5;
/** Velocity a puff loses per second (1/s): the rise slows, so a plume tops out about ten blocks up. */
const PLUME_DRAG = 0.15;
/** Stacks remembered before the look-down table is emptied (it only holds stacks seen near the player, and refills in one pass). */
const FLUE_TABLE_MAX = 64;
/**
 * What each plume looks like, by PLUME: puffs per second, rise speed range (blocks/s), size and growth (blocks, blocks/s), life range (s),
 * peak alpha, colour (screen values), wind follow. Smoke climbs about ten blocks slowly and widens; steam is white, quick and short.
 */
const PLUMES = {
  [PLUME.SMOKE]: {rate: 5, rise: [2.0, 2.8], size: 0.45, grow: 0.5, life: [5, 7], alpha: 0.32, rgb: [0.42, 0.42, 0.45], wind: 0.5},
  [PLUME.STEAM]: {rate: 9, rise: [2.2, 3.2], size: 0.3, grow: 0.7, life: [1.6, 2.6], alpha: 0.45, rgb: [0.95, 0.97, 1], wind: 0.9},
};
/** Colours (screen values). */
const EMBER = [1, 0.55, 0.18], SMOKE = [0.55, 0.55, 0.58], MOTE_SUN = [1, 0.94, 0.78], MOTE_LAMP = [1, 0.7, 0.4], BREATH = [0.92, 0.95, 1];

const rand = (a, b) => a + Math.random() * (b - a);
const spawnCount = expected => Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);

export class AirFx {
  /**
   * @param {import("../game.js").Game} game
   * @param {import("./sprites.js").Sprites} sprites
   * @param {import("./registry.js").SiteRegistry} sites
   */
  constructor(game, sprites, sites) {
    this.g = game; this.sprites = sprites; this.sites = sites;
    this.breathTimer = 0; this.puffs = 0; this.puffTimer = 0;
    /** @type {Map<string, {draws: boolean, t: number}>} whether a fire burns below a stack, and seconds until it is looked at again */
    this.flues = new Map();
  }

  /**
   * Command. Advances every air effect.
   * @param {number} dt - seconds
   * @param {{leaves: boolean, embers: boolean, dust: boolean, breath: boolean}} on - which effects are switched on
   */
  update(dt, on) {
    if (on.leaves) this.leaves(dt);
    if (on.embers) this.embers(dt);
    if (on.dust) this.motes(dt);
    this.breath(dt, on.breath);
  }

  /** Command. Leaves peel off crowns that have open air below them. */
  leaves(dt) {
    const w = this.g.world, b = this.g.player.body;
    let want = spawnCount(LEAF_RATE * dt);
    for (let t = spawnCount(LEAF_TRIES * dt); t > 0 && want > 0; t--) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * LEAF_RADIUS;
      const x = Math.floor(b.x + Math.cos(a) * r), z = Math.floor(b.z + Math.sin(a) * r);
      let y = Math.floor(b.y) + LEAF_UP, id = 0;
      for (; y >= Math.floor(b.y) - LEAF_DOWN; y--) { id = w.getBlock(x, y, z); if (id !== 0) break; }
      if (id <= 0 || !blocks[id].leaf || w.getBlock(x, y - 1, z) !== 0) continue;
      let ground = y - 1;
      while (ground > y - 40 && w.getBlock(x, ground, z) === 0) ground--;
      const rgb = hexRgb(blocks[id].color), shade = rand(0.75, 1.15), tint = this.g.fx.tint(x, y - 1, z);
      this.sprites.add({
        p: [x + Math.random(), y - 0.05, z + Math.random()], v: [0, 0, 0], rgb: rgb.map(c => Math.min(1, c * shade * tint)), alpha: 1, size: rand(0.08, 0.13),
        life: Math.min(LEAF_LIFE_MAX, (y - ground) / LEAF_FALL + 0.3), grav: LEAF_GRAVITY, drag: LEAF_DRAG, sway: LEAF_SWAY, wind: LEAF_WIND, react: 1,
      });
      want--;
    }
  }

  /** Command. Embers and smoke over the nearest campfires, torches and lava surfaces. */
  embers(dt) {
    const near = this.sites.near, flames = near[SITE.FIRE].slice(0, FLAME_SOURCES), lava = near[SITE.LAVA].slice(0, FLAME_SOURCES);
    for (const f of flames) {
      for (let k = spawnCount(CAMPFIRE_EMBERS * f.len * dt); k-- > 0;) this.ember(f.x, f.y + 0.3 + f.len * 0.4, f.z, 0.6 + 0.6 * f.len);
      if (f.len >= 1) for (let k = spawnCount(SMOKE_RATE * dt); k-- > 0;) {
        this.sprites.add({p: [f.x + rand(-0.2, 0.2), f.y + 0.7, f.z + rand(-0.2, 0.2)], v: [0, rand(0.7, 1.2), 0], rgb: SMOKE, alpha: 0.2, size: 0.25, grow: 0.35, life: rand(2, 3.2), shape: SHAPE.PUFF, wind: 0.7, drag: 0.2});
      }
    }
    for (const l of lava) for (let k = spawnCount(LAVA_EMBER_RATE * dt); k-- > 0;) this.ember(l.x + rand(-0.5, 0.5), l.y, l.z + rand(-0.5, 0.5), 1);
    this.stacks(dt);
  }

  /**
   * Command. Plumes from the nearest chimney blocks that have a fire below them in a clear shaft (chimneys/heat.js). The shaft is looked at
   * every FLUE_EVERY seconds per stack, so the cost is a handful of block reads per second, not per frame.
   */
  stacks(dt) {
    const near = this.sites.near[SITE.STACK].slice(0, STACK_SOURCES), w = this.g.world;
    if (this.flues.size > FLUE_TABLE_MAX) this.flues.clear();
    for (const s of near) {
      const key = `${s.x},${s.y},${s.z}`;
      let flue = this.flues.get(key);
      if (!flue) this.flues.set(key, flue = {draws: false, t: 0});
      flue.t -= dt;
      if (flue.t <= 0) { flue.t = FLUE_EVERY; flue.draws = flueDepth((x, y, z) => w.getBlock(x, y, z), Math.floor(s.x), s.y - 1, Math.floor(s.z)) > 0; }
      if (!flue.draws) continue;
      const plume = PLUMES[s.len];
      for (let k = spawnCount(plume.rate * dt); k-- > 0;) {
        this.sprites.add({p: [s.x + rand(-0.25, 0.25), s.y + 0.1, s.z + rand(-0.25, 0.25)], v: [rand(-0.1, 0.1), rand(...plume.rise), rand(-0.1, 0.1)], rgb: plume.rgb, alpha: plume.alpha,
          size: plume.size, grow: plume.grow, life: rand(...plume.life), shape: SHAPE.PUFF, wind: plume.wind, drag: PLUME_DRAG});
      }
    }
  }

  /** Command. One ember: a bright orange pixel that rises, wanders and dies. */
  ember(x, y, z, speed) {
    this.sprites.add({p: [x + rand(-0.15, 0.15), y, z + rand(-0.15, 0.15)], v: [rand(-0.3, 0.3), rand(0.8, 1.8) * speed, rand(-0.3, 0.3)], rgb: EMBER, alpha: 1, size: rand(0.03, 0.055), life: rand(0.8, 1.8), sway: 0.4, wind: 0.5, drag: 0.3});
  }

  /** Command. Dust motes: tiny warm specks in air that is lit under a roof (sun through a window or a canopy, or lamp light). */
  motes(dt) {
    const w = this.g.world, e = this.g.player.eye;
    let want = spawnCount(MOTE_RATE * dt);
    for (let t = spawnCount(MOTE_TRIES * dt); t > 0 && want > 0; t--) {
      const x = Math.floor(e[0] + rand(-MOTE_RADIUS, MOTE_RADIUS)), y = Math.floor(e[1] + rand(-2.5, 2.5)), z = Math.floor(e[2] + rand(-MOTE_RADIUS, MOTE_RADIUS));
      if (w.getBlock(x, y, z) !== 0) continue;
      const l = w.getLight(x, y, z);
      let lampLit = l.block >= MOTE_BLOCK && l.sky < MOTE_SKY, roofed = false;
      if (l.sky >= MOTE_SKY) for (let up = 1; up <= MOTE_ROOF; up++) { const id = w.getBlock(x, y + up, z); if (id > 0 && blocks[id].opaque) { roofed = true; break; } }
      if (!lampLit && !roofed) continue;
      const day = this.g.fx.daylight();
      if (!lampLit && day < 0.2) continue;
      for (let k = l.sky >= SHAFT_SKY && !lampLit ? 2 : 1; k > 0; k--) {
        this.sprites.add({p: [x + Math.random(), y + Math.random(), z + Math.random()], v: [rand(-0.03, 0.03), rand(-0.02, 0.05), rand(-0.03, 0.03)], rgb: lampLit ? MOTE_LAMP : MOTE_SUN, alpha: 0.75, size: rand(0.025, 0.04), life: rand(5, 9), sway: 0.08, drag: MOTE_DRAG, react: MOTE_REACT});
        want--;
      }
    }
  }

  /** Command. Visible breath in the cold: a few soft puffs in front of the mouth every few seconds. */
  breath(dt, enabled) {
    const g = this.g, p = g.player;
    if (!enabled || p.underwater || p.dead || g.nature.here < BREATH_COLD) { this.breathTimer = 0; this.puffs = 0; return; }
    this.breathTimer -= dt;
    if (this.breathTimer <= 0) { this.breathTimer = BREATH_EVERY; this.puffs = BREATH_PUFFS; this.puffTimer = 0; }
    this.puffTimer -= dt;
    if (this.puffs > 0 && this.puffTimer <= 0) {
      this.puffs--; this.puffTimer = 0.12;
      const e = p.eye, d = p.dir, tint = g.fx.tint(e[0], e[1], e[2]);
      this.sprites.add({
        p: [e[0] + d[0] * 0.5, e[1] - 0.14 + d[1] * 0.5, e[2] + d[2] * 0.5], v: [d[0] * 0.5, 0.2, d[2] * 0.5], rgb: BREATH.map(c => c * (0.5 + 0.5 * tint)), alpha: 0.28,
        size: 0.1, grow: 0.35, life: rand(1, 1.4), shape: SHAPE.PUFF, drag: 1.2, wind: 0.5,
      });
    }
  }
}
