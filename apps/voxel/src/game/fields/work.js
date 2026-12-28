/**
 * Farm work done by the villagers' hands (`game.finds.people.farm`): a farmer harvests a ripe crop, replants it, and carries the bundle to the stack,
 * where it goes into the stock of the nearest town. Nothing is made from nothing: the crop is a real block that sim.js grows, the replanting costs
 * the seed the farmer saved (rules.js), and the stock gains exactly what the harvest gave.
 *
 * The settlement ledger of integrate295_systems.md (`economy/ledger.js`) has not landed. Until it does, "the stock" is the town's `state.stock` in shops/runtime.js
 * (`ledgerOf`), the nearest thing to it; `deliver` is the only place that touches it, so moving to the ledger is a change in this one function.
 */
import {ID, blocks} from "../blocks.js";
import {hash01} from "../finds/motion.js";
import {harvestOf, sproutKeyOf} from "./rules.js";

/** How far a farm's cart goes to sell (blocks): the link distance of the settlement design, so the towns a farm trades with are the ones near enough to be live together. */
export const DELIVERY_RADIUS = 160;

/** Soil blocks a harvested field is replanted in. */
const SOIL = new Set(["tilled", "tilled_wet"]);

export class FarmWork {
  /**
   * @param {{world: object, sim: object, shops: (object|null), day: () => number}} parts - the world, the block simulation, the shops runtime (null when absent) and the day count
   */
  constructor({world, sim, shops, day}) {
    this.world = world; this.sim = sim; this.shops = shops; this.day = day;
    /** Goods that had no town to go to (or a town that does not stock them): the farm's own store, item to count. Not saved. */
    this.stacks = new Map();
    /** Everything delivered to towns this session, item to count (tests and the field guide read it). */
    this.delivered = new Map();
  }

  /** Command. Sets growing crop blocks of a field going: generated crops are not in the saved edits, so nothing has queued their next stage yet (sim.js schedules a queued block once). */
  adopt(crops) {
    for (const [x, y, z] of crops) this.sim.queueRipen(x, y, z);
  }

  /**
   * Command. Harvests the crop block at a cell if it is a ripe staged crop, and replants it as a sprout (which then grows through sim.js).
   *
   * @param {[number, number, number, number]} crop - [x, y, z, block id the field was drawn with]
   * @returns {{item: string, n: number}|null} what the harvest gave, null when there was nothing ripe to pick
   */
  harvest([x, y, z]) {
    const def = blocks[this.world.getBlock(x, y, z)];
    const sprout = def && sproutKeyOf(def.key);
    if (!sprout || !SOIL.has(blocks[this.world.getBlock(x, y - 1, z)]?.key)) return null;
    const got = harvestOf(def, hash01(x * 7919 + z * 104729 + y + Math.floor(this.day()) * 31));
    this.sim.set(x, y, z, ID[sprout]);
    return got;
  }

  /**
   * Command. A farmer puts a bundle down at the stack: the goods go into the stock of the nearest town that stocks them, else into the farm's own store.
   *
   * @param {{x: number, z: number}} spec - the farmer's place
   * @param {Object<string, number>} bundle - item to count
   * @returns {string} where it went: a town's ledger id or "farm stack"
   */
  deliver(spec, bundle) {
    const town = this.shops?.settlementNear(spec.x, spec.z, DELIVERY_RADIUS) ?? null;
    if (town) this.shops.catchUp(town);
    for (const [item, n] of Object.entries(bundle)) {
      if (town && item in town.state.stock) { town.state.stock[item] += n; this.delivered.set(item, (this.delivered.get(item) ?? 0) + n); }
      else this.stacks.set(item, (this.stacks.get(item) ?? 0) + n);
    }
    return town ? town.id : "farm stack";
  }
}
