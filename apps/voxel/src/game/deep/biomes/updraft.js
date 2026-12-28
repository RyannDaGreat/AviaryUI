/**
 * The updrafts of the Spire City rise (ember_spires.js, spire_geom.js). Three spire vents stand on the foot island of every city, and over each one a column of hot air climbs from the island to the
 * deck. While the player is in the Ember Spires, every column within SEE blocks sends up red-orange motes (so you can see where it is), and a player who stands in one is carried up at RISE blocks a
 * second until the top of the column, where the deck is a step away. Nothing is saved: the columns are a function of the lens, and the lift is a function of where you stand.
 *
 * game.js makes one `Updrafts` per world (`game.updrafts`) and calls `update` every frame; outside the Ember Spires it reads the biome four times a second and does nothing else.
 */
import {ID} from "../../blocks.js";
import {SEA_Y} from "../underworld.js";
import {worldBiomeAt, blobsOfBiome, BIOMES} from "./index.js";
import {warpFor, warpedOrigin} from "./field.js";
import {FOOT, UPDRAFT, updraftCells} from "./spire_geom.js";

/** The biome this watches; columns within SEE blocks of the player run; the lenses near the player are looked up again every LENS_EVERY seconds; a vent whose block is not loaded is tried again after RETRY seconds. */
const BIOME = "ember_spires", SEE = 80, LENS_EVERY = 5, RETRY = 3;
/** The lift (blocks a second the player rises at while inside a column) and the seconds between two rushes of its sound. */
const RISE = 8, RUSH_EVERY = 3;
/** Motes: seconds between two puffs, motes a puff, their rise speed (blocks a second), size, life (s) and colour (linear rgb). A mote starts at any height of the column (so the whole column shows) and lives short, so it never fills the view of a player inside it. */
const MOTES = {every: 0.15, count: 3, rise: 5, size: 0.28, life: 1.3, rgb: [1, 0.45, 0.12]};

/**
 * Pure function. Whether a point is inside a column of rising air: across within its radius of the vent's middle, and between the foot of the lift and its top (blocks over the sea).
 *
 * @param {{x: number, z: number}} vent - the middle of the vent @param {number[]} at - [x, y, z] of the point
 * @returns {boolean}
 * @example inColumn({x: 0.5, z: 0.5}, [0.8, SEA_Y + 10, 0.9]) // true
 * @example inColumn({x: 0.5, z: 0.5}, [4, SEA_Y + 10, 0.9]) // false (beside it)
 * @example inColumn({x: 0.5, z: 0.5}, [0.8, SEA_Y + 60, 0.9]) // false (above the deck)
 */
export const inColumn = (vent, at) => Math.hypot(at[0] - vent.x, at[2] - vent.z) <= UPDRAFT.radius && at[1] >= SEA_Y + UPDRAFT.from - 1 && at[1] <= SEA_Y + UPDRAFT.to;

/** Command (keeps state). The updrafts of a world. */
export class Updrafts {
  /** @param {object} game - the Game (world, player, particles, sound) */
  constructor(game) { this.g = game; this.inside = false; this.readT = 0; this.lensT = 0; this.vents = new Map(); this.puffT = 0; this.rushT = 0; }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.vents.clear(); this.inside = false; }

  /** Command. Reads whether the player is in the Ember Spires, four times a second. */
  read(dt) {
    this.readT -= dt;
    if (this.readT > 0) return;
    this.readT = 0.25;
    const b = this.g.player.body;
    this.inside = worldBiomeAt(this.g.world.terrain, b.x, b.y, b.z)?.biome.id === BIOME;
    if (!this.inside) this.vents.clear();
  }

  /** Command. Looks up the cities near the player and finds each new vent by its block (a lens whose city was bitten away by another region has none). */
  refresh(now) {
    const g = this.g, b = g.player.body, seed = g.world.terrain.seed, code = BIOMES.findIndex(x => x.id === BIOME) + 1, warp = warpFor(seed);
    for (const blob of blobsOfBiome(seed, code, b.x, b.z, 1)) {
      const [lx, lz] = warpedOrigin(warp, blob.x, blob.z), cx = Math.floor(lx), cz = Math.floor(lz);
      for (const c of updraftCells()) {
        const x = cx + c.x, z = cz + c.z, key = `${x},${z}`, have = this.vents.get(key);
        if (Math.hypot(x - b.x, z - b.z) > SEE || (have && (have.ok || now - have.tried < RETRY))) continue;
        this.vents.set(key, {x: x + 0.5, z: z + 0.5, ok: g.world.getBlock(x, SEA_Y + FOOT.top, z) === ID.spire_vent, tried: now});
      }
    }
  }

  /** Command. One frame: motes over every column near the player, and the lift for a player standing in one. Nothing outside the Ember Spires. */
  update(dt) {
    this.read(dt);
    if (!this.inside) return;
    const g = this.g, p = g.player, b = p.body, now = Date.now() / 1000;
    if ((this.lensT -= dt) <= 0) { this.lensT = LENS_EVERY; this.refresh(now); }
    this.puffT -= dt; this.rushT -= dt;
    const puff = this.puffT <= 0;
    if (puff) this.puffT = MOTES.every;
    for (const v of this.vents.values()) {
      if (!v.ok) continue;
      if (puff) for (let k = 0; k < MOTES.count; k++) {
        const a = Math.random() * 2 * Math.PI, d = Math.random() * UPDRAFT.radius;
        g.particles.add([v.x + Math.cos(a) * d, SEA_Y + UPDRAFT.from + Math.random() * (UPDRAFT.to - UPDRAFT.from), v.z + Math.sin(a) * d], [0, MOTES.rise * (0.7 + Math.random() * 0.6), 0], MOTES.rgb, MOTES.size * (0.6 + Math.random() * 0.8), MOTES.life * (0.6 + Math.random() * 0.8), 0);
      }
      if (!p.dead && !p.flying && inColumn(v, [b.x, b.y, b.z])) {
        b.vy = Math.max(b.vy, RISE); b.onGround = false; p.fallDistance = 0;
        if (this.rushT <= 0) { this.rushT = RUSH_EVERY; g.sound("ug_updraft_rush", b.x, b.y, b.z); }
      }
    }
  }
}
