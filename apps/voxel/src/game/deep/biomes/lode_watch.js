/**
 * The pull of the Lodestone Mass (lode_mass.js), as the player meets it. In the Mass's hall:
 *
 *  - Loose iron and steel (an item whose key starts with `iron_` or `slag_`: ingots, lumps, tools, swords, armour) on the ground within PULL.range blocks of the Mass lifts off, slides to it and sticks to its
 *    skin, where it hangs until somebody takes it. Everything else (wood, stone, copper, gems, food) is left alone.
 *  - An iron or steel stack in the selected hotbar slot is tugged at when you stand within PULL.snatchRange blocks of the Mass's skin: it trembles for PULL.snatchAfter seconds, then is torn out of your hand and
 *    flies to the Mass. The tell is a line, a shake and a rising hum; step back out of range (or switch to something else) and the tug eases off.
 *
 * game.js makes one per world (`game.lode`), calls `update` every frame before the drops move (it does nothing outside the hall).
 */
import {items} from "../../items.js";
import {worldBiomeAt, blobsOfBiome} from "./index.js";
import {warpFor} from "./field.js";
import {lensMiddle} from "./silk_geom.js";
import {MASS, massDepth} from "./lode_geom.js";

/** The biome record's id. */
const BIOME_ID = "lodestone_mass";
/**
 * The pull's numbers. `range`: blocks from the Mass's middle within which loose iron is pulled. `accel`: the pull's strength (blocks per second squared) at the Mass's skin, falling off linearly to 0 at `range`.
 * `stick`: an item within this many blocks of the skin is stuck to it. `snatchRange`: blocks from the skin within which a held tool is tugged. `snatchAfter`: seconds of tugging before it is torn out. `eases`: how many times
 * faster the tug dies away than it builds. `throw`: the speed (blocks per second) a torn-out stack leaves the hand at. `read`: seconds between two looks at which hall the player is in.
 */
export const PULL = {range: 34, accel: 46, stick: 1.2, snatchRange: 7, snatchAfter: 1.6, eases: 2, throw: 12, read: 0.25};
/** The pull of gravity on a drop (blocks per second squared): the same number as effects.js Drops.update, which the pull cancels while a drop is in the field. */
const GRAVITY = 22;
/** The shake of the tug (game.shakeView, 0 to 1) at its worst, and the particles of the tear (colour, count, speed, size, life, lift). */
const TUG_SHAKE = 0.12, SPARKS = [[0.7, 0.85, 1], 14, 4, 0.1, 0.6, 0.3];
/** What the hall says: the first tug and the tear. {item} is the item's name. Plain words. */
const SAY = {tug: "Your {item} pulls toward the lodestone. Step back or put it away.", snatch: "The lodestone tears your {item} out of your hand."};
/** The sounds: a metal clank at the tear (audio.js). */
const SNAP_SOUND = "clank";

/**
 * Pure function. Whether an item is iron or steel, and so answers to the Mass: its key starts with `iron_` (iron ingots, lumps, tools, swords, armour) or `slag_` (slag steel and the tools made of it).
 *
 * @param {string} key - item key
 * @returns {boolean}
 * @example isFerrous("iron_pickaxe") // true
 * @example isFerrous("slag_steel") // true
 * @example isFerrous("copper_ingot") // false
 * @example isFerrous("frostgem_pickaxe") // false
 */
export const isFerrous = key => key.startsWith("iron_") || key.startsWith("slag_");

/**
 * Pure function. The pull (blocks per second squared) on a drop at a distance from the Mass's middle: strongest at the skin, fading to nothing at PULL.range.
 *
 * @param {number} dist - blocks from the middle
 * @returns {number}
 * @example pullAccel(MASS.radius) // 46
 * @example pullAccel(PULL.range) // 0
 * @example pullAccel(1000) // 0
 */
export const pullAccel = dist => PULL.accel * Math.max(0, Math.min(1, (PULL.range - dist) / (PULL.range - MASS.radius)));

/**
 * Pure function. The velocity change (blocks per second) one frame of the pull gives a drop at `from`, towards `to`, with gravity cancelled (the field holds it up).
 *
 * @param {number[]} from - [x, y, z] of the drop @param {number[]} to - [x, y, z] of the Mass's middle @param {number} dt - seconds @param {number} [gravity] - the world's pull on a drop
 * @returns {number[]} [dvx, dvy, dvz]
 * @example pullStep([0, 0, 0], [0, 20, 0], 1, 0) // [0, 46 * (34 - 20) / 21, 0]
 * @example pullStep([50, 0, 0], [0, 0, 0], 1, 22) // [0, 22, 0] (out of range: only gravity is cancelled)
 */
export function pullStep(from, to, dt, gravity = GRAVITY) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], dist = Math.hypot(...d), a = pullAccel(dist), k = dist > 0 ? a * dt / dist : 0;
  return [d[0] * k, d[1] * k + gravity * dt, d[2] * k];
}

/**
 * Pure function. The tug on a held iron tool after `dt` more seconds: it builds while the tool is held within reach and dies away PULL.eases times as fast when it is not.
 *
 * @param {number} tug - seconds of tugging so far @param {boolean} held - an iron stack in hand within PULL.snatchRange @param {number} dt
 * @returns {number} seconds, never below 0
 * @example tugged(0, true, 0.5) // 0.5
 * @example tugged(1, false, 0.25) // 0.5
 * @example tugged(0.1, false, 1) // 0
 */
export const tugged = (tug, held, dt) => held ? tug + dt : Math.max(0, tug - PULL.eases * dt);

/** Command (keeps state). Watches the hall the player is in, pulls loose iron to its Mass and tugs at iron in the player's hand. */
export class LodeWatch {
  /** @param {object} game - needs `world`, `player`, `inventory`, `drops`, `particles.burst`, `sound`, `say`, `shakeView` */
  constructor(game) { this.g = game; this.clear(); }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.mass = null; this.readT = 0; this.tug = 0; this.warned = false; }

  /** Command. Reads which hall the player stands in (PULL.read seconds apart): the Mass's middle and the lens's height, or null. */
  read(dt) {
    if ((this.readT -= dt) > 0) return;
    this.readT = PULL.read;
    const g = this.g, b = g.player.body, terrain = g.world.terrain, hit = worldBiomeAt(terrain, b.x, b.y, b.z);
    if (hit?.biome.id !== BIOME_ID) { this.mass = null; return; }
    const blob = blobsOfBiome(terrain.seed, hit.code, b.x, b.z, 1)[0], middle = lensMiddle(warpFor(terrain.seed), blob.x, blob.z);
    this.mass = {x: middle.x, y: hit.mid + MASS.up, z: middle.z, mid: hit.mid};
  }

  /** Query. How many blocks a point is from the Mass's skin (negative inside it). */
  gap(x, y, z) { const m = this.mass; return -massDepth(x - m.x, y - m.mid, z - m.z); }

  /** Command. One frame: pull the loose iron, tug at the iron in hand. Call before the drops move (their gravity is cancelled here). */
  update(dt) {
    this.read(dt);
    const m = this.mass;
    if (!m) { this.tug = 0; this.warned = false; return; }
    const to = [m.x, m.y, m.z], gravity = GRAVITY * (this.g.world.terrain?.gravityScale ?? 1);
    for (const d of this.g.drops.list) {
      if (!isFerrous(items[d.stack.id].key)) continue;
      const b = d.body, dist = Math.hypot(to[0] - b.x, to[1] - b.y, to[2] - b.z);
      if (dist > PULL.range) continue;
      if (this.gap(b.x, b.y, b.z) < PULL.stick) { b.vx = b.vz = 0; b.vy = gravity * dt; continue; } // on its skin: it hangs there
      const [dx, dy, dz] = pullStep([b.x, b.y, b.z], to, dt, gravity);
      b.vx += dx; b.vy += dy; b.vz += dz;
    }
    this.tugHand(dt, to);
  }

  /** Command. The held iron stack: the tug builds while it is in range, a line and a shake at the start, the tear at the end. */
  tugHand(dt, to) {
    const g = this.g, inv = g.inventory, held = inv.held, p = g.player, b = p.body;
    const near = !!held && !p.dead && isFerrous(items[held.id].key) && this.gap(b.x, b.y + b.h / 2, b.z) < PULL.snatchRange;
    this.tug = tugged(this.tug, near, dt);
    if (!near) { if (this.tug === 0) this.warned = false; return; }
    const name = items[held.id].name;
    if (!this.warned) { this.warned = true; g.say(SAY.tug.replace("{item}", name)); }
    g.shakeView(TUG_SHAKE * Math.min(1, this.tug / PULL.snatchAfter));
    if (this.tug < PULL.snatchAfter) return;
    const e = p.eye, d = [to[0] - e[0], to[1] - e[1], to[2] - e[2]], len = Math.hypot(...d);
    g.drops.spawn({...held}, [e[0], e[1] - 0.3, e[2]], d.map(v => v / len * PULL.throw));
    inv.slots[inv.selected] = null;
    g.sound(SNAP_SOUND, e[0], e[1], e[2]);
    g.particles.burst([e[0], e[1] - 0.3, e[2]], ...SPARKS);
    g.say(SAY.snatch.replace("{item}", name));
    this.tug = 0; this.warned = false;
  }
}
