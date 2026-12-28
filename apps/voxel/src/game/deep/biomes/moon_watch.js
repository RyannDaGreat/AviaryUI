/**
 * The Moon Watch: the moonflowers of the Moon Meadow (moon_meadow.js) open after dusk and shut at dawn.
 *
 * The generator places every flower shut (a Moonbud) because it knows no clock. When a deep slab arrives, the watch counts the flowers in it (a Moonbud or a Moonflower: ids from the
 * block registry) into a register by column. Each update it looks only at the registered flowers within WATCH_COLUMNS columns of the player: any flower whose own delay is over swaps to
 * the state of the hour. Every flower has its own delay, a hash of its cell, so a field opens over BLOOM_SPREAD seconds, one flower after another. The swap is not saved (world.setBlock
 * with record false): the generator makes the flower shut again when the slab is loaded again, and the watch opens it again. Nothing is scanned where there is no meadow.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {worldBiomeAt} from "./index.js";

/** The sun's height (sin of the day angle) under which it is night: the flowers are open. */
const NIGHT_SUN = -0.12;
/** Seconds over which the flowers of a field change, the seconds between two looks at the register, and how many columns each way round the player the looks reach. */
const BLOOM_SPREAD = 40, LOOK_EVERY = 0.25, WATCH_COLUMNS = 3;
/** A deep slab holds a meadow when one of the SAMPLE_COLUMNS x SAMPLE_COLUMNS columns, at one of the heights SAMPLE_STEP blocks apart, is in it. */
const SAMPLE_COLUMNS = 3, SAMPLE_STEP = 16;
/** The soft chime played once when the field begins to open, and its volume. */
const CHIME = "ug_moon_bloom", CHIME_VOLUME = 0.5;
const BIOME_ID = "moon_meadow", SALT = 9511;

/**
 * Pure function. Whether the flowers are open at a time of day (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight): at night, while the sun is lower than NIGHT_SUN of its circle.
 *
 * @param {number} timeOfDay - 0..1 @returns {boolean}
 * @example bloomOpen(0.25) // false (noon)
 * @example bloomOpen(0.75) // true (midnight)
 * @example bloomOpen(0.51) // false (just after sunset: the sun is still near the horizon)
 * @example bloomOpen(0.99) // false (just before sunrise)
 */
export const bloomOpen = timeOfDay => Math.sin(timeOfDay * 2 * Math.PI) < NIGHT_SUN;

/**
 * Pure function. The seconds after a change of the hour that a flower waits before it follows: the same for a cell every time, spread over BLOOM_SPREAD.
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z - the flower's cell
 * @returns {number} 0..BLOOM_SPREAD
 * @example bloomDelay(1, 10, -400, 20) === bloomDelay(1, 10, -400, 20) // true
 * @example bloomDelay(1, 10, -400, 20) < BLOOM_SPREAD // true
 */
export const bloomDelay = (seed, x, y, z) => rand01(hash3(seed + SALT, x, y, z)) * BLOOM_SPREAD;

/**
 * Pure function. The block a flower should be in at a time of day.
 *
 * @param {boolean} open @returns {number} block id
 * @example wantedFlower(true) === ID.moonflower // true
 * @example wantedFlower(false) === ID.moonbud // true
 */
export const wantedFlower = open => open ? ID.moonflower : ID.moonbud;

/** Command (keeps state). Registers the flowers of the slabs that arrive and swaps the ones near the player to the state of the hour. */
export class MoonWatch {
  /** @param {object} game - needs `world`, `player`, `timeOfDay`, `sound` */
  constructor(game) { this.g = game; this.clear(); }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.beds = new Map(); this.open = null; this.since = BLOOM_SPREAD; this.lookT = 0; this.chimed = true; }

  /** Query. Whether some sampled column of a slab lies in the meadow. */
  holdsMeadow(col, y0, y1) {
    const terrain = this.g.world.terrain, x0 = col.cx * 16, z0 = col.cz * 16, step = 16 / SAMPLE_COLUMNS;
    for (let y = y0; y < y1; y += SAMPLE_STEP) for (let i = 0; i < SAMPLE_COLUMNS; i++) for (let j = 0; j < SAMPLE_COLUMNS; j++) {
      if (worldBiomeAt(terrain, x0 + Math.floor((i + 0.5) * step), y, z0 + Math.floor((j + 0.5) * step))?.biome.id === BIOME_ID) return true;
    }
    return false;
  }

  /** Command. A deep slab arrived (world "deep" listener): count its flowers into the register of its column. */
  onDeep(col, y0, y1) {
    if (!this.holdsMeadow(col, y0, y1)) return;
    const found = this.beds.get(`${col.cx},${col.cz}`)?.filter(([, y]) => y < y0 || y >= y1) ?? [];
    for (let y = y0; y < y1; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const id = col.get(x, y, z);
      if (id === ID.moonbud || id === ID.moonflower) found.push([col.cx * 16 + x, y, col.cz * 16 + z]);
    }
    if (found.length) this.beds.set(`${col.cx},${col.cz}`, found); else this.beds.delete(`${col.cx},${col.cz}`);
  }

  /** Command. A column left the world (world "unload" listener): forget its flowers. */
  onUnload(col) { this.beds.delete(`${col.cx},${col.cz}`); }

  /** Command. One frame: when the hour changes the clock of the swap starts; every LOOK_EVERY seconds the flowers near the player whose delay is over take the state of the hour. */
  update(dt) {
    if (!this.beds.size) return;
    const g = this.g, open = bloomOpen(g.timeOfDay);
    if (open !== this.open) { this.since = this.open === null ? BLOOM_SPREAD : 0; this.open = open; this.chimed = this.since === BLOOM_SPREAD; } // the first look at a world swaps at once; a later change of the hour is spread
    this.since = Math.min(BLOOM_SPREAD, this.since + dt);
    if ((this.lookT -= dt) > 0) return;
    this.lookT = LOOK_EVERY;
    const b = g.player.body, cx = Math.floor(b.x / 16), cz = Math.floor(b.z / 16), seed = g.world.terrain.seed, want = wantedFlower(open);
    for (let dz = -WATCH_COLUMNS; dz <= WATCH_COLUMNS; dz++) for (let dx = -WATCH_COLUMNS; dx <= WATCH_COLUMNS; dx++) {
      for (const [x, y, z] of this.beds.get(`${cx + dx},${cz + dz}`) ?? []) {
        const id = g.world.getBlock(x, y, z);
        if ((id !== ID.moonbud && id !== ID.moonflower) || id === want || bloomDelay(seed, x, y, z) > this.since) continue;
        g.world.setBlock(x, y, z, want, false);
        if (open && !this.chimed) { this.chimed = true; g.sound(CHIME, b.x, b.y + 1, b.z, {volume: CHIME_VOLUME}); }
      }
    }
  }
}
