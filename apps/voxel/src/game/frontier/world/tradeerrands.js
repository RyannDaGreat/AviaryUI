/**
 * The trades done with the player's verbs. During a working stretch of the day, a villager whose job is converted (actorwork.js `converted`) is given an ERRAND (actor/errands.js): the woodcutter walks from where
 * the day has them to a real tree of the town's woods, takes it down with the axe in hand the way a player does, picks up every log and leaf-drop it made, and walks them to the chest at the workshop and puts
 * them in. The body walks (bodies.js; no position is written), the tree falls by the game's own felling (nature/fellrun.js), the logs lie as real drops, the chest is a real container block (stores.js).
 * One errand is one tree. The next starts when the stretch is still on; when it is not, the body goes back to the day's place by walking (bodies.js catch-up).
 * Every figure here is invented and not approved by owner.
 *
 * Glossary: errand = a list of steps of one villager's actor (actor/errands.js); stretch = a working leg of the day (schedule.js LEGS); claim = the tree a woodcutter is felling, which no other woodcutter picks.
 */
import {LEGS, legAt, ownTime, WORK_FROM, RETIRED_AGE} from "./schedule.js";
import {blocks} from "../../blocks.js";
import {rulesOf, severedTree} from "../../nature/felling.js";
import {ITEM, recipes} from "../../items.js";
import {maxStack} from "../../inventory.js";
import {footOf, fallSides} from "../../nature/fellwork.js";
import {standLevels} from "./walk.js";
import {storeCell} from "./stores.js";
import {TREE_SQUARE, doorOf} from "./paint.js";
import {treeRings} from "./treesquares.js";
import {toolSteps, toolNeeds, benchCellInLot, usesHeld} from "./toolladder.js";
import {currentOf} from "./day/run.js";
import {nearDrop} from "./pitdig.js";
import {listsOfPerson, sameHousehold} from "./stallbuy.js";
import {trunkCells, handLogSteps, handRouteSeconds, isUnloaded, noTreeWords, standColumnsLoaded, loadedEdgeToward, sameKeys} from "../../farm/handlogs.js";
import {REACH} from "../../blockwork.js";
import {HAND_LOG_SECONDS} from "./fieldwork.js";
import {WALK_SPEED} from "./walkspeed.js";
import {PICKUP_DELAY} from "../../droplist.js";
import {SETTLE_SLACK} from "../../actor/errands.js";
import {ActorRefusal} from "../../actor/actor.js";
import {crateGuard, crateStands, houseCrateCell, GROUND_WAIT, GROUND_DOING} from "./crateladder.js";
import {TIERS} from "../../items.js";
import {inventoryOver} from "../../inventory.js";

/** The tool a woodcutter asks his own store for (packdesk.js issueKit: the Frontier's tools are copper; a store that holds none gives him nothing). Not approved by owner. */
export const WOODCUTTER_AXE = "rubble_hatchet"; // the cheapest tier main's ruling says fells (not approved by the owner)
/** Every hatchet he may fell with, cheapest tier first (items.js TIERS): he takes the best he holds. */
export const AXE_KEYS = TIERS.map(t => `${t.key}_hatchet`);
const AXE_IDS = new Set(AXE_KEYS.map(k => ITEM[k]));
/** The id of the duty that makes the spare axe in the evening (day/emergent.js addDuty). */
export const TOOL_DUTY = "tool";
/** Hatchets he holds when he has a spare: the one in use and one more. */
const AXES_WITH_SPARE = 2;
/** The tiers of the axe he makes himself, in the order he tries them: rubble if he holds or can buy the rubble, else wood (the planks of his own logs). Not approved by the owner. */
const AXE_TIERS = ["rubble", "wood"];
/** The head material of the better tier (items.js recipe rubble_hatchet), the part he would buy. */
const HEAD_KEY = "rubble";
/** The sim good a quarrier's or miner's rubble is sold as (market13, e31962c39: rt.shop.errand(id, "stone", n); only a stall whose item is rubble brings rubble: a farmer's stone is cobble), and the rubble a rubble hatchet takes. */
const HEAD_GOOD = "stone", HEAD_N = toolNeeds(recipes, `rubble_hatchet`).headN;
/** Seconds before a woodcutter whose axe errand failed tries the ladder again (not approved by the owner). */
const AXE_RETRY_SECONDS = 60;
/** The purchase rung of the ladder starts only when somebody of his town LISTS the good (the people view's `lists`, stallbuy.js listsOfPerson); he then waits until the end of that sim day (the seller's next open hour is not known to this layer), else he goes to the by-hand rung. */
/** A search for a tree walks rings of squares outward; this guards against an endless loop over land with no tree at all (a technical limit, not a rule of the trade: 400 rings of 7 blocks is far past the world a town is in). */
const FAR_RINGS = 400;
/** Columns round a tree's foot that a feller may stand in: a survival player's reach (blockwork.js REACH, 5 blocks) rounded up, so every column a standing place could lie in is covered (actorwork.js standSpotFor looks in the square of reach less its arrival slack, 4). Reach, not a choice. */
const COLUMN_SPAN = 16; // blocks a world column is wide (world.js: col.cx * 16)
const STAND_SPAN = Math.ceil(REACH.survival);
/** The seed an oak leaf drops (blockdefs.js): the woodcutter plants it. */
const ACORN = "acorn";
/** Seconds a woodcutter who found no tree waits before he looks again. Not approved by the owner. */
const NO_TREE_RETRY_SECONDS = 30;
/**
 * Cells of route search (walk.js routeSearch `expanded`) all woodcutters together may take off their open lists in each GAME second of an actor update (the update's seconds times this) while they look for a tree they can reach (look). Hard reason: the search runs on the main thread that
 * also draws, and a frame must stay smooth (a 60 Hz frame is 16.7 ms); counted in cells, not milliseconds, so a test or a rig repeats exactly; per game second (not per update) so the look takes the same game time at any update size: a rig tick of 0.25 s and a page frame of 0.025 s (60 Hz at game speed 1.5) take the same game time.
 * How chosen: measured on this machine (rig town 0, frontier-6, all land loaded, load average about 40) the searches take off about 80 cells per millisecond (23.4 M cells in 306 s; 5.5 s for 1500 updates of 300 cells): 300 cells are about 4 ms, a quarter of a 60 Hz frame, and 300 cells per 0.025 game s is 12000 a second.
 * At game speed 10 a frame holds 0.17 game s and takes about 2000 cells (25 ms): the smooth frame is bought at the speeds the page runs at (1 to 2).
 * Not approved by the owner: the number.
 */
const LOOK_CELLS_PER_GAME_SECOND = 12000;
/** The goods spec of everything a log is (items with the `log` tag): what goes in the chest. */
const LOG_SPEC = "#log";
/** What the card says while the errand's step is under way (peoplecard.js shows `doing`; a text starting with "works" gets the trade's work animation, activities.js actOf). */
const DOING = {looking: "looks for a tree he can reach", cutting: "works at felling a tree", other: "is going for wood", axe: "has no axe: is getting himself one", axeSpare: "is getting the next axe before this one breaks", axeByHand: "has no axe and no logs: is breaking logs by hand for his axe", beyond: "is going for wood: the nearest trees stand beyond the land in view"};

/**
 * Pure function. Whether a person is of working age.
 * @param {{age: number}} person @returns {boolean}
 * @example ofWorkingAge({age: 30}) // true
 * @example ofWorkingAge({age: 70}) // false
 */
export const ofWorkingAge = person => person.age >= WORK_FROM && person.age < RETIRED_AGE;

/**
 * Pure function. Whether the day has a person at work at a time of day (their own time: schedule.js ownTime).
 * @param {{job: string}} person @param {number} tod - time of day, 0..1 @returns {boolean}
 * @example atWork({job: "woodcutter"}, 0.15) // true (the first stretch is 0.12 to 0.2)
 * @example atWork({job: "woodcutter"}, 0.3) // false (lunch)
 * @example atWork({job: "woodcutter"}, 0.4) // true (the afternoon stretch)
 */
export const atWork = (person, tod) => legAt(ownTime(person, tod)).name === WORK_LEG;
/** The name of the legs of the day (schedule.js LEGS) that are work. */
const WORK_LEG = "work";

/**
 * Query. Whether a person's day has them working now. Under emergent days (day/emergent.js) the BODY's day says: the task now is the work task and no need (hunger, dark, tiredness) is winding it up; else the clock's legs (atWork).
 * @param {object} e - villager entry (life.js) @param {number} tod @param {object} emergent - av.emergent @returns {boolean}
 * @example workingNow({person: {job: "woodcutter", age: 30}, day: {over: false, i: 0, tasks: [{kind: "work"}]}}, 0.3, {covers: () => true}) // true (the day's task is work, whatever the clock says)
 */
export const workingNow = (e, tod, emergent) => {
  if (!emergent?.covers(e) || !e.day || e.day.over) return atWork(e.person, tod);
  return e.day.tasks[e.day.i]?.kind === "work" && !e.day.winding;
};


/**
 * Query. The standing tree of a grove nearest to a point that nobody has claimed and that did not fail before: its foot (the logs on the ground, lowest first) as cells.
 *
 * @param {Array<{p: number, x: number, z: number, h: number}>} trees - the grove's plots (woods.js)
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell
 * @param {{isLog: Function, isLeaf: Function, isGround: Function}} rules - felling.js rulesOf
 * @param {number[]} from - [x, z] the cutter's feet
 * @param {Set<string>} skip - plot keys not to pick (claimed or failed)
 * @param {(tree: object) => string} keyOf
 * @param {(tree: object) => void} [onUnloaded] - told of each tree whose foot stands but whose standing columns are not all loaded (such a tree is never picked)
 * @returns {{tree: object, foot: Array<{x: number, y: number, z: number}>}|null} null when no tree stands
 * @example // one grown tree at plot 0 (a log at its base): its foot is that log
 * nextTree([{p: 0, x: 5, z: 5, h: 40}], (x, y, z) => (x === 5 && z === 5 && y === 41 ? 1 : y === 40 ? 2 : 0), {isLog: id => id === 1, isLeaf: () => false, isGround: id => id === 2}, [0, 0], new Set(), t => `${t.p}`) // {tree: {p: 0, ...}, foot: [{x: 5, y: 41, z: 5}]}
 */
export function nextTree(trees, get, rules, from, skip, keyOf, onUnloaded = () => {}) {
  const standing = [];
  for (const tree of trees) {
    if (skip.has(keyOf(tree))) continue;
    const foot = footOf(get, [tree.x, tree.h + 1, tree.z], rules);
    if (foot.length && !standColumnsLoaded(get, {x: tree.x, y: foot[0][1], z: tree.z}, STAND_SPAN)) { onUnloaded(tree); continue; } // a tree on the edge of the loaded land: the columns he would stand in answer -1 (handlogs.js standColumnsLoaded)
    if (foot.length) standing.push({tree, foot: foot.map(([x, y, z]) => ({x, y, z})), d: Math.hypot(tree.x - from[0], tree.z - from[1])});
  }
  standing.sort((a, b) => a.d - b.d || a.tree.p - b.tree.p);
  return standing[0] ? {tree: standing[0].tree, foot: standing[0].foot} : null;
}

/** Blocks along one side of a chunk column (the world's 16 x 16 columns): the unit of "he stands elsewhere" in the `unreachable` rule. */
const CHUNK = 16;

/**
 * Pure function. The chunk column a body stands in, as "cx,cz".
 * @param {{x: number, z: number}} body
 * @example chunkOf({x: 958.2, z: 288.4}) // "59,18"
 */
const chunkOf = body => `${Math.floor(body.x / CHUNK)},${Math.floor(body.z / CHUNK)}`;
/**
 * Pure function. The block cell a body stands in, as a string (a route search starts from this cell and level).
 * @param {{x: number, y: number, z: number}} body @returns {string}
 * @example cellOf({x: 4.7, y: 40, z: -0.2}) // "4,40,-1"
 */
const cellOf = body => `${Math.floor(body.x)},${Math.floor(body.y)},${Math.floor(body.z)}`;

/** The plain words for the reasons a tree will not come down (felling.js severedTree `why`). */
const REFUSAL_WORDS = {built: "it touches a built block", held: "a piece of it still stands on the ground", "no leaves": "it is a stack of logs, not a tree", "no logs": "no log is left", "too big": "too big"};

/**
 * Query. Why a tree would not come down when its foot is cut (felling.js severedTree with the foot logs gone), or null when it comes down: so a woodcutter does not cut a log for nothing.
 * @param {(x: number, y: number, z: number) => number} get @param {Array<{x: number, y: number, z: number}>} foot - the logs on the ground @param {object} rules - felling.js rulesOf
 * @returns {string|null} "built" | "held" | "no leaves" | "no logs" | null
 * @example fallRefusal(() => 0, [{x: 0, y: 1, z: 0}], {isLog: () => false, isLeaf: () => false, isGround: () => false}) // "no logs"
 */
export function fallRefusal(get, foot, rules) {
  const cut = foot[foot.length - 1], gone = new Set(foot.map(c => `${c.x},${c.y},${c.z}`));
  const answer = severedTree((x, y, z) => gone.has(`${x},${y},${z}`) ? 0 : get(x, y, z), [cut.x, cut.y, cut.z], rules);
  return answer.why ?? null;
}

/**
 * Query. Whether a pack has room for another stack of logs: the pack is full when it cannot take one more full stack (the player's own pack rules, inventory.js canFit). Not a count of trees.
 * @param {{inv: {canFit: Function}}} actor @returns {boolean}
 * @example packHasRoom({inv: {canFit: () => true}}) // true
 */
export const packHasRoom = actor => actor.inv.canFit(ITEM.oak_log, maxStack(ITEM.oak_log));

/** Pure function. The key under which a failed carrying of goods to the chest is remembered. @example carryKey({id: 7}) // "carry:7" */
const carryKey = person => `carry:${person.id}`;

export class TradeErrands {
  /** @param {import("./actorwork.js").ActorWork} work */
  constructor(work) {
    this.work = work; this.rules = rulesOf(blocks);
    /** @type {Map<number, {errand: object|null, claim: string|null}>} person id -> what they are doing */
    this.states = new Map();
    /** Plots of trees (as `town:plot`) being felled now, and plots an errand failed at (not tried again: a tree nobody can reach would hold the woodcutter for ever). */
    this.handSkip = new Set(); /** Trees (`town:plot`) a hand-log trip for an axe could not use (no standing room, or the trip failed): not chosen again until none else stands. */
    this.said = new Set(); this.claimed = new Set(); this.failedAt = new Set(); /** Trees left standing and why (a tree that would not come down when cut): `town:plot` -> reason. */ this.refused = new Map();
    /** What happened, for tests and reports: [{person, what, tree, why?}]. */
    this.record = [];
    /**
     * Trees no route reaches from where a woodcutter stood when he looked (key -> {chunk: "cx,cz" of his place, x, z: the tree}). Rule: such a tree is not searched for again while he stays in that 16 x 16 chunk column and no block changes within
     * STAND_SPAN + 1 blocks of it (the tree's own standing ground: a felled neighbour, a gap dug). A way opened far off is not noticed until he stands elsewhere. Not approved by the owner: the rule (it keeps the route searches to one per tree).
     */
    this.unreachable = new Map();
    /** The finished floods of cells a woodcutter's body reaches (bodies.js probeReach): a tree no flood that holds a woodcutter's cell reached is skipped by every woodcutter in that region at once. Dropped when a block changes where the flood read. */
    this.floods = [];
    /** The cost of the reachability looks (standFor), for the reports: searches run, cells they looked at, milliseconds, trees looked at, trees found unreachable. */
    this.probes = {searches: 0, cells: 0, ms: 0, trees: 0, unreachable: 0, updates: 0, restarts: 0, longestMs: 0, longestCells: 0}; // updates = steps of a look (look), ms = their time, longestMs / longestCells = the largest single step
    work.rt.g.world.on?.("block", (x, y, z) => { // a bare block grid (a unit test) has no change events, as in routecache.js
      for (const s of this.states.values()) if (s.looking?.search?.reads(x, y, z)) s.looking.changed = true; // the search under way looked at that place (a change elsewhere in its window cannot change it): bodies.js probeWalk runs a search again that found a way over it
      for (const s of this.states.values()) if (s.looking?.flood?.search.reads(x, y, z)) s.looking.flood.stale = true; // the flood under way read that place: its "reached" answers are asked again by a search (probeReach)
      for (let i = this.floods.length - 1; i >= 0; i--) if (this.floods[i].search.reads(x, y, z)) this.floods.splice(i, 1);
      for (const [key, m] of this.unreachable) if (Math.abs(m.x - x) <= STAND_SPAN + 1 && Math.abs(m.z - z) <= STAND_SPAN + 1) this.unreachable.delete(key);
    });
    for (const event of ["ready", "deep"]) work.rt.g.world.on?.(event, col => this.columnLoaded(col)); // land that loads sends these, not "block" events (world.js); a headless world never sends them
  }

  /**
   * Command. A column of land finished loading (world "ready" / "deep"): a flood that met land not loaded (walk.js `unloaded`) read it as no ground, so its "unreachable" answers may be wrong now. Drops every such flood whose window holds the column, and marks the ones under way stale (probeReach then asks a search, and keeps nothing). Mutates `this.floods` and `s.looking.flood`.
   * @param {{cx: number, cz: number}} col - the column's coordinates (world.js: columns are COLUMN_SPAN blocks wide)
   * @example trades.columnLoaded({cx: 53, cz: 39}) // floods whose windows overlap x 848..863, z 624..639 and met unloaded land are gone
   */
  columnLoaded({cx, cz}) {
    const x0 = cx * COLUMN_SPAN, z0 = cz * COLUMN_SPAN, x1 = x0 + COLUMN_SPAN - 1, z1 = z0 + COLUMN_SPAN - 1;
    const holds = ({search}) => search.unloaded && search.box.x0 <= x1 && search.box.x1 >= x0 && search.box.z0 <= z1 && search.box.z1 >= z0; // the window and the column overlap
    for (const s of this.states.values()) if (s.looking?.flood && holds(s.looking.flood)) s.looking.flood.stale = true;
    for (let i = this.floods.length - 1; i >= 0; i--) if (holds(this.floods[i])) this.floods.splice(i, 1);
  }

  /** Query. The key of a grove plot: `town:plot`. */
  keyOf = (town, tree) => `${town}:${tree.p}`;

  /**
   * Command. One update: every shown villager of a converted job is followed (errand over: logged; creature gone: dropped) and, when the stretch is on and they have none, given the next errand. Mutates errands, claims and the record.
   * @param {number} dt - the update's game seconds (the woodcutters' looks for a tree share LOOK_CELLS_PER_GAME_SECOND times this) @param {boolean} [restarting] - the call that follows an errand ended in this update: no budget, the update has spent its own
   */
  tick(dt, restarting = false) {
    if (!(dt >= 0)) throw new Error(`woodcutter tick: dt must be the update's game seconds, got ${dt}`);
    const rt = this.work.rt, tod = rt.timeOfDay();
    this.work.releaseFormer(this.states, e => e.person.job === "woodcutter" && this.work.converted(e.person.job), (e, s, why, cut) => this.finish(e, s, why, cut));
    const bank = {left: restarting ? 0 : Math.floor(LOOK_CELLS_PER_GAME_SECOND * dt), waiting: [...rt.avatars.entries.values()].filter(e => e.person.job === "woodcutter" && this.work.converted(e.person.job) && !this.states.get(e.person.id)?.errand).length}; // one budget for every woodcutter that is looking this frame
    for (const e of rt.avatars.entries.values()) {
      if (e.person.job !== "woodcutter" || !this.work.converted(e.person.job)) continue; // the pits have their own errands (pitdig.js)
      const s = this.states.get(e.person.id) ?? {errand: null, claim: null, deliver: true};
      this.states.set(e.person.id, s);
      this.work.guard(`trade ${e.person.job} ${e.person.name} (${e.person.id})`, () => { // a fault stays his: the other villagers go on (actorwork.js guard)
        if (s.errand) this.follow(e, s);
        if (s.errand) return;
        bank.waiting--; // this one has had his turn at the frame's budget (look)
        if (s.groundWait && e.goTo) e.goTo.doing = GROUND_DOING; // the card keeps the words between two tries of the wait
        if (e.mob && !e.chat && e.day && currentOf(e.day)?.duty === TOOL_DUTY) { this.spareErrand(e, s); return; } // the evening duty: the day sent him to his crate to get the next axe
        if (this.mayBegin(e, tod)) {
          if (!s.looking && !(rt.clock < (s.retryAt ?? 0))) this.begin(e, s);
          if (s.looking) this.look(e, s, bank);
        } else { this.endLook(e, s); s.deliver = true; } // the work is over for now: what the pack holds goes to the chest when it begins again
      }, error => this.work.fault(e, s, error));
    }
  }

  /** Query. Whether a villager may be given an errand now: a creature to walk, at work age, the day has them at work, not talking, not indoors, no alarm. */
  mayBegin(e, tod) {
    return !!e.mob && !e.chat && !e.indoors && ofWorkingAge(e.person) && workingNow(e, tod, this.work.rt.avatars.emergent) &&!this.work.rt.avatars.alarmOf(e.town) && e.places.workLot?.kind === `workplace:${e.person.job}`;
  }

  /** Command. Follows an errand under way: sets what the card says, ends it when it is over (the outcome is recorded, a refusal said once in the town log) or when the creature is gone. */
  follow(e, s) {
    const errand = s.errand;
    if (!e.mob) { this.work.cancel(errand); this.finish(e, s, "the creature went away (the player left)"); return; }
    if (errand.over) { this.finish(e, s, errand.failed ? `${errand.failed.label}: ${errand.failed.why}` : null); return; }
    const emergent = this.work.rt.avatars.emergent;
    const onToolDuty = s.tool && e.day && currentOf(e.day)?.duty === TOOL_DUTY; // the evening errand for the next axe is not cut short by the work being over
    if (emergent?.covers(e) && e.day && !onToolDuty && !workingNow(e, this.work.rt.timeOfDay(), emergent)) { this.work.cancel(errand); this.finish(e, s, null, "the work ended (a need or the day's next task): what is in the pack stays in the pack"); return; } // a need ended the work: the body goes where the day sends it, the errand is not finished by walking on
    this.work.hold(e, s.beyond ? DOING.beyond : s.tool ? (s.byHand ? DOING.axeByHand : onToolDuty ? DOING.axeSpare : DOING.axe) : errand.actor.job?.verb === "break" ? DOING.cutting : DOING.other);
  }

  /** Command. An errand ended: the claim is given back; a refusal is recorded, said in the town log and the tree is not tried again. */
  finish(e, s, why, cut = null) {
    const rt = this.work.rt;
    s.beyond = false;
    this.claimed.delete(s.claim);
    if (s.crate) { // an errand for the crate of his lot (crateladder.js): a refusal means the parts are not there yet (or the ground not loaded): he tries again later, no tree is blamed
      this.record.push({person: e.person.id, what: why ? "crate failed" : cut ? "crate cut short" : "crate done", why, cut, log: s.errand?.log ?? []});
      if (why) s.retryAt = rt.clock + AXE_RETRY_SECONDS / rt.g.ages.daySeconds;
      if (why && s.errand?.failed?.label !== GROUND_WAIT) rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} could not make his crate: ${why}`, body: true}); // the ground wait is told once at its start and once at its end (tellGround), not at every try
      s.errand = null; s.claim = null; s.crate = false; s.byHand = false;
      return;
    }
    if (s.tool) { // an errand for his axe (the ladder, toolladder.js): a refusal means the parts are not there yet (a seller, a tree): he tries again later, no tree is blamed
      this.record.push({person: e.person.id, what: why ? "axe failed" : cut ? "axe cut short" : "axe done", why, cut, log: s.errand?.log ?? []});
      if (why) { s.axeTryAt = rt.clock + AXE_RETRY_SECONDS / rt.g.ages.daySeconds; s.toolWhy = why; if (s.byHand && s.handTree) this.handSkip.add(s.handTree); } // a hand-log trip that failed leaves that tree alone for now
      if (!why) { s.buyUntil = null; s.axeTryAt = rt.clock + AXE_RETRY_SECONDS / rt.g.ages.daySeconds; } // he got his axe: the next purchase starts its own wait, and the evening duty does not start another at once
      s.errand = null; s.claim = null; s.tool = false; s.byHand = false;
      return;
    }
    this.record.push({person: e.person.id, what: why ? "failed" : cut ? "cut short" : "done", tree: s.claim, why, cut, log: s.errand?.log ?? []});
    if (why && s.errand?.failed) {
      this.failedAt.add(s.claim ?? carryKey(e.person)); // a refusal is not tried again for the same tree (or the same carrying): the same refusal would come every frame
      rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} could not fell the tree: ${why}`, body: true});
    }
    s.errand = null; s.claim = null;
  }

  /** Command. Gives a woodcutter the next errand: the logs they already carry to the chest first, else the nearest standing tree of the town's woods. Does nothing when the town has no woods, no chest or no tree stands. */
  begin(e, s) {
    const rt = this.work.rt, world = rt.g.world, get = (x, y, z) => world.getBlock(x, y, z), actor = this.work.actorOfPerson(e, rt.packsOn ? [[WOODCUTTER_AXE]] : []); // his axe comes from his own store when the sim has packs (packdesk.js issueKit); a sim without packs gives him nothing (no endowment: the axe ladder is own store, buy, by hand)
    const chest = storeCell(e.places.workLot, e.person.job), grove = rt.ground.groves.find(g => g.town === e.town.id);
    if (!chest || !grove) return;
    const guard = crateGuard({rt, e, s, chest, houseCrate: this.houseCrateOf(e), near: this.work.near, buyLogs: (a, n) => this.axeLogs(e, s, n)}); // the crate of his lot may not stand (or its ground not be loaded): a wait in words, or he makes one
    if (guard) { s.crate = true; s.byHand = false; s.errand = this.work.start(actor, guard, e); return; }
    const today = rt.state?.snap?.day ?? 0;
    if (s.dawn?.day !== today) s.dawn = {day: today, uses: usesHeld(actor.inv.slots, AXE_IDS)}; // the wear bar when the day's work began: the evening reads how many uses a work day takes
    rt.packs?.registerSharedCrate(chest); // the crate of a woodcutter's lot is shared by the households working it (packdesk.js): what he puts in stays in his own sim store; without this the books refuse his first put ("a pack loss needs a place the sim knows")
    const {near, onto} = this.work, carrying = actor.count(LOG_SPEC) > 0;
    const carry = () => { // the logs in the pack go to the chest: when the day's work begins (what was carried home), when the pack has no room for another tree, when no tree is left
      if (this.failedAt.has(carryKey(e.person))) return;
      s.deliver = false;
      s.errand = this.work.start(actor, [...near(chest), {label: "put the logs in the chest", job: a => a.putJob(chest, LOG_SPEC, a.count(LOG_SPEC))}], e);
    };
    const axe = AXE_KEYS.findLast(k => actor.count(k) > 0); // the best hatchet he holds
    if (!axe) return this.axeErrand(e, s, actor, chest); // no axe: the logs he carries are the first parts of one (toolladder.js), they stay in the pack
    if (carrying && s.deliver) return carry();
    if (rt.clock < (s.noTreeUntil ?? 0)) return carrying ? carry() : undefined; // he looked everywhere the day reaches and found none: he looks again later
    const chose = (found, report) => { // the look for a tree is over (look): what he does with the answer
      if (!found) {
        const go = carrying ? null : this.beyondSteps(e, report, get); // the nearest trees stand beyond the land in view: he walks toward them (the aggregate takes him past the draw distance); he does not sit idle and the errand does not fail
        this.saySearchFailed(e, s, report);
        if (go) { s.beyond = true; s.errand = this.work.start(actor, go, e); return; }
      }
      if (!found || (carrying && !packHasRoom(actor))) return carrying ? carry() : undefined;
      s.claim = this.keyOf(e.town.id, found.tree); this.claimed.add(s.claim); s.deliver = false; // the day's work has begun: what is carried waits for the pack to be full or the work to end
      const foot = found.foot[0], plant = {label: "plant an acorn where the tree stood", steps: a => a.count(ACORN) > 0 ? [...near({x: foot.x, y: foot.y - 1, z: foot.z}), {label: "plant the acorn", job: a2 => a2.plantJob({x: foot.x, y: foot.y - 1, z: foot.z}, ACORN)}] : []};
      s.errand = this.work.start(actor, [...this.work.fellSteps(found.foot, null, {axe, near: this.fellNear(found.foot, found.stand, near), onto}), plant], e); // the oak leaves drop acorns (5 percent each, blockdefs.js): what he picks up he plants where the tree stood
    };
    s.looking = {left: 0, search: null, floods: this.floods, grove, get, chose}; // the look for a tree he can reach goes on over many frames (look)
    this.startLook(e, s.looking);
  }

  /**
   * Command. Starts (or starts again) a woodcutter's look for a tree: nothing looked at yet, a new generator (pickSteps). Mutates the look `L`.
   * @param {object} e @param {object} L - his `s.looking`
   */
  startLook(e, L) {
    L.report = {}; L.looked = 0; L.changed = false; L.flood = null; L.cell = cellOf(e.mob.body);
    L.gen = this.pickSteps(e, L.grove, L.get, L);
  }

  /**
   * Command. One frame of a woodcutter's look for a tree he can reach (s.looking): the look takes cells of route search from the frame's shared budget `bank`, an equal part of what is left for him and the woodcutters after him, and goes on next frame where it stopped (pickSteps).
   * It starts again, with the unreachable trees skipped (the `unreachable` memo), when he has been moved or when the tree it found was taken by another woodcutter meanwhile; a block changed where the search under way looked is told to probeWalk (`changed`), which runs a search again that found a way over it. When it ends, `chose` starts his errand. The card says how many trees he has looked at.
   * Mutates `s.looking`, the bank, `probes`, the card (`e.goTo.doing`), and starts an errand when the look ends.
   * @param {object} e @param {object} s @param {{left: number, waiting: number}} bank - the cells the frame has left, and how many woodcutters are still to have their turn
   */
  look(e, s, bank) {
    const L = s.looking, grant = Math.ceil(bank.left / (Math.max(0, bank.waiting) + 1)), here = cellOf(e.mob.body);
    if (L.cell !== here) { this.probes.restarts++; this.startLook(e, L); } // the old search starts from a place he has left
    L.left = grant;
    const t0 = performance.now(), step = L.gen.next(), used = grant - L.left, ms = performance.now() - t0;
    bank.left -= used; this.probes.updates++; this.probes.ms += ms; this.probes.longestMs = Math.max(this.probes.longestMs, ms); this.probes.longestCells = Math.max(this.probes.longestCells, used);
    if (!step.done) { this.work.hold(e, `${DOING.looking}: ${L.looked} looked at`); return; }
    const found = step.value;
    if (found && this.claimed.has(this.keyOf(e.town.id, found.tree))) { this.startLook(e, L); return; } // another woodcutter took that tree while he looked: he looks again
    this.endLook(e, s);
    L.chose(found, L.report);
  }

  /**
   * Command. Ends a woodcutter's look for a tree (answered, or the work is over): gives the body back to the day when the card still holds it for the look (e.goTo made by `work.hold` for the look's words). Mutates `s.looking`, `e.goTo`, `e.goResult`.
   * @param {object} e @param {object} s
   */
  endLook(e, s) {
    if (!s.looking) return;
    s.looking = null;
    if (e.goTo?.doing?.startsWith(DOING.looking)) { e.goTo = null; e.goResult = null; } // as the walker's release does (actorwork.js)
  }

  /**
   * Command. A woodcutter who holds no hatchet gets one by the tool ladder (toolladder.js): his own crate and house crate, then a purchase, then by hand (planks of a log, sticks, a bench set on his lot if none stands by his crate, the hatchet).
   * Rubble is the better head (130 uses) but nobody sells it yet (market13's good is not built), so with no rubble in his stores the ladder makes a wooden hatchet: said once a sim day in the town log. Waits AXE_RETRY_SECONDS after a failed try.
   * Mutates the state `s` (tool, axeTryAt), the town log and starts an errand.
   * @param {object} e - villager entry @param {object} s - his state @param {object} actor @param {{x: number, y: number, z: number}} chest - his crate
   */
  axeErrand(e, s, actor, chest) {
    const rt = this.work.rt, world = rt.g.world, get = (x, y, z) => world.getBlock(x, y, z), lot = e.places.workLot;
    if (rt.clock < (s.axeTryAt ?? 0)) return;
    const houseCrate = this.houseCrateOf(e);
    if (houseCrate) rt.packs?.registerHouseCrate(houseCrate, e.person.id, e.person.home?.head ?? e.person.id);
    const crates = [{crate: chest, name: "crate"}, ...(houseCrate && crateStands(world, houseCrate) ? [{crate: houseCrate, name: "house crate"}] : [])]; // a house crate that does not stand is no source (toolladder.js reads every crate's slots: a missing one threw "is not a container")
    const solidGround = id => id > 0 && !blocks[id].replaceable && !blocks[id].key.startsWith("path"); // a bench stands on ground that is not a path
    const steps = toolSteps({kind: "hatchet", tiers: AXE_TIERS, crates, near: this.work.near, benchSpotOf: () => benchCellInLot(get, lot, doorOf(lot), chest, solidGround),
      buy: {head: (a, n) => this.buyWait(e, s, HEAD_GOOD, n, HEAD_KEY), logs: (a, n) => this.axeLogs(e, s, n), canBuyHead: () => this.buyable(e, s, HEAD_GOOD, HEAD_N, HEAD_KEY)}}); // rubble is bought when somebody lists it (market13 is building that)
    this.sayNoRubble(e, crates, actor);
    s.tool = true; s.byHand = false;
    s.errand = this.work.start(actor, steps, e);
  }

  /**
   * Query. How many uses of his axe a work day takes him, as he knows it from the wear bar: the uses gone since the day's work began (`s.dawn`), else the most a day took before (`s.need`). 0 when he has not worked a day yet.
   * Mutates `s.need` (the largest a day took so far). @param {object} s @param {object} actor @returns {number}
   */
  dayNeed(s, actor) {
    const day = this.work.rt.state?.snap?.day ?? 0, used = s.dawn?.day === day ? s.dawn.uses - usesHeld(actor.inv.slots, AXE_IDS) : 0;
    if (used > (s.need ?? 0)) s.need = used;
    return s.need ?? 0;
  }

  /**
   * Query. Whether he needs another axe: he holds none, or his axe will not last tomorrow's work (fewer uses than a work day took, dayNeed) and he has no spare (fewer than AXES_WITH_SPARE hatchets). False for a person with no actor yet.
   * @param {object} e @param {object} s @returns {boolean}
   */
  needsSpare(e, s) {
    const actor = this.work.byPerson.get(e.person.id);
    if (!actor) return false;
    const axes = AXE_KEYS.reduce((n, k) => n + actor.count(k), 0);
    return axes === 0 || (usesHeld(actor.inv.slots, AXE_IDS) < this.dayNeed(s, actor) && axes < AXES_WITH_SPARE); // no axe at all (the work errand for it was cut short when the work ended) or one that will not last the next work day and no spare
  }

  /**
   * Query. The duty "tool" for the day's addDuty (day/emergent.js): in the evening, with the work stretch over, a woodcutter whose axe will not last tomorrow's work (needsSpare) goes to his crate and gets the next one by the ladder (the errand spareErrand), instead of breaking it
   * in the middle of the work and walking for the parts then. wants = his crate's place; stops = "done" when he has a spare, "refused" while the last try's wait is on. Not approved by the owner.
   * @returns {{id: string, wants: Function, stops: Function}}
   */
  toolDuty() {
    const rt = this.work.rt, notYet = s => rt.clock < (s.axeTryAt ?? 0);
    return {
      id: TOOL_DUTY,
      wants: e => {
        const s = this.states.get(e.person.id);
        if (!s || s.errand || !e.mob || e.person.job !== "woodcutter" || !this.work.converted("woodcutter") || !ofWorkingAge(e.person) || e.places.workLot?.kind !== `workplace:${e.person.job}` || notYet(s) || workingNow(e, rt.timeOfDay(), rt.avatars.emergent) || !this.needsSpare(e, s)) return null;
        const chest = storeCell(e.places.workLot, e.person.job);
        return chest ? {doing: DOING.axeSpare, spot: [chest.x + 0.5, chest.z + 0.5], hidden: false} : null;
      },
      stops: e => {
        const s = this.states.get(e.person.id);
        if (!s || s.errand) return null; // the errand is under way: it goes on to its end
        if (!this.needsSpare(e, s)) return "done";
        return notYet(s) ? "refused" : null;
      },
    };
  }

  /** Command. The errand of the evening duty: the ladder for a hatchet while he may already hold one (he is making the spare). Mutates his state and starts an errand (axeErrand). @param {object} e @param {object} s */
  spareErrand(e, s) {
    const actor = this.work.actorOfPerson(e, []), chest = storeCell(e.places.workLot, e.person.job);
    if (chest && crateStands(this.work.rt.g.world, chest) && this.needsSpare(e, s)) this.axeErrand(e, s, actor, chest); // no crate yet: the work's begin makes it (crateGuard), the spare comes after
  }

  /**
   * Query. The cell of his house crate (the cell the market puts what a person buys in, stallbuy.js stow), or null when his home has none.
   * @param {object} e - villager entry @returns {{x: number, y: number, z: number}|null}
   * @example this.houseCrateOf(e) // {x: 812, y: 41, z: 290}
   */
  houseCrateOf(e) { return houseCrateCell(e.places.homeLot); }

  /** Command. Says once a sim day in the town log that a woodcutter without an axe cannot buy rubble and makes a wooden one, when his pack and crates hold less rubble than a rubble hatchet takes. Mutates `said` and the town log. */
  sayNoRubble(e, crates, actor) {
    const rt = this.work.rt, day = rt.state?.snap?.day ?? 0, key = `rubble:${e.person.id}:${day}`;
    const rubble = actor.count("rubble") + crates.reduce((n, c) => n + actor.countAt(c.crate, "rubble"), 0);
    if (rubble >= 3 || this.buyable(e, this.states.get(e.person.id), HEAD_GOOD, HEAD_N, HEAD_KEY) || this.said.has(key)) return; // 3: what a rubble hatchet takes (items.js recipe)
    this.said.add(key);
    rt.events.push({kind: "stuck", day, town: e.town.id, actors: [e.person.id], text: `${e.person.name} has no axe and cannot buy rubble for a rubble head: nobody sells it, so he makes a wooden axe`, body: true});
  }

  /**
   * Query (reads the ground). The game seconds a villager waits for a log purchase at most: what the same logs cost him by hand (handlogs.js handRouteSeconds) from the nearest tree no one has claimed, as the farmer's (fieldwork.js handPatience); null when no tree stands (the wait is then to the end of the sim day).
   * Used by the axe ladder (axeLogs) and the miner's buyLogs (pitdig.js).
   * @param {object} e @param {number} logs @param {{found?: object|null, report?: object}} [looked] - filled with the tree look (`found`, `report`), for a caller that goes on to handLogs @returns {number|null} e.g. 2 logs, a tree 10 blocks away: about HAND_LOG_SECONDS * 2 plus the walk
   */
  handPatience(e, logs, looked = {}) {
    const rt = this.work.rt, chest = storeCell(e.places.workLot, e.person.job), get = (x, y, z) => rt.g.world.getBlock(x, y, z);
    looked.report = {};
    const found = looked.found = this.farTree(e, {x: chest.x, z: chest.z}, get, new Set([...this.claimed, ...this.failedAt, ...this.handSkip]), looked.report);
    if (!found) return null;
    return handRouteSeconds({distance: Math.hypot(found.tree.x - e.mob.body.x, found.tree.z - e.mob.body.z), logs, walkSpeed: WALK_SPEED, secondsPerLog: HAND_LOG_SECONDS, settle: PICKUP_DELAY + SETTLE_SLACK});
  }

  /**
   * Command. A woodcutter short of logs for his axe sends himself to buy them (rt.shop.errand: a stall or a seller's door, his coin or a tab, put in his house crate) and the errand refuses in words; where nobody sells wood (or there is no market) he breaks logs of a tree by hand, as a player with no axe does.
   * Mutates the shop desk (one errand), `s.byHand`. Throws ActorRefusal while the purchase is under way; returns steps otherwise.
   * @param {object} e @param {object} s @param {number} missing - logs short @returns {Array} steps
   */
  axeLogs(e, s, missing) {
    const rt = this.work.rt, shop = rt.shop, id = e.person.id;
    const looked = {}; // handPatience's tree look, handed to handLogs: the same question in the same call has the same answer
    if (this.buyable(e, s, "wood", missing)) this.buyWait(e, s, "wood", missing, "logs", "axe", this.handPatience(e, missing, looked)); // somebody lists wood: the purchase is tried first (rung ii), for as long as breaking the logs by hand would take (the farmer's rule); throws while it is under way
    if (shop?.activeErrand(id)) shop.cancelErrand(id); // nobody lists wood, or his patience ran out: by hand (rung iii)
    return this.handLogs(e, s, missing, looked.report ? looked : null);
  }

  /**
   * Query. Whether the purchase rung is open for a good: the sim has shopping, somebody of his town who is not of his household lists the good with units (stallbuy.js listsOfPerson), and he did not give up on it today.
   * @param {object} e @param {object} s @param {string|undefined} good - a sim good name @param {number} [units] - units the open stalls must hold together @param {string|null} [item] - only stalls that sell this item (rubble: a stone stall of a quarrier or miner, not a farmer's cobble) @returns {boolean}
   */
  buyable(e, s, good, units = 1, item = null) {
    const rt = this.work.rt, day = rt.state?.snap?.day ?? 0;
    if (!good || !rt.shoppingOn || s.gaveUp?.[good] === day) return false;
    const lister = [...rt.avatars.entries.values()].some(o => o !== e && o.town.id === e.town.id && !sameHousehold(o.person, e.person) && listsOfPerson(o.person).some(x => x.good === good && x.units > 0)); // the people view says WHO sells (its units can be a day stale)
    return lister && rt.shop.stallsIn(e.town.id, e).filter(x => x.good === good && (!item || rt.stalls.open.get(x.id)?.item === item)).reduce((sum, x) => sum + x.stock, 0) >= units; // the physical stock of the open stalls says how much (main's ruling: one fact, one source); a stall that holds fewer than he needs does not sell it to him
  }

  /**
   * Command. Sends him to buy `missing` units of a good (rt.shop.errand) and refuses in words while the purchase is under way, until the end of the sim day; then he gives the good up for the day (`s.gaveUp`) and returns, so the caller takes the by-hand rung.
   * Mutates the shop desk (one errand), `s.buyUntil`, `s.gaveUp`. Throws ActorRefusal while waiting.
   * @param {object} e @param {object} s @param {string} good @param {number} missing @param {string} what - the part, for the words @param {string} [tool] - the tool he is making, for the words ("axe", "hoe")
   * @param {number|null} [patience] - game seconds he waits for the purchase at most (the by-hand rung's time, fieldwork.js handPatience); null: to the end of the sim day (the woodcutter's wait)
   */
  buyWait(e, s, good, missing, what, tool = "axe", patience = null) {
    const rt = this.work.rt, shop = rt.shop, id = e.person.id, day = rt.state?.snap?.day ?? 0;
    s.buyUntil ??= rt.clock + (patience === null ? 1 - rt.timeOfDay() : patience / rt.g.ages.daySeconds); // the end of this sim day, or his patience
    if (rt.clock < s.buyUntil) {
      if (!shop.activeErrand(id)) shop.errand(id, good, missing);
      throw new ActorRefusal(`cannot make his ${tool}: ${missing} ${what} short, he is sent to buy them (${shop.activeErrand(id)?.state ?? "done"})`);
    }
    (s.gaveUp ??= {})[good] = day; s.buyUntil = null; if (shop.activeErrand(id)) shop.cancelErrand(id);
    return [];
  }

  /**
   * Query (reads the ground and the blocks). The steps of a woodcutter breaking `missing` logs of the nearest standing tree with his bare hands (farm/handlogs.js), the trunk cut where his hands reach. Sets `s.byHand`. Throws ActorRefusal when no tree stands.
   * @param {object} e @param {object} s @param {number} missing @param {{found: object|null, report: object}|null} [looked] - the tree look handPatience made a moment ago, used for the first look instead of asking again @returns {Array} steps
   */
  handLogs(e, s, missing, looked = null) {
    const rt = this.work.rt, get = (x, y, z) => rt.g.world.getBlock(x, y, z), chest = storeCell(e.places.workLot, e.person.job);
    const actor = this.work.byPerson.get(e.person.id);
    let first = looked; // the first look of the loop is the one handPatience just made (same skip set, nothing changed since); every later look is a real retry (a tree was added to handSkip)
    for (;;) { // the nearest tree whose trunk his hands reach; a tree he cannot stand at, or that an earlier try failed at, is left for now
      const report = first?.report ?? {}, found = first ? first.found : this.farTree(e, {x: chest.x, z: chest.z}, get, new Set([...this.claimed, ...this.failedAt, ...this.handSkip]), report);
      first = null;
      if (!found) { this.handSkip.clear(); const go = this.beyondSteps(e, report, get); if (go) { this.saySearchFailed(e, s, report); s.beyond = true; return go; } throw new ActorRefusal(`cannot make his axe: ${missing} logs short, no one sells wood and ${noTreeWords(report)}`); } // the skipped trees are tried again next time: the world may have changed
      const key = this.keyOf(e.town.id, found.tree), cells = trunkCells(get, this.rules.isLog, found.foot[0], missing), standable = cells.findIndex(c => !this.work.near(c)[0].walk(actor)); // a crown can hide the upper logs: the trunk is cut where his hands reach
      const reach = standable < 0 ? cells : cells.slice(0, standable);
      if (!reach.length) { this.handSkip.add(key); continue; }
      s.byHand = true; s.handTree = key; s.claim = key; this.claimed.add(key); // the first to set out owns the tree (the set every tree search skips); finish gives it back, for any reason
      return handLogSteps({cells: reach, near: this.work.near, onto: nearDrop(rt.g.world)});
    }
  }

  /**
   * Command. The nearest standing tree that will come down when cut (felling.js severedTree on the world with the foot already cut). A tree that would not (held, built on, no leaves) is remembered with its reason, said once in the town log, and the next tree is looked at: a refused tree never ends the day's work.
   * Mutates `failedAt` and `refused`; pushes a town log event. @returns {{tree: object, foot: Array}|null}
   */
  pickTree(e, grove, get, report = {}) {
    const steps = this.pickSteps(e, grove, get, {left: Infinity, looked: 0, report, floods: this.floods}); // a meter that never runs out: the generator yields only between trees
    for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
  }

  /**
   * Command (a generator: runs route searches, mutates `L`, `probes`, `unreachable`, `failedAt`, `refused`, the town log). pickTree in pieces, with ONE rule for both: the same trees in the same order, the same answers, but the route searches take their cells from `L.left`
   * and the generator yields when it is empty (the caller refills `L.left` and calls next() again: look). It also yields after each tree proved unreachable, so the next tree is looked at on a later step. Returns pickTree's answer when done.
   * @param {object} e @param {object} grove @param {Function} get @param {{left: number, looked: number, report: object, search?: object}} L - the meter, the count of trees looked at (for the card), and the report pickTree fills
   * @returns {Generator<undefined, {tree: object, foot: Array, stand: object}|null>}
   */
  *pickSteps(e, grove, get, L) {
    const rt = this.work.rt, report = L.report, skip = new Set([...this.claimed, ...this.failedAt, ...this.unreachableFor(e)]), from = [e.mob.body.x, e.mob.body.z];
    for (;;) {
      const found = nextTree(grove.trees, get, this.rules, from, skip, t => this.keyOf(e.town.id, t), t => this.noteUnloaded(report, t)) ?? this.farTree(e, grove, get, skip, report);
      if (!found) { report.unloaded = (report.unloaded ?? 0) + grove.trees.filter(t => isUnloaded(get, t)).length; return null; }
      const key = this.keyOf(e.town.id, found.tree), why = fallRefusal(get, found.foot, this.rules);
      if (!why) {
        const stand = yield* this.standSteps(e, found, get, L); // ONE tree is looked at, the nearest: its route search runs only when this tree is the one he would walk to
        L.looked++;
        if (stand) return {...found, stand};
        const b = e.mob.body;
        skip.add(key); this.unreachable.set(key, {chunk: chunkOf(b), x: found.foot[0].x, z: found.foot[0].z});
        rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} leaves a tree standing: no way through to any side of it from where he stands`, body: true});
        yield; // the next tree is looked at on a later step
        continue;
      }
      skip.add(key); this.failedAt.add(key); this.refused.set(key, why);
      rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} leaves a tree standing: ${REFUSAL_WORDS[why] ?? why}`, body: true});
    }
  }

  /** Query. The keys of the trees no route reached the last time this feller looked from the chunk column he stands in now (the `unreachable` rule); a memo made from another column is dropped. @param {object} e @returns {string[]} */
  unreachableFor(e) {
    const here = chunkOf(e.mob.body);
    for (const [key, m] of this.unreachable) if (m.chunk !== here) this.unreachable.delete(key);
    return [...this.unreachable.keys()];
  }

  /**
   * Command (runs route searches; adds to `probes`). The place a woodcutter cuts this tree from, by the same walking test the body layer uses (bodies.js canWalkTo): the sides it can be cut from, best fall first (fellwork.js fallSides: the cutter stands one block
   * behind the last log, on a level a body can stand at), then the plain standing place within reach (actorwork.js near); the first that a route reaches. The player may fell from any side, so a blocked side is not a refused tree.
   * @param {object} e - villager entry @param {{foot: Array<{x: number, y: number, z: number}>}} found @param {Function} get
   * @returns {{side: boolean, spot: {x: number, y: number, z: number}}|null} `side`: the spot is a fall side (walk there to cut every foot log); null when no place is reached
   */
  standFor(e, found, get) {
    return this.standSteps(e, found, get, {left: Infinity, floods: this.floods}).next().value; // a meter that never runs out: the generator never yields
  }

  /**
   * Command (a generator: runs route searches from the meter `L`, mutates `probes`). standFor in pieces (bodies.js probeWalk): the same candidates in the same order and the same answer, but each search takes its cells from `L.left` and yields when it is empty.
   * @param {object} e @param {object} found @param {Function} get @param {{left: number, search?: object}} L
   * @returns {Generator<undefined, {side: boolean, spot: object}|null>}
   */
  *standSteps(e, found, get, L) {
    const rt = this.work.rt, world = rt.g.world, bodies = rt.avatars.bodies, b = e.mob.body, from = {x: b.x, y: b.y, z: b.z}, foot = found.foot, cell = foot[0];
    const felling = this.work.realm.felling;
    if (!felling) throw new Error("woodcutter: the realm has no felling system (realm.felling), so nobody can tell which cells stop a falling tree: the game or the rig must build one (fellrun.js Felling)");
    const sides = fallSides(get, foot.map(c => [c.x, c.y, c.z]), this.rules, (x, y, z) => felling.stops(x, y, z));
    const candidates = [];
    for (const s of sides.why ? [] : sides) {
      const level = standLevels(world, Math.floor(s.stand[0]), Math.floor(s.stand[1]), cell.y, cell.y)[0];
      if (level !== undefined) candidates.push({side: true, spot: {x: s.stand[0], y: level, z: s.stand[1]}});
    }
    const plain = this.work.near(cell)[0].walk({feet: [b.x, b.y, b.z]});
    if (plain) candidates.push({side: false, spot: plain});
    this.probes.trees++;
    for (const c of candidates) {
      const {reached, expanded} = yield* bodies.probeReach(from, c.spot, L);
      this.probes.searches++; this.probes.cells += expanded;
      if (reached) return c;
    }
    this.probes.unreachable++;
    return null;
  }

  /**
   * Query (reads the ground and the blocks). The grove has no tree left to cut: the nearest standing tree of the landscape (painter's trees, paint.js treeCandidate), looked for in squares of rings round the grove, nearest ring first, and as far
   * as it takes: no radius is set (the walk to it fails loudly if the day cannot reach it). Said nothing here; pickTree's caller says when even this finds none.
   * Mutates `report.unloaded`: the count of tree plots looked at whose land is not loaded (isUnloaded), so a caller that found nothing can say so (noTreeWords). Also fills the ground's tree memo on first use of a grove square (treesquares.js: a Command on the memo only; the answer is the same as without it).
   * @param {object} e @param {object} grove @param {Function} get @param {Set<string>} skip - tree keys not to take @param {{unloaded?: number}} [report] @returns {{tree: object, foot: Array}|null}
   */
  farTree(e, grove, get, skip, report = {}) {
    const ground = this.work.rt.ground, g0 = [Math.floor(grove.x / TREE_SQUARE), Math.floor(grove.z / TREE_SQUARE)], from = [e.mob.body.x, e.mob.body.z];
    for (const trees of treeRings(ground, g0[0], g0[1], FAR_RINGS)) { // where trees GROW, by ring, made once per ground and grove square (treesquares.js); whether one stands and is loaded is asked below on every look
      for (const t of trees) if (isUnloaded(get, t)) this.noteUnloaded(report, t); // a plot nobody can look at
      const found = nextTree(trees, get, this.rules, from, skip, t => this.keyOf(e.town.id, t), t => this.noteUnloaded(report, t)); // a tree whose standing columns are not loaded counts as land nobody can look at
      if (found) return found;
    }
    return null;
  }

  /**
   * Command. Counts a tree plot whose land is not loaded in the search's report and remembers the first one (`report.beyond`: the nearest tree the search knows of that lies where nobody can look). Mutates `report`.
   * @param {{unloaded?: number, beyond?: {x: number, z: number}}} report @param {{x: number, z: number}} tree
   */
  noteUnloaded(report, tree) {
    report.unloaded = (report.unloaded ?? 0) + 1;
    report.beyond ??= {x: tree.x, z: tree.z};
  }

  /**
   * Query (reads the blocks). The steps of a villager who found no loaded tree but knows where trees stand beyond the land in view (`report.beyond`): one walk to the last loaded place on the straight line toward them (handlogs.js loadedEdgeToward). Nothing is said
   * here and nothing fails: he goes as far as the land goes, where the day's aggregate takes him if the player is far, and looks again later. Sets `report.edge`. Null when there is no such tree or no loaded step toward it.
   * @param {object} e - villager entry @param {{beyond?: {x: number, z: number}, edge?: object}} report - the search's report @param {(x: number, y: number, z: number) => number} get @returns {Array<{label: string, walk: Function}>|null}
   */
  beyondSteps(e, report, get) {
    if (!report.beyond) return null;
    const b = e.mob.body, edge = loadedEdgeToward(get, {x: b.x, z: b.z}, report.beyond, Math.floor(b.y));
    if (!edge) return null;
    report.edge = edge;
    return [{label: `walk toward the trees beyond the land in view (${edge.x},${edge.z})`, walk: () => ({x: edge.x, z: edge.z})}];
  }

  /**
   * Command (clears `failedTrees`). The tree search of a farmer or miner getting logs by hand: the nearest standing tree no one has claimed and none of `failedTrees` (keys of trees an errand failed to reach); when only failed ones are left they are tried again
   * (the real retry: the world may have changed). The retry is not run when it would ask the same question: with every failed tree also claimed, the skip set is the same, so the answer is the same.
   * Mutates `failedTrees` (cleared on a miss) and `report.unloaded`.
   * @param {object} e @param {object} grove @param {Function} get @param {Set<string>} failedTrees @param {{unloaded?: number}} report @returns {{tree: object, foot: Array}|null}
   */
  farTreeRetry(e, grove, get, failedTrees, report) {
    const first = new Set([...this.claimed, ...failedTrees]), found = this.farTree(e, grove, get, first, report);
    if (found || !failedTrees.size) return found;
    failedTrees.clear();
    const again = new Set(this.claimed);
    return sameKeys(first, again) ? found : this.farTree(e, grove, get, again, report);
  }

  /**
   * Command. A woodcutter who found no tree says so once a sim day in the town log, in words (where the land is not loaded he says that instead: noTreeWords), and looks again after RETRY_SECONDS. Mutates `said`, the town log and the state's `noTreeUntil`.
   * @param {object} e @param {object} s @param {{unloaded?: number}} report - the search's report (farTree)
   */
  saySearchFailed(e, s, report) {
    const rt = this.work.rt, day = rt.state?.snap?.day ?? 0, key = `${e.person.id}:${day}:${report.unloaded ? "unloaded" : "none"}`;
    s.noTreeUntil = rt.clock + NO_TREE_RETRY_SECONDS / rt.g.ages.daySeconds;
    if (this.said.has(key)) return;
    this.said.add(key);
    const text = report.edge ? `${e.person.name} says the nearest trees stand beyond the land in view, and walks toward them` : report.unloaded ? `${e.person.name} cannot look for a tree: ${noTreeWords(report)}, and waits` : `${e.person.name} found no tree standing, in the grove or in the land round it, and waits`;
    rt.events.push({kind: "stuck", day, town: e.town.id, actors: [e.person.id], text, body: true});
  }

  /**
   * Query. The `near` of a felling errand: the logs of the foot are cut from the side the tree is to fall away from into the open (fellwork.js bestFall: the cutter stands one block behind the last log), as a
   * careful woodcutter walks round the tree first; every other cell (the chest) is reached from the plain standing spot (`plain`). A tree with no clear side, or a side with no standing room, is cut from the plain spot.
   * @param {Array<{x: number, y: number, z: number}>} foot @param {{side: boolean, spot: {x: number, y: number, z: number}}} stand - the place standFor found (a route reaches it) @param {(cell) => Array} plain @returns {(cell) => Array} walk steps
   */
  fellNear(foot, stand, plain) {
    return cell => {
      const isFoot = foot.some(f => f.x === cell.x && f.y === cell.y && f.z === cell.z);
      if (!isFoot || !stand.side) return plain(cell);
      const at = stand.spot;
      return [{label: `walk round to the side the tree falls away from (${at.x.toFixed(1)}, ${at.z.toFixed(1)})`, walk: () => ({x: at.x, y: at.y, z: at.z})}];
    };
  }
}
