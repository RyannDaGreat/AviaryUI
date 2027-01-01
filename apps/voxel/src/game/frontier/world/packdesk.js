/**
 * The pack desk of a running Frontier (kernel4; main's job C): tells the v9 sim "pack of p" (v9/packs.js) what a near villager's body carries. The ONE place a pack's changes are heard is inventory.js `Inventory.tap`;
 * every act that changes a pack names where the goods come from or go to (actor/carry.js `withPlace`); this desk turns each change of a sim good into one sim command (pack_up, pack_down, pack_give), in the order they happen,
 * so at any step the sim's pack of a person equals what their body carries of the goods the desk was told about. The sim runs in a worker: a death can only happen inside a step, the commands are queued before it, so the death needs
 * no call back here. A command for a person who died is refused by the sim and the error goes up (nothing is lost on the sim side).
 *
 * Places (each a named holder in the sim's ledger): "store" the person's own house crate, "ground" the stall ground of the town, "work" what the world gives (felled, dug, dropped), "used" what is used up, "eaten" a meal the body ate (the sim credits the person's meals), "lost" what is dropped where the sim
 * counts no ground; {give: [fromPack, toPack]} a hand-over between two watched bodies. Anything else (another household's crate, a workshop crate, a stall, a trade) has no holder yet: its change THROWS naming the good (add the place first).
 * Glossary: pack = an actor's Inventory; sim good = a good of v9 (goods.js GOOD_ITEM); kit = items a body starts with that the sim was not told about (their loss throws: the sim has no record of them).
 */
import {ITEM} from "../../items.js";
import {GOOD_ITEM} from "./goods.js";
import {inventoryOver} from "../../inventory.js";
import {withPlace} from "../../actor/carry.js";
import {COINS} from "../coins.js";
import {ID} from "../v9/data.js";

/** The place name the stall desk uses for the stall's own goods (they are in the sim's stall crate, not in the sim's pack: the pack desk does not report them). */
export const STALL_PLACE = "stall";
const COMMANDS = ["pack_up", "pack_down", "pack_give"];
/** The sim goods a household eats from its house crate (v9 data.js FOODS: grain, fish, bread). */
const FOOD_GOODS = ["grain", "fish", "bread"];
/** Food that is eaten as it is (no cooking or baking first): put into a crate before the raw goods (kernel15 B1; main's ruling, not approved by the owner). */
const READY_FOOD = ["bread"];

/**
 * Pure function (kernel18; the same rule as v9/estatechain.js splitBy, which the world layer does not import). Splits `units` whole items in proportion to `weights` (all above 0, heaviest first); the rounding remainder goes to the first.
 * @param {number} units @param {number[]} weights @returns {number[]} parts that add up to units
 * @example splitUnits(7, [300, 100]) // [6, 1]  (5.25 and 1.75 floor to 5 and 1; the remainder 1 goes to the first)
 * @example splitUnits(3, [1, 1, 1]) // [1, 1, 1]
 */
export function splitUnits(units, weights) {
  const total = weights.reduce((a, b) => a + b, 0), parts = weights.map(x => Math.floor(units * x / total));
  parts[0] += units - parts.reduce((a, b) => a + b, 0);
  return parts;
}

/**
 * Pure function. The puts of a stockHouse in the order they fill a crate: ready food first, then the other goods in FOOD_GOODS order; within a good the order given stays (stable).
 * @param {Array<{good: string}>} puts
 * @returns {Array<{good: string}>} a new array
 * @example fillOrder([{good: "grain", person: 1}, {good: "bread", person: 1}, {good: "fish", person: 2}]).map(p => p.good) // ["bread", "grain", "fish"]
 */
export const fillOrder = puts => {
  const rank = good => READY_FOOD.includes(good) ? -1 : FOOD_GOODS.indexOf(good);
  return [...puts].sort((a, b) => rank(a.good) - rank(b.good));
};
/** The places a gain can come from and a loss can go to, as the sim names them (v9/packs.js PLACES_UP, PLACES_DOWN). */
const FROM = ["store", "ground", "work", "water"], TO = ["store", "ground", "used", "lost", "eaten"];

/**
 * Pure function. Whether a sim lists the pack commands (v9 with the packs switch on).
 * @param {string[]|undefined} capabilities
 * @example hasPacks(["stall_open", "pack_up", "pack_down", "pack_give"]) // true
 * @example hasPacks(["stall_open"]) // false
 */
export const hasPacks = capabilities => COMMANDS.every(c => (capabilities ?? []).includes(c));

/** Pure function. Where a watched body is: [x, y, z] (blocks) of its body, sent with every pack command so a death can name the place of its drops. @example atOf({actor: {body: {x: 1, y: 0, z: 2}}}) // [1, 0, 2] */
/** Pure function. The key a registered crate is known by. @example cellKey({x: 4, y: 40, z: 9}) // "4,40,9" */
const cellKey = cell => `${cell.x},${cell.y},${cell.z}`;
const atOf = w => [w.actor.body.x, w.actor.body.y, w.actor.body.z];

/** The trade tools a body carries, each one unit of the sim good "tools" (invented, not approved by the owner: the sim has one tool good; hoe, hatchet and pick are all it). Their breaking is a loss "used". */
export const KIT_TOOLS = ["rubble_hoe", "rubble_hatchet", "rubble_pickaxe", "copper_hoe", "copper_hatchet", "copper_pickaxe"]; // main's ruling (not approved by the owner): a kit is the cheapest tier that does the job (rubble, no ingots). The copper tier stays a sim "tools" good too, so a copper tool a body holds (smelted, bought, or asked for by a layer not yet on rubble) is still told and its breaking is still a loss "used". A kit tool is only ever pack_up from the person's own store (issueKit): never conjured.
const GOOD_OF_ITEM = new Map([...Object.entries(GOOD_ITEM).map(([good, key]) => [ITEM[key], good]), ...KIT_TOOLS.map(key => [ITEM[key], "tools"])]);
const KIT_ID = new Set(KIT_TOOLS.map(key => ITEM[key]));

/**
 * The near items the sim keeps in its register with an origin (v9/nearitems.js): things with no sim good that the torch, arrow and bow recipes make or use. Every other item with no sim good is not told to the sim (as before).
 * Invented, not approved by the owner: this list (the recipe chain of the three items the brief names).
 */
export const NEAR_KEYS = ["torch", "stick", "coal", "fiber", "berries", "blueberries", "apple", "cherries", "iron_ingot", "rnd_arrow", "hunting_bow", "longbow", "copper_ingot", "silver_lump", "gold_nugget", "dough", "burnt_loaf"]; // silver_lump, gold_nugget (and copper_ingot): what a forge strike of coins (coins.js STRIKES) takes, near_mint; dough, burnt_loaf: what a kiln tray holds besides bread (kernel19, need8's baking build; not approved by the owner)
/** The coin items a forge strike makes (coins.js COINS): never held in the pack, they are coin in the purse (near_mint). */
const COIN_KEYS = new Set(COINS.map(([key]) => key));
const KEY_OF_ITEM = new Map(NEAR_KEYS.map(key => [ITEM[key], key]));

/**
 * Pure function. What a craft takes of the told kinds, from a recipe's inputs: the sim goods ({good: units}, a "#plank" is the good plank) and the near items ({key: n}); inputs of neither kind are not told.
 * @param {Array<[string, number]>} inputs
 * @returns {{goods: Object<string, number>, near: Object<string, number>}}
 * @example splitInputs([["stick", 1], ["coal", 1]]) // {goods: {}, near: {stick: 1, coal: 1}}
 * @example splitInputs([["#plank", 2]]) // {goods: {plank: 2}, near: {}}
 * @example splitInputs([["#log", 1]]) // {goods: {wood: 1}, near: {}} (coal from a log at a kiln: any log counts, the sim's wood is the oak log)
 */
export function splitInputs(inputs, isNear = key => NEAR_KEYS.includes(key)) {
  const goods = {}, near = {};
  for (const [spec, n] of inputs) {
    const good = spec === "#plank" ? "plank" : spec === "#log" ? "wood" : GOOD_OF_ITEM.get(ITEM[spec]);
    if (good) goods[good] = (goods[good] ?? 0) + n; else if (isNear(spec)) near[spec] = (near[spec] ?? 0) + n;
  }
  return {goods, near};
}
/** Game seconds a watched body may put into a crate before the sim refuses it for not being marked near_eat: two of the page's sync intervals (runtime.js NEAR_MARK_SECONDS = 1 real second; the game second stands in for it). Invented, not approved by the owner. */
const MARK_GRACE_SECONDS = 2;
/** The recipe tags that match items of other kinds than the sim's good: [tag spec, the sim good its oak item is]. Items of another kind (pine, cloud, bog) arrive in a craft as "loose" units. */
const WILD_TAGS = [["#log", "wood"], ["#plank", "plank"]];
const sameCounts = (a, b) => Object.keys({...a, ...b}).every(k => (a[k] ?? 0) === (b[k] ?? 0));

export class PackDesk {
  /** @param {{sim: {command: Function}, packsOn: boolean}} rt - the FrontierRuntime (packsOn: hasPacks of the sim's capabilities) */
  constructor(rt) {
    this.rt = rt;
    /** @type {Map<object, {person: number, told: Map<string, number>}>} the watched packs (Inventory) -> person and the units of each good told to the sim */
    this.watched = new Map();
    /** The registered house crates: cell key -> person whose store it is. */
    this.houseCrates = new Map();
    /** The registered shared crates (a field crate several households work): cell key -> Map(person -> Map(good -> units that person's sim store holds in that crate)). */
    this.sharedCrates = new Map();
    /** The near items (NEAR_KEYS: coal, dough, burnt_loaf...) each person put into a shared crate or tray and has not taken out: cell key -> Map(person -> Map(item key -> units)). The sim's register keeps the same lots per holder (nearitems.js): a fetch of another's lot throws, so a body may take only these (takeAllowance). */
    this.nearShares = new Map();
    /** The cell keys of house crates that became shared because several household heads live in the house (shareHouseCrate). */
    this.houseShared = new Set();
    /** The household (head person) of each watched person. */
    this.householdOf = new Map();
    /** Person id -> the cell key of the shared house crate (larder or tool cell) his food is in (set by stockHouse). */
    this.houseCellOf = new Map();
    /** Dead person id -> the living heirs the sim moved his store to (asked once, estate_of): who takes over his shares in the crates. */
    this.heirsOf = new Map();
    this.chainOf = new Map(); // dead person -> the sim's estate chain answer {to, towns, lost} (estate_of, switch estateChain on): who got what of the dead's store, and in which town they live
    this.pending = [];
    /** The cells where a near body set a block the sim registered (cell key -> the good name or near item key): a break of one goes back to a pack (actor.placedBack). */
    this.placedCells = new Map();
    /** Items made near that are no sim good and not in NEAR_KEYS (a workbench, a ladder): item id -> key, added when the first one is made (they are registered like any near item). */
    this.madeKeys = new Map();
  }

  /**
   * Command. Registers the house crate (a cell `{x, y, z}`) of a person: what their body puts in or takes out there is their sim store ("store"). Mutates this.
   * The FIRST registration stays the owner (a later shopper or miner of the house re-registering it with himself flipped the owner under the books: farm5 937). A registration for ANOTHER household (a house holds several household heads: kernel21's deaths probe, persons 293 and 297 in one house)
   * turns the crate into a shared one (shareHouseCrate), so that each head puts into and takes from his own share. Mutates this.
   * @example desk.registerHouseCrate({x: 2, y: 0, z: 0}, 7) // the crate at (2,0,0) is the store of person 7 (the head of household 7); its household is 7. A workshop crate: its owner's store, its own household key
   * @example desk.registerHouseCrate({x: 2, y: 0, z: 0}, 9) // later: 9 heads another household, the crate is now shared: 7's share is what it held, 9's is empty
   */
  registerHouseCrate(cell, owner, household = owner) {
    const key = `${cell.x},${cell.y},${cell.z}`, first = this.houseCrates.get(key);
    if (!first) this.houseCrates.set(key, {owner, household});
    else if (first.owner !== owner && first.household !== household && !this.sharedCrates.has(key)) this.shareHouseCrate(key, first.owner);
  }

  /**
   * Command. Turns the single-owner house crate at `key` into a shared one: everything it holds of each sim good is the old owner's share (it was all his store: a put was a pack_down to it), the other households start with empty shares.
   * The cell is remembered in this.houseShared (a take there beyond a person's own share is refused, reportShared). Mutates this.houseCrates, this.sharedCrates, this.houseShared.
   * @param {string} key - cell key "x,y,z" @param {number} owner - the person whose store it was
   * @example desk.shareHouseCrate("2,0,0", 7) // 7 owned 3 grain there: sharedCrates.get("2,0,0").get(7).get("grain") is 3
   */
  shareHouseCrate(key, owner) {
    const [x, y, z] = key.split(",").map(Number), slots = this.rt.g.crateSlots(x, y, z), held = new Map(); // no slots: nobody has opened the crate, it is empty
    if (slots) for (const [good, item] of Object.entries(GOOD_ITEM)) { const n = inventoryOver(slots).count(item); if (n) held.set(good, n); }
    this.houseCrates.delete(key);
    this.registerSharedCrate({x, y, z});
    this.sharedCrates.get(key).set(owner, held);
    this.houseShared.add(key);
  }

  /**
   * Command. The PLAYER puts `n` of item `id` into (`into` true) or takes them out of the crate at `cell` (the page calls this for the player's own crate verbs on a villager's crate; the player has no watched pack). The player is outside the sim: a put is a gift into the crate owner's sim store, a take a theft from it
   * (sim command crate_outside), so the crate and the sim store agree and no villager's later take throws. An item that is no sim good is not booked (a near item or a block: untested). A crate the desk does not know becomes the house crate of `owner` (the household head). A shared crate: a put goes into `owner`'s
   * share, a take comes from the shares, largest first (each owner's store is robbed for what the share held). Throws when a take is more than the shares hold. Mutates this and sends commands.
   * @param {{x: number, y: number, z: number}} cell @param {number} owner - household head of the house the crate stands in @param {number} id - item id @param {number} n - whole units @param {boolean} into
   * @example desk.playerCrate({x: 2, y: 0, z: 0}, 7, ITEM.oak_planks, 3, true) // the sim's store of 7 gains 3 planks "from outside"
   */
  playerCrate(cell, owner, id, n, into) {
    const good = this.goodOf(id), key = `${cell.x},${cell.y},${cell.z}`, shares = this.sharedCrates.get(key);
    if (!good || n < 1) return;
    if (!shares) { if (!this.houseCrates.has(key)) this.registerHouseCrate(cell, owner, owner); this.send({kind: "crate_outside", owner: this.houseCrates.get(key).owner, good, qty: n, into}); return; }
    if (into) { const mine = shares.get(owner) ?? shares.set(owner, new Map()).get(owner); mine.set(good, (mine.get(good) ?? 0) + n); this.sendBooked({kind: "crate_outside", owner, good, qty: n, into}, () => mine.set(good, mine.get(good) - n)); return; } // kernel24: a refused gift gives the share back
    let rest = n;
    for (const [who, theirs] of [...shares].sort((a, b) => (b[1].get(good) ?? 0) - (a[1].get(good) ?? 0))) {
      const take = Math.min(rest, theirs.get(good) ?? 0);
      if (!take) continue;
      this.sendBooked({kind: "crate_outside", owner: who, good, qty: take, into}, () => theirs.set(good, theirs.get(good) + take)); theirs.set(good, theirs.get(good) - take); rest -= take; // kernel24: a refused theft gives the share back
    }
    if (rest) throw new Error(`frontier packs: the player took ${rest} ${good} more than the shared crate at ${key} holds`);
  }

  /**
   * Query. How many items matching `spec` (an item key or "#tag") `person` may take from the crate at `cell`: every one in a crate that is no shared house crate, and in a shared house crate (several household heads in one house) of each sim good only
   * what the shares of his own household hold (his own and his housemates' of the same household): the rest is another household's, not his (the body's take is refused in words, actor.js carry; it is never a booked theft). A near item (coal, dough: no sim good) in ANY shared crate or tray is limited to the lots he put there himself (nearShares): the sim's register keeps them per holder and a fetch of another's lot throws. Other items are not limited.
   * @param {{x: number, y: number, z: number}} cell @param {number} person @param {string} spec @param {Array} [slots] - the crate's slots when the caller has them (default: the game's) @returns {number} whole items
   * @example desk.takeAllowance({x: 2, y: 0, z: 0}, 995, "plank") // 0 when the planks in the crate are the share of another household
   */
  takeAllowance(cell, person, spec, slots = this.rt.g.crateSlots(cell.x, cell.y, cell.z)) {
    const key = cellKey(cell), shares = this.houseShared.has(key) ? this.sharedCrates.get(key) : null, inv = inventoryOver(slots), home = this.householdFor(person), left = new Map();
    let total = 0;
    const mineNear = this.sharedCrates.has(key) ? this.nearShares.get(key)?.get(person) : undefined, leftNear = new Map(); // a near item in a shared crate or tray is a lot of whoever put it there (the sim's register): only his own are his to take
    for (const s of inv.slots) {
      if (!s || !inv.matches(s.id, spec)) continue;
      const nearKey = this.keyOf(s.id);
      if (nearKey && this.sharedCrates.has(key)) {
        if (!leftNear.has(nearKey)) leftNear.set(nearKey, mineNear?.get(nearKey) ?? 0);
        const take = Math.min(s.n, leftNear.get(nearKey)); leftNear.set(nearKey, leftNear.get(nearKey) - take); total += take;
        continue;
      }
      const good = nearKey ? null : this.goodOf(s.id);
      if (!shares || !good) { total += s.n; continue; }
      if (!left.has(good)) left.set(good, [...shares].filter(([p]) => this.householdFor(p) === home).reduce((sum, [, m]) => sum + (m.get(good) ?? 0), 0));
      const take = Math.min(s.n, left.get(good)); left.set(good, left.get(good) - take); total += take;
    }
    return total;
  }

  /** Query. How much of a good a person's own share of a shared crate holds (what he put in and not yet took out); 0 for a crate that is not shared. A farmer fetches his seed from his own share, not from the shares of others (a taking from them is a theft). @param {{x: number, y: number, z: number}} cell @param {number} person @param {string} good @returns {number} @example desk.shareOf({x: 2, y: 0, z: 0}, 365, "grain") // 12 */
  shareOf(cell, person, good) { return this.sharedCrates.get(`${cell.x},${cell.y},${cell.z}`)?.get(person)?.get(good) ?? 0; }

  /** Query. The household (head person id) of a person: the one the desk was told when it watched his pack, else the head of his home in the avatars, else himself. A house lot can hold several sim households: they share a crate, never a store. @example desk.householdFor(8) // 7 */
  householdFor(person) { return this.householdOf.get(person) ?? this.rt.avatars?.entries.get(person)?.person.home?.head ?? person; }

  /**
   * Query. The people whose share of their house crate `person` may eat from: his own, then those of his own sim household (never another household's: that would be a taking without consent).
   * @param {number} person @returns {number[]} person ids with a share in his house crate, himself first
   * @example desk.mealShares(8) // [8, 7]
   */
  mealShares(person) {
    const key = this.houseCellOf.get(person);
    if (!key) return [];
    const home = this.householdFor(person);
    return [person, ...[...this.sharedCrates.get(key).keys()].filter(p => p !== person && this.householdFor(p) === home)];
  }

  /**
   * Command (sim command crate_stock, awaits it). People go near: the food each member's store holds becomes real items in the shared crate at `cell` (kernel13; not approved by the owner; the larder when it is a container, else the tool cell). The crate is shared (registerSharedCrate): each person's share is his own
   * store, nobody's food is merged into another's. Exactly the difference between what the sim says each store holds (whole units) and what the person's share holds is put in as items. A share that holds MORE than the store throws (the books drifted); a crate with no room for them keeps the rest in the store only (reported as `overflow`). Call again later:
   * what the sim put in a store meanwhile (a far-made good, a garden) arrives, and the return says how much. Mutates the crate, the shares and this.
   * @param {{x: number, y: number, z: number}} cell @param {number[]} members - person ids of the people of the house (those who live in another town now are "away": their share items leave the crate) @param {number} [town] - the town the house stands in (default: the town most members live in)
   * @returns {Promise<{arrived: Array<{person: number, good: string, units: number}>, overflow: Array<{person: number, good: string, units: number}>, inherited: Array<{person: number, good: string, units: number}>, orphaned: Array<{person: number, good: string, units: number}>}>} arrived: what was put in; overflow: what did not fit and stays in the store only; inherited: shares taken over from a dead person of the crate (no new items); orphaned: dead people's items whose heirs are elsewhere (still in the crate under the dead name)
   * @example await desk.stockHouse({x: 2, y: 0, z: 0}, [7, 8]) // {arrived: [{person: 7, good: "grain", units: 4}], overflow: []}
   */
  async stockHouse(cell, members, town) {
    const key = `${cell.x},${cell.y},${cell.z}`;
    this.registerSharedCrate(cell);
    const shares = this.sharedCrates.get(key), former = this.shareHolders().filter(p => !members.includes(p));
    const bookedAtIssue = new Map(); // kernel23: what the near side books for each member and good AT THE MOMENT the command is sent: the sim's answer is a snapshot of its store at that moment (it runs commands in the order sent), and a take or put the bodies book while the answer is on its way (the page's answer is late) must not be counted against it
    for (const person of members) for (const good of FOOD_GOODS) {
      const elsewhere = [...this.sharedCrates].reduce((s, [k, other]) => s + (k === key ? 0 : other.get(person)?.get(good) ?? 0), 0); // a farmer's store is ONE store: what he keeps in a field crate (his share there) is not in the larder
      const inOwnCrates = [...this.houseCrates].filter(([k, c]) => c.owner === person && !this.sharedCrates.has(k)).reduce((s, [k]) => { const [x, y, z] = k.split(",").map(Number); return s + inventoryOver(this.rt.g.crateSlots(x, y, z)).count(GOOD_ITEM[good]); }, 0); // his own single-owner crates (a field crate: what his body put there is booked in his store) hold items already: the larder makes no copy of them (kernel13, boundary probe: the same grain existed twice and a take from the field crate left a share with no store)
      bookedAtIssue.set(`${person}|${good}`, elsewhere + inOwnCrates + (shares.get(person)?.get(good) ?? 0));
    }
    const {shares: answered, gone, away} = await this.rt.sim.command({kind: "crate_stock", members, former, town}), inv = inventoryOver(this.rt.g.crateSlots(cell.x, cell.y, cell.z)), arrived = [], overflow = [], inherited = [];
    for (const dead of gone) await this.learnEstate(dead); // the living heirs the sim moved the dead's store to (v9/packs.js estateOfCmd)
    const departed = []; // people who live in another town now: their food went with their store, so their share items leave every crate (the units are in the store only, as with an overflow)
    for (const person of away) departed.push(...this.releaseShares(person)); // their food went with their store
    const queue = [];
    const estateOf = (person, good) => gone.filter(dead => this.heirsOf.get(dead).includes(person)).flatMap(dead => [...this.sharedCrates].filter(([, crate]) => (crate.get(dead)?.get(good) ?? 0) > 0).map(([k, crate]) => ({dead, k, crate}))); // where the dead's items he is an heir of still lie
    for (const person of members) {
      if (away.includes(person) || gone.includes(person)) continue; // not of this house now (they live in another town, or are dead: gone is the estate below)
      const mine = shares.get(person) ?? shares.set(person, new Map()).get(person);
      this.houseCellOf.set(person, key);
      for (const good of FOOD_GOODS) {
        let diff = (answered[person]?.[good] ?? 0) - bookedAtIssue.get(`${person}|${good}`);
        if (diff < 0) throw new Error(`frontier packs: the share of person ${person} in the crate at ${key} holds ${-diff} ${good} more than his store (the books drifted)`);
        for (const {dead, k, crate} of diff > 0 ? estateOf(person, good) : []) { // an heir's gain is the dead's food lying in a larder (maybe not his own house's): the items STAY there and his share of THAT crate takes them over; no new item is made
          const take = Math.min(diff, crate.get(dead).get(good)), his = crate.get(person) ?? crate.set(person, new Map()).get(person);
          crate.get(dead).set(good, crate.get(dead).get(good) - take); his.set(good, (his.get(good) ?? 0) + take); diff -= take; inherited.push({person, good, units: take, at: k});
          if (!diff) break;
        }
        if (diff === 0) continue;
        queue.push({person, good, diff, mine});
      }
    }
    for (const {person, good, diff, mine} of fillOrder(queue)) { // kernel15 B1 (main's ruling, not approved by the owner): ready food goes in first, so a farmer's year of grain no longer takes every slot and leaves the bread out
      const left = inv.add(ITEM[GOOD_ITEM[good]], diff), put = diff - left; // a crate holds a fixed number of slots (CONTAINER_SLOTS): a farmer's far-made year of grain (thousands) does not fit; what does not fit stays in the store only and is reported, never dropped
      if (left) overflow.push({person, good, units: left});
      if (put) mine.set(good, (mine.get(good) ?? 0) + put);
      if (put) arrived.push({person, good, units: put});
    }
    const orphaned = [], lost = [], pending = [];
    for (const dead of gone) for (const [k, crate] of this.sharedCrates) for (const [good, units] of crate.get(dead) ?? []) { // the dead's items no living heir took over (no heir: the sim put them on the ground of the town; or the heirs' stores did not gain them): they leave the larder and lie on the ground at it (a drop, picked up from the ground or the estate like the drop of a dead person's pack), so food exists once
      if (units <= 0) continue;
      if (this.heirsOf.get(dead).length) { pending.push({person: dead, good, units, at: k, heirs: this.heirsOf.get(dead)}); continue; } // a living heir (maybe away, in another house or town) still OWNS it: the items stay in the dead's larder, booked under the dead's name as the heirs' estate, until an heir or his errand fetches them (main's ruling; the books say whose it is through heirsOf)
      const [x, y, z] = k.split(",").map(Number);
      if (inventoryOver(this.rt.g.crateSlots(x, y, z)).remove(GOOD_ITEM[good], units) !== units) throw new Error(`frontier packs: the larder at ${k} holds fewer than the ${units} ${good} the share of dead person ${dead} says (the books drifted)`);
      if (!this.chainOf.has(dead)) this.rt.g.drop(GOOD_ITEM[good], units, x + 0.5, y + 1, z + 0.5); // with the sim's estate chain on there is no ground heap: the chain found nobody and booked the goods lost (estate_lost), so the items are gone from the crate and nowhere else (kernel18)
      crate.get(dead).set(good, 0); (this.chainOf.has(dead) ? lost : orphaned).push({person: dead, good, units, at: k});
    }
    return {arrived, overflow, inherited, orphaned, lost, pending, departed};
  }

  /**
   * Command (kernel13; not approved by the owner). A person's share items leave every crate they lie in and his store keeps the units (store only, as with an overflow): he went to another town, or his near_eat mark came off (the sim feeds and bakes from his store again, and would draw units whose items still lay in a crate). Throws when a crate holds fewer items than his share says (the books drifted).
   * Mutates the crates, this.sharedCrates and this.houseCellOf. @param {number} person @returns {Array<{person: number, good: string, units: number, at: string}>} what left, by crate
   * @example desk.releaseShares(7) // [{person: 7, good: "grain", units: 4, at: "2,0,3"}]
   */
  releaseShares(person) {
    const departed = [];
    for (const [k, crate] of this.sharedCrates) for (const [good, units] of crate.get(person) ?? []) {
      if (units <= 0) continue;
      const [x, y, z] = k.split(",").map(Number);
      if (inventoryOver(this.rt.g.crateSlots(x, y, z)).remove(GOOD_ITEM[good], units) !== units) throw new Error(`frontier packs: the crate at ${k} holds fewer than the ${units} ${good} the share of person ${person} says (the books drifted; the crate holds ${inventoryOver(this.rt.g.crateSlots(x, y, z)).count(GOOD_ITEM[good])}, all shares of it: ${JSON.stringify([...crate].map(([who, held]) => [who, held.get(good) ?? 0]).filter(([, n]) => n))}, registered owner: ${this.houseCrates.get(k)?.owner})`);
      crate.get(person).set(good, 0); departed.push({person, good, units, at: k});
    }
    this.houseCellOf.delete(person);
    return departed;
  }

  /**
   * Query (kernel13, for need1's hungry villager; not approved by the owner). The food a person may eat from his house crate: the shares of himself and his own household, whole units by food good. null when the desk knows no house crate of his (stockHouse never ran for him): the card says so in words.
   * @param {number} person @returns {{cell: {x: number, y: number, z: number}, goods: Object<string, number>}|null}
   * @example desk.houseFood(8) // {cell: {x: 2, y: 0, z: 0}, goods: {bread: 2}}
   */
  houseFood(person) {
    const key = this.houseCellOf.get(person);
    if (!key) return null;
    const [x, y, z] = key.split(",").map(Number), goods = {};
    for (const p of this.mealShares(person)) for (const good of FOOD_GOODS) { const n = this.shareOf({x, y, z}, p, good); if (n > 0) goods[good] = (goods[good] ?? 0) + n; }
    return {cell: {x, y, z}, goods};
  }

  /**
   * Command (kernel13, for need1; not approved by the owner). The person whose pack is `inv` eats up to `units` of `good` ("grain", "bread" or "fish") from his house crate, his own share first and then the shares of his own household: the real items leave the crate and the sim books ONE eating per share he ate from:
   * pack_up from his store (or from "other" = the household mate's store, no theft) and pack_down "eaten" with the eater, whose meals the sim credits. The pack does not change. Returns 0 when he has nothing to eat there; throws when he has no house crate (stockHouse never ran) or the sim's store holds less than
   * the share (drift). The caller feeds the body's bar.
   * @param {object} inv - the watched pack of the eater @param {string} good @param {number} units - whole units @param {number} [eater] - person id who ate it (default: the pack's person)
   * @returns {number} whole units eaten
   * @example desk.eatFromHouse(farmer.inv, "bread", 1) // 1: one bread left the house crate and the sim fed the farmer one bread
   */
  eatFromHouse(inv, good, units, eater) {
    const me = this.watched.get(inv);
    if (!me) throw new Error("frontier packs: eatFromHouse needs a watched pack");
    const key = this.houseCellOf.get(me.person);
    if (!key) throw new Error(`frontier packs: person ${me.person} has no house crate the desk knows (stockHouse)`);
    const [x, y, z] = key.split(",").map(Number), crate = inventoryOver(this.rt.g.crateSlots(x, y, z)), at = atOf(me), shares = this.sharedCrates.get(key);
    let left = units, eaten = 0;
    for (const p of this.mealShares(me.person)) {
      const mine = shares.get(p), n = Math.min(left, mine.get(good) ?? 0);
      if (n < 1) continue;
      const removed = crate.remove(GOOD_ITEM[good], n);
      if (removed !== n) throw new Error(`frontier packs: the crate at ${key} held ${removed} ${good}, the share of person ${p} says ${n} (the books drifted)`);
      this.sendBooked(p === me.person ? {kind: "pack_up", person: me.person, good, qty: n, from: "store", at} : {kind: "pack_up", person: me.person, good, qty: n, from: "other", owner: p, theft: false, at}, () => mine.set(good, mine.get(good) + n)); // kernel24: a refused take from the store gives the share back (the units already left the real crate: the refusal is loud, settle)
      this.send({kind: "pack_down", person: me.person, good, qty: n, to: "eaten", eater: eater ?? me.person, at});
      mine.set(good, mine.get(good) - n); left -= n; eaten += n;
    }
    return eaten;
  }

  /**
   * Command (kernel13, for need1; not approved by the owner). A wild pick: the body takes `units` of a wild food item (`key`, a near item: berries, blueberries, apple, cherries) from the bush block at `cell` into his pack, a booked event from the world (near_up, how "work": no price, no town stock), and eats `eat` of them
   * (wildBite). Use it as the pick-up itself (the bush block is the caller's to change), or wrap the actor's own pick-up in withPlace([inv], "work", ...) and call wildBite per bite. Throws when `key` is not a near item the sim keeps a register for. Mutates the pack and sends commands.
   * @param {object} inv - the watched pack @param {string} key @param {number} units @param {{x: number, y: number, z: number}} cell - the bush block (for the caller's own use) @param {number} [eat] - units eaten at once
   * @example desk.wildPick(actor.inv, "berries", 3, {x: 5, y: 1, z: 9}, 3) // booked: 3 berries from the bush to the pack, 3 eaten
   */
  wildPick(inv, key, units, cell, eat = 0) {
    if (!this.isNear(key)) throw new Error(`frontier packs: wildPick: "${key}" is not an item the sim keeps a register for (NEAR_KEYS)`);
    if (!this.watched.has(inv)) throw new Error("frontier packs: wildPick needs a watched pack");
    withPlace([inv], "work", () => inv.add(ITEM[key], units));
    if (eat) this.wildBite(inv, key, eat);
  }

  /** Command (kernel13, for need1; not approved by the owner). The body eats `units` of a wild item from its pack: pack to "eaten" (near_down "used"). Throws when the pack holds less. @example desk.wildBite(actor.inv, "berries", 1) */
  wildBite(inv, key, units = 1) {
    if (!this.isNear(key)) throw new Error(`frontier packs: wildBite: "${key}" is not an item the sim keeps a register for (NEAR_KEYS)`);
    withPlace([inv], "used", () => { if (inv.remove(key, units) !== units) throw new Error(`frontier packs: wildBite: the pack holds fewer than ${units} ${key}`); });
  }

  /** Query. Whether the desk has a place for the crate at `cell` (a house crate or a shared crate). @example desk.knowsCrate({x: 2, y: 0, z: 0}) // false until registered */
  knowsCrate(cell) { const key = `${cell.x},${cell.y},${cell.z}`; return this.houseCrates.has(key) || this.sharedCrates.has(key); }

  /**
   * Command (sim command crate_stock, estate_of; kernel13, main's ruling, not approved by the owner). A crate registered to an owner (registerHouseCrate: a workplace, a shop, a house) whose owner is dead or lives in another town does not stay his: it passes by a booked event at the new day, before any body acts.
   * Owner dead with living heirs: the items lie where they are, as the heirs' shares (an equal share of the units each: the sim bequeathed the store in equal shares, v9/goods.js bequeath), what does not divide stays under the dead's name as the heirs' estate (a take of it goes through the sim's estate rule).
   * Owner dead with no heir: the sim put his store on the ground of the town, so the sim-good items leave the crate and lie on the ground at it (a drop). Owner alive in another town: the items stay his share (nobody here can take them; a put by a body is that body's own share). A later put into the crate is a share of the person who puts.
   * Mutates this (houseCrates, sharedCrates, heirsOf) and the crate. Not tested against a live page.
   * @param {number} town - the town the crates stand in @returns {Promise<{passed: Array<{at: string, from: number, to: number[], units: Object<string, number>}>, dropped: Array<{at: string, from: number, goods: Object<string, number>}>}>}
   * @example await desk.passCrates(0) // {passed: [{at: "818,41,351", from: 639, to: [702], units: {plank: 4}}], dropped: []}
   */
  async passCrates(town) {
    const passed = [], dropped = [], lost = [], sent = [], owners = [...new Set([...this.houseCrates.values()].map(c => c.owner))], holders = this.shareHolders(); // holders (kernel26): a dead holder of near lots in a tray passes them on here too
    if (!owners.length && !holders.length) return {passed, dropped, lost, sent};
    const {gone, awayFormer} = await this.rt.sim.command({kind: "crate_stock", members: [], former: [...new Set([...owners, ...holders])], town});
    for (const dead of gone) await this.learnEstate(dead);
    for (const [key, {owner}] of [...this.houseCrates]) {
      if (!gone.includes(owner) && !awayFormer.includes(owner)) continue;
      const [x, y, z] = key.split(",").map(Number), inv = inventoryOver(this.rt.g.crateSlots(x, y, z)), covered = good => [...(this.sharedCrates.get(key)?.values() ?? [])].reduce((sum, held) => sum + (held.get(good) ?? 0), 0), units = Object.fromEntries(Object.entries(GOOD_ITEM).map(([good, item]) => [good, inv.count(item) - covered(good)]).filter(([, n]) => n > 0)); // only the items no share covers yet: a crate that was also shared holds items already counted
      const heirs = gone.includes(owner) ? this.heirsOf.get(owner) : [];
      this.houseCrates.delete(key);
      const chain = gone.includes(owner) ? this.chainOf.get(owner) : null; // kernel18: the sim's estate chain is on (switch estateChain): its recipients are the heirs, there is NO ground heap
      if (chain && !heirs.length) { // the chain found nobody: the sim booked the goods lost (estate_lost), the items leave the crate and are lost with it, never lie on the ground as goods nobody owns
        for (const [good, n] of Object.entries(units)) if (inv.remove(GOOD_ITEM[good], n) !== n) throw new Error(`frontier packs: the crate at ${key} holds fewer than the ${n} ${good} counted (the books drifted)`);
        lost.push({at: key, from: owner, goods: units});
        continue;
      }
      if (gone.includes(owner) && !heirs.length) { // an heirless estate lies on the ground of the town
        for (const [good, n] of Object.entries(units)) { if (inv.remove(GOOD_ITEM[good], n) !== n) throw new Error(`frontier packs: the crate at ${key} holds fewer than the ${n} ${good} counted (the books drifted)`); this.rt.g.drop(GOOD_ITEM[good], n, x + 0.5, y + 1, z + 0.5); }
        dropped.push({at: key, from: owner, goods: units});
        continue;
      }
      this.registerSharedCrate({x, y, z});
      const shares = this.sharedCrates.get(key), share = who => shares.get(who) ?? shares.set(who, new Map()).get(who);
      for (const [good, n] of Object.entries(units)) {
        if (chain && Object.keys(chain.to).length) { // the chain's shares: each recipient gets the part of the units his sim share of this good is of the whole (the sim's own split, creditors, kin, friends, the finder)
          const weighed = heirs.map(h => [h, chain.to[h]?.[good] ?? 0]).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]);
          if (!weighed.length) throw new Error(`frontier packs: the crate at ${key} holds ${n} ${good} of dead person ${owner} but the sim's estate chain gave ${good} to nobody (the books drifted)`);
          splitUnits(n, weighed.map(([, q]) => q)).forEach((part, i) => part && share(weighed[i][0]).set(good, (share(weighed[i][0]).get(good) ?? 0) + part));
          continue;
        }
        const each = heirs.length ? Math.floor(n / heirs.length) : n;
        if (heirs.length) { for (const h of heirs) if (each) share(h).set(good, (share(h).get(good) ?? 0) + each); if (n - each * heirs.length) share(owner).set(good, (share(owner).get(good) ?? 0) + n - each * heirs.length); }
        else share(owner).set(good, (share(owner).get(good) ?? 0) + n);
      }
      passed.push({at: key, from: owner, to: heirs, units});
      for (const h of heirs) if (chain && chain.towns[h] !== town) sent.push(...this.releaseShares(h)); // a recipient who lives in ANOTHER town: his share items leave the crate (the stand-in for a carried errand: the units are in his store only, as with a person who moved away: named here as sent, tagged kernel18)
    }
    return {passed, dropped, lost, sent};
  }

  /**
   * Command (kernel18). Learns once what the sim says of a dead person's estate (estate_of): the living people his store passed to (heirsOf) and, with the sim's estate chain on, who got what and where they live (chainOf). Mutates this.
   * @param {number} dead - person id @returns {Promise<void>}
   * @example await desk.learnEstate(12) // heirsOf.get(12) is [15, 19]
   */
  async learnEstate(dead) {
    if (this.heirsOf.has(dead)) return;
    const answer = await this.rt.sim.command({kind: "estate_of", person: dead});
    this.heirsOf.set(dead, answer.heirs);
    if (answer.chain) this.chainOf.set(dead, answer.chain);
    this.passNearShares(dead, answer.tray);
  }

  /**
   * Command (kernel26). The near lots a dead person left in shared crates and trays pass as the sim passed them (nearitems.js trayEstate): to `to` (his lots join the ones `to` holds in the same crate or tray), or are gone when `to` is null (the sim booked them lost: they still lie in the crate, nobody may take them). Throws when the sim says he left none but the desk holds some of his. Mutates this.nearShares.
   * @param {number} dead - person id @param {number|null|undefined} to - the sim's answer (estate_of tray): the heir's id, null (lost), undefined (no lots)
   * @example desk.passNearShares(12, 15) // the 3 coal of 12 in the crate at "57,41,387" are 15's now: takeAllowance gives 15 those 3
   */
  passNearShares(dead, to) {
    for (const [key, crate] of this.nearShares) {
      const lots = crate.get(dead);
      if (!lots) continue;
      crate.delete(dead);
      const units = [...lots.values()].reduce((sum, n) => sum + n, 0);
      if (to === undefined && units) throw new Error(`frontier packs: dead person ${dead} holds ${units} near units in the shared crate at ${key} but the sim says he left none in trays (the books drifted)`);
      if (to == null) continue;
      const his = this.nearShareOf(key, to);
      for (const [item, n] of lots) his.set(item, (his.get(item) ?? 0) + n);
    }
  }

  /** Query. The people with a share or near lots in any shared crate or tray: the ones who may be dead (crate_stock `former` says which). @example desk.shareHolders() // [7, 9] */
  shareHolders() { return [...new Set([...this.sharedCrates.values(), ...this.nearShares.values()].flatMap(crate => [...crate.keys()]))]; }

  /**
   * Command. Registers a SHARED crate (a cell `{x, y, z}` several households use, such as the crate of a farm lot worked by many farmers): it has no single owner. What a person puts in stays in THEIR sim store (a share of the crate, kept in
   * `sharedCrates`), what they take comes from their own share first and then from the shares of others (a taking from another household's share is the event pack_theft). Idempotent. Mutates this.
   * @example desk.registerSharedCrate({x: 2, y: 0, z: 0}) // the crate at (2,0,0) is shared: grain 365 puts in is 365's, and 398 taking it is a theft from 365
   */
  registerSharedCrate(cell) { const key = `${cell.x},${cell.y},${cell.z}`; if (!this.sharedCrates.has(key)) this.sharedCrates.set(key, new Map()); }

  /**
   * Query (kernel13; invented, not approved by the owner). The flags a crate put carries to the sim: `crate: true`, and `settled` = the body has been watched for MARK_GRACE_SECONDS of game time, so the page's sync of the near marks (runtime.js NEAR_MARK_SECONDS, one real second) has had its chance to mark him: only a settled body's put is refused when he is unmarked (v9/packs.js packDown). A desk with no clock (a unit test) counts every body as settled.
   * @param {{since?: number}} me watched entry @returns {{crate: true, settled: boolean}}
   * @example desk.crateFlags({since: 1}) // {crate: true, settled: true} on a desk whose runtime has no clock
   */
  crateFlags(me) {
    const clock = this.rt.clock, day = this.rt.g?.ages?.daySeconds;
    return {crate: true, settled: clock === undefined || day === undefined || me.since === undefined || (clock - me.since) * day >= MARK_GRACE_SECONDS};
  }

  /**
   * Query (kernel23; not approved by the owner). Whether the sim would refuse this watched person a put into a house crate now (v9/packs.js packDown): switches nearEat and nearCrate on, the page's marks in use (rt.nearMarks), he is not marked near_eat yet, and the put would carry settled (watched MARK_GRACE_SECONDS). The body waits (actor.js carry) instead of putting what the sim would refuse: a put the sim refuses used to stay in the crate and in his share while it never reached his store (the books drifted).
   * @param {{person: number, since?: number}} me watched entry @returns {boolean}
   * @example desk.mustWaitForMark(me) // true: on the page, a minute after his body appeared, before the sync has marked him
   */
  mustWaitForMark(me) {
    const marks = this.rt.nearMarks;
    return !!(ID.v9.nearEat && ID.v9.nearCrate && marks && !marks.eat.has(me.person) && this.crateFlags(me).settled);
  }

  /**
   * Command. Starts telling the sim about a villager's pack (no-op for a sim without pack commands). Sets the pack's tap and the actor's crate resolver. Mutates the actor and this. Call once per actor (a second call is ignored).
   * @param {{inv: object, crateOf?: Function}} actor @param {number} person @param {number} [household] - the head of their household (person.home.head, else the person)
   */
  watch(actor, person, household = person) {
    if (!this.rt.packsOn || this.watched.has(actor.inv)) return;
    this.watched.set(actor.inv, {person, actor, told: new Map(), since: this.rt.clock});
    actor.inv.tap = (id, delta, place) => this.report(actor.inv, id, delta, place);
    actor.placedBack = cell => this.placedCells.has(`${cell.x},${cell.y},${cell.z}`);
    if (!this.householdOf.has(person)) this.householdOf.set(person, household); // a house crate stocked before the body existed (stockHouse) already named his household
    actor.takeAllowance = (cell, spec, slots) => this.takeAllowance(cell, person, spec, slots); // what of a house crate shared by several households is his to take (actor.js carry)
    actor.mustWait = cell => { const place = actor.crateOf(cell); return (place === "store" || place?.shared !== undefined) && this.mustWaitForMark(this.watched.get(actor.inv)); }; // a put into a crate the sim books as his store waits until he is marked near_eat (actor.js carry)
    actor.crateOf = cell => { const key = `${cell.x},${cell.y},${cell.z}`, c = this.houseCrates.get(key); if (this.sharedCrates.has(key)) return {shared: key}; return !c ? undefined : c.owner === person ? "store" : {other: c.owner, theft: c.household !== (this.householdOf.get(person) ?? household)}; }; // an unregistered crate has no place: the change throws. The crate of another person's store is theirs: a member of their household moves goods like any move, anyone else takes WITHOUT a promise (theft: an event)
  }

  /** Query. The near item key of an item id (NEAR_KEYS, or made near by this desk), else undefined. @example desk.keyOf(ITEM.torch) // "torch" */
  keyOf(id) { return KEY_OF_ITEM.get(id) ?? this.madeKeys.get(id); }

  /**
   * Query. The sim good an item id stands for: the pack item of a good (GOOD_ITEM), a trade tool (tools), and with the sim capability block_owner (switch placedOwner) rubble: the far's stone (main ruling, not approved by the owner: one rubble is one unit of stone).
   * @example desk.goodOf(ITEM.cobble) // "stone"
   * @example desk.goodOf(ITEM.rubble) // "stone" with block_owner, else undefined
   */
  goodOf(id) { return GOOD_OF_ITEM.get(id) ?? (id === ITEM.rubble && this.owned() ? "stone" : undefined); }

  /** Query. Whether the sim gives placed blocks an owner and wants every placed item booked (capability block_owner). @example desk.owned() // false */
  owned() { return (this.rt.state?.capabilities ?? this.rt.sim?.capabilities ?? []).includes("block_owner"); }

  /** Query. Whether an item key is a near item (NEAR_KEYS, or made near by this desk). @example desk.isNear("stick") // true */
  isNear(key) { return NEAR_KEYS.includes(key) || [...this.madeKeys.values()].includes(key); }

  /** Query. Units of a sim good the desk told the sim a person's pack holds (what the sim's pack should equal). @example desk.told(actor.inv, "wood") // 3 */
  told(inv, good) { return this.watched.get(inv)?.told.get(good) ?? 0; }

  /**
   * Command. The kit of a body, from the person's own store: for each trade tool in `kit` ([item key, count]) the sim hands over up to that many units of "tools" from the person's store (command pack_up with `upto`), and the body gets the item
   * when the sim answers. A kit item that is not a sim good (seed, torch, arrow, bow) is NOT given: the body starts without it. No-op for a sim without pack commands. Mutates the actor's pack and this.
   * @param {{inv: object}} actor (watched) @param {Array<[string, number?]>} kit
   * @returns {Promise<void>} resolves when every grant is in the pack
   * @example desk.issueKit(actor, [["copper_hoe"]]) // the pack holds a hoe only if the person's store held a tool
   */
  issueKit(actor, kit) {
    const me = this.watched.get(actor.inv);
    if (!me) return Promise.resolve();
    const grants = kit.filter(([key]) => GOOD_OF_ITEM.has(ITEM[key])).map(async ([key, n = 1]) => {
      const good = GOOD_OF_ITEM.get(ITEM[key]); // a trade tool is the good "tools"; wheat is the good grain (it is also the seed: a wheat item sows)
      const {granted} = await this.rt.sim.command({kind: "pack_up", person: me.person, good, qty: n, from: "store", upto: true, at: atOf(me)});
      if (granted > 0) { this.takeFromShares(me.person, good, granted); actor.inv.addQuietly(ITEM[key], granted); me.told.set(good, (me.told.get(good) ?? 0) + granted); }
    });
    const all = Promise.all(grants);
    this.pending.push(all);
    return all.then(() => {});
  }

  /**
   * Command. Tells the desk that a watched pack was given `units` of a sim good by a stall sale (the sim books it itself: stall_deal, crate to pack), so a later put-down in the house crate is not "more than the sim was told". Sends nothing. Mutates this.
   * @example desk.stallGain(actor.inv, "bread", 2) // desk.told(actor.inv, "bread") is 2 more
   */
  stallGain(inv, good, units) {
    if (!this.rt.packsOn && !this.rt.state?.capabilities) throw new Error(`frontier packs: a stall sale (${units} ${good}) before the sim answered with its capabilities: the pack cannot be told (the page has no villager before its first state; a rig must read the sim first)`); // never a silent skip: a sale told to nobody leaves loaves the books do not know (market15: 3 loaves untold, stall_close then counted them as stall goods)
    if (!this.rt.packsOn) return; // the sim ANSWERED without pack commands (v3 to v8, packs=0): it keeps no told ledger and watch() watched nobody (kernel16: tests frontier_homebake and frontier_bakerwork died here on a shopper's first purchase)
    const me = this.watched.get(inv);
    if (!me) throw new Error("frontier packs: a stall sale into a pack that is not watched (" + good + ")");
    me.told.set(good, (me.told.get(good) ?? 0) + units);
  }

  /** Command. Sends one sim command now (in order) and keeps its promise for `settle`. A refusal is logged and goes up through `settle`. @param {object} cmd */
  send(cmd) {
    const p = Promise.resolve(this.rt.sim.command(cmd));
    p.catch(error => console.error("frontier packs: the sim refused", cmd, error));
    this.pending.push(p);
    return p;
  }

  /**
   * Command (kernel24). Sends one sim command whose booking the caller has already made (a share, a told count), and gives the booking back (`undo`) if the sim refuses it: no booking stands on a refused command. The refusal itself stays loud: `send` logs it and `settle` throws it. Mutates this and, on a refusal, whatever `undo` changes.
   * @param {object} cmd @param {() => void} undo
   * @example desk.sendBooked({kind: "pack_down", person: 7, good: "grain", qty: 2, to: "store"}, () => mine.set("grain", mine.get("grain") - 2)) // the share drops back if the sim says no
   */
  sendBooked(cmd, undo) {
    try { return this.send(cmd).catch(undo); } // a sim that answers at once (the rigs, the tests) throws the refusal here, a worker's refusal comes as a rejection: both give the booking back
    catch (error) { undo(); throw error; }
  }

  /** Command. Waits for every command sent so far; throws the first refusal. @returns {Promise<void>} */
  async settle() { const all = this.pending.splice(0); await Promise.all(all); }

  /**
   * Command. Hears one change of a watched pack inside a craft (place {make: recipe}, actor.craftJob): the losses are the inputs (kept until the product arrives), the gain of the product sends ONE command pack_make that carries
   * the game recipe's inputs, the sim goods among them (they leave the pack at the sink "made_into") and the near items among them (they leave the register). Throws when the told inputs differ from the recipe, when part of the product did not fit
   * (it would be dropped, not booked), or when the craft takes told goods or near items into a product the sim has no record for (a station or a sim-good product: job 2's places). Mutates this.
   * @param {object} inv @param {number} id @param {number} delta @param {{out: string, n: number, in: Array<[string, number]>}} recipe
   */
  /**
   * Command. Hears a coin struck at the forge (a craft whose product is copper_coin, silver_coin or gold_coin, coins.js STRIKES): sends ONE sim command near_mint with the whole recipe (the inputs, the sim goods among them, the near items among them) and the coin in the metal of the product; the coin goes into the person's PURSE (coin is held by people, the pack never holds coin) and the coin items the craft put in the pack are taken out again, quietly (the tap is off while they go). Throws when the inputs taken differ from the recipe, or when the whole strike did not fit in the pack. Mutates this and the pack.
   * @param {object} inv @param {object} me - the watched pack record @param {{goods: object, near: object}} buf - the inputs taken in this craft @param {{out: string, n: number, in: Array<[string, number]>}} recipe @param {number} delta - coin items that arrived
   * @example // a craft of 10 copper_coin from 1 copper_ingot: near_mint {inputs: [["copper_ingot", 1]], near: [["copper_ingot", 1]], goods: [], coin: {copper: 10}}
   */
  reportMint(inv, me, buf, recipe, delta) {
    const fail = why => { throw new Error(`frontier packs: strike of ${recipe.out} by person ${me.person}: ${why}`); };
    const want = splitInputs(recipe.in, k => this.isNear(k));
    if (!sameCounts(buf.goods, want.goods) || !sameCounts(buf.near, want.near)) fail("the inputs taken " + JSON.stringify(buf) + " differ from the game recipe " + JSON.stringify(want));
    if (delta !== recipe.n) fail("only " + delta + " of " + recipe.n + " coins fit in the pack");
    for (const [k, u] of [...Object.entries(buf.goods), ...Object.entries(buf.near)]) if ((me.told.get(k) ?? 0) < u) fail("the pack holds less " + k + " than the sim was told");
    this.send({kind: "near_mint", person: me.person, inputs: recipe.in, goods: Object.entries(buf.goods), near: Object.entries(buf.near), coin: {[recipe.out.replace("_coin", "")]: delta}, at: atOf(me)});
    for (const [k, u] of [...Object.entries(buf.goods), ...Object.entries(buf.near)]) me.told.set(k, me.told.get(k) - u);
    const tap = inv.tap; inv.tap = null; inv.remove(recipe.out, delta); inv.tap = tap; // the coin is in the purse now
  }

  reportMake(inv, id, delta, recipe) {
    const me = this.watched.get(inv), good = this.goodOf(id), key = this.keyOf(id), buf = (me.make ??= {goods: {}, near: {}});
    const fail = why => { throw new Error(`frontier packs: craft of ${recipe.out} by person ${me.person}: ${why}`); };
    if (delta < 0) {
      if (good) buf.goods[good] = (buf.goods[good] ?? 0) - delta; else if (key) buf.near[key] = (buf.near[key] ?? 0) - delta; else buf.loose = (buf.loose ?? 0) - delta; // loose: an item that is neither a sim good nor a near item (a pine log)
      return;
    }
    if (id !== ITEM[recipe.out]) return;
    me.make = null;
    if (COIN_KEYS.has(recipe.out)) return this.reportMint(inv, me, buf, recipe, delta); // a struck coin is coin in the purse (near_mint), never an item in the pack
    const used = Object.keys(buf.goods).length + Object.keys(buf.near).length, want = splitInputs(recipe.in, k => this.isNear(k));
    let loose = buf.loose ?? 0; // any log may go in a "#log" input and any plank in a "#plank" input, but only the oak log and the oak plank are the sim's goods: a pine, cloud or bog log or plank is no sim good and was never booked, so what it makes (coal at a kiln, a stick) is made from the world's own wood, not from a booked good (kernel26: planks too; a woodcutter's stick from pine planks threw "inputs {loose:2} differ from {plank:2}", rig frontier-7 town 9)
    for (const [spec, wood] of WILD_TAGS) {
      if (!recipe.in.some(([s]) => s === spec)) continue;
      const wild = Math.min(loose, Math.max(0, (want.goods[wood] ?? 0) - (buf.goods[wood] ?? 0)));
      loose -= wild; if (wild) want.goods[wood] -= wild;
      if (!want.goods[wood]) delete want.goods[wood];
    }
    if (!good && !key && used) this.madeKeys.set(id, recipe.out); // a product with no sim good made from told inputs is a near item from now on (a workbench, a ladder)
    if (!this.keyOf(id) && !(good && used)) { if (used) fail("the product is no sim good and no near item: the inputs it took are not booked"); return; } // a sim-good product (bread from wheat) is booked by pack_make with outGood: the good enters the pack from the source work (nearitems.js packMake)
    if (!sameCounts(buf.goods, want.goods) || !sameCounts(buf.near, want.near)) fail("the inputs taken " + JSON.stringify(buf) + " differ from the game recipe " + JSON.stringify(want) + " (a body lacking an input does not craft; wood of another kind is no sim good)");
    if (delta !== recipe.n) fail("only " + delta + " of " + recipe.n + " fit in the pack: the rest would be dropped, not booked");
    for (const [k, u] of [...Object.entries(buf.goods), ...Object.entries(buf.near)]) if ((me.told.get(k) ?? 0) < u) fail("the pack holds less " + k + " than the sim was told");
    this.send({kind: "pack_make", person: me.person, out: recipe.out, ...(good ? {outGood: good} : {}), qty: delta, inputs: recipe.in, goods: Object.entries(buf.goods), near: Object.entries(buf.near), at: atOf(me)});
    for (const [k, u] of [...Object.entries(buf.goods), ...Object.entries(buf.near)]) me.told.set(k, me.told.get(k) - u);
    me.told.set(good ?? recipe.out, (me.told.get(good ?? recipe.out) ?? 0) + delta);
  }

  /**
   * Command. Hears a block set or taken back (place {placed: cell}, actor.placeJob: one unit leaves the pack; place {broke: cell}, actor.breakJob on a registered cell: one unit comes back). A sim good or a near item goes to the sim as
   * block_place or block_break at the cell (the position is kept in the sim's registry); any other item is not told. A break must give back exactly what was placed there, one unit, else it throws. Mutates this.
   * @param {object} inv @param {number} id @param {number} delta @param {{placed?: object, broke?: object}} place
   */
  reportBlock(inv, id, delta, place) {
    const name = this.goodOf(id) ?? this.keyOf(id), isGood = !!this.goodOf(id);
    const me = this.watched.get(inv), cell = place.placed ?? place.broke, ck = `${cell.x},${cell.y},${cell.z}`, at = [cell.x, cell.y, cell.z];
    const fail = why => { throw new Error(`frontier packs: block at ${ck}: ${why} (${delta} ${name}, person ${me.person})`); };
    if (!name) { if (this.owned() && place.placed) this.send({kind: "block_unbooked", person: me.person, at, item: Object.keys(ITEM).find(k => ITEM[k] === id) ?? String(id)}); return; } // placedOwner: a placed item the sim cannot book is NAMED in the ledger log, never skipped silently
    if (Math.abs(delta) !== 1) fail("a block is one unit");
    const told = (me.told.get(name) ?? 0) + delta;
    if (place.placed) {
      if (delta > 0) fail("a placed block takes a unit out of the pack");
      if (told < 0) fail("the pack holds less than the sim was told");
      this.send({kind: "block_place", person: me.person, at, [isGood ? "good" : "item"]: name});
      this.placedCells.set(ck, name);
    } else {
      if (delta < 0) fail("a broken block gives a unit to the pack");
      if (this.placedCells.get(ck) !== name) fail("the block placed here was " + this.placedCells.get(ck));
      this.send({kind: "block_break", person: me.person, at});
      this.placedCells.delete(ck);
    }
    me.told.set(name, told);
  }

  /**
   * Command. Hears one change of a near item (NEAR_KEYS) outside a craft: gained at "work" (a drop picked up) is near_up; lost at "used" or "lost" is near_down; handed over ({give}) is near_give. Any other place throws. Mutates this.
   * @param {object} inv @param {string} key @param {number} delta @param {string|object|undefined} place
   */
  reportNear(inv, key, delta, place) {
    const me = this.watched.get(inv), units = Math.abs(delta), at = atOf(me);
    const fail = why => { throw new Error(`frontier packs: ${why} (${delta > 0 ? "+" : ""}${delta} ${key}, person ${me.person}, place ${JSON.stringify(place)})`); };
    const bump = (who, d) => who.told.set(key, (who.told.get(key) ?? 0) + d);
    if (place?.shared) { // a near item into (delta below 0) or out of (above 0) a shared crate, a kiln tray (actor.crateOf gives this place for every registered shared crate): the lot stays the body's own (sim commands near_stash, near_fetch)
      if (delta < 0 && (me.told.get(key) ?? 0) < units) fail("the pack holds less than the sim was told");
      const mine = this.nearShareOf(place.shared, me.person), held = mine.get(key) ?? 0;
      this.send({kind: delta < 0 ? "near_stash" : "near_fetch", person: me.person, item: key, qty: units, cell: place.shared, at}); bump(me, delta); // the sim throws first when the register does not hold the lots
      if (delta > 0 && held < units) fail(`he takes ${units} out of the shared crate at ${place.shared} but put only ${held} there himself (takeAllowance should have stopped the take)`);
      mine.set(key, held - delta); // a stash (delta below 0) adds to his lots there, a fetch takes them out
    } else if (place?.give) {
      const [from, to] = place.give.map(i => this.watched.get(i));
      if (!from || !to) fail("a hand-over needs both packs watched");
      if (delta > 0) return;
      if ((from.told.get(key) ?? 0) < units) fail("the giver holds less than the sim was told");
      this.send({kind: "near_give", person: from.person, to: to.person, item: key, qty: units, at}); bump(from, -units); bump(to, units);
    } else if (delta > 0) {
      const gained = place?.estate !== undefined ? "work" : place; // the drop of a dead person picked up by anyone (actor.collect): a near item has no sim record of whose it was, the world gave it
      if (gained !== "work" && gained !== "water") fail("a near item gained needs the place work (a drop picked up), water (a catch) or a craft");
      this.send({kind: "near_up", person: me.person, item: key, qty: units, how: gained, at}); bump(me, units);
    } else {
      if (place !== "used" && place !== "lost") fail("a near item lost needs the place used or lost");
      if ((me.told.get(key) ?? 0) < units) fail("the pack holds less than the sim was told");
      this.send({kind: "near_down", person: me.person, item: key, qty: units, to: place, at}); bump(me, -units);
    }
  }

  /**
   * Command. A household's meal eaten straight from a shared crate (fieldwork.js eatDays): up to `want` whole units of grain leave the real crate (by `take(n)`, which returns the units it really removed) and are booked as ONE eating: from the share of the
   * person whose pack `inv` is (their own share only: a hungry house does not take its neighbours' grain) into their mouth: pack_up from their store, pack_down "eaten" with the `eater`, whose meals the sim then does not feed again. The pack itself does not change.
   * @param {object} inv - the watched pack of the person whose share is eaten @param {{x: number, y: number, z: number}} cell - the shared crate @param {number} eater - person id of the one who ate @param {number} want - whole units @param {(n: number) => number} take @param {number} [person] - the person whose pack `inv` is; needed when nobody watches the pack (a farmer with no body: fieldwork packOf makes his pack before any actor), else the watched person is used
   * @returns {number} whole units asked of the sim (0 to want: the person's own share limits it); the sim may grant fewer (its store holds what it holds: the household pool eats from members' stores): only what it grants leaves the real crate, the rest stays
   * @example desk.eatFromShare(farmer.inv, crateCell, 7, 3, n => inventoryOver(slots).remove("wheat", n)) // 3
   */
  eatFromShare(inv, cell, eater, want, take, person) {
    const me = this.watched.get(inv), owner = me?.person ?? person, key = `${cell.x},${cell.y},${cell.z}`, mine = this.sharedCrates.get(key)?.get(owner);
    if (owner === undefined) throw new Error(`frontier packs: eatFromShare for a pack nobody watches and no person named (the crate items are shares: an eating with no share booked drifts the books)`); // kernel17: the old `return take(want)` for an unwatched pack took the items out of the crate and booked no share (Glenrock 723: the farmer's pack is made by fieldwork packOf, watched only when he has a body; 4 eatings, 4 grain drifted, "the share of dead person 723 says" at the day-9 turn)
    const n = Math.min(want, mine?.get("grain") ?? 0), at = me ? atOf(me) : undefined; // no body, no position
    if (n < 1) return 0;
    const asked = Promise.resolve(this.rt.sim.command({kind: "pack_up", person: owner, good: "grain", qty: n, from: "store", upto: true, at})); // the person's own store gives up to n whole units (pack_up upto: none is an answer, not an error)
    this.pending.push(asked.then(({granted}) => {
      if (!granted) return;
      const removed = take(granted);
      mine.set("grain", mine.get("grain") - granted);
      if (removed) this.send({kind: "pack_down", person: owner, good: "grain", qty: removed, to: "eaten", eater, at});
      if (granted > removed) this.send({kind: "pack_down", person: owner, good: "grain", qty: granted - removed, to: "store", at}); // the real crate held less than the share: the rest goes back to the store
    }));
    return n;
  }

  /**
   * Command (kernel13; not approved by the owner; leak1: "the share of person 801 holds 39 grain more than his store"). A kit grant (issueKit) draws `units` of `good` from a person's STORE; if his store is shares of real crate items, those items are what he now carries: up to his shares' total
   * leave the crates (his shares fall by the same), then his own single-owner crates (kernel14; the same store), so a store and its crates stay equal. A crate that holds fewer items than his share says throws (the books drifted). What no share covers (a fraction, a store-only remainder) came from the store alone.
   * Mutates the crates and this.sharedCrates. @param {number} person @param {string} good @param {number} units whole units the sim granted @returns {number} the units that came out of crates
   * @example desk.takeFromShares(801, "grain", 39) // 39: 39 grain items left his larder share
   */
  takeFromShares(person, good, units) {
    let left = units;
    for (const [key, crate] of this.sharedCrates) {
      const mine = crate.get(person), have = mine?.get(good) ?? 0, n = Math.min(left, have);
      if (n <= 0) continue;
      const [x, y, z] = key.split(",").map(Number);
      if (inventoryOver(this.rt.g.crateSlots(x, y, z)).remove(GOOD_ITEM[good], n) !== n) throw new Error(`frontier packs: the crate at ${key} holds fewer than the ${n} ${good} the share of person ${person} says (the books drifted)`);
      mine.set(good, have - n); left -= n;
      if (left <= 0) break;
    }
    for (const [key, crate] of this.houseCrates) { // kernel14: his own single-owner crates (a field crate: what his body put there is booked in his store, stockHouse counts those items as inOwnCrates) are store too: a draw that left their items would leave one unit twice (in the pack and in the crate) and the larder's next stockHouse would find the crate holds more than the store
      if (left <= 0) break;
      if (crate.owner !== person || this.sharedCrates.has(key)) continue;
      const [x, y, z] = key.split(",").map(Number), n = inventoryOver(this.rt.g.crateSlots(x, y, z)).remove(GOOD_ITEM[good], left);
      left -= n;
    }
    return units - left;
  }

  /**
   * Command. One change of a pack at a shared crate (registerSharedCrate). A put-in is a pack_down to the person's OWN store and adds to their share; a take is a pack_up from their own store for what their share holds, then a pack_up from
   * "other" (the share owner's store) for the rest, each a theft unless the owner is of the taker's household. A take of more than the shares hold throws (the crate holds goods no store is booked for). Mutates this and the shares.
   * @param {object} me - watched entry @param {string} good @param {number} delta @param {string} key - crate cell key @param {Function} fail @param {Function} bump
   */
  reportShared(me, good, delta, key, fail, bump) {
    const shares = this.sharedCrates.get(key), units = Math.abs(delta), at = atOf(me), mine = shares.get(me.person) ?? shares.set(me.person, new Map()).get(me.person);
    if (delta < 0) {
      if ((me.told.get(good) ?? 0) < units) fail("the pack holds less of it than the sim was told (kit items have no sim record)");
      mine.set(good, (mine.get(good) ?? 0) + units);
      this.sendBooked({kind: "pack_down", person: me.person, good, qty: units, to: "store", ...this.crateFlags(me), at}, () => { mine.set(good, mine.get(good) - units); bump(me, units); }); bump(me, -units); // kernel23: no booking stands on a refused command: the sim refused the put (it never reached his store), so the share and his told count give the units back (the refusal itself is loud: send, settle)
      return;
    }
    const own = Math.min(units, mine.get(good) ?? 0);
    if (own) { this.sendBooked({kind: "pack_up", person: me.person, good, qty: own, from: "store", at}, () => { mine.set(good, mine.get(good) + own); bump(me, -own); }); mine.set(good, mine.get(good) - own); } // kernel24: a refused take gives the share back
    let rest = units - own;
    const houseShared = this.houseShared.has(key), mineHome = this.householdFor(me.person); // a house crate of several household heads: what another household put in is not his to take (refused below, never a booked theft)
    for (const [owner, theirs] of [...shares].sort((a, b) => (b[1].get(good) ?? 0) - (a[1].get(good) ?? 0))) {
      const take = Math.min(rest, owner === me.person || (houseShared && this.householdFor(owner) !== mineHome) ? 0 : theirs.get(good) ?? 0);
      if (!take) continue;
      this.sendBooked({kind: "pack_up", person: me.person, good, qty: take, from: "other", owner, theft: this.householdOf.get(owner) !== this.householdOf.get(me.person), at}, () => { theirs.set(good, theirs.get(good) + take); bump(me, -take); });
      theirs.set(good, theirs.get(good) - take); rest -= take;
    }
    if (rest && houseShared) fail(`the house crate at ${key} holds ${rest} ${good} fewer than his own share: the rest is another household's, not his (the body's take is limited by takeAllowance, so a take that reaches here is a mismatch of the books)`);
    if (rest) fail(`the shared crate at ${key} holds ${rest} ${good} fewer than the body took in the sim's books (goods no store is booked for)`);
    bump(me, units);
  }

  /**
   * Command (kernel19; need8's kiln tray, not approved by the owner). The tray at `cell` (a registered shared crate) bakes `qty` of `person`'s OWN dough in place: the sim turns the dough lots he put there into bread of his own store (sim command tray_bake), and the bread is his share of the tray.
   * Throws when the cell is no registered shared crate. The holder does not change. Mutates the shares and sends the command.
   * @param {{x: number, y: number, z: number}} cell @param {number} person - the loader @param {number} qty - whole units
   * @example desk.trayBake({x: 4, y: 40, z: 9}, 7, 2) // 2 dough of person 7 in that tray are 2 loaves, his share
   */
  trayBake(cell, person, qty) {
    const mine = this.trayShareOf(cell, person), lots = this.nearShareOf(cellKey(cell), person);
    this.sendBooked({kind: "tray_bake", person, qty, cell: cellKey(cell)}, () => { mine.set("bread", mine.get("bread") - qty); lots.set("dough", (lots.get("dough") ?? 0) + qty); }); // kernel24: a refused bake gives the share back
    mine.set("bread", (mine.get("bread") ?? 0) + qty); lots.set("dough", (lots.get("dough") ?? 0) - qty); // the dough lots left the tray
  }

  /**
   * Command (kernel19). The tray at `cell` burns `qty` of `person`'s OWN `item` ("dough", or "bread": his share): the sim turns them into burnt_loaf lots of the same holder in that tray (sim command tray_burn); burnt bread leaves his share. Throws when his share holds less bread than that. Mutates the shares and sends the command.
   * @param {{x: number, y: number, z: number}} cell @param {number} person @param {"dough"|"bread"} item @param {number} qty - whole units
   * @example desk.trayBurn({x: 4, y: 40, z: 9}, 7, "bread", 2) // 2 loaves of 7 are 2 burnt loaves in the tray
   */
  trayBurn(cell, person, item, qty) {
    const mine = this.trayShareOf(cell, person), lots = this.nearShareOf(cellKey(cell), person), change = (burnt, from) => { if (item === "bread") mine.set("bread", mine.get("bread") - from * qty); else lots.set("dough", (lots.get("dough") ?? 0) - from * qty); lots.set("burnt_loaf", (lots.get("burnt_loaf") ?? 0) + burnt * qty); };
    if (item === "bread" && (mine.get("bread") ?? 0) < qty) throw new Error(`frontier packs: person ${person} burns ${qty} bread but his share of the tray at ${cellKey(cell)} holds ${mine.get("bread") ?? 0}`);
    change(1, 1); // the burnt loaves lie in the tray, his
    this.sendBooked({kind: "tray_burn", person, item, qty, cell: cellKey(cell)}, () => change(-1, -1)); // kernel24: a refused burn gives the share back
  }

  /** Query. The lots of near items (item key -> units) `person` holds in the shared crate or tray at cell key `key`, made empty when he has none yet. */
  nearShareOf(key, person) {
    const crate = this.nearShares.get(key) ?? this.nearShares.set(key, new Map()).get(key);
    return crate.get(person) ?? crate.set(person, new Map()).get(person);
  }

  /** Query. The share (good -> units) of `person` in the registered shared crate at `cell`, made empty when he has none yet. Throws when the cell is no registered shared crate. */
  trayShareOf(cell, person) {
    const shares = this.sharedCrates.get(cellKey(cell));
    if (!shares) throw new Error(`frontier packs: the tray at ${cellKey(cell)} is no registered shared crate (registerSharedCrate first)`);
    return shares.get(person) ?? shares.set(person, new Map()).get(person);
  }

  /**
   * Command. Hears one change of a watched pack (inventory.js tap): items of a sim good gained or lost at `place`. Other items are not goods and are ignored. A change with no place, an unknown place, or a loss of more than the desk was told throws.
   * @param {object} inv - the pack @param {number} id - item id @param {number} delta - above 0 gained, below 0 lost @param {string|object|undefined} place
   */
  report(inv, id, delta, place) {
    if (place?.make) return this.reportMake(inv, id, delta, place.make);
    if (place?.placed || place?.broke) return this.reportBlock(inv, id, delta, place);
    if (this.keyOf(id)) return this.reportNear(inv, this.keyOf(id), delta, place);
    const good = this.goodOf(id);
    if (!good || place === STALL_PLACE) return;
    const me = this.watched.get(inv), units = Math.abs(delta);
    if (place === undefined && delta < 0 && KIT_ID.has(id)) place = "used"; // a worn-out trade tool (Inventory.tap from the tool break): the tool is used up
    const fail = why => { throw new Error(`frontier packs: ${why} (${delta > 0 ? "+" : ""}${delta} ${good}, person ${me.person}, place ${JSON.stringify(place)})`); };
    const bump = (who, d) => who.told.set(good, (who.told.get(good) ?? 0) + d);
    if (place?.shared) return this.reportShared(me, good, delta, place.shared, fail, bump);
    if (place?.give) {
      const [from, to] = place.give.map(i => this.watched.get(i));
      if (!from || !to) fail("a hand-over needs both packs watched (the player or a stranger has no sim pack)");
      if (delta > 0) return; // the giver's side sends the command
      if (from.told.get(good) < units) fail("the giver's pack holds less of it than the sim was told (kit items have no sim record)");
      this.send({kind: "pack_give", person: from.person, to: to.person, good, qty: units, at: atOf(from)});
      bump(from, -units); bump(to, units);
      return;
    }
    if (delta > 0) {
      if (place?.other !== undefined) { this.send({kind: "pack_up", person: me.person, good, qty: units, from: "other", owner: place.other, theft: place.theft, at: atOf(me)}); bump(me, units); return; }
      if (place?.estate !== undefined) { this.send({kind: "pack_up", person: me.person, good, qty: units, from: "estate", dead: place.estate, at: atOf(me)}); bump(me, units); return; } // goods that lay beside a dead person (actor.collect): an heir takes his own, anyone else takes from the heir without consent (v9/packs.js viaEstate)
      if (!FROM.includes(place)) fail("a pack gain needs a place the sim knows: " + FROM.join(", "));
      this.send({kind: "pack_up", person: me.person, good, qty: units, from: place, at: atOf(me)}); bump(me, units);
    } else {
      if (place?.other !== undefined) { if ((me.told.get(good) ?? 0) < units) fail("the pack holds less of it than the sim was told (kit items have no sim record)"); this.send({kind: "pack_down", person: me.person, good, qty: units, to: "other", owner: place.other, at: atOf(me)}); bump(me, -units); return; }
      if (place?.eaten !== undefined) { if ((me.told.get(good) ?? 0) < units) fail("the pack holds less of it than the sim was told (kit items have no sim record)"); this.send({kind: "pack_down", person: me.person, good, qty: units, to: "eaten", eater: place.eaten, at: atOf(me)}); bump(me, -units); return; } // a meal of the household: the sim credits the eater's meals
      if (!TO.includes(place)) fail("a pack loss needs a place the sim knows: " + TO.join(", "));
      if ((me.told.get(good) ?? 0) < units) fail("the pack holds less of it than the sim was told (kit items have no sim record)");
      this.sendBooked({kind: "pack_down", person: me.person, good, qty: units, to: place, ...(place === "store" ? this.crateFlags(me) : {}), at: atOf(me)}, () => bump(me, units)); bump(me, -units); // kernel24: a refused put gives his told count back (the sim's pack still holds the goods). crate: a put into a crate (v9/packs.js packDown refuses it from a person the sim does not mark near_eat)
    }
  }
}
