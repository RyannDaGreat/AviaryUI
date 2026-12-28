/**
 * Cave ambience: water drips from wet ceilings (a bead forms, falls, splashes, ticks), spores over glowing mushrooms, and heat flecks over lava.
 * (Crystal glints, white flecks on crystal blocks, were removed: owner msg 295, no white speckles.)
 * Each one is tied to the place: the underground region flags (terrain.region: crystal,
 * fungus, drip, lush) and the blocks around the player, so it shows "here and there" and not everywhere.
 * Particles go into the shared sprite pool; the sound of a drip goes through the audio API.
 */
import {blocks} from "../blocks.js";
import {hexRgb} from "../color.js";
import {REGION} from "../biomes2/worldgen.js";
import {SHAPE} from "./sprites.js";
import {SITE} from "./sites.js";

/** Underground region flags of terrain.region (terrain.js). */
const FLAG = {CRYSTAL: 1, FUNGUS: 2, DRIP: 4};
/** A place counts as a cave (drips fall) when the sky light at the eye is at or below this (0..15). */
const CAVE_SKY = 9;
/** Cells sampled per second for each effect, and the distance (blocks) they are sampled within around the player. */
const DRIP_TRIES = 24, SPORE_TRIES = 40, SAMPLE_RADIUS = 10, SAMPLE_UP = 5, SAMPLE_DOWN = 4;
/** Share of ceilings that drip: in a drip region or a lush cave, with water just above, and in plain dry rock. */
const DRIP_WET = 0.25, DRIP_DRY = 0.015;
/** Most blocks scanned up from a sampled cell to find a ceiling (a scan needs a bound: a cave ceiling higher than this just does not drip). */
const CEILING_SCAN = 12;
/** How many blocks above a ceiling cell water still makes it wet. */
const WET_REACH = 3;
/** Longest drop looked for under a ceiling (blocks): the scan down needs a bound. */
const DRIP_FALL_MAX = 24;
/** A bead hangs this long (seconds) before it lets go; the drop falls with this gravity (blocks/s^2). */
const BEAD_TIME = [0.5, 1.4], DROP_GRAVITY = 16, DROP_SIZE = 0.07;
/** Colours (screen values): water drops, heat flecks, the brightness of a spore. */
const DROP = [0.72, 0.86, 1], HEAT = [1, 0.5, 0.15], SPORE_BRIGHT = 1.15;
/** Heat flecks: how many of the nearest lava sites emit, their distance (blocks) and the rate each (per second). */
const HEAT_SITES = 6, HEAT_RANGE = 14, HEAT_RATE = 1.3;
/** Spores come from these blocks (glowing mushrooms and fungus floors), whatever the region. */
const SPORE_BLOCK = /^(glowcap|sporegrass|lumbell|moonflower|lumcap_|lumgill|toadcap|sporeturf|moonturf)/;
/** Spore tint when the fungus region itself makes the spore (no block under it). */
const SPORE_REGION = [0.45, 0.75, 1];
/** Volume of a drip tick. */
const DRIP_VOLUME = 0.55;

const rand = (a, b) => a + Math.random() * (b - a);
/** Pure function. A whole number of events for an expected count (the fraction is a chance). @example spawnCount(2.5) // 2 or 3, 3 half the time */
const spawnCount = expected => Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);
/** Pure function. A colour lifted toward white by `k` (0..1). @example lift([1, 0, 0], 0.5) // [1, 0.5, 0.5] */
const lift = (rgb, k) => rgb.map(c => c + (1 - c) * k);

export class CaveFx {
  /**
   * @param {import("../game.js").Game} game
   * @param {import("./sprites.js").Sprites} sprites
   * @param {import("./ripples.js").RippleSet} ripples
   * @param {import("./registry.js").SiteRegistry} sites
   */
  constructor(game, sprites, ripples, sites) {
    this.g = game; this.sprites = sprites; this.ripples = ripples; this.sites = sites;
    this.beads = []; // drops that have not let go yet: {t, x, y, z, floor, water}
    this.count = {beads: 0, landed: 0, spores: 0, flecks: 0}; // how many of each were made since the world started (for tests)
  }

  /** Command. Forgets every bead (a world stopped). */
  clear() { this.beads.length = 0; Object.keys(this.count).forEach(k => { this.count[k] = 0; }); }

  /** Query. A random integer cell near the player: [x, y, z]. */
  sample() {
    const e = this.g.player.eye;
    return [Math.floor(e[0] + rand(-SAMPLE_RADIUS, SAMPLE_RADIUS)), Math.floor(e[1] + rand(-SAMPLE_DOWN, SAMPLE_UP)), Math.floor(e[2] + rand(-SAMPLE_RADIUS, SAMPLE_RADIUS))];
  }

  /**
   * Command. Advances the cave effects.
   * @param {number} dt - seconds
   */
  update(dt) {
    const g = this.g, e = g.player.eye;
    const here = g.world.getLight(Math.floor(e[0]), Math.floor(e[1]), Math.floor(e[2]));
    const cave = here.sky <= CAVE_SKY && !g.player.underwater;
    if (cave) this.drips(dt);
    this.beadsStep(dt);
    this.spores(dt);
    this.heat(dt);
  }

  /** Query. Whether the water of a ceiling cell makes it wet: water within WET_REACH blocks above it. */
  wet(x, y, z) {
    const w = this.g.world;
    for (let up = 1; up <= WET_REACH; up++) if (blocks[Math.max(0, w.getBlock(x, y + up, z))].liquid === "water") return true;
    return false;
  }

  /** Command. Looks for ceilings that drip and hangs a bead under them. */
  drips(dt) {
    const g = this.g, w = g.world;
    for (let t = spawnCount(DRIP_TRIES * dt); t > 0; t--) {
      const [x, y0, z] = this.sample();
      let y = y0;
      while (y - y0 < CEILING_SCAN && w.getBlock(x, y, z) === 0) y++;
      if (y - y0 >= CEILING_SCAN || y === y0) continue; // open sky, or the sampled cell is itself solid
      const ceiling = w.getBlock(x, y, z);
      if (ceiling <= 0 || !blocks[ceiling].opaque) continue;
      y--; // the air cell under the ceiling
      const flags = g.world.terrain.region(x, y, z);
      const share = (flags & (FLAG.DRIP | REGION.LUSH)) || this.wet(x, y + 1, z) ? DRIP_WET : DRIP_DRY;
      if (Math.random() >= share) continue;
      let yy = y - 1, id = 0;
      while (y - yy < DRIP_FALL_MAX) { id = w.getBlock(x, yy, z); if (id !== 0) break; yy--; }
      if (id <= 0) continue;
      const water = blocks[id].liquid === "water";
      const floor = water ? g.fx.water.surfaceAbove(x, yy, z) : yy + 1;
      if (floor === null || floor >= y) continue;
      const hang = [x + rand(0.25, 0.75), y + 0.96, z + rand(0.25, 0.75)];
      this.count.beads++;
      this.beads.push({t: rand(...BEAD_TIME), x: hang[0], y: hang[1], z: hang[2], floor, water});
    }
  }

  /** Command. Beads swell, then drop. */
  beadsStep(dt) {
    for (let i = this.beads.length - 1; i >= 0; i--) {
      const b = this.beads[i];
      b.t -= dt;
      if (b.t > 0) continue;
      this.beads.splice(i, 1);
      this.sprites.add({
        p: [b.x, b.y, b.z], rgb: DROP, alpha: 1, size: DROP_SIZE, life: 4, grav: DROP_GRAVITY, floor: b.floor,
        land: (x, y, z) => this.landed(x, y, z, b.water),
      });
    }
  }

  /** Command. A drop hit the floor or a pool: a few droplets, a small ring on water, and the tick. */
  landed(x, y, z, water) {
    this.count.landed++;
    for (let k = 0, n = water ? 3 : 5; k < n; k++) {
      this.sprites.add({p: [x, y + 0.03, z], v: [rand(-0.5, 0.5), rand(0.8, 1.8), rand(-0.5, 0.5)], rgb: DROP, alpha: 0.85, size: 0.035, life: rand(0.25, 0.45), grav: 14});
    }
    if (water) this.ripples.ring([x, y, z], {strength: 0.35, radius: 0.9, life: 1.1});
    this.g.audio.play(water ? "drip_pool" : "drip_cave", {x, y, z, volume: DRIP_VOLUME});
  }

  /** Command. Spores rise from glowing mushrooms and fungus floors, and drift in the air of fungus regions. */
  spores(dt) {
    const g = this.g, w = g.world;
    for (let t = spawnCount(SPORE_TRIES * dt); t > 0; t--) {
      const [x, y, z] = this.sample();
      if (w.getBlock(x, y, z) !== 0) continue;
      const under = w.getBlock(x, y - 1, z), key = under > 0 ? blocks[under].key : "";
      let rgb = null;
      if (SPORE_BLOCK.test(key)) rgb = hexRgb(blocks[under].color);
      else if (g.world.terrain.region(x, y, z) & FLAG.FUNGUS && Math.random() < 0.5) rgb = SPORE_REGION;
      if (!rgb) continue;
      this.count.spores++;
      this.sprites.add({
        p: [x + Math.random(), y + rand(0, 0.6), z + Math.random()], v: [0, rand(0.12, 0.35), 0], rgb: lift(rgb, 0.2).map(c => Math.min(1, c * SPORE_BRIGHT)),
        alpha: 0.9, size: rand(0.03, 0.05), life: rand(4, 7), sway: 0.15,
      });
    }
  }

  /** Command. Hot flecks drift up from the nearest lava surfaces: slow, dim and long lived, unlike the quick embers. */
  heat(dt) {
    for (const l of this.sites.near[SITE.LAVA].slice(0, HEAT_SITES)) {
      if (l.d > HEAT_RANGE) continue;
      for (let k = spawnCount(HEAT_RATE * dt); k-- > 0;) {
        this.count.flecks++;
        this.sprites.add({p: [l.x + rand(-0.5, 0.5), l.y + 0.1, l.z + rand(-0.5, 0.5)], v: [0, rand(0.3, 0.7), 0], rgb: HEAT, alpha: 0.7, size: rand(0.02, 0.035), life: rand(3, 5), sway: 0.3});
      }
    }
  }
}
