/**
 * A Frontier farmer works the field with the player's verbs (farm/errands.js fieldErrand on the actor layer), behind the same two switches as every actor errand: `rt.actors.enabled` and
 * `rt.avatars.emergent.enabled`. With both on, a farmer near the player whose day is at its work task does the field's work on the real blocks: clear, hoe, sow, cut the ripe crop, sweep the
 * drops, carry the wheat to the household's crate. The work ends by need (day/tasks.js workStop: dark, hunger, tiredness), not by a bell; an errand with nothing left to do waits and looks again.
 * A household whose field does not feed it takes the ground next to it (farm/land.js), as far as the day's work reaches, and a claim records who holds which cell.
 * The old painters (fieldpaint.js, farmfx.js) keep the field of a farmer who is not worked by an actor: this class says which fields are the actors' (`holds`, `works`).
 * Glossary: field = the cells a household holds (its lot's ground inside the fence, and what it took); holder = the field's id (`field:x0,z0`, the id fieldpaint.js gives its picture); crate = the
 * household's storage crate by the lot's door, where the wheat goes.
 * Every number here is invented, not approved by owner.
 */
import {Actor, ActorRefusal, ACTION_SECONDS} from "../../actor/actor.js";
import {breakTime} from "../../blockwork.js";
import {rulesOf} from "../../nature/felling.js";
import {WHEAT_SEED_CHANCE} from "../../gaps/larder/blockdefs.js";
import {trunkCells, handLogSteps, leavesOver, leavesAround, handRouteSeconds, noTreeWords} from "../../farm/handlogs.js";
import {Errand, SETTLE_SLACK} from "../../actor/errands.js";
import {PICKUP_DELAY} from "../../droplist.js";
import {withPlace} from "../../actor/carry.js";
import {fieldErrand, practising, WAIT_LABEL, cellNeeds, seedNeeded} from "../../farm/errands.js";
import {benchSpot, HOE_KEYS, HOE_TIERS} from "../../farm/hoechain.js";
import {toolSteps} from "./toolladder.js";
import {crateGuard, crateStands, stockAt} from "./crateladder.js";
import {foodCellOf} from "../match/nearwork.js";
import {Claims, FENCE, cellsOfLot, cellsNeeded, fenceGaps, onRing, takeGround, seedGrassNear, refusalOf, wheatPerDay, bodyWheatDay} from "../../farm/land.js";
import {whyNotPay, roomForCells, cellSecondsPerDay, cellWheatYear, cropsYear, cellsByHand, measuredIdle} from "../../farm/growth.js";
import {CROP} from "../../farm/numbers.js";
import {cheapestMeal, isMeal} from "./stallbuy.js";
import {housePlaces} from "./places.js";
import {setStanding, readStanding, growthLeftOf} from "../../farm/standing.js";
import {AWAKE_DAY_SHARE, WORKER_BLOCKS, WORKER_JUMPS, drainPoints, ID as SIM} from "../v9/data.js";
import {ADULT_AGE} from "./homes.js";
import {DAY_SECONDS} from "./travel.js";
import {pointsPerUnit, hungerRate} from "./day/hunger.js";
import {SUNSET} from "./day/tasks.js";
import {WALK_SPEED} from "./walkspeed.js";
import {daysToFrost, daysToRipe, growthBeforeFrost} from "../../farm/fields.js";
import {Inventory, inventoryOver} from "../../inventory.js";
import {ITEM} from "../../items.js";
import {ID, blocks} from "../../blocks.js";
import {doorOf, levelOf, yardCell, laneSetOf} from "./paint.js";
import {bodyWalker} from "./actorwork.js";
import {nearDrop} from "./pitdig.js"; // a log drop lies where the body cannot always stand in its cell: the stand rule of the pits and the axe (walks to the nearest standable spot within the pickup radius), not a walk onto the cell
import {currentOf} from "./day/run.js";

/**
 * Query. What the plant itself shows a farmer before any field has stood a year (farm/growth.js PlantFacts): the crops the season clock lets a plant ripen in a year (the growth a year gives from the first day of spring,
 * over the days a crop needs, whole crops), the wheat a ripe crop drops (the middle of the block's drop range) and the seed items a cut gives back. All the game's own rules; nothing of the far sim.
 * @param {number} daysPerYear @returns {{cropsYear: number, wheatPerCrop: number, seedBack: number}}
 */
const plantFacts = daysPerYear => {
  const wheat = blocks[ID.crop_wheat];
  return {cropsYear: Math.floor(growthBeforeFrost(0, daysPerYear) / CROP.daysToRipeDry), wheatPerCrop: (wheat.dropMin + wheat.dropMax) / 2, seedBack: WHEAT_SEED_CHANCE};
};

/** The job whose entries work a field. */
const FARM_JOB = "farmer", FARM_LOT = "workplace:farmer";
/** The label of the errand step that cuts grass for seed (farm/errands.js fieldErrand). */
const FORAGE_LABEL = "cut grass for seed";
/** Game seconds between two looks of an idle farmer at whether the field needs something (a crop ripens, a seed can go in). */
const LOOK_EVERY = 20;
/** Game seconds of one step of an errand: a frame at x100 is many seconds, and an errand does one step in an update (a job's leftover time is lost), so a long frame is cut into steps of this size. */
const ERRAND_STEP = 0.5;
/** What a farmer has in the pack when first seen: the hoe and the household seed stock. */
const FARMER_HOE = "rubble_hoe", SEED = "wheat_seeds", GRAIN = "wheat";
/** The sim good that the grain item is (goods.js GOOD_ITEM): what a farmer buys for seed. */
const GRAIN_GOOD = "grain";
/** Game seconds the acts of one sowing take by the act table (till and sow are two uses at ACTION_SECONDS; the reap is a hand break of the ripe crop, blockwork.js breakTime): what a cell costs a farmer who has never worked one. */
/** Game seconds one log takes broken with the bare hands (blockwork.js breakTime of an oak log, no tool): the by-hand rung of a hoe (handRouteSeconds). */
export const HAND_LOG_SECONDS =breakTime(blocks[ID.oak_log], null).time;
export const ACT_SECONDS_PER_SOWING = 2 * ACTION_SECONDS + breakTime(blocks[ID.crop_wheat], null).time;
/** Seed a household starts with: the seed for the cells it needs to feed itself (land.js cellsNeeded); not approved by owner. */
const SEED_STOCK = cellsNeeded();

/**
 * Pure function. The holder id of a farm lot: the id fieldpaint.js gives its picture.
 *
 * @param {{x0: number, z0: number}} lot
 * @returns {string}
 *
 * @example holderOf({x0: 10, z0: 20}) // "field:10,20"
 */
export const holderOf = lot => `field:${lot.x0},${lot.z0}`;

/**
 * Pure function. Whether a cell is shut to a field whatever the ground: inside a lot of the town other than the household's own, or on a lane (a street).
 *
 * @param {{lots: Array<{x0: number, z0: number, x1: number, z1: number}>}} town
 * @param {Set<string>} laneSet - "x,z" of the lane cells (paint.js laneSetOf)
 * @param {object} own - the household's own lot
 * @returns {(cell: {x: number, z: number}) => string|null} why it is shut, or null
 *
 * @example shutCells({lots: [{x0: 0, z0: 0, x1: 5, z1: 5}]}, new Set(["9,9"]), {x0: 20, z0: 20})({x: 2, z: 2}) // "the ground at 2,2 is a lot of the town"
 * @example shutCells({lots: []}, new Set(["9,9"]), {x0: 20, z0: 20})({x: 9, z: 9}) // "the ground at 9,9 is a street"
 */
export const shutCells = (town, laneSet, own) => cell => {
  if (laneSet.has(`${cell.x},${cell.z}`)) return `the ground at ${cell.x},${cell.z} is a street`;
  const lot = town.lots.find(l => l !== own && cell.x >= l.x0 - 1 && cell.x <= l.x1 + 1 && cell.z >= l.z0 - 1 && cell.z <= l.z1 + 1); // one block of margin: a wall or a fence stands on the lot's own edge
  return lot ? `the ground at ${cell.x},${cell.z} is a lot of the town` : null;
};

/**
 * Pure function. Adds a pick-up log ({from, key, n} entries) to a tally {from: {key: n}}; returns a new tally.
 *
 * @param {Array<{from: string|null, key: string, n: number}>} log
 * @param {Object<string, Object<string, number>>} [tally]
 * @returns {Object<string, Object<string, number>>}
 *
 * @example tallyPickups([{from: "field:1,1", key: "wheat", n: 2}, {from: "field:9,9", key: "wheat", n: 1}], {"field:1,1": {wheat: 3}}) // {"field:1,1": {wheat: 5}, "field:9,9": {wheat: 1}}
 */
export const tallyPickups = (log, tally = {}) => {
  const out = Object.fromEntries(Object.entries(tally).map(([from, keys]) => [from, {...keys}]));
  for (const {from, key, n} of log) { const by = out[from] ??= {}; by[key] = (by[key] ?? 0) + n; }
  return out;
};

/**
 * Query. What an errand spends its time on now: "walk" (the body is walking), the verb of the job in hand ("use": the hoe and the seed; "break": the cut; "put": the crate; "pickUp": the sweep), or
 * "between" (no job and no walk: the next piece of work is being looked for, which takes no time of its own).
 *
 * @param {{walking?: object|null, actor: {job?: {verb: string}|null}}} errand
 * @returns {string}
 *
 * @example kindOfTime({walking: {}, actor: {job: null}}) // "walk"
 * @example kindOfTime({walking: null, actor: {job: {verb: "break"}}}) // "break"
 * @example kindOfTime({walking: null, actor: {job: null}}) // "between"
 * @example kindOfTime({walking: null, steps: [{label: "cut grass for seed"}], index: 1, actor: {job: {verb: "break"}}}) // "forage"
 * @example kindOfTime({walking: null, steps: [{label: "wait for the next crop"}], index: 1, actor: {job: {verb: "wait"}}}) // "idle" (spare time)
 */
export const kindOfTime = errand => (errand.walking ? "walk" : errand.actor.job && errand.steps[errand.index - 1]?.label === FORAGE_LABEL ? "forage" : errand.actor.job && errand.steps[errand.index - 1]?.label === WAIT_LABEL ? "idle" : errand.actor.job?.verb ?? "between");

export class FieldWork {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) {
    this.rt = rt;
    this.claims = new Claims();
    /** Whether a farmer takes more ground whenever there is seed and free ground (to sell the surplus), not only while the crate is below the household's need. Off by default; set by a measurement (not approved by owner). */
    this.growAlways = false;
    /** Whether a household breaks its own fence where it takes ground and sets posts round the new edge, and keeps the gate open. On by default; a measurement turns it off to see the field's timing alone. */
    this.fencing = true;
    /** Whether a farmer's sweep takes only the drops of his own field (the player's pickup takes everything within 1.35 blocks, so where two fields touch it took the neighbour's crop into the wrong crate). On by default; a measurement turns it off to count the leak (`field.pickups`). */
    this.ownPickup = true;
    /** Whether a farmer whose field is boxed in (fence, street, neighbours on every side) walks out to arable ground beyond the town's plan, clears and tills it there, and fences it by hand. On by default (main's ruling, not approved by owner); a measurement turns it off. */
    this.goOutside = true;
    /** Whether a farmer clears the next cell of ground while it pays him (farm/growth.js cellPays: the wheat is wanted, by the household or a buyer he knows, and the cell's work fits in his idle seconds), not only while the household is short of wheat. On by default (main's ruling, not approved by the owner); false is the old rule. */
    this.growWhenPays = true;
    /** @type {Map<number, Array<{day: number, wheat: number}>>} a farmer (person id) -> the sales of grain and asks for it he knows of (knowBuyer): the buyers he knows */
    this.buyerDay = new Map();
    /** @type {Map<number, {day: number, today: number, total: number, days: number}>} a farmer (person id) -> his idle game seconds at work in the day running, and summed over the days he worked that are over (noteIdle, idleSeconds) */
    this.idle = new Map();
    /** Whether a farmer with no work left stays in the field (sweeps up, waits for the next crop) and takes the harvest to the crate once, when his work day ends, as a player does; false: his errand ends at once and he walks to the crate each time (the old habit, kept for a measurement). Ruling of main, not approved by the owner. */
    this.stayInField = false; // the stay-in-field trip is built but off: its harvest is not yet delivered at the work stop (not approved by owner)
    /** @type {Map<object, boolean>} a farmer's entry -> whether the steps of his errand now running are spare-time work (the fence: fieldErrand `fence.doing`) */
    this.sparing = new Map();
    /** @type {Set<number>} the people whose kit (hoe and seed from their store: packdesk.js issueKit) has not been answered yet: they wait, so a hoe on its way is not taken for none */
    this.kitting = new Set();
    /** The buy rule's state of each farmer who lacks logs for a hoe (tradeerrands.js buyable / buyWait: `buyUntil`, `gaveUp`), by person id. */
    this.buyStates = new Map();
    this.groundStates = new Map(); // person id -> {groundWait}: the wait for an unloaded column of his crates (crateladder.js crateGuard)
    this.considered = new Map(); // farmer entry -> what he knew when he last went out to his field (dueNow)
    this.handTrees = new Set(); // trees an errand for hand-cut logs failed to reach (keys of tradeerrands.js keyOf): asking for the same tree again would fail the same way every look
    this.handTreeOf = new Map(); // farmer entry -> the tree his errand for hand-cut logs goes to
    /** Whether a farmer with no seed cuts seed grass beside the field. On by default; a test turns it off to see a field live on its own grain alone. */
    this.foraging = true;
    /** @type {Map<string, {lot: object, soils: object[], crate: object, cells0: number, since: number, spent: Object<string, number>, said: string[], lastSaid?: string}>} a field by its holder id */
    this.fields = new Map();
    /** @type {Map<object, {errand: Errand, holder: string, lookAt: number}>} a farmer's entry -> the errand under way */
    this.working = new Map();
    this.lookAt = new Map();
    this.lookedDay = new Map(); // entry -> the sim day (whole days of rt.clock) of his last look at his field (begin): the day's own field work is done once he has looked and no errand of his is under way (ownWorkLeft)
    /** @type {Map<number, import("../../actor/actor.js").Actor>} a person (id) -> their actor */
    this.actors = new Map();
    /** @type {Map<number, Inventory>} a person (id) -> their pack (also the actor's) */
    this.packs = new Map();
    /** @type {Map<number, Set<string>>} the lane cells of a town by its id */
    this.lanes = new Map();
    /** @type {Array<{holder: string, person: number, day: number, text: string}>} what the farmers said about their land, in words (a refusal, ground taken) */
    this.words = [];
    /** @type {Map<number, number>} a farmer (person id) -> the game day their household last ate (eatDays) */
    this.ateDay = new Map();
  }

  /** Query. Whether the actors work on (both switches on). */
  get on() { return this.rt.actors.enabled && this.rt.avatars.emergent.enabled; }

  /** Query. Whether an actor works the field of a picture id (fieldpaint.js): its painter leaves it alone. @param {string} id @returns {boolean} */
  holds(id) { return this.on && this.fields.has(id); }

  /** Query. Whether this entry's farmer works a field of their own by an actor (life.js: the old round's cell changes are not made then, they would undo the actor's). @param {object} e @returns {boolean} */
  works(e) { const lot = e.places?.workLot; return this.on && lot?.kind === FARM_LOT && this.fields.has(holderOf(lot)); }

  /**
   * Query. Whether the person is a farmer with a ripe crop standing in his own field: food to hand (reap, then wheat), nearer and surer than wild forage (the unfed duty, day/unfed.js, leaves him to his field then).
   * @param {object} e - the person's entry @returns {boolean}
   * @example fw.ripeOwn(farmerEntry) // true while a cell of his field is ripe and uncut
   */
  ripeOwn(e) { return e.person.job === FARM_JOB && this.works(e) && this.ripeStands(this.fields.get(holderOf(e.places.workLot))); }

  /** Query. The wheat in a field's crate. @param {string} holder @returns {number} */
  wheatIn(holder) { return this.wheatAt(this.fields.get(holder).crate); }

  /** Query. The wheat a farmer may take from his field's crate as his own: the crate's wheat, and when the pack desk shares the crate, no more than his own share (whole units). @param {object} e @param {object} field @returns {number} */
  ownWheatIn(e, field) {
    const total = this.wheatAt(field.crate), packs = this.rt.packs;
    return packs?.knowsCrate(field.crate) ? Math.min(total, Math.floor(packs.shareOf(field.crate, e.person.id, GRAIN_GOOD))) : total;
  }

  /**
   * Query. The wheat a farmer holds that he could carry home: his own share of his field's chest and the wheat in his field pack (the seed grain; the kit puts it there). null when he has no field here.
   * @param {object} e - the farmer's entry @returns {{crate: {x: number, y: number, z: number}, chest: number, pack: number}|null}
   * @example fw.grainToCarry(entry) // {crate: {x: 4, y: 12, z: 9}, chest: 6, pack: 3}
   */
  grainToCarry(e) {
    if (!this.works(e)) return null;
    const field = this.fields.get(holderOf(e.places.workLot));
    return {crate: field.crate, chest: this.ownWheatIn(e, field), pack: this.packs.get(e.person.id)?.count(GRAIN) ?? 0};
  }

  /** Query. The wheat in the crate at a cell. @param {{x: number, y: number, z: number}} crate @returns {number} */
  wheatAt(crate) {
    const slots = this.rt.actors.realm.containers.get(`${crate.x},${crate.y},${crate.z}`); // none: nobody has opened the crate yet, it is empty
    return slots ? inventoryOver(slots).count("wheat") : 0;
  }

  /** Command (registers the house crate with the pack desk for this farmer's household when the desk already knows it). The household's own crate at the house, where bought grain is put (stallbuy.js stow), as a seed store for `fieldErrand` `home`: the farmer takes seed from it as the household's own store (it is registered with the pack desk when something is first put in: before that it is empty). @param {object} e - the farmer's entry @returns {{crate: object, has: () => number, name: string}|null} null: no house */
  houseStore(e) {
    const lot = e.places?.homeLot;
    if (!lot) return null;
    const {x, y, z} = housePlaces(lot).tool, crate = {x: Math.floor(x), y: Math.floor(y), z: Math.floor(z)};
    const packs = this.rt.packs;
    if (packs?.knowsCrate(crate)) packs.registerHouseCrate(crate, e.person.id, e.person.home?.head ?? e.person.id); // a house of several household heads: the crate was registered to the first; he is another household, so it becomes shared and the seed he draws is his OWN share (a draw from another head's store was a booked theft)
    const own = () => (packs?.houseShared.has(`${crate.x},${crate.y},${crate.z}`) ? Math.floor(packs.shareOf(crate, e.person.id, GRAIN_GOOD)) : Infinity);
    return {crate, has: () => (packs?.knowsCrate(crate) ? Math.min(this.wheatAt(crate), own()) : 0), name: "house crate"};
  }

  /**
   * Query. The grain the household keeps and does not take as seed (theory35 T35-4): what it eats from the larder until its earliest crop is ripe, the household's wheat a day times fields.js daysToRipe at the season's growth speed:
   * a crop that stands = its growth left (standing.js growthLeftOf), none = a seed sown now, and when nothing ripens before the frost the whole winter and the first spring crop. A household without a field of its own counts none standing.
   * @param {object} e - the farmer's entry @returns {number} whole grain
   * @example fw.seedReserve(entry) // 6 (a household eating 2 wheat a day in summer, a crop ripening in 3 days); 13 in late fall (6.2 days)
   */
  seedReserve(e) {
    const lot = e.places?.workLot, standing = lot?.kind === FARM_LOT && this.fields.has(holderOf(lot)) ? growthLeftOf(this.readStanding(lot)) : null;
    return Math.ceil(this.wheatDay(e) * daysToRipe(this.rt.seasonPhase(), this.rt.state.snap.daysPerYear, standing));
  }

  /**
   * Query. The household's own food crate (the larder, else the tool cell: nearwork.js foodCellOf), where its grain lives, as a seed store for `fieldErrand` `home`. What it holds for him is what HE may take there (Actor.countAt: a house shared by several households holds grain that is a housemate's), less the reserve.
   * houseStore reads the tool cell only, where BOUGHT grain is stowed; the household's own grain lies in the larder (farm12: 4 of 16 farmers bought seed with 44 to 1600 grain in their larder).
   * @param {object} e - the farmer's entry @param {Actor} actor @returns {{crate: object, has: () => number, name: string}|null} null: no house or no crate
   */
  larderStore(e, actor) {
    const lot = e.places?.homeLot, cell = lot && foodCellOf(this.rt, lot).cell;
    return cell ? {crate: cell, has: () => Math.max(0, stockAt(actor, cell, GRAIN) - this.seedReserve(e)), name: "larder"} : null;
  }

  /** Query. Whether the household could buy food now: a stall of the town has a meal on it, or a seller at a door has food (stallbuy.js). Without a market it cannot. @param {object} e - the farmer's entry @returns {boolean} */
  canBuyFood(e) {
    const shop = this.rt.shop;
    return !!this.rt.shoppingOn && (cheapestMeal(shop.stallsIn(e.town.id, e)) !== null || isMeal(shop.doorSeller(e)?.good));
  }

  /**
   * Command. Sends a farmer who holds no seed for ground that pays him to buy grain for seed (market9's errand: a stall or a seller's door, his own coin or a tab, put in the house crate: stallbuy.js ShopDesk.errand); the seed is then fetched from the crate
   * (fieldErrand `home`). Called again while it goes on: true while a purchase is under way (the cells are not let go). It ends false when this world has no shops, or the desk said no one sells grain since it began (the errand is cancelled, the words say so). Mutates the desk's errands, `field.seedErrand`, `words`.
   * @param {object} e - the farmer's entry @param {string} holder @param {object} field @param {number} units - grain wanted @returns {boolean}
   */
  buySeed(e, holder, field, units) {
    const shop = this.rt.shop, id = e.person.id, name = e.person.name;
    if (!this.rt.shoppingOn) { this.sayOnce(e, holder, field, "has no seed for more ground and this world has no shops to buy grain in"); return false; }
    if (shop.activeErrand(id)) {
      const mine = field.seedErrand && shop.activeErrand(id).good === GRAIN_GOOD;
      if (!mine) return false; // another errand of his (not for seed): he cannot have two
      if (!shop.said.slice(field.seedErrand.said0).some(w => w.startsWith(name) && /no one sells/.test(w))) return true;
      shop.cancelErrand(id); field.seedErrand = null;
      this.sayOnce(e, holder, field, "found no one who sells grain for seed");
      return false;
    }
    shop.errand(id, GRAIN_GOOD, Math.max(1, units)); field.seedErrand = {said0: shop.said.length};
    this.sayOnce(e, holder, field, `has no seed for more ground and goes to buy ${Math.max(1, units)} grain for seed from a neighbour`);
    return true;
  }

  /** Query. The wheat a field has produced: what lies in its crate, what its household has eaten, and the grain its farmer carries (kept as seed). @param {string} holder @returns {number} */
  producedBy(holder) { const field = this.fields.get(holder); return this.wheatIn(holder) + (field.eaten ?? 0) + (this.packs.get(field.person)?.count(GRAIN) ?? 0); }

  /** Command. A person has sold grain or been asked for it today: he knows a buyer who wants `wheat` units (default: no stated amount, any). Called by the desks that see the sale (stallbuy.js). Mutates `buyerDay`. @param {number} personId @param {number} [wheat] */
  knowBuyer(personId, wheat = Infinity) { (this.buyerDay.get(personId) ?? this.buyerDay.set(personId, []).get(personId)).push({day: this.rt.clock, wheat}); }

  /** Query. The wheat a year the buyers a farmer knows asked for: the sum of his sales and asks within the last game year (Infinity when one gave no amount). @param {object} e - the farmer's entry @returns {number} */
  demandWheat(e) { return (this.buyerDay.get(e.person.id) ?? []).filter(s => this.rt.clock - s.day <= this.rt.state.snap.daysPerYear).reduce((n, s) => n + s.wheat, 0); }

  /** Command. Adds idle game seconds at work to a farmer's account of the day (rolls to a new day when the clock passes it). Mutates `idle`. @param {object} e @param {number} seconds */
  noteIdle(e, seconds) {
    const day = Math.floor(this.rt.clock), had = this.idle.get(e.person.id) ?? {day, today: 0, total: 0, days: 0};
    if (day !== had.day) { had.total += had.today; had.days++; had.today = 0; had.day = day; }
    had.today += seconds;
    this.idle.set(e.person.id, had);
  }

  /**
   * Query. Whether a farmer at his field could work a cell now: he holds a hoe and has seed or grain to sow, in his pack or his field's crate. Time without one is no spare time (not approved by the owner): it is waiting for a tool or seed, so it does not count as idle seconds that pay for new ground.
   * @param {object} e - the farmer's entry @param {object} field @returns {boolean}
   */
  couldWork(e, field) {
    const actor = this.actors.get(e.person.id);
    if (!actor || !HOE_KEYS.some(k => actor.count(k) > 0)) return false;
    const slots = this.rt.actors.realm.containers.get(`${field.crate.x},${field.crate.y},${field.crate.z}`), inCrate = key => (slots ? inventoryOver(slots).count(key) : 0);
    return actor.count(SEED) + actor.count(GRAIN) + inCrate(SEED) + inCrate(GRAIN) > 0;
  }

  /** Query. The idle game seconds a day a farmer has in his work window, as he measured them: the mean of the days he worked that are over (growth.js measuredIdle; the running day's so far when none is over yet; before: the last day's single number, so a day at a stall of 278 s sized his seed for the whole year). @param {object} e @returns {number} */
  idleSeconds(e) { const had = this.idle.get(e.person.id); return had ? measuredIdle(had) : 0; }

  /**
   * Query. What a farmer can know of a field's yield: the record of his own field first, then those of the fields he sees (growth.js yearRecord reads the first that has stood a year).
   * @param {object} field - his field @param {string} holder - its key @returns {Array<{picked: number, sown: number, cells: number, daysStood: number}>}
   */
  yieldRecords(field, holder) {
    const recordOf = (key, f) => ({picked: f.pickups?.[key]?.wheat ?? 0, sown: f.sown ?? 0, cells: f.soils.length, daysStood: this.rt.clock - f.since});
    return [recordOf(holder, field), ...[...this.fields].filter(([, f]) => f !== field).map(([key, f]) => recordOf(key, f))];
  }

  /**
   * Command. Whether the next cell of ground pays this farmer (growth.js whyNotPay) with the numbers of his own field: the cells his household's year takes, the wheat his known buyers asked for, his idle seconds, what a cell costs him a day, what a cell gives a year.
   * Records why not in `field.stopWhy` (the words of whyNotPay, null while it pays). Mutates `field`.
   * @param {object} e - the farmer's entry @param {object} field @param {string} holder @param {boolean} short - the household is short of wheat @returns {boolean}
   */
  cellPays(e, field, holder, short) {
    const days = this.rt.state.snap.daysPerYear, sown = field.sown ?? 0, records = this.yieldRecords(field, holder), plant = plantFacts(days);
    const netWheat = cellWheatYear(records, days, plant);
    const homes = new Map([...this.rt.avatars.entries.values()].filter(o => o.person.job === FARM_JOB && o.places?.workLot === field.lot).map(o => [o.places.home, o])), crew = [...homes.values()]; // the field is the lot's: shared by the households of its farmers, one entry for each household
    const p = {short, cells: field.soils.length, needCells: Math.ceil(crew.reduce((n, o) => n + this.wheatDay(o), 0) * days / netWheat), demandWheat: crew.reduce((n, o) => n + this.demandWheat(o), 0), idleSeconds: this.idleSeconds(e), cellSeconds: cellSecondsPerDay(field.spent, sown, days, ACT_SECONDS_PER_SOWING, cropsYear(records, days, plant)), netWheat, handCells: cellsByHand(this.idleSeconds(e), growthBeforeFrost(this.rt.seasonPhase(), days) - CROP.daysToRipeDry, ACT_SECONDS_PER_SOWING)}, why = whyNotPay(p);
    field.stopWhy = why; field.payNums = p; // the last look, kept for a measurement
    return why === null;
  }

  /** Query. Blocks a day's walk reaches: the day from dawn to sunset (day/tasks.js SUNSET) at the villagers' walking speed (walkspeed.js), out and back, so half. The farthest ground a household takes (a day of only walking). @returns {number} */
  reach() { return SUNSET * this.rt.g.ages.daySeconds * WALK_SPEED / 2; }

  /** Query. Wheat one person eats in a game day by the body's own rule (farm/land.js bodyWheatDay): the player's hunger drain a day (idle over the awake day, and a worker's blocks and jumps at working age) at the hunger rate, over the points a wheat gives as a loaf's third. Nothing of the far sim's meal table. @param {number} age @returns {number} */
  wheatOfAge(age) { const worker = age >= ADULT_AGE; return bodyWheatDay(drainPoints(AWAKE_DAY_SHARE * DAY_SECONDS, worker ? WORKER_BLOCKS : 0, worker ? WORKER_JUMPS : 0, hungerRate()), pointsPerUnit().grain); }

  /** Query. Wheat the household of a farmer eats in a game day: its members (the people of the farmer's house) at `wheatOfAge`. @param {object} e - the farmer's entry @returns {number} */
  wheatDay(e) { return wheatPerDay(this.householdOf(e).map(o => o.person.age), age => this.wheatOfAge(age)); }

  /** Query. The entries of the people of a farmer's house (the farmer included). @param {object} e - the farmer's entry @returns {object[]} */
  householdOf(e) { return [...this.rt.avatars.entries.values()].filter(o => o.places?.home === e.places.home); }

  /**
   * STAND-IN (main's ruling, not approved by the owner): the player cannot eat raw wheat in this game (farm/items.js: wheat is a material; hunger.js serving("grain") throws), so villagers must not either. This stays until the household bakes its wheat
   * at its kiln or buys bread (the home kiln rung, need5); removing it first would starve every farm household. `field.eatenDays` counts the household-days it ran, so wheat eaten raw per household per day = field.eaten / field.eatenDays (a row of the tables).
   * Command. The household of a farmer eats the wheat of the days that have passed since it last ate, member by member in WHOLE units (the fraction a member still owes carries to the next time, `field.owed`): from the farmer's own share of the crate first
   * (packdesk.js eatFromShare: ONE eating, booked once: the real crate loses the grain, the sim's store of the farmer loses it by "eaten" and the sim feeds that member those meals less); what the share lacks it takes from the grain in the farmer's pack, which is
   * the grain kept back as seed (so a short household eats its seed and sows less; the same booking, place {eaten}); what even that lacks it goes without, in words. Mutates the crate, the pack, `field.eaten`, `field.hungryDays`, `field.owed`, `words`.
   * @param {object} e - the farmer's entry @param {string} holder @param {object} field
   */
  eatDays(e, holder, field) {
    const day = Math.floor(this.rt.clock) + 1, id = e.person.id, days = day - (this.ateDay.get(id) ?? day - 1); // +1: the household eats the meal of the day that is running NOW, ahead, so the sim (which steps at the end of the day) finds that meal credited (packs.js nearAte) and does not feed them from the store again
    this.ateDay.set(id, day);
    if (days <= 0) return;
    field.eatenDays = (field.eatenDays ?? 0) + days;
    const slots = this.rt.actors.realm.containers.get(`${field.crate.x},${field.crate.y},${field.crate.z}`), pack = this.packOf(e), owed = (field.owed ??= new Map());
    const takeCrate = n => (slots ? inventoryOver(slots).remove(GRAIN, n) : 0);
    const keepSeed = this.growWhenPays && this.canBuyFood(e); // food is for sale: the household buys it (the sim sends a member who wants food to a stall, stallbuy.js; with tabs or as a gift) and does not eat the grain kept as seed
    let fromCrate = 0, seedEaten = 0, hungry = 0;
    for (const member of this.householdOf(e)) {
      if (SIM.v9.noRawNear && this.rt.nearMarks?.eat.has(member.person.id)) continue; // switch noRawNear: he eats by his own hunger bar; the raw wheat would be destroyed and credited to nobody (no marks made yet: nobody is near_eat)
      const owe = (owed.get(member.person.id) ?? 0) + this.wheatOfAge(member.person.age) * days, want = Math.floor(owe);
      owed.set(member.person.id, owe - want);
      if (want < 1) continue;
      const fromShare = this.rt.packs ? this.rt.packs.eatFromShare(pack, field.crate, member.person.id, want, takeCrate, id) : takeCrate(want), fromSeed = keepSeed ? 0 : withPlace([pack], {eaten: member.person.id}, () => pack.remove(GRAIN, want - fromShare));
      fromCrate += fromShare; seedEaten += fromSeed; if (!keepSeed) hungry += want - fromShare - fromSeed; // kept seed: the rest is the sim's to feed or send to buy
    }
    field.eaten = (field.eaten ?? 0) + fromCrate + seedEaten;
    field.seedEaten = (field.seedEaten ?? 0) + seedEaten;
    if (seedEaten > 0) this.sayOnce(e, holder, field, "the crate is empty: the household ate the grain kept as seed, so the field will shrink");
    if (hungry > 0) { field.hungryDays = (field.hungryDays ?? 0) + days; this.sayOnce(e, holder, field, "the household has no wheat at all and goes hungry"); }
  }

  /** Command. Registers the field of a lot on first need: its cells are claimed, its crate is set by the door. Mutates `fields`, `claims`, the world (the crate). @param {object} lot @returns {object} the field */
  fieldOf(lot) {
    const holder = holderOf(lot);
    if (this.fields.has(holder)) return this.fields.get(holder);
    const world = this.rt.g.world, y = levelOf(lot), getBlock = (x, yy, z) => world.getBlock(x, yy, z), [cx, cz] = yardCell(lot), crate = {x: cx, y: y + 1, z: cz};
    const soils = cellsOfLot(lot, y).filter(cell => refusalOf({getBlock, claims: this.claims, holder, closed: () => null}, cell) === null); // only the lot's arable ground is the field: sand or stone inside the fence is not
    if (world.getBlock(crate.x, crate.y, crate.z) !== ID.crate) world.setBlock(crate.x, crate.y, crate.z, ID.crate, false);
    const refused = this.claims.claim(holder, soils);
    const field = {lot, soils, crate, cells0: soils.length, since: this.rt.clock, spent: {}, said: refused};
    this.fields.set(holder, field);
    return field;
  }

  /** Command. Says a thing once until something else is said about the field (a state is not repeated every day). Mutates `words`, `field.lastSaid`. @param {object} e @param {string} holder @param {object} field @param {string} text */
  sayOnce(e, holder, field, text) { if (field.lastSaid !== text) { this.say(e, holder, text); field.lastSaid = text; } }

  /** Command. Records a villager's words about their land. @param {object} e @param {string} holder @param {string} text */
  say(e, holder, text) { this.words.push({holder, person: e.person.id, day: this.rt.state?.snap?.day ?? 0, text}); }

  /**
   * Command. The land context of a field (what land.js asks to take ground and fence it): the town's closed cells, the household's own fence, where the field may reach. Sets `field.posts` (the posts the household set) if not there.
   * @param {object} field @param {string} holder @param {object} town @returns {{ctx: object, gate: {x: number, z: number}, posts: Set<string>}}
   */
  landOf(field, holder, town) {
    const getBlock = (x, y, z) => this.rt.g.world.getBlock(x, y, z), {x0, z0, x1, z1} = field.lot;
    const [gx, gz] = doorOf(field.lot).door, gate = {x: gx, z: gz}, shut = shutCells(town, this.laneSetOf(town), field.lot), posts = field.posts ??= new Set(); // the gate stays open: the farmer goes in by it
    const closed = cell => (this.fencing && cell.x === gate.x && cell.z === gate.z ? `the ground at ${cell.x},${cell.z} is the gate` : shut(cell));
    const opens = cell => this.fencing && (onRing(field.lot, cell) || posts.has(`${cell.x},${cell.z}`)); // the household's own fence: its lot's ring and the posts it set
    const ctx = {getBlock, claims: this.claims, holder, field: field.soils, closed, opens, outside: this.goOutside && !field.noOutside, near: {x: (x0 + x1) / 2, z: (z0 + z1) / 2}, reach: this.reach(), aroundY: levelOf(field.lot)};
    return {ctx, gate, posts};
  }

  /**
   * Command. Puts a farm lot's field into the ground as the far side says it stands (farm/standing.js setStanding): takes the ground it is short of, tills it, and sets each cell's stage (sprout, young, ripe; bare in winter).
   * Mutates the field, the claims and the world. Not approved by the owner.
   * @param {object} lot - the farm lot @param {object} town @param {number} cells - cells of the field that stand (the lot's farmers' share summed by the caller)
   * @returns {{field: number, standing: number, bare: number, notTaken: number, said: string[]}} `notTaken`: cells the field could not take
   */
  setStanding(lot, town, cells) {
    const rt = this.rt, holder = holderOf(lot), field = this.fieldOf(lot), {ctx} = this.landOf(field, holder, town);
    const out = setStanding({sim: rt.actors.realm.sim, ctx, wanted: cells, growthLeft: growthBeforeFrost(rt.seasonPhase(), rt.state.snap.daysPerYear)});
    if (out.notTaken) field.noOutside = true; // nothing more to take within reach: the farmers do not search again
    return out;
  }

  /** Query. What stands on a farm lot's field now (farm/standing.js readStanding): `{cells, bare, sprout, young, ripe, growing, untilled}`. @param {object} lot @returns {object} */
  readStanding(lot) { return readStanding((x, y, z) => this.rt.g.world.getBlock(x, y, z), this.fieldOf(lot).soils); }

  /**
   * Query. The errand of a farmer's day now: the field's work with the actor's tools, more ground when the field is too small.
   * @param {object} e - the farmer's entry @param {object} field @param {string} holder @returns {Errand}
   */
  errandFor(e, field, holder) {
    const rt = this.rt, work = rt.actors, g = rt.g, getBlock = (x, y, z) => g.world.getBlock(x, y, z);
    const actor = this.actorOfPerson(e);
    const guard = crateGuard({rt, e, s: this.groundStates.get(e.person.id) ?? this.groundStates.set(e.person.id, {}).get(e.person.id), chest: field.crate, houseCrate: this.houseStore(e)?.crate ?? null, near: work.near, buyLogs: (a, n) => this.buyLogs(e, holder, field, n)}); // the crates of his field and his house may not stand (or their ground not be loaded): a wait in words, or he makes the field's crate by the ladder; never a throw
    if (guard) return new Errand(actor, guard, bodyWalker(e));
    actor.dropTag = holder; actor.ownOnly = this.ownPickup; // the cuts drop wheat marked as this field's; the sweep takes only that (a neighbour's cut wheat lying within the pickup radius stays for its own farmer)
    this.rt.packs?.registerSharedCrate(field.crate); // packdesk.js: the crate of a farm lot is shared by every household working the lot; what a farmer puts in stays in their own sim store, and a taking from another household's share is a theft
    field.person = e.person.id;
    const hoe = HOE_KEYS.find(k => actor.count(k) > 0); // a farmer with no hoe makes or buys one before he works the field (farm/hoechain.js)
    if (!hoe && !this.ripeStands(field)) return this.hoeErrand(e, holder, field, actor); // ripe wheat stands: it is cut by hand first (no tool is needed), the hoe is made after
    const {ctx, gate, posts} = this.landOf(field, holder, e.town);
    const more = (a, spare) => { // new ground needs seed to give it: the pack's seed beyond what the field's cells need (the harvests gave seed back, and grain is kept back as seed)
      const short = this.producedBy(holder) < this.wheatDay(e) * (rt.clock - field.since); // the harvest so far is less than the household eats in the time the field has stood
      const pays = this.growAlways || (this.growWhenPays ? this.cellPays(e, field, holder, short) : short); // the new rule: the cell pays him (growth.js); the old: only while the household is short
      field.seedWanted = this.growWhenPays && pays && spare < 1 ? (this.growAlways ? 1 : roomForCells(field.payNums)) : 0; // new ground pays but he holds no seed for it: fieldErrand fetches or buys the seed (a cell at a time when growAlways says nothing of the room)
      const got = spare < 1 ? {took: null, said: `has no seed to cover more ground (${field.soils.length} cells, seed to spare ${Math.max(0, Math.floor(spare))})`} : takeGround(ctx, pays ? Infinity : field.soils.length);

      if (got.exhausted) field.noOutside = true; // nothing arable within a day's walk: not searched again (the search covers every cell of the reach)
      if (got.said !== field.lastSaid) { this.say(e, holder, got.said); field.lastSaid = got.said; } // a refusal is said once until it changes
      return !!got.took;
    };
    const fallow = cells => { // bare soil the household has no seed for: it lets the cells go, and says so
      if (!cells.length || (this.growWhenPays && this.buySeed(e, holder, field, cells.length))) return; // seed is on its way (bought from a neighbour): the cells are kept, not let go
      this.claims.release(holder, cells);
      for (const c of cells) field.soils.splice(field.soils.indexOf(c), 1);
      this.say(e, holder, `has no seed to sow ${cells.length} cells and lets them go (the field has ${field.soils.length} cells now)`);
    };
    const fence = this.fencing && field.cells0 > 0 ? { // a field that began inside its lot's fence keeps a fence round it as it grows: the farmer breaks the fence where he takes ground and sets posts round the new edge
      key: FENCE, gaps: () => fenceGaps(ctx, field.soils, gate), placed: cell => posts.add(`${cell.x},${cell.z}`),
      short: n => this.sayOnce(e, holder, field, `has no fence post to close ${n} gaps round the field (nothing else to do)`), doing: on => this.sparing.set(e, on)} : null;
    const seedFor = this.growWhenPays ? {home: [this.larderStore(e, actor), this.houseStore(e)].filter(Boolean), seedWanted: () => field.seedWanted ?? 0, buySeed: (a, units) => this.buySeed(e, holder, field, units)} : {};
    const steps = fieldErrand({getBlock, soils: field.soils, fence, stay: this.stayInField, ...seedFor, noHoe: !hoe, tools: {hoe, seed: SEED, grain: GRAIN, near: work.near, onto: work.onto}, chest: field.crate, chestHas: () => this.ownWheatIn(e, field), // seed is taken from his own share of the shared crate: a taking from the shares of others is a theft the sim may refuse
     
      busy: field.busy ??= new Map(), daysToFrost: () => daysToFrost(rt.seasonPhase(), rt.state.snap.daysPerYear), growthLeft: () => growthBeforeFrost(rt.seasonPhase(), rt.state.snap.daysPerYear), stop: () => !this.atWork(e), more, fallow, forage: this.foraging ? a => this.seedGrass(e, holder, field, seedGrassNear(ctx, field.lot, levelOf(field.lot), {x: a.body.x, z: a.body.z})) : null});
    return new Errand(actor, steps, bodyWalker(e));
  }

  /** Query. Whether a ripe crop stands in a field (a cell that needs reaping). @param {object} field @returns {boolean} */
  ripeStands(field) {
    const get = (x, y, z) => this.rt.g.world.getBlock(x, y, z), keyAt = c => { const id = get(c.x, c.y, c.z); return id > 0 ? blocks[id].key : null; };
    return field.soils.some(soil => cellNeeds(keyAt(soil), keyAt({x: soil.x, y: soil.y + 1, z: soil.z})) === "reap");
  }

  /**
   * Command. The errand of a farmer who holds no hoe (the one tool ladder, world/toolladder.js toolSteps; farm/hoechain.js keeps the hoe's tiers, keys and the bench cell): he takes what a hoe is made of from the field's crate and his house crate, makes it with the player's recipes (planks, a bench beside the crate, sticks, the hoe), and buys the logs he lacks
   * (buyLogs). His card says so. Not approved by the owner (main's ruling: no founding grant). Mutates `words` and the shop desk's errands.
   * @param {object} e - the farmer's entry @param {string} holder @param {object} field @param {Actor} actor @returns {Errand}
   */
  hoeErrand(e, holder, field, actor) {
    const rt = this.rt, getBlock = (x, y, z) => rt.g.world.getBlock(x, y, z), houseCell = this.houseStore(e)?.crate ?? null, house = houseCell && crateStands(rt.g.world, houseCell) ? houseCell : null; // a house crate that does not stand is no source (toolSteps reads the slots of every crate it is given)
    const crates = [{crate: field.crate, name: "chest"}, ...(house ? [{crate: house, name: "house crate"}] : [])], inField = cell => field.soils.some(s => s.x === cell.x && s.z === cell.z);
    this.sayOnce(e, holder, field, "has no hoe: makes one from what he holds, and buys the logs he lacks");
    const buy = {head: (a, n) => { throw new ActorRefusal(`cannot make a hoe: ${n} rubble short and nobody sells it`); }, logs: (a, logs) => this.buyLogs(e, holder, field, logs), canBuyHead: () => false}; // nobody lists rubble: the wooden hoe is made when no rubble is held
    return new Errand(actor, practising(toolSteps({kind: "hoe", tiers: HOE_TIERS, crates, near: rt.actors.near, benchSpotOf: crate => benchSpot(getBlock, crate, inField), buy})), bodyWalker(e));
  }

  /**
   * Command. A farmer short of logs for his hoe sends himself to buy them (the market's errand: rt.shop.errand, a stall or a seller's door, his coin or a tab, put in his house crate); the errand then refuses in words, and he tries again at the next look with the logs in the crate.
   * Throws ActorRefusal in every case (where nobody can sell, it says so). Mutates the shop desk (one errand).
   * @param {object} e - the farmer's entry @param {number} logs - logs short
   */
  buyLogs(e, holder, field, logs) {
    const shop = this.rt.shop, id = e.person.id, trades = this.rt.actors.trades, s = this.buyStates.get(id) ?? this.buyStates.set(id, {}).get(id); // the one buy rule of the tool ladder (tradeerrands.js buyable / buyWait), the person's state in `buyStates`
    const looked = {}; // the tree look of handPatience, handed to handLogs: the same question asked in the same frame has the same answer
    if (trades.buyable(e, s, "wood", logs)) trades.buyWait(e, s, "wood", logs, "logs", "hoe", this.handPatience(e, field, logs, looked)); // somebody of his town lists enough wood: the purchase is tried for as long as the by-hand rung would take (throws in words while it is under way); nobody lists it: by hand at once
    if (shop?.activeErrand(id)) shop.cancelErrand(id); // no one sells wood: the errand ends, he gets the logs himself
    return this.handLogs(e, holder, field, logs, looked.report ? looked : null);
  }

  /**
   * Command (when `looked` is given, fills it: `found` and `report` of the look). The game seconds a farmer waits for a log purchase at most: what the same logs cost him by hand (handlogs.js handRouteSeconds) from the nearest tree no one has claimed; null when no tree stands (the wait is then to the end of the sim day).
   * Like handTree it clears `handTrees` when only failed trees were left.
   * @param {object} e @param {object} field @param {number} logs @param {{found?: object|null, report?: object}} [looked] @returns {number|null}
   */
  handPatience(e, field, logs, looked = {}) {
    looked.report = {};
    const found = looked.found = this.handTree(e, field, looked.report);
    if (!found) return null;
    return handRouteSeconds({distance: Math.hypot(found.tree.x - e.mob.body.x, found.tree.z - e.mob.body.z), logs, walkSpeed: WALK_SPEED, secondsPerLog: HAND_LOG_SECONDS, settle: PICKUP_DELAY + SETTLE_SLACK});
  }

  /**
   * Query (reads the ground). The nearest standing tree to a farmer's field that no one has claimed and no errand of ours failed at (the woodcutter's tree search, tradeerrands.js farTree); when only failed ones are left they are tried again.
   * @param {object} e @param {object} field @returns {{tree: object, foot: Array}|null}
   */
  handTree(e, field, report = {}) {
    const rt = this.rt;
    return rt.actors.trades.farTreeRetry(e, {x: field.crate.x, z: field.crate.z}, (x, y, z) => rt.g.world.getBlock(x, y, z), this.handTrees, report); // when only failed trees are left they are tried again (the world may have changed)
  }

  /** Command. Lets go of the tree a farmer claimed for his hand logs (the shared claim set of rt.actors.trades: the first to set out owns it, so no two are sent to one log). Mutates `handTreeOf` and the claim set. @param {object} e */
  releaseTree(e) {
    const key = this.handTreeOf.get(e);
    if (key !== undefined) this.rt.actors.trades.claimed.delete(key);
    this.handTreeOf.delete(e);
  }

  /**
   * Command. Passes on the cell of seed grass a farmer found (null: none), and says so once when there is none, so a field that stays unsown for want of seed says why. Mutates `words`.
   * @param {object} e @param {string} holder @param {object} field @param {object|null} grass @returns {object|null}
   */
  seedGrass(e, holder, field, grass) {
    if (!grass) this.sayOnce(e, holder, field, "has no seed and finds no seed grass to cut near the field");
    return grass;
  }

  /**
   * Query. The steps of a farmer getting logs with his bare hands (farm/handlogs.js): the nearest standing tree to his field (the woodcutter's tree search, tradeerrands.js farTree), `logs` logs broken from its foot up and picked up.
   * Said on his card. Throws ActorRefusal when no tree stands (he waits). Not approved by the owner (main's ruling).
   * @param {object} e @param {string} holder @param {object} field @param {number} logs @param {{found: object|null, report: object}|null} [looked] - the tree look handPatience made a moment ago, used instead of asking again @returns {Array} steps
   */
  handLogs(e, holder, field, logs, looked = null) {
    const rt = this.rt, work = rt.actors, get = (x, y, z) => rt.g.world.getBlock(x, y, z), rules = rulesOf(blocks), report = looked?.report ?? {}, found = looked ? looked.found : this.handTree(e, field, report); // `looked`: the look handPatience just made in this call (nothing changed since)
    if (found) { this.releaseTree(e); const key = work.trades.keyOf(e.town.id, found.tree); this.handTreeOf.set(e, key); work.trades.claimed.add(key); this.sayOnce(e, holder, field, `goes to the tree at ${Math.floor(found.tree.x)},${Math.floor(found.tree.z)} for logs`); } // claimed at once: the first to set out owns the tree, released when his errand ends (drop)
    if (!found) throw new ActorRefusal(`cannot make a hoe: ${logs} logs short, no one sells wood and ${noTreeWords(report)}`);
    const cells = trunkCells(get, rules.isLog, found.foot[0], logs);
    this.sayOnce(e, holder, field, "has no hoe and no one sells wood: is breaking logs by hand for a hoe handle");
    return handLogSteps({cells, near: work.near, onto: nearDrop(this.rt.g.world), leaves: cell => leavesOver(get, rules.isLeaf, cell), hug: cell => leavesAround(get, rules.isLeaf, cell), say: text => this.sayOnce(e, holder, field, text)});
  }

  /**
   * Command. The actor of a person: one for life (the pack, the skill and the practice are the person's; the creature is made again each time they come out of a door, so the actor is given the body now).
   * Mutates `actors`, the actor's body. @param {object} e - entry @returns {import("../../actor/actor.js").Actor}
   */
  actorOfPerson(e) {
    let actor = this.actors.get(e.person.id);
    const fresh = !actor;
    if (fresh) this.actors.set(e.person.id, actor = new Actor({realm: this.rt.actors.realm, body: e.mob.body, inventory: this.packOf(e), name: e.person.name}));
    actor.body = e.mob.body;
    this.rt.packs?.watch(actor, e.person.id, e.person.home?.head ?? e.person.id); // packdesk.js
    const kit = fresh ? this.rt.packs?.issueKit(actor, [[FARMER_HOE, 1], [GRAIN, SEED_STOCK]]) : null; if (kit) { this.kitting.add(e.person.id); kit.then(() => this.kitting.delete(e.person.id)); } // // the seed is grain from the person's store (a wheat item sows), as many as the household's cells need, what the store has
    return actor;
  }

  /** Command. The pack of a person: made empty on first need, kept for life, so the household can eat from it indoors where the person has no body. Mutates `packs`. @param {object} e - entry @returns {Inventory} */
  packOf(e) {
    if (!this.packs.has(e.person.id)) {
      const inventory = new Inventory(); // nothing is conjured: the hoe and the seed come from the person's own store, a buy or his hands (actorOfPerson: packdesk.js issueKit); a test that is about something else names a fixture (tests/farm_fixture.mjs)
      this.packs.set(e.person.id, inventory);
    }
    return this.packs.get(e.person.id);
  }

  /** Query. The lane cells of a town (paint.js laneSetOf), kept. @param {object} town @returns {Set<string>} */
  laneSetOf(town) {
    if (!this.lanes.has(town.id)) this.lanes.set(town.id, laneSetOf(town));
    return this.lanes.get(town.id);
  }

  /** Query. Whether this entry is a farmer of a farm lot whose work the actors do (the field itself may not be made yet: `works` says that). The day plan reads it to drop the clock's farm round. @param {object} e @returns {boolean} */
  farms(e) { return this.on && e.person.job === FARM_JOB && e.places?.workLot?.kind === FARM_LOT; }

  /**
   * Query. Whether a farmer still has today's own field work to do: he has a body and a field of his own (`farms`), and either has not looked at his field yet today or has an errand under way. After his look found nothing due, or his errand ended,
   * the day's own work is done: he may stand at his stall (stallduty.js wants). Not a farmer, or no body: false (nothing of his own to put first). Not approved by the owner (main's ruling 12-31: own work first, no market window).
   * @param {object} e - the person's entry @returns {boolean}
   * @example fw.ownWorkLeft(farmerEntry) // true at the start of his day; false once he has looked at the field and no errand is under way
   */
  ownWorkLeft(e) { return this.farms(e) && !!e.mob && (this.working.has(e) || this.lookedDay.get(e) !== Math.floor(this.rt.clock)); }

  /** Query. Whether the farmer's day is at its work task now and not winding up. @param {object} e @returns {boolean} */
  atWork(e) {
    const run = e.day, task = run && !run.over ? currentOf(run) : null;
    return !!task && task.kind === "work" && !task.duty && !run.winding && e.person.job === FARM_JOB && e.places?.workLot?.kind === FARM_LOT && !!e.mob;
  }

  /** Command. Gives a farmer's body back to the schedule and drops the errand. @param {object} e */
  drop(e) {
    const w = this.working.get(e);
    if (!w) return;
    w.errand.walker?.release?.();
    this.releaseTree(e); // (idempotent) a dropped errand lets go of its tree
    const actor = w.errand.actor;
    actor.job = null;
    const field = this.fields.get(w.holder);
    field.pickups = tallyPickups(actor.pickLog.splice(0), field.pickups);
    for (const [k, who] of field.busy ?? []) if (who === actor) field.busy.delete(k); // the cell the farmer was at is free for the others
    actor.dropTag = null; actor.ownOnly = false;
    const did = label => w.errand.log.filter(l => l.label === label).length; // what the errand did, for the account of seed in and out
    field.cuts = (field.cuts ?? 0) + did(FORAGE_LABEL); field.sown = (field.sown ?? 0) + did("sow the seed"); field.cut = (field.cut ?? 0) + did("cut the crop"); // cut: cells cut (ripe crops reaped, and dead crops cleared)
    this.working.delete(e); this.sparing.delete(e);
  }

  /**
   * Command. One frame: starts, runs and ends the farmers' errands. `dt` is real seconds; an errand lives in game seconds (dt * speed), cut into steps of ERRAND_STEP.
   * Mutates the entries' `goTo`, the world (through the actors), `working`, `fields`, `words`.
   * @param {number} dt
   */
  update(dt) {
    const rt = this.rt, av = rt.avatars;
    if (!this.on) { for (const e of [...this.working.keys()]) this.drop(e); return; }
    const game = dt * rt.speed, now = rt.clock * rt.g.ages.daySeconds;
    for (const e of [...this.working.keys()]) if (av.entries.get(e.person.id) !== e) this.drop(e); // the person's entry was made again (job or plan changed: life.js entry) or is gone: the old entry is never visited, so its errand would hold the person's actor (one for life) mid-job and the new entry's first errand would find that job (errands.js: steps[-1].label)
    for (const e of av.entries.values()) {
      const w = this.working.get(e), held = e.places?.workLot?.kind === FARM_LOT && e.person.job === FARM_JOB ? this.fields.get(holderOf(e.places.workLot)) : null;
      if (held) this.eatDays(e, holderOf(e.places.workLot), held);
      if (!this.atWork(e)) { if (w) this.drop(e); continue; }
      if (!w) {
        const here = this.fields.get(holderOf(e.places.workLot));
        this.spend(here, "idle", game); // at the field with nothing the errand could do
        if (this.couldWork(e, here)) this.noteIdle(e, game); // seconds spent with no hoe or no seed are no spare time
        if ((this.lookAt.get(e) ?? 0) <= now) this.begin(e, now);
        continue;
      }
      const field = this.fields.get(w.holder), steps = Math.ceil(game / ERRAND_STEP), h = steps ? game / steps : 0;
      for (let i = 0; i < steps && !w.errand.over; i++) {
        const kind = this.sparing.get(e) ? "optional" : kindOfTime(w.errand);
        this.spend(field, kind, h); // spare-time work (fence posts) is spare time: it is no cost of a cell and leaves the farmer idle seconds for new ground; so is waiting in the field for the next crop
        if (kind === "optional" || kind === "idle") this.noteIdle(e, h);
        w.errand.update(h);
      }
      if (w.errand.over) {
        if (w.errand.failed && this.handTreeOf.has(e)) this.handTrees.add(this.handTreeOf.get(e)); // the errand for hand-cut logs failed on the way to that tree (no way through, no place to stand): it is not asked for again until no other tree stands
        this.releaseTree(e);
        if (w.errand.failed) this.sayOnce(e, w.holder, field, `could not carry on with the field: ${w.errand.failed.why} (${w.errand.failed.label})`);
        this.drop(e);
        this.lookAt.set(e, now + LOOK_EVERY);
      }
    }
  }

  /** Command. Adds game seconds to a field's account of what its farmer spent the time on. Mutates `field.spent`. @param {object|undefined} field @param {string} kind - see kindOfTime, or "idle" @param {number} seconds */
  spend(field, kind, seconds) { if (field) field.spent[kind] = (field.spent[kind] ?? 0) + seconds; }

  /**
   * Command. Whether a farmer has a reason to walk out to his field now. He sees his field from where he stands (a farm's field lies by his door) and knows what he holds, so he goes when what he knows has changed since his last walk out
   * (`considered`): the cells that are due (ripe, in the way, bare), the seed he holds beyond what the cells need, the grain in his own share of the crate, whether more ground pays him (cellPays), the cells held and sown. A walk
   * that found nothing to do is not repeated until one of these changes; time passing is no reason by itself (crops ripening make cells due). With no hoe he always goes (the chain of farm/hoechain.js runs on the errand). Mutates `considered`.
   * @param {object} e - the farmer's entry @param {object} field @param {string} holder @returns {boolean}
   */
  dueNow(e, field, holder) {
    const rt = this.rt, get = (x, y, z) => rt.g.world.getBlock(x, y, z), keyOf = c => { const id = get(c.x, c.y, c.z); return id > 0 ? blocks[id].key : null; }, actor = this.actorOfPerson(e);
    if (!HOE_KEYS.some(k => actor.count(k) > 0)) return true;
    const needs = field.soils.map(soil => cellNeeds(keyOf(soil), keyOf({x: soil.x, y: soil.y + 1, z: soil.z}))), due = needs.filter(n => n !== "none" && n !== "grow").length;
    const short = this.producedBy(holder) < this.wheatDay(e) * (rt.clock - field.since), pays = this.growWhenPays && this.cellPays(e, field, holder, short);
    const seedSpare = actor.count(SEED) + actor.count(GRAIN) - seedNeeded(needs, WHEAT_SEED_CHANCE);
    const known = [due, pays, Math.floor(seedSpare), this.ownWheatIn(e, field), field.soils.length, field.sown ?? 0].join(",");
    if (this.considered.get(e) === known) return false;
    this.considered.set(e, known);
    return true;
  }

  /** Command. A farmer at work with no errand: starts the field's. Mutates `working`, `fields`. @param {object} e @param {number} now - game seconds */
  begin(e, now) {
    if (this.kitting.has(e.person.id)) { this.lookAt.set(e, now + LOOK_EVERY); return; } // his kit is still being issued: look again later
    const holder = holderOf(e.places.workLot), field = this.fieldOf(e.places.workLot);
    this.lookedDay.set(e, Math.floor(this.rt.clock));
    if (!this.dueNow(e, field, holder)) { this.lookAt.set(e, now + LOOK_EVERY); return; } // he looks at his field before he walks out: nothing is due, he stays
    const errand = this.errandFor(e, field, holder);
    this.working.set(e, {errand, holder});
    this.lookAt.set(e, now);
  }
}
