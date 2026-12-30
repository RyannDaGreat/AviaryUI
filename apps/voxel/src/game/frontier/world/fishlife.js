/**
 * The fish of the Frontier's lakes: real fish creatures (animals.js `fish`: they school, keep their depth and never leave the water) in each lake the player is near, as many
 * as the town's fish stock says (the sim's number is the one truth: more fish in the town's stores, more in its lake). The game removes a creature that is far from the
 * player, so fish are made again when the player comes back; the same number comes back.
 * Every number here is invented and not approved by owner.
 *
 * Glossary: lake fish = a fish creature this file made (marked `frontierFish` with its lake's town id); stock = the town's units of fish in the sim (snapshot town.stock.fish).
 */
import {GROUND_Y} from "./paint.js";
import {hash01} from "./schedule.js";

/** Fish shown per factor of ten of fish stock (a stock of 10 shows 3, one of 1000 shows 9). */
export const FISH_PER_DECADE = 3;
/** Blocks from the player within which a lake gets its fish (the game removes creatures past 72 blocks: animals.js / mobs.js DESPAWN_DISTANCE). */
export const FISH_NEAR = 64;
/** Seconds between looks at which lakes need fish. */
const LOOK_EVERY = 1;
/** Blocks under the water surface a fish is made at (animals.js keeps fish 1 to 3 cells down). */
const SPAWN_DEPTH = 1.5;
/** Positions tried for one fish before the lake is given up on for this look (the shore wobbles, so some cells inside the circle are dry). */
const FISH_TRIES = 12;

/**
 * Pure function. How many fish a lake shows for a fish stock.
 * @param {number} stock - units of fish in the town's stores
 * @returns {number}
 * @example fishCount(0) // 0
 * @example fishCount(10) // 3
 * @example fishCount(1000) // 9
 */
export const fishCount = stock => (stock <= 0 ? 0 : Math.max(1, Math.round(FISH_PER_DECADE * Math.log10(1 + stock))));

/**
 * Pure function. A water cell of a lake for fish number `i`: a point inside the lake at a hashed angle and distance, to be tried until it is water.
 * @param {{x: number, z: number, r: number}} lake @param {number} i @param {number} attempt @returns {number[]} [x, z]
 * @example fishSpot({x: 0, z: 0, r: 10}, 0, 0).length // 2
 */
export function fishSpot(lake, i, attempt) {
  const a = hash01(i, 500 + attempt) * 2 * Math.PI, d = Math.sqrt(hash01(i, 700 + attempt)) * lake.r * 0.8;
  return [lake.x + Math.cos(a) * d, lake.z + Math.sin(a) * d];
}

export class FishLife {
  /** @param {object} rt - the FrontierRuntime (g, ground, plan) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.fish = new Map(); this.t = 0; } // lake key (town id) -> creatures

  /** Command. Every LOOK_EVERY seconds: lakes near the player get the fish their town's stock says, lakes far from it lose theirs. @param {number} dt real seconds */
  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = LOOK_EVERY;
    const b = this.g.player.body;
    for (const town of this.rt.plan.towns) {
      const lake = this.rt.ground.lakes.find(l => l.town === town.id);
      if (!lake) continue;
      const have = (this.fish.get(town.id) ?? []).filter(m => !m.removed);
      const near = Math.hypot(b.x - lake.x, b.z - lake.z) < FISH_NEAR + lake.r, want = near ? fishCount(town.stock.fish ?? 0) : 0;
      while (have.length > want) this.g.mobs.remove(have.pop());
      for (let i = have.length; i < want; i++) { const m = this.make(lake, town.id, i); if (m) have.push(m); }
      this.fish.set(town.id, have);
    }
  }

  /** Command. Makes fish number i in a lake at a water cell, or returns null when the lake has no water at the cells tried. */
  make(lake, townId, i) {
    for (let attempt = 0; attempt < FISH_TRIES; attempt++) {
      const [x, z] = fishSpot(lake, i, attempt);
      if (!this.rt.ground.waterAt(Math.floor(x), Math.floor(z))) continue;
      const m = this.g.mobs.spawn("fish", x, (lake.level ?? GROUND_Y) - SPAWN_DEPTH, z, {spawnKey: `frontier:fish:${townId}:${i}`});
      m.frontierFish = townId;
      return m;
    }
    return null;
  }

  /** Command. Removes every fish (leaving the world). */
  clear() { for (const list of this.fish.values()) for (const m of list) if (!m.removed) this.g.mobs.remove(m); this.fish.clear(); }
}
