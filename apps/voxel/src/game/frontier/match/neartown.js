/**
 * A v9 town played NEAR, in node, with the market desks of the real runtime wired: a real far v9 sim at year ~100, the real block world of its plan, real bodies on those blocks, and the stall desk, pack desk, shop desk and sell desk
 * of world/runtime.js on a stand-in runtime (the day's duties "stall", "shop" and "stow" added as runtime.js adds them). This is what the near-town day of kernel7 and the market live checks run on: build ONE with makeNearTown, play with runNearDays.
 * Glossary: near town = a town whose people have bodies, so its sales are packs and coins between real inventories (the sim books each by a command) and not aggregate numbers; command log = every sim command with its answer or its error,
 * in order (head.commandLog); player = the stand-in for the person at the keyboard (head.player: a pack and an eye), kept far away unless a check stands it next to someone.
 */
import {iterations} from "../index.js";
import fs from "node:fs";
import {ID, applySwitches} from "../v9/data.js";
import {DEMO} from "../world/age.js";
import {flatPlanOf} from "../world/flatplan.js";
import {createFrontierTerrainOfPlan} from "../world/terrain.js";
import {Inventory} from "../../inventory.js";
import {CONTAINER_SLOTS} from "../../blockwork.js";
import {StallDesk, hasStalls} from "../world/stallsale.js";
import {PackDesk, hasPacks} from "../world/packdesk.js";
import {ShopDesk, hasShopping} from "../world/stallbuy.js";
import {UnfedDesk} from "../world/day/unfed.js";
import {BakeDesk} from "../world/homebake.js";
import {BakerDesk} from "../world/bakerwork.js";
import {SellDesk, hasSelling} from "../world/stallsell.js";
import {hasTabs} from "../world/tabdesk.js";
import {addMarketDuties} from "../world/stallduty.js";
import {mendDuty} from "../world/mendduty.js";
import {burialDuty} from "../world/burial.js";
import {makeHeadTown, FAR_AWAY, dropBody} from "./headtown.js";
import {addFieldWork, tickField} from "./fieldhead.js";
import {newDay, tickPerson, newRecord, TICK} from "./embody.js";
import {stockHouses, syncNearMarks, nearMarksOf} from "./nearwork.js";
import {setDaylight} from "./daycycle.js";
import {kilnFire, tickKilnFire} from "../../actor/kilnfire.js";

/** The v9 switches a near town needs (stallSync and packs: the stall and the pack commands; market on and stores on as the demo sim has them; the ledger off for speed). Set by makeNearTown. Not approved by the owner (the demo's own list is v9demo's). */
export const NEAR_SWITCHES = {ledger: 0, homeKeep: 0 /* off until demosettings.js SWITCH_BASE turns it on (the page far spec bundle); rig and page must run the same switches */, stallSync: 1, packs: 1, nearWork: 1, nearEat: 1, nearSpoil: 1, nearCrate: 1}; // nearWork (kernel8): the command near_work exists; it changes nothing until a check sends it (match/nearwork.js)
/** The seed of the near town's sim when none is given. */
export const NEAR_SEED = DEMO.seed;
/** The height of the player's eye above their feet (blocks): the stand-in player's eye is this above the spot they stand at. */
const EYE_HEIGHT = 1.6;

/**
 * Command (sets ID.v9 and ID.market switches). Applies NEAR_SWITCHES to the v9 data module. Must run before the sim is made.
 * @example setNearSwitches() // ID.v9.stallSync === 1
 */
function setNearSwitches(over = {}) {
  Object.assign(ID.v9, NEAR_SWITCHES, over);
  kilnFire.enabled = !!ID.v9.kilnFire; // the actors' kilns follow the switch (actor/kilnfire.js)
  ID.market.on = 1; ID.market.stores = 1;
}

/**
 * Pure function. The switch string a run was asked for: `spec` is a switch string itself (it holds "=": "noSpoil=1,farmField=1") or the path of a file that holds one. A path that is not there, a file with no string in it, or an empty value is an error, never "no switches".
 * @param {string} spec @param {(path: string) => string | null} read - reads a file's text, null when the file is not there
 * @returns {string} the switch string
 * @example switchStringOf("noSpoil=1,farmField=1", () => null) // "noSpoil=1,farmField=1"
 * @example switchStringOf("far.txt", () => "noSpoil=1\n") // "noSpoil=1"
 * @example switchStringOf("missing.txt", () => null) // throws "switch file not found: missing.txt"
 */
export function switchStringOf(spec, read) {
  if (spec.includes("=")) return spec.trim();
  const text = read(spec);
  if (text === null) throw new Error("switch file not found: " + spec);
  if (!text.trim().includes("=")) throw new Error("switch file holds no switch string: " + spec);
  return text.trim();
}

/**
 * Command (reads a file, sets ID.v9 and GOOD through applySwitches, prints one line). Applies the far-arm switch string the run was asked for and prints it, so the top of every run log says which switches the run had. An unset `spec` prints "none" (a run with no far switches is asked for by not setting it); an empty or unreadable one throws (switchStringOf).
 * @param {string | undefined} spec the value of the run's switch variable (NEAR_FAR): a switch string or the path of a file holding one @param {string} [name] the variable's name for the log line
 * @returns {string} the applied switch string ("" when none was asked for)
 */
export function applyFarSwitches(spec, name = "NEAR_FAR") {
  if (spec === undefined) { console.log(`  far switches (${name}): none (unset)`); return ""; }
  const string = switchStringOf(spec, path => fs.existsSync(path) ? fs.readFileSync(path, "utf8") : null);
  applySwitches(string);
  console.log(`  far switches (${name}): ${string}`);
  return string;
}

/**
 * Command. Puts the runtime's own getters on the stand-in runtime: stallsOn, shoppingOn, sellingOn, packsOn from `state.capabilities`, exactly as FrontierRuntime (world/runtime.js) has them. Mutates `rt`.
 * @param {object} rt
 */
function addCapabilityGetters(rt) {
  const caps = () => rt.state?.capabilities;
  Object.defineProperties(rt, {
    stallsOn: {get: () => hasStalls(caps())},
    packsOn: {get: () => hasPacks(caps())},
    shoppingOn: {get: () => hasStalls(caps()) && hasShopping(caps()) && hasPacks(caps())},
    sellingOn: {get: () => hasStalls(caps()) && hasShopping(caps()) && hasPacks(caps()) && hasSelling(caps())},
    tabsOn: {get: () => hasTabs(caps())},
  });
}

/**
 * Command. The sim of the stand-in runtime: `command` runs the sim's command at once (a worker would answer later; the order is the same) and writes it to the command log with its answer or its error, which still goes up to the caller.
 * @param {object} head @returns {{busy: boolean, command: Function}}
 */
function makeSimStandIn(head, latency = 0) {
  const log = head.commandLog = [];
  head.lateAnswers = [];
  return {busy: false, async command(cmd) {
    const row = {clock: head.rt.clock, cmd};
    log.push(row);
    let value;
    try { value = row.answer = head.sim.command(cmd); } catch (error) { row.error = error.message; throw error; }
    if (!latency) return value;
    return new Promise(resolve => head.lateAnswers.push({due: head.rt.clock + latency / head.rt.g.ages.daySeconds, answer: () => resolve(value)})); // the worker ran the command at once; its answer comes `latency` game seconds later (the page's round trip: the world goes on meanwhile)
  }};
}

/**
 * Command. Gives out the answers of the sim commands that are due (all of them when `all`): the stand-in sim's answers are late by simLatency (makeNearTown). Mutates head.lateAnswers.
 * @param {object} head @param {boolean} [all]
 */
function answerLate(head, all = false) {
  const due = head.lateAnswers.filter(a => all || a.due <= head.rt.clock + 1e-9);
  head.lateAnswers = head.lateAnswers.filter(a => !due.includes(a));
  for (const a of due) a.answer();
}

/**
 * Command (makes a sim, steps it to year 100: some minutes). A near town: the v9 sim at the demo's year, its year plan on flat ground, the head town of the chosen town (the biggest by population when none is named) with the
 * work view, emergent days on for everyone, and the stall, pack, shop and sell desks and the three duties of runtime.js on it. The player stands far away with an empty pack.
 * @param {{seed?: string, townId?: number, years?: number, sim?: object, farming?: boolean, standing?: boolean, switches?: object, simLatency?: number}} [options] switches: replace NEAR_SWITCHES values; standing: put the far crop on the near fields (putStandingCrops; needs farming and farmField); simLatency: game seconds a sim command answers late (0: at once; the page's worker answers later and the world goes on; use with runNearDays overlap), sim: an already stepped v9 sim made after the switches (NEAR_SWITCHES) were set farming: the farmers work real fields (fieldhead.js addFieldWork; tickField each tick)
 * @returns {object} head, as makeHeadTown, plus: commandLog, player {inv, stand(x, y, z)}, desks on head.rt (stalls, packs, shop, sells)
 * @example (await makeNearTown()).rt.shoppingOn // true
 */
export async function makeNearTown({seed = NEAR_SEED, townId, years = DEMO.years, sim: given, farming = false, errands = [], builders = false, standing = false, switches = {}, simLatency = 0} = {}) {
  setNearSwitches(switches); // switches: values that replace NEAR_SWITCHES (a table run with nearSpoil 0)
  globalThis.__frontierActors = errands.length ? errands : undefined; // kernel8: the jobs worked by the actor layer's errands (actorwork.js reads this once, when the runtime is made, before the villagers are)
  const sim = given ?? iterations.v9.create(seed);
  if (!given) sim.step(years * sim.snapshot().daysPerYear);
  const snap = sim.snapshot(), plan = flatPlanOf(snap), pop = id => snap.towns.find(t => t.id === id)?.pop ?? 0;
  const id = townId ?? [...plan.towns].sort((a, b) => pop(b.id) - pop(a.id))[0].id;
  const terrain = createFrontierTerrainOfPlan("age:frontier:v9", plan);
  const head = makeHeadTown({simId: "v9", townId: id, sim, terrain, work: true, builders}), {rt} = head;
  if (farming) addFieldWork(head); // kernel7: the farmers work real fields (fieldhead.js: real crops, drops, the FieldWork); before the lines below, which set the crates and the drops of this town
  head.av.emergent.enable(true, "all");
  rt.g.inventory = new Inventory(); head.dropped = []; rt.g.drop = (key, n, x, y, z) => head.dropped.push({key, n, x, y, z}); // a keeper who died with a stall open drops its pack (stallsale.js closeStall)
  rt.g.player.eye = [FAR_AWAY, EYE_HEIGHT, FAR_AWAY];
  head.player = {inv: rt.g.inventory, stand(x, y, z) { rt.g.player.body = {x, y, z}; rt.g.player.eye = [x, y + EYE_HEIGHT, z]; }};
  rt.g.containers = new Map(); rt.g.crateSlots = (x, y, z) => { const key = `${x},${y},${z}`; if (!rt.g.containers.has(key)) rt.g.containers.set(key, Array(CONTAINER_SLOTS).fill(null)); return rt.g.containers.get(key); }; // the game's crates (game.js crateSlots) without loot: an empty crate nobody opened
  rt.sim = makeSimStandIn(head, simLatency);
  addCapabilityGetters(rt);
  rt.actors.enabled = true;
  rt.packs = new PackDesk(rt); rt.stalls = new StallDesk(rt); rt.shop = new ShopDesk(rt); rt.sells = new SellDesk(rt); rt.bakes = new BakeDesk(rt); rt.bakers = new BakerDesk(rt);
  rt.unfed = new UnfedDesk(rt); addMarketDuties(rt, {shopping: true, stalls: true}); // the same order as runtime.js (stallduty.js: errands before the stall)
  rt.avatars.emergent.addDuty(burialDuty(rt));
  rt.avatars.emergent.addDuty(rt.actors.trades.toolDuty()); // the woodcutter's next axe in the evening (tradeerrands.js), as runtime.js adds it
  if (rt.mender) rt.avatars.emergent.addDuty(mendDuty(rt)); // the mend duty needs the builders layer (rt.mender, builders.js): a near town made without builders has no holes to mend and no such duty (it crashed with rt.mender undefined)
  if (standing) { if (!farming) throw new Error("makeNearTown: standing needs farming"); head.standingRows = await putStandingCrops(head); } // far -> near hand-over of the standing crop (needs farmField on in the far)
  return head;
}

/**
 * Command (sim commands, packs; awaits them). The desks' one look of a frame, in the order runtime.js runs them: the stalls open and close, the shoppers buy and put away. Throws the first error of any of them.
 * @param {object} head @returns {Promise<void>}
 */
export async function lookDesks(head) {
  const {rt} = head;
  await Promise.all(rt.stalls.update());
  await Promise.all(rt.shop.update());
  await Promise.all(rt.bakers.update());
  rt.bakes.update();
  await rt.packs.settle();
}

/**
 * Query. The farm lots of a near town with the farmers who work each (several farmers can share a lot's field).
 * @param {object} head @returns {Map<object, object[]>} lot -> entries of the farmers
 * @example farmLotsOf(head).size // 8 (a field per lot)
 */
export function farmLotsOf(head) {
  const lots = new Map();
  for (const e of head.entries) if (e.person.job === "farmer" && e.places?.workLot?.kind === "workplace:farmer") lots.set(e.places.workLot, [...(lots.get(e.places.workLot) ?? []), e]);
  return lots;
}

/**
 * Command (far -> near, bar SC-H of theory10; needs farmField on in the far; switch = the makeNearTown option `standing`, default off; not approved by the owner). Asks the far sim (query crop_state) for the cells each farmer
 * holds and puts the crop in the ground of the near fields as the far has it (FieldWork.setStanding: takes the ground the field is short of, tills it, stages spread over sprout, young and ripe; bare in winter). A farm lot's cells are
 * the sum of its farmers' (a far cells value is a fraction when the far cleared part of a cell today: each is rounded). Books nothing: a standing crop is not wheat until a body reaps it (that is a named event, near work). No cap on cells.
 * @param {object} head - near town with farming @returns {Promise<Array<{lot: object, farmers: number[], far: number, field: number, standing: number, bare: number, notTaken: number, said: string[]}>>} one row per lot
 */
export async function putStandingCrops(head) {
  const rows = [];
  for (const [lot, entries] of farmLotsOf(head)) {
    let far = 0;
    for (const e of entries) far += Math.round((await head.rt.sim.command({kind: "crop_state", person: e.person.id}))?.cells ?? 0);
    rows.push({lot, farmers: entries.map(e => e.person.id), far, ...head.rt.fieldwork.setStanding(lot, head.town, far)});
  }
  return rows;
}

/**
 * Query (near -> far, not approved by the owner). What stands on each near farm lot now (FieldWork.readStanding), against the cells the far holds for the same farmers. The far field is a rate over its cell count, so the standing
 * crop is not handed to the far: the unreaped crop of the near field is simply not reaped after the hand-back, and the far's rate gives that year's wheat once (the bodies' reaps are named near-work events already booked). The far cell
 * count is NOT moved to the near field's (no far command sets it): a difference is reported, not applied.
 * @param {object} head @returns {Promise<Array<{lot: object, farmers: number[], far: number, near: object}>>} near: readStanding
 */
export async function readBackStanding(head) {
  const rows = [];
  for (const [lot, entries] of farmLotsOf(head)) {
    let far = 0;
    for (const e of entries) far += Math.round((await head.rt.sim.command({kind: "crop_state", person: e.person.id}))?.cells ?? 0);
    rows.push({lot, farmers: entries.map(e => e.person.id), far, near: head.rt.fieldwork.readStanding(lot)});
  }
  return rows;
}

/**
 * Command. Ends the field errand of every farmer the sim has logged dead (the day step just ran): a dead body does not eat from the crate or take the field (Dunwell: "the person is not alive in a living town" from pack_down eaten). The body of the dead is deaths.js's on the page; this harness has no such layer. Mutates the FieldWork.
 * @param {object} head
 * @example releaseDead(head) // a farmer who died in the day step no longer works the field
 */
export function releaseDead(head) {
  const fw = head.rt.fieldwork;
  for (const [id, e] of [...head.rt.avatars.entries]) if (!head.sim.world.npcs[id].alive) { fw?.drop(e); dropBody(head, e); head.rt.avatars.entries.delete(id); head.entries = head.entries.filter(x => x !== e); }
}

/**
 * The desks looked at the way the page looks at them (runtime.js): each frame starts the stall and shop updates and does NOT wait for them, so a trip goes on over many frames while the sim answers late (makeNearTown simLatency)
 * and the keeper, the other shoppers and the clock move meanwhile. An error of a started look is kept and thrown at the next frame (nothing is swallowed).
 */
class Overlap {
  /** @param {object} head */
  constructor(head) { this.head = head; this.started = new Set(); this.failure = null; }

  /** Command. Starts one look of the desks without waiting, gives out the answers that are due, and lets the started trips run a step. Throws the first error of an earlier look. */
  async look() {
    const {rt} = this.head, keep = p => { const done = p.catch(error => { this.failure ??= error; }).finally(() => this.started.delete(done)); this.started.add(done); };
    rt.bakes.update(); for (const p of [...rt.bakers.update(), ...rt.stalls.update(), ...rt.shop.update()]) keep(p);
    answerLate(this.head);
    await new Promise(resolve => setImmediate(resolve));
    if (this.failure) throw this.failure;
  }

  /** Command. Gives out every late answer until the promise is settled (a day's end: the trips end, the stalls close), and returns its value or throws its error. @param {Promise<any>} promise */
  async until(promise) {
    let settled = false;
    const result = promise.finally(() => { settled = true; });
    while (!settled) { answerLate(this.head, true); await new Promise(resolve => setImmediate(resolve)); }
    return result;
  }

  /** Command. Ends every started trip (until), then the pack desk's pending sends. */
  async drain() {
    await this.until(Promise.all([...this.started]));
    await this.until(this.head.rt.packs.settle());
    if (this.failure) throw this.failure;
  }
}

/**
 * Command (as runDays, async). Plays `days` game days of the near town a tick at a time: each tick the bodies walk the day's places, then the desks look; at the end of a day every open stall is closed (runtime.js stepSim),
 * the sim steps the day and the day's state is taken again. Mutates everything of the head town.
 * @param {object} head - makeNearTown result @param {number} days @param {{tick?: number, onTick?: Function, onDay?: Function, overlap?: boolean}} [options] tick: game seconds (0.1 for the checks); overlap: the desks look as the page does, without waiting (see Overlap; for a head made with simLatency); onTick(head, records) after the desks look; onDay(head) after each new day
 * @returns {Promise<Map<number, object>>} person id -> record (embody.js newRecord)
 */
export async function runNearDays(head, days, {tick = TICK, onTick, onDay, overlap = false, marks = false} = {}) {
  const {rt, av} = head, looks = new Overlap(head), records = new Map(), end = rt.clock + days, recOf = e => records.get(e.person.id) ?? records.set(e.person.id, newRecord(e)).get(e.person.id);
  while (rt.clock < end - 1e-9) {
    const dayBefore = Math.floor(rt.clock);
    setDaylight(head);
    av.acts.tick(tick); av.bodies.frame(tick); rt.work.update(tick);
    if (rt.actors.jobs.size) rt.actors.update(tick); else { if (kilnFire.enabled) tickKilnFire(rt.g, tick); rt.bakes?.stepFirings(tick); rt.unfed?.update(tick); } /* update does the realm's tick (the kilns' fires) first: the else branch must too (only the kilns: the rest of the tick stays as it was) */ /* the unfed foragers (day/unfed.js) are stepped by ActorWork.update, which this loop calls only when a trade is converted */ // kernel8: the errands of the trades in makeNearTown's `errands` (woodcutter felling)
    if (rt.fieldwork) tickField(head, tick); // kernel7: the crops grow and the farmers' errands step (fieldhead.js)
    for (const e of [...head.entries]) if (!e.dying) tickPerson(head, e, recOf(e), tick); // a dying body is deaths.js's: its day is over
    rt.clock += tick / rt.g.ages.daySeconds;
    if (marks) { const sync = syncNearMarks(rt, nearMarksOf(rt)); await (overlap ? looks.until(sync) : sync); } // kernel15: the marks the page's syncNear keeps (who has a body is marked near in the sim); without them no baker draws and no body eats from the crate
    if (overlap) await looks.look(); else await lookDesks(head);
    if (Math.floor(rt.clock + 1e-9) > dayBefore) {
      if (overlap) await looks.drain();
      await (overlap ? looks.until(Promise.all(rt.stalls.closeAll())) : Promise.all(rt.stalls.closeAll()));
      newDay(head); releaseDead(head);
      if (rt.packs) { const passed = await (overlap ? looks.until(rt.packs.passCrates(head.town.id)) : rt.packs.passCrates(head.town.id)); /* overlap with simLatency: the sim's answers come only as looks.until gives them out (a plain await never ends: frontier_pagebuy) */ (head.crateMoves ??= []).push({day: Math.floor(rt.clock), passed: passed.passed, dropped: passed.dropped, lost: passed.lost, sent: passed.sent}); } // kernel13: a workplace crate whose owner died or left passes (to the heir's share, or stays the leaver's share, or is dropped if heirless) by booked events before the bodies act (PackDesk.passCrates)
      const eaters = Object.keys(head.sim.world.nearEaters ?? {}).map(Number); if (eaters.length) { const stocked = await (overlap ? looks.until(stockHouses(rt, new Set(eaters))) : stockHouses(rt, new Set(eaters))); (head.farMade ??= []).push({day: Math.floor(rt.clock), arrived: stocked.arrived, overflow: stocked.overflow, orphaned: stocked.orphaned}); } // kernel13: what the sim put in the stores of the marked arrives in their crates (nearwork.js stockHouses); head.farMade: per day, the units far-made for a near household
      onDay?.(head);
    }
    await onTick?.(head, records);
  }
  return records;
}
