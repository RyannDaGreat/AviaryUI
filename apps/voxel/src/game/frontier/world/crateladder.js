/**
 * The crate of a work lot made by the tool ladder (toolladder.js's rungs, for a block not a tool): a pit worker whose lot has no crate at its store cell gets one as a player does: planks from his pack or his house crate, else logs
 * (bought if somebody sells, else broken from a tree by hand), the planks and the crate made by hand (items.js: a crate is 6 planks, a log gives 4 planks, both hand recipes), the crate set at the store cell. Nothing is given to him.
 * Glossary: store cell = the cell of the lot's crate (stores.js storeCell); rung = one way to get a part: own pack and house crate, buy, by hand.
 */
import {ActorRefusal} from "../../actor/actor.js";
import {inventoryOver} from "../../inventory.js";
import {blocks} from "../../blocks.js";
import {recipes} from "../../items.js";
import {housePlaces} from "./places.js";

const PLANK_TAG = "#plank", LOG_TAG = "#log", CRATE_ITEM = "crate";
/** What the recipes say (items.js): the planks of one crate and the planks one log gives. Read from the recipes, so a change there changes this. */
const recipeOf = key => recipes.find(r => r.out === key), CRATE_PLANKS = recipeOf(CRATE_ITEM).in[0][1], PLANKS_PER_LOG = recipes.find(r => r.out.endsWith("_planks")).n;

/**
 * Pure function. How many logs he still lacks for a crate.
 * @param {number} planks - planks held @param {number} logs - logs held @returns {number}
 * @example logsShortForCrate(0, 0) // 2 (6 planks = 2 crafts of 4)
 * @example logsShortForCrate(2, 0) // 1
 * @example logsShortForCrate(6, 0) // 0
 */
export const logsShortForCrate = (planks, logs) => Math.max(0, Math.ceil(Math.max(0, CRATE_PLANKS - planks) / PLANKS_PER_LOG) - logs);

/**
 * Query (reads the packs and crates). The steps of making and setting a crate at `chest`: [take, make]. `take` takes planks, then logs from his house crate when it stands, and calls `buyLogs` for the logs still short (it throws in words while a purchase is under way, else returns the by-hand steps).
 * @param {{chest: {x: number, y: number, z: number}, houseCrate: ({x: number, y: number, z: number}|null), houseStands: function(object): boolean, near: function, buyLogs: function(object, number): Array}} o
 * @returns {Array} the two lazy steps
 * @example crateSteps({chest, houseCrate: null, houseStands: () => false, near, buyLogs}).map(s => s.label) // ["take what the crate is made of", "make the crate"]
 */
export function crateSteps({chest, houseCrate, houseStands, near, buyLogs}) {
  const inHouse = (a, key) => houseCrate && houseStands(a) ? a.countAt(houseCrate, key) : 0; // countAt: what HIS household may take (a house crate shared by several households holds goods that are not his)
  const take = {label: "take what the crate is made of", steps: a => {
    let planks = a.count(PLANK_TAG), logs = a.count(LOG_TAG);
    const grabs = [], grab = (key, want) => { const n = Math.min(want, inHouse(a, key)); if (n > 0) grabs.push([key, n]); return n; };
    planks += grab(PLANK_TAG, Math.max(0, CRATE_PLANKS - planks));
    logs += grab(LOG_TAG, logsShortForCrate(planks, logs));
    const short = logsShortForCrate(planks, logs);
    return [...(grabs.length ? near(houseCrate) : []), ...grabs.map(([key, n]) => ({label: `take ${n} ${key} from the house crate`, job: b => b.takeJob(houseCrate, key, n)})), ...(short > 0 ? buyLogs(a, short) : [])];
  }};
  const make = {label: "make the crate", steps: a => {
    const plankKey = recipes.find(r => r.out.endsWith("_planks") && a.count(r.in[0][0]) > 0)?.out, crafts = Math.ceil(Math.max(0, CRATE_PLANKS - a.count(PLANK_TAG)) / PLANKS_PER_LOG);
    if (crafts > 0 && !plankKey) throw new ActorRefusal("has no log to make planks of for the crate");
    return [...Array.from({length: crafts}, (_, i) => ({label: `make planks ${i + 1} of ${crafts} by hand`, job: b => b.craftJob(plankKey)})), {label: "make the crate by hand", job: b => b.craftJob(CRATE_ITEM)}, ...near(chest), {label: `set the crate at ${chest.x},${chest.y},${chest.z}`, job: b => b.placeJob(chest, CRATE_ITEM)}];
  }};
  return [take, make];
}

/** The label of the step that waits for an unloaded column, and the words the card keeps while it waits. */
export const GROUND_WAIT = "wait for the ground to load", GROUND_DOING = "waits for the ground to load";

/**
 * Query (reads the world). Whether a crate (any container block) stands at the cell now. False for an unloaded column (-1) and for a cell with no container.
 * @param {{getBlock: function}} world @param {{x: number, y: number, z: number}} cell @returns {boolean}
 * @example crateStands(world, {x: 800, y: 41, z: 303}) // false where air is, true where a crate is
 */
export const crateStands = (world, cell) => !!blocks[world.getBlock(cell.x, cell.y, cell.z)]?.container;

/**
 * Query (reads the crate). How many `spec` a crate holds: 0 where no container stands (the stock of a crate that is not there is nothing; actor.slotsAt refuses such a cell with "is not a container").
 * Use it for every read of a crate that crateGuard did not vouch for (another villager's crate, a depot, a house crate).
 * @param {{getBlock: function, slotsAt: function}} a - the actor @param {{x: number, y: number, z: number}} cell @param {string} spec - item key or "#tag" @returns {number}
 * @example stockAt(actor, {x: 800, y: 41, z: 303}, "wheat") // 0 where air is, the wheat of the crate where one stands
 */
export const stockAt = (a, cell, spec) => (crateStands(a, cell) ? a.countAt(cell, spec) : 0);

/**
 * Pure function. The cell of the house crate of a house lot (the tool place by the door, where what a household buys is put), or null for no lot.
 * @param {object|null|undefined} lot - a house lot @returns {{x: number, y: number, z: number}|null}
 * @example houseCrateCell(null) // null
 * @example houseCrateCell({x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [], tier: 1}}) // {x: 4, y: 41, z: 9} (the tool place's block)
 */
export const houseCrateCell = lot => { const tool = lot && housePlaces(lot).tool; return tool ? {x: Math.floor(tool.x), y: Math.floor(tool.y), z: Math.floor(tool.z)} : null; };

/** The label of a wait for the ground: whether `steps` (what crateGuard returned) is that wait and not the making of a crate. */
export const isGroundWait = steps => steps[0]?.label === GROUND_WAIT;

/**
 * Command (mutates `s.groundWait`, pushes a town log event). Tells the town log once when his store cell's ground is not loaded (the wait starts) and once when it is (the wait ends, with the seconds waited); `s.groundWait` is what the card reads.
 * @param {object} rt @param {object} e - villager entry @param {object} s - his state @param {boolean} unloaded - whether the cell is not in the world now
 * @example tellGround(rt, e, s, true) // "Ada waits for the ground to load (...)"; later tellGround(rt, e, s, false) // "Ada's ground loaded after 240 s"
 */
export function tellGround(rt, e, s, unloaded) {
  const tell = text => rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text, body: true});
  if (unloaded && !s.groundWait) { s.groundWait = {since: rt.clock}; tell(`${e.person.name} waits for the ground to load (the cell of his crate is not in the world yet)`); }
  if (!unloaded && s.groundWait) { tell(`${e.person.name}'s ground loaded after ${Math.round((rt.clock - s.groundWait.since) * rt.g.ages.daySeconds)} s`); s.groundWait = null; }
}

/**
 * Command (registers the crate with the books when it must be made; tells the ground wait). The guard of an errand that reads or fills the crate at a lot's store cell: the steps to run instead of the errand, or null when the crate stands and the errand may go on.
 * An unloaded column is a wait in words (GROUND_WAIT, never a throw); no container at the cell is the crate made and set by the ladder (crateSteps) and registered as a shared crate (packdesk.js).
 * `also`: other crate cells the errand reads (a fletcher's crate, a depot): an unloaded column among them is the same wait; one with no container is not made by him (it is another's), the readers count it as empty (stockAt).
 * @param {{rt: object, e: object, s: object, chest: {x: number, y: number, z: number}, houseCrate: ({x: number, y: number, z: number}|null), near: function, buyLogs: function(object, number): Array, also?: Array}} o
 * @returns {Array|null}
 * @example crateGuard({rt, e, s, chest, houseCrate, near, buyLogs}) // null where a crate stands; [{label: "wait for the ground to load", ...}] on an unloaded column; the two crate steps where there is none
 */
export function crateGuard({rt, e, s, chest, houseCrate, near, buyLogs, also = []}) {
  const world = rt.g.world, at = world.getBlock(chest.x, chest.y, chest.z), unloaded = [chest, houseCrate, ...also].find(c => c && world.getBlock(c.x, c.y, c.z) < 0);
  tellGround(rt, e, s, !!unloaded);
  if (unloaded) return [{label: GROUND_WAIT, steps: () => { throw new ActorRefusal(`waits for the ground to load: the cell of a crate of his at ${unloaded.x},${unloaded.y},${unloaded.z} is not in the world yet`); }}]; // his work crate, his house crate or any other crate his errand reads (`also`)
  if (houseCrate) rt.packs?.registerHouseCrate(houseCrate, e.person.id, e.person.home?.head ?? e.person.id);
  rt.packs?.registerSharedCrate(chest); // before the standing check: a crate the town was built with is just as much the desk's book (a miner's coal put in it threw "a near item lost needs the place used or lost", place undefined)
  if (blocks[at]?.container) return null;
  return crateSteps({chest, houseCrate, houseStands: () => crateStands(world, houseCrate), near, buyLogs});
}
