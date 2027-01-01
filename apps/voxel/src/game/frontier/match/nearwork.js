/**
 * Near work (kernel8): the near town's bodies make the goods of their trade and the sim's day step does not. Sends the sim command near_work (v9/packs.js nearWorkCmd, switch ID.v9.nearWork) for each person whose body has a REAL errand
 * for their trade, and takes the mark off again when the town goes far (the far rule makes goods again at the next far step).
 * Glossary: real errand = the trade's work is done with the player's verbs by the body (a farmer's FieldWork field, a woodcutter's felling errand), its output carried to the crate by the pack desk (ledger source work near);
 * far-made = the sim's own made event for the person. Trades with a real errand here: WORK_ERRANDS. Every other trade stays far-made (the sim makes its goods): hunter, miner, quarrier, gatherer, fisher and the crafts, until their errands run near. The baker is listed too (bakerwork.js: he bakes the wheat of his store).
 */

import {JOBS, Q} from "../v9/data.js";
import {FOOD_MAX} from "../v9/bodyhunger.js";
import {START_SATURATION} from "../../saturation.js";
import {blocks} from "../../blocks.js";
import {housePlaces} from "../world/places.js";

/**
 * Pure function. Units of goods by trade from ledger events: "far" = the sim's own `made` events (source work, detail = the job) for people of town `town`; "near" = what bodies took from the near sources (pack_up from work or water near), by the person's job.
 * @param {object[]} events @param {object} w @param {number} town @param {(person: object|null) => boolean} [only] - keep only events of the people this accepts
 * @returns {{far: Object<string, number>, near: Object<string, number>}} job -> whole units
 * @example tradeOutput([{kind: "made", qty: "g:grain", amount: 300, from: "src:work:farmer/src:work:farmer", to: "p5/p5"}], w, 2) // {far: {farmer: 3}, near: {}} when person 5 lives in town 2
 */
export function tradeOutput(events, w, town, only = () => true) {
  const far = {}, near = {}, add = (out, job, e) => { out[job] = (out[job] ?? 0) + e.amount / Q; };
  const person = to => { const m = /^(?:pack|p|l\d+:)(\d+)/.exec(to); return m ? w.npcs[+m[1]] : null; };
  for (const e of events) {
    if (!e.qty.startsWith("g:")) continue;
    const who = person(e.to);
    if (!only(who)) continue;
    if (e.kind === "made" && who?.town === town) add(far, e.from.split(":")[2].split("/")[0], e);
    else if (e.kind === "pack_up" && /^src:(work|water):near/.test(e.from) && who?.town === town) add(near, JOBS[who.job] ?? "idle", e);
  }
  return {far, near};
}

/**
 * Query. Whether a pit worker's body digs for real: the actor layer runs his job (pitdig.js) and he stands at a work lot of his trade, so his ore and rubble come from the rock and the sim must not make them too.
 * @param {object} head @param {object} e - entry @param {string} job @returns {boolean}
 * @example pitErrand(head, minerEntry, "miner") // true once rt.actors.enable(true, ["miner"]) and his lot is a pit
 */
const pitErrand = (head, e, job) => !!head.rt.actors?.converted(job) && e.places?.workLot?.kind === `workplace:${job}`;

/** Trade -> whether this head town's body works it for real (an errand that carries the goods to the person's crate). Not approved by the owner (the trade list is what runs near today). */
export const WORK_ERRANDS = {
  farmer: (head, e) => !!head.rt.fieldwork?.works(e),
  woodcutter: (head, e) => !!head.rt.actors?.converted("woodcutter") && e.places?.workLot?.kind === "workplace:woodcutter",
  miner: (head, e) => pitErrand(head, e, "miner"),
  quarrier: (head, e) => pitErrand(head, e, "quarrier"),
  hunter: (head, e) => !!head.rt.actors?.converted("hunter"), // huntrun.js (switch hunt, v9/hunt.js): his body hunts, so the sim makes no chop and no hide for him; no kit is given (the hunter buys his bow and arrows as sim goods)
  baker: (head, e) =>!!head.rt.shoppingOn && !!head.rt.bakers && !!e.places?.homeLot && !!head.rt.bakes.ovenFor(e), // bakerwork.js: he draws the wheat of his store and bakes it at a kiln (his workshop's, or the town's common one)
};

/**
 * Query. The entries of a head town whose body has a real errand for its trade now.
 * @param {object} head @param {string[]} [trades] - limit to these trades (default every trade of WORK_ERRANDS)
 * @returns {object[]} entries
 * @example nearWorkers(head, ["farmer"]).length // 11
 */
export function nearWorkers(head, trades = Object.keys(WORK_ERRANDS)) {
  return head.entries.filter(e => trades.includes(e.person.job) && WORK_ERRANDS[e.person.job]?.(head, e));
}

/**
 * Command (sim commands). Marks the people with a real errand (nearWorkers) as worked by their bodies: the sim makes none of their trade's goods. Returns the person ids marked.
 * @param {object} head @param {string[]} [trades] @returns {Promise<number[]>}
 * @example await markNearWork(head, ["farmer", "woodcutter"]) // [5, 9, 12]
 */
export async function markNearWork(head, trades) {
  const ids = nearWorkers(head, trades).map(e => e.person.id).filter(id => head.sim.world.nearWorkers?.[id] === undefined);
  for (const person of ids) await head.rt.sim.command({kind: "near_work", person, on: true});
  return ids;
}

/**
 * Command (sim commands). Takes the mark off the people given (the town goes far: the sim makes their goods again).
 * @param {object} head @param {number[]} ids @returns {Promise<void>}
 * @example await unmarkNearWork(head, [5, 9, 12])
 */
export async function unmarkNearWork(head, ids) {
  for (const person of ids) if (head.sim.world.npcs[person].alive) await head.rt.sim.command({kind: "near_work", person, on: false});
}

/**
 * Query. The person ids of the households (people of the same home) of the given people: a household's food has one place, so all of its members are eaten by their bodies together (switch nearEat).
 * @param {object} head @param {number[]} ids @returns {number[]}
 * @example householdIds(head, [5]) // [5, 6, 31]: the farmer and the two others of their house
 */
export function householdIds(head, ids) {
  const homes = new Set(head.entries.filter(e => ids.includes(e.person.id)).map(e => e.places?.home));
  return head.entries.filter(e => homes.has(e.places?.home)).map(e => e.person.id);
}

/**
 * Command (sim commands). Marks the whole households of the given people as eaten by their bodies (near_eat): the sim feeds them nothing, their food is the house crate. Near to far is unmarkNearEat; the crate's food is already their stores.
 * @param {object} head @param {number[]} ids people whose households are marked @returns {Promise<number[]>} the person ids marked
 * @example await markNearEat(head, marked) // [5, 6, 31]
 */
export async function markNearEat(head, ids) {
  const all = householdIds(head, ids).filter(id => !head.sim.world.nearEaters?.[id]);
  for (const person of all) await head.rt.sim.command({kind: "near_eat", person, on: true});
  return all;
}

/**
 * Command (sim commands). Takes the near_eat mark off the people given (the town goes far: the sim feeds them again, from their stores).
 * @param {object} head @param {number[]} ids
 * @example await unmarkNearEat(head, [5, 6, 31])
 */
export async function unmarkNearEat(head, ids) {
  for (const person of ids) if (head.sim.world.npcs[person].alive) await head.rt.sim.command({kind: "near_eat", person, on: false});
}

/**
 * Query (kernel13; not approved by the owner). The cell where a house lot's food is kept as real items, and the words when that is not the larder. Main's ruling: food lives in the LARDER and tools in the tool cell; while the larder is not a container block (the painter makes it a counter) the food
 * is kept in the tool cell (the cell the shopper stows in), and the words say so. A house with neither a container larder nor a container tool cell has no crate: cell null.
 * @param {object} rt the runtime @param {object} lot a house lot @returns {{cell: {x: number, y: number, z: number}|null, words: string|null}}
 * @example foodCellOf(rt, entry.places.homeLot) // {cell: {x: 86, y: 41, z: 470}, words: "the larder is a Oak Counter, not a container: the food is kept in the tool crate"}
 */
export function foodCellOf(rt, lot) {
  const places = housePlaces(lot), cellOf = p => ({x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z)}), kindAt = c => blocks[rt.g.world.getBlock(c.x, c.y, c.z)], larder = cellOf(places.food), tool = cellOf(places.tool);
  if (kindAt(larder)?.container) return {cell: larder, words: null};
  const why = `the larder is ${kindAt(larder)?.name ?? "nothing"} at ${larder.x},${larder.y},${larder.z}, not a container`;
  return kindAt(tool)?.container ? {cell: tool, words: `${why}: the food is kept in the tool crate`} : {cell: null, words: `${why}, and the tool cell is ${kindAt(tool)?.name ?? "nothing"}: no crate, the food stays in the sim's store`};
}

/**
 * Command (memo: mutates rt.lotObjects once per lot). The one lot object of a house, by its corner: a town plan made again (entries are rebuilt when the plan changes) holds new lot objects for the same houses, and rt.unstocked is keyed by lot object, so a remembered house
 * would never be found again and stay waiting for good (farm10; not approved by the owner).
 * @param {object} rt @param {{x0: number, z0: number}} lot @returns {object} the first lot object seen at that corner
 * @example canonLot(rt, {x0: 4, z0: 9}) === canonLot(rt, {x0: 4, z0: 9}) // true: the second object is the first
 */
export function canonLot(rt, lot) {
  const seen = rt.lotObjects ??= new Map(), key = `${lot.x0},${lot.z0}`;
  if (!seen.has(key)) seen.set(key, lot);
  return seen.get(key);
}

/**
 * Command (sim command crate_stock, crate items). The households of the people `ids` (null: everyone with a body) have their food as real items in their house crate: each person's store is his share (PackDesk.stockHouse), the difference to what the share holds put in. Idempotent. Call it BEFORE the people are marked
 * near_eat, and every new game day for the marked: the sim's day step puts what it makes (a far-made trade, a garden) in the stores, and that arrives in the crate here. The words of a house whose food is not in the larder go to rt.shop.said (once per call).
 * @param {object} rt the runtime @param {Set<number>|null} [ids]
 * @returns {Promise<{stocked: number, arrived: Array<{person: number, good: string, units: number}>, overflow: Array<{person: number, good: string, units: number}>}>} stocked: houses that have a crate; arrived: everything put in (at the first call: the starting food; at a later day: what the sim far-made for a near household)
 * @example await stockHouses(rt, new Set([5, 6])) // {stocked: 1, arrived: [{person: 5, good: "grain", units: 4}]}
 */
export async function stockHouses(rt, ids = null) {
  const lots = new Map(), arrived = [], overflow = [], inherited = [], orphaned = [];
  for (const e of rt.avatars.entries.values()) if (e.places?.homeLot && (!ids || ids.has(e.person.id))) { const lot = canonLot(rt, e.places.homeLot); lots.set(lot, [...(lots.get(lot) ?? []), e]); }
  let stocked = 0;
  const town = [...lots.values()][0]?.[0].town.id, crates = town === undefined ? {passed: [], dropped: [], lost: [], sent: []} : await rt.packs.passCrates(town); // kernel13: a crate of an owner who died or left passes before the bodies act (PackDesk.passCrates)
  const stockOne = async ([lot, entries]) => { // kernel23: every house is stocked in the same worker round trip, and a house whose books drifted is thrown loud AFTER the others are done (below), never in place of them
    const {cell, words} = foodCellOf(rt, lot);
    const waiting = (rt.unstocked ??= new Map()).has(lot); // farm9: a house with no crate yet is remembered (rt.unstocked: lot -> person ids), said once, and stocked when its container is placed
    if (words && !(waiting && !cell)) rt.shop?.said.push(`${entries[0].person.name}'s house: ${words}`);
    if (!cell) { rt.unstocked.set(lot, new Set([...(rt.unstocked.get(lot) ?? []), ...entries.map(e => e.person.id)])); return; }
    if (waiting) { rt.unstocked.delete(lot); rt.shop?.said.push(`${entries[0].person.name}'s house: now stocked: a container is there at ${cell.x},${cell.y},${cell.z}`); }
    const done = await rt.packs.stockHouse(cell, entries.map(e => e.person.id), entries[0].town.id);
    arrived.push(...done.arrived); overflow.push(...done.overflow); inherited.push(...done.inherited); orphaned.push(...done.orphaned);
    for (const o of done.overflow) rt.shop?.said.push(`${entries.find(e => e.person.id === o.person).person.name}: ${o.units} ${o.good} do not fit the larder and stay in the sim's store`);
    stocked++;
  };
  const results = await Promise.allSettled([...lots].map(stockOne));
  for (const result of results) if (result.status === "rejected") throw result.reason; // the first house that failed, after every other house has been stocked
  return {stocked, arrived, overflow, inherited, orphaned, passed: crates.passed, dropped: crates.dropped, lost: crates.lost, sent: crates.sent};
}

/**
 * Command (farm9; not approved by the owner; stockHouses, sim commands). Stocks the houses remembered in rt.unstocked whose larder or tool cell has become a container since, for the people of them still marked near_eat (`eating`); a house nobody eats at any more is forgotten. A house still without a container stays remembered, and nothing is said again.
 * @param {object} rt @param {Set<number>} eating the near_eat marked ids
 * @returns {Promise<{arrived: Array<{person: number, good: string, units: number}>}>} what was put in ([] when no house became ready)
 * @example await stockWaiting(rt, rt.nearMarks.eat) // {arrived: [{person: 5, good: "grain", units: 4}]}
 */
export async function stockWaiting(rt, eating) {
  const ready = new Set();
  for (const [lot, ids] of rt.unstocked ?? []) {
    const here = new Set([...ids].filter(id => eating.has(id)));
    if (!here.size) { rt.unstocked.delete(lot); continue; }
    if (foodCellOf(rt, lot).cell) for (const id of here) ready.add(id);
  }
  return ready.size ? stockHouses(rt, ready) : {arrived: []};
}

// ---- The real caller (kernel10, job 3; not approved by the owner): the GAME marks a person when he gets a body and unmarks him when the body is gone. Uses only sim commands (the page's sim runs in a worker).
/** The hunger points of the body's bar (actor.js HUNGER_MAX); the food pool is that plus the saturation buffer (FOOD_MAX 25 = 20 + 5). */
const BAR_HUNGER = FOOD_MAX - START_SATURATION;

/**
 * Pure function. The food pool (0..FOOD_MAX, the sim's n.food) of a body's bar: hunger plus saturation.
 * @param {{hunger: number, saturation: number}} bar
 * @example barToFood({hunger: 20, saturation: 5}) // 25
 * @example barToFood({hunger: 12, saturation: 0}) // 12
 */
export const barToFood = bar => Math.min(FOOD_MAX, bar.hunger + bar.saturation);

/**
 * Pure function. The bar of a food pool: hunger fills first, the rest is saturation (the inverse of barToFood).
 * @example foodToBar(25) // {hunger: 20, saturation: 5}
 * @example foodToBar(12) // {hunger: 12, saturation: 0}
 * @example foodToBar(22.5) // {hunger: 20, saturation: 2.5}
 */
export const foodToBar = food => { const hunger = Math.min(BAR_HUNGER, food); return {hunger, saturation: food - hunger}; };

/**
 * Pure function. What to send to bring the marks from `have` to `want`: the ids to mark on and the ids to take off.
 * @param {Set<number>} want @param {Set<number>} have
 * @example diffMarks(new Set([1, 2]), new Set([2, 3])) // {on: [1], off: [3]}
 */
export const diffMarks = (want, have) => ({on: [...want].filter(id => !have.has(id)), off: [...have].filter(id => !want.has(id))});

/**
 * Pure function. The ids of the persons the event log says died (events of kind "died": actors[0] is the dead).
 * @param {Array<{kind: string, actors?: number[]}>} events
 * @returns {Set<number>}
 * @example diedIds([{kind: "born", actors: [1]}, {kind: "died", actors: [7]}]) // Set {7}
 */
export const diedIds = events => new Set(events.filter(ev => ev.kind === "died").map(ev => ev.actors?.[0]));

/**
 * Command (kernel15; not approved by the owner). The runtime's near-marks state, made on first use: the one object the page (runtime.js syncNear) and the near harness (neartown.js runNearDays) both pass to syncNearMarks and the desks read (rt.nearMarks). Mutates `rt.nearMarks` once.
 * @param {object} rt @returns {{work: Set<number>, eat: Set<number>, day: number}}
 * @example nearMarksOf(rt) // {work: Set {}, eat: Set {}, day: -1}; the same object every call
 */
export const nearMarksOf = rt => rt.nearMarks ??= {work: new Set(), eat: new Set(), day: -1};

/**
 * Query. The people who should be marked now: `work` = bodies with a real errand for their trade (nearWorkers), `eat` = every member of a household in which anyone has a body (a household's food has one place: its crate, eaten by the bodies; grouped by town: the home number is a town's own).
 * @param {object} rt the runtime (rt.avatars.entries, rt.fieldwork, rt.actors) @returns {{work: Set<number>, eat: Set<number>}}
 * @example wantedMarks(rt) // {work: Set {5, 9}, eat: Set {5, 6, 9, 31}}
 */
export function wantedMarks(rt) {
  const entries = [...rt.avatars.entries.values()], work = new Set(nearWorkers({entries, rt}).filter(e => e.mob).map(e => e.person.id)), eat = new Set();
  for (const town of new Set(entries.map(e => e.town.id))) {
    const here = entries.filter(e => e.town.id === town);
    for (const id of householdIds({entries: here, rt}, here.filter(e => e.mob).map(e => e.person.id))) eat.add(id);
  }
  return {work, eat};
}

/**
 * Command (sim commands, async). Brings the sim's marks to what wantedMarks says, and keeps the sim's food pool of the eaten people the BODY's. state = {work: Set, eat: Set, day} kept by the caller (rt.nearMarks).
 * Mark eat on: the sim's pool is read (near_food with no food) and the body's bar starts from it when the entry has none yet (e.bar), then near_eat on. Mark eat off: the body's bar is sent (near_food) BEFORE near_eat off. Each new game day the bars of all marked people are sent. People who died are dropped from `state` (the sim cleared their marks at the death).
 * Mark work: near_work on/off. One call at a time (the caller guards it); a refused command throws and the state keeps what was done.
 * @param {object} rt the runtime: rt.sim.command, rt.avatars.entries, rt.state.people (living people by town), rt.state.snap.day
 * @param {{work: Set<number>, eat: Set<number>, day: number}} state
 * @returns {Promise<{on: number, off: number}>} how many marks were sent on and off
 * @example await syncNearMarks(rt, rt.nearMarks ??= {work: new Set(), eat: new Set(), day: -1}) // {on: 4, off: 0}
 */
export async function syncNearMarks(rt, state) {
  rt.nearMarks ??= state; // kernel15: the state the readers (bakerwork.js worksBread) look at is the one this sync keeps
  const cmd = c => rt.sim.command(c), want = wantedMarks(rt), entryOf = id => rt.avatars.entries.get(id), died = diedIds(rt.events);
  const alive = new Set(Object.values(rt.state.people).flat().map(p => p.id).filter(id => !died.has(id) && !entryOf(id)?.dying)); // the snapshot of the living lags the sim: a person the event log says died, or whose body is dying, is dead; the sim cleared his marks and refuses near_food / near_eat / near_work for him (no mark is sent: his near things go by the estate rules)
  for (const set of [state.work, state.eat]) for (const id of [...set]) if (!alive.has(id)) set.delete(id);
  const pushOf = id => { const e = entryOf(id); return e?.bar ? [{kind: "near_food", person: id, food: barToFood(e.bar)}] : []; }; // the commands that set the sim's food pool of a person from his body's bar
  let on = 0, off = 0;
  const eat = diffMarks(new Set([...want.eat].filter(id => alive.has(id))), state.eat), work = diffMarks(new Set([...want.work].filter(id => alive.has(id))), state.work);
  // kernel23/24: THE MARKS GO FIRST, ALL IN ONE BATCH COMMAND (the page's answers are late, about 78 game s each: one command per person took hours of game time, and the people with a body put into crates unmarked and the sim refused them), and the stocking comes after them: a house that fails to stock must not keep the others unmarked
  const list = [], reads = []; // reads: [id, index in list] of the sim's food pool of a person who has no bar yet
  for (const id of eat.on) { if (entryOf(id) && !entryOf(id).bar) { reads.push([id, list.length]); list.push({kind: "near_food", person: id}); } list.push({kind: "near_eat", person: id, on: true}, ...pushOf(id)); } // kernel14: the body's bar is pushed at once, so the far's hunger of him is derived from it from the first moment (v9/packs.js deriveHunger); with no bar yet the bar starts from the sim's pool (read before the mark)
  for (const id of eat.off) list.push(...pushOf(id), {kind: "near_eat", person: id, on: false});
  for (const id of work.on) list.push({kind: "near_work", person: id, on: true});
  for (const id of work.off) list.push({kind: "near_work", person: id, on: false});
  const answers = list.length ? await cmd({kind: "batch", list}) : [];
  for (const [id, at] of reads) entryOf(id).bar = foodToBar(answers[at].food);
  for (const id of eat.on) { state.eat.add(id); on++; }
  for (const id of eat.off) { rt.packs?.releaseShares(id); state.eat.delete(id); off++; } // kernel13: the far feeds and bakes from his store again: the crate items of his share go back to the store alone, or the sim draws units whose items still lie in a crate
  for (const id of work.on) { state.work.add(id); on++; }
  for (const id of work.off) { state.work.delete(id); off++; }
  if (eat.on.length) (state.entryStock ??= []).push(...(await stockHouses(rt, new Set(eat.on))).arrived); // kernel13: the household food becomes real crate items (state.entryStock: the starting food put in); kernel23: after the marks, and a nearCrate store is not drawn by the sim once he is marked
  (state.entryStock ??= []).push(...(await stockWaiting(rt, state.eat)).arrived); // farm9: every look, a house whose container was placed since gets its store at once (not only at the day end)
  const day = rt.state.snap?.day;
  if (day !== undefined && day !== state.day) { if (state.eat.size) { const stocked = await stockHouses(rt, state.eat); (state.farMade ??= []).push({day, arrived: stocked.arrived, overflow: stocked.overflow, orphaned: stocked.orphaned}); } const pushes = [...state.eat].flatMap(pushOf); if (pushes.length) await cmd({kind: "batch", list: pushes}); state.day = day; } // a new day: what the sim put in the stores of the marked arrives in their crates
  return {on, off};
}
