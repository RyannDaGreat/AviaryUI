/**
 * The geysers of the Cinder Shoals go off (cinder_shoals.js, vent_layout.js), and the fissures of the Magma Cave erupt (magma_field.js, rift_layout.js): one class, two fields of vents (SHOALS, FISSURES).
 * While the player is in the biome of the field, every vent within SEE blocks runs its own cycle on the wall clock:
 *
 *   quiet  ->  tell (white steam puffs from the slit, a hiss that gets louder)  ->  blast (a column of fire, a roar, the view shakes)
 *
 * Anyone standing in the column during the blast is burned (fire damage, heat gear cuts it) and thrown up: a Great Geyser throws you well over the cone. The way to live is to
 * learn the steam and step off; the way to use one is to time it and ride it up to a dune across a trough of lava.
 *
 * A vent's phase is a pure function of the clock and the vent (vent_layout.js `phaseOf`), so nothing is saved and every player sees the same vent in the same phase.
 * game.js makes one `Vents` per world (`game.vents`) and calls `update` every frame; outside the shoals it reads the biome four times a second and does nothing else.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {worldBiomeAt, blobsOfBiome, BIOMES} from "./index.js";
import {VENT, GREAT, ventsIn, phaseOf, inColumn} from "./vent_layout.js";
import {greatVent} from "./cinder_shoals.js";
import {sitesIn, D as RIFT} from "./rift_layout.js";
import {biomeNoise} from "./kit.js";
import {warpFor, warpedOrigin} from "./field.js";
import {lensMiddle} from "./silk_geom.js";

/** Hash salt of a Great Geyser's start in its cycle. */
const SALT_GREAT = 8806;
/** Vents within this many blocks (across) of the player are run; the lenses near the player are looked up again every LENS_EVERY seconds. */
const SEE = 72, LENS_EVERY = 5;
/** A vent whose block has not been found (its chunk is not loaded) is looked for again after this many seconds; a column is searched from this far over the player's feet to this far under them. */
const RETRY = 3, SCAN_UP = 40, SCAN_DOWN = 90;
/** Seconds between two puffs of steam in a tell, and of fire in a blast; particles per puff for a small vent and for the Great Geyser. */
const STEAM_EVERY = 0.12, FIRE_EVERY = 0.05, PUFF = {small: 3, great: 9};
/**
 * Particle numbers for a small and a great vent: [steam rise speed, steam size, steam life, fire rise speed, fire size, fire life, spread across the column as a share of its radius]. A particle is a
 * world-size square, so these are blocks and seconds: a small column rises about 13 blocks, the Great Geyser about 45.
 */
const FLUID = {small: [3.5, 0.5, 1.6, 15, 0.7, 0.9, 0.5], great: [8, 1.2, 2.2, 38, 1.4, 1.2, 0.5]};
/** The eruption of a fissure: it throws lava, not fire: [steam rise, size, life, jet rise speed, size, life, spread] as above, and the droplets fan out (blocks per second) and fall (gravity, blocks per second squared). */
const SPRAY = {small: [2.5, 0.5, 1.8, 11, 0.6, 1.6, 0.6]}, SPRAY_FAN = 5, SPRAY_GRAVITY = 14;
/** Colours (linear rgb): steam, the body of the fire, its hot core. */
const STEAM_RGB = [0.8, 0.78, 0.74], FIRE_RGB = [1, 0.42, 0.08], CORE_RGB = [1, 0.8, 0.35];
/** The colours of a fissure: the smoke of a seep (dark), the lava, its hot core. */
const SMOKE_RGB = [0.28, 0.22, 0.2], LAVA_RGB = [1, 0.3, 0.04];
/** The vent sounds (bestiary/underground/sounds_vents.js), the loudest the shake gets (a share of full) and the distance (blocks) it fades out over. */
const SHAKE = 0.28, SHAKE_FADE = 40;
/** The cause tag of the burn (armor/wear.js HEAT_CAUSES: heat gear cuts it) and the knock of a burn (blocks per second, away from the vent). */
export const VENT_TAG = "vent_fire", BURN_KNOCK = 3;

/**
 * What a field of vents is: the biome it belongs to, its sounds, its cause tag, the colours and numbers of its particles, where its vents are in a square of the world (`rows`), and the bigger vents
 * of the lenses near a point (`bigRows`, optional). A SHOALS vent is a column of fire that throws the player up; a FISSURES vent is a fountain of lava that rains down round it.
 */
export const SHOALS = {
  biome: "cinder_shoals", tag: VENT_TAG, sound: {tell: "ug_vent_hiss", blast: "ug_vent_blast"}, rgb: {steam: STEAM_RGB, fire: FIRE_RGB, core: CORE_RGB}, fluid: FLUID, fan: 0, gravity: 0,
  rows: (seed, x0, z0, x1, z1) => ventsIn(seed, x0, z0, x1, z1),
};
/** The eruption sites of the Magma Cave: a fountain of lava from the rim of a fissure. Numbers as VENT: `radius` is the splash, `knock` the shove outward, `launch` a small hop. */
export const FISSURE = {tell: 4, blast: 3.5, radius: 3.4, height: 9, damage: 6, launch: 6, knock: 7};
export const FISSURES = {
  biome: "magma_field", tag: "lava_fissure", sound: {tell: "ug_fissure_rumble", blast: "ug_fissure_burst"}, rgb: {steam: SMOKE_RGB, fire: LAVA_RGB, core: CORE_RGB}, fluid: SPRAY, fan: SPRAY_FAN, gravity: SPRAY_GRAVITY,
  rows: (seed, x0, z0, x1, z1) => sitesIn(seed, biomeNoise(seed, RIFT.noise), x0, z0, x1, z1).map(s => ({...FISSURE, ...s})),
};

/**
 * The Old Gusher of the Sinter Terraces (sinter_terraces.js): one geyser on the cone in the middle of each lens, no small ones. A long rumble, then a column of scalding water and steam that throws the
 * player up. `GEYSER` is its numbers as VENT; the particles are big and soft and grey-blue, never small white specks (owner msg 295).
 */
export const GEYSER = {period: [90, 90], tell: 8, blast: 6, radius: 3, height: 42, damage: 8, launch: 18, knock: 3};
const GEYSER_STEAM_RGB = [0.6, 0.64, 0.64], GEYSER_WATER_RGB = [0.55, 0.72, 0.78], GEYSER_CORE_RGB = [0.78, 0.88, 0.9];
/** Particle numbers of the gusher as FLUID's [steam rise, size, life, jet rise, size, life, spread]: the plume reaches the dome (about 40 blocks). */
const GEYSER_FLUID = {small: FLUID.small, great: [4, 2.4, 3.4, 30, 2, 1.8, 0.5]};
/** Hash salt of a gusher's start in its cycle. */
const SALT_GUSHER = 8807;

/**
 * Query (reads the lens table and the warp noise). The Old Gusher rows of the lenses near a point: the cell of its vent block (the lens middle) and its cycle.
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {object[]} vent rows
 */
function gushersNear(seed, x, z) {
  const code = BIOMES.findIndex(b => b.id === GEYSERS.biome) + 1, warp = warpFor(seed);
  return blobsOfBiome(seed, code, x, z, 1).map(b => {
    const m = lensMiddle(warp, b.x, b.z), vx = Math.floor(m.x), vz = Math.floor(m.z);
    return {...GEYSER, x: vx, z: vz, period: GEYSER.period[0], phase: rand01(hash3(seed + SALT_GUSHER, vx, 0, vz)) * GEYSER.period[0], big: true};
  });
}
export const GEYSERS = {
  biome: "sinter_springs", tag: "hot_spring", block: "geyser_vent", sound: {tell: "ug_geyser_rumble", blast: "ug_geyser_roar"}, rgb: {steam: GEYSER_STEAM_RGB, fire: GEYSER_WATER_RGB, core: GEYSER_CORE_RGB},
  fluid: GEYSER_FLUID, fan: 0, gravity: 0, rows: () => [], greats: gushersNear,
};

/**
 * Pure function. How loud a vent's tremble is at a distance: SHAKE at the vent, nothing from SHAKE_FADE blocks out.
 *
 * @param {number} dist - blocks from the vent
 * @returns {number} 0..SHAKE
 * @example shakeAt(0) // 0.28
 * @example shakeAt(20) // 0.14
 * @example shakeAt(60) // 0
 */
export const shakeAt = dist => SHAKE * Math.max(0, 1 - dist / SHAKE_FADE);

/** Command (keeps state). The geysers of a world. */
export class Vents {
  /**
   * @param {object} game - the Game (world, player, particles, sound, shakeView, hurtPlayer)
   * @param {() => number} [clock] - the wall clock in seconds (tests pass their own)
   * @param {object} [field] - SHOALS (the default) or FISSURES
   */
  constructor(game, clock = () => Date.now() / 1000, field = SHOALS) {
    this.field = field; this.g = game; this.clock = clock; this.inside = false; this.readT = 0; this.lensT = 0; this.lenses = []; this.known = new Map(); this.stepT = 0;
  }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.known.clear(); this.lenses = []; this.inside = false; }

  /** Command. Reads whether the player is in the shoals, four times a second. */
  read(dt) {
    this.readT -= dt;
    if (this.readT > 0) return;
    this.readT = 0.25;
    const g = this.g, b = g.player.body;
    this.inside = worldBiomeAt(g.world.terrain, b.x, b.y, b.z)?.biome.id === this.field.biome;
    if (!this.inside) this.known.clear();
  }

  /** Query (reads the lens table and the warp noise). The Great Geyser cells of the lenses near the player, as vent rows (none in a field without them). */
  greats(seed, x, z) {
    if (this.field.greats) return this.field.greats(seed, x, z);
    if (this.field !== SHOALS) return [];
    const code = BIOMES.findIndex(b => b.id === this.field.biome) + 1, warp = warpFor(seed);
    return blobsOfBiome(seed, code, x, z, 1).map(b => { const [lx, lz] = warpedOrigin(warp, b.x, b.z); return {...GREAT, ...greatVent({x: lx, z: lz}), period: GREAT.period[0], phase: rand01(hash3(seed + SALT_GREAT, Math.floor(lx), 0, Math.floor(lz))) * GREAT.period[0], big: true}; });
  }

  /** Query (reads blocks). The y of the vent block of a vent row: the first ember vent in its column from SCAN_UP over the player's feet down, or null when none (not loaded, or over lava). */
  findY(v, py) {
    const w = this.g.world, x = Math.floor(v.x), z = Math.floor(v.z);
    const vent = ID[this.field.block ?? "ember_vent"];
    for (let y = Math.floor(py) + SCAN_UP; y > py - SCAN_DOWN; y--) if (w.getBlock(x, y, z) === vent) return y;
    return null;
  }

  /** Command. Looks up the vents within SEE blocks of the player and finds the cell of each new one. A vent that was not found is tried again after RETRY seconds. */
  refresh(now) {
    const g = this.g, b = g.player.body, seed = g.world.terrain.seed;
    if (now - this.lensT > LENS_EVERY) { this.lensT = now; this.lenses = this.greats(seed, b.x, b.z); }
    const rows = [...this.field.rows(seed, b.x - SEE, b.z - SEE, b.x + SEE, b.z + SEE), ...this.lenses.filter(v => Math.hypot(v.x - b.x, v.z - b.z) <= SEE)];
    for (const v of rows) {
      const key = `${v.x},${v.z}`, have = this.known.get(key);
      if (have && (have.y !== null || now - have.tried < RETRY)) continue;
      this.known.set(key, {v, y: this.findY(v, b.y), tried: now, cycle: -1, burned: false});
    }
    for (const [key, e] of this.known) if (Math.hypot(e.v.x - b.x, e.v.z - b.z) > 2 * SEE) this.known.delete(key);
  }

  /** Command. One frame: the steam of a tell, the fire and the burn of a blast, for every vent that is awake near the player. Nothing outside the shoals. */
  update(dt) {
    this.read(dt);
    if (!this.inside) return;
    const g = this.g, b = g.player.body, now = this.clock();
    if ((this.stepT -= dt) <= 0) { this.stepT = 1; this.refresh(now); }
    for (const e of this.known.values()) {
      if (e.y === null) continue;
      const ph = phaseOf(now, e.v), v = e.v, at = [v.x + 0.5, e.y + 0.5, v.z + 0.5], dist = Math.hypot(b.x - at[0], b.z - at[2]), size = v.big ? "great" : "small";
      if (ph.cycle !== e.cycle) { e.cycle = ph.cycle; e.told = false; e.blasted = false; e.burned = false; }
      if (ph.phase === "tell") {
        if (!e.told) { e.told = true; g.sound(this.field.sound.tell, at[0], at[1], at[2]); }
        if ((e.puffT = (e.puffT ?? 0) - dt) <= 0) { e.puffT = STEAM_EVERY; this.steam(at, v, size); }
      } else if (ph.phase === "blast") {
        if (!e.blasted) { e.blasted = true; g.sound(this.field.sound.blast, at[0], at[1], at[2]); }
        g.shakeView(shakeAt(dist) * (v.big ? 1.6 : 1));
        if ((e.puffT = (e.puffT ?? 0) - dt) <= 0) { e.puffT = FIRE_EVERY; this.fire(at, v, size); }
        if (!e.burned && !g.player.dead && inColumn(v, [v.x, e.y, v.z], [b.x, b.y, b.z])) { e.burned = true; this.burn(at, v); } // one burn and one throw a blast
      }
    }
  }

  /** Command. A puff of steam (smoke, in a fissure) rising from a vent. */
  steam(at, v, size) {
    const {fluid, rgb} = this.field, [rise, grain, life, , , , spread] = fluid[size], pt = this.g.particles;
    for (let k = 0; k < PUFF[size]; k++) {
      const a = Math.random() * 2 * Math.PI, d = Math.random() * v.radius * spread;
      pt.add([at[0] + Math.cos(a) * d, at[1] + 0.2, at[2] + Math.sin(a) * d], [0, rise * (0.7 + Math.random() * 0.6), 0], rgb.steam, grain * (0.7 + Math.random() * 0.6), life * (0.7 + Math.random() * 0.6), 0);
    }
  }

  /** Command. A puff of fire (a spray of lava, in a fissure: the droplets fan out and fall): a column of orange with a hot core. */
  fire(at, v, size) {
    const {fluid, rgb, fan, gravity} = this.field, [, , , rise, grain, life, spread] = fluid[size], pt = this.g.particles;
    for (let k = 0; k < PUFF[size]; k++) {
      const a = Math.random() * 2 * Math.PI, d = Math.random() * v.radius * spread, core = k % 3 === 0, speed = Math.random() * fan;
      pt.add([at[0] + Math.cos(a) * d, at[1] + 0.2, at[2] + Math.sin(a) * d], [Math.cos(a) * speed, rise * (0.7 + Math.random() * 0.6), Math.sin(a) * speed], core ? rgb.core : rgb.fire, grain * (core ? 0.6 : 1) * (0.7 + Math.random() * 0.6), life * (0.7 + Math.random() * 0.6), gravity);
    }
  }

  /** Command. The column (the fountain) burns the player and throws them up (a little way, from a fissure). */
  burn(at, v) {
    const g = this.g;
    g.hurtPlayer(v.damage, at[0], at[2], v.knock ?? BURN_KNOCK, this.field.tag);
    g.player.push(0, v.launch, 0);
  }
}
