/**
 * The quarrier's work done with the player's verbs, in the pit the town's builders made (pits.js): the body climbs down the shaft's ladder, takes the next solid block of the gallery's dig order
 * at the face with the pick, at the player's break time, picks up what the block dropped, and carries it up the ladder to the crate beside the pit (stores.js). The gallery is the WORLD's: the next block to
 * dig is the first one of the dig order that is still solid in the world, so what was dug stays dug. Nothing is painted from the sim's amount (pitview.js leaves a pit of a converted job alone after its shaft and chamber).
 * Every figure here is invented and not approved by owner.
 *
 * Glossary: face = the block being dug; shaft = the ladder cell from the street down to the gallery; deliver = carry the pack's rubble to the crate.
 */
import {ofWorkingAge, workingNow} from "./tradeerrands.js";
import {storeCell, stationCell} from "./stores.js";
import {pickSteps} from "./pickchain.js";
import {crateGuard, crateStands, houseCrateCell, isGroundWait, GROUND_WAIT} from "./crateladder.js";
import {toolSteps} from "./toolladder.js";
import {pitOrigin, faceCell, ladderStand, LOWER_Y} from "./pits.js";
import {GROUND_Y} from "./paint.js";
import {lightLevel, seesToWork, ARRIVED_GAP} from "./bodies.js";
import {readLight} from "./lightread.js";
import {MINE_ORES, MINE_VEINED, columnCells, columnsAround, paintMine, oreLeft, inBand, seenOre} from "./minevein.js";
import {PICK_TIERS, blockTier, pickFor, copperPickPays, copperPickPrice} from "./pickpolicy.js";
import {pickKeyOf, pickNeeds, LUMP_KEY, RUBBLE_KEY, COAL_KEY} from "./pickchain.js";
import {strikePlan, strikeSteps, STRIKE_OF} from "./strike.js";
import {torchSteps, TORCH_KEY} from "./torchchain.js";
import {torchesBehind, TORCH_REACH} from "./torchreuse.js";
import {heapCentre, nextSpoilBlock, canCarryHeap} from "./spoilheap.js";
import {groundFree} from "./layout.js";
import {trunkCells, handLogSteps, noTreeWords} from "../../farm/handlogs.js";
import {rulesOf} from "../../nature/felling.js";
import {inventoryOver} from "../../inventory.js";
import {blocks} from "../../blocks.js";
import {GOOD_ITEM} from "./goods.js";
import {recipes} from "../../items.js";
import {crewRank, isLoose, densestFloor, headingOf, columnYs, FIRST_STEP, chooseTunnel, tunnelFace, nearestWorthwhileOre} from "./heading.js";
import {ORES} from "../../oreveins.js";
import {ActorRefusal} from "../../actor/actor.js";
import {digSteps} from "../../actor/digging.js";
import {maxStack} from "../../inventory.js";
import {ITEM} from "../../items.js";
import {standLevels, BODY} from "./walk.js";
import {PICKUP_RADIUS, PICKUP_BODY_HEIGHT} from "../../droplist.js";
import {REACH} from "../../blockwork.js";

/** The y of the ladder's top: one block over the street (pits.js ladderCells). */
const LADDER_TOP = GROUND_Y + 1;
/** What each pit trade digs, carries and works with. The quarrier's blocks are stone, which drops rubble (blocks.js). */
export const PIT_JOBS = {quarrier: {goods: ["rubble", "dirt"], pick: "rubble_pickaxe"},
  miner: {goods: ["copper_lump", "iron_lump", "silver_lump", "gold_nugget", "coal", "rubble", "dirt"], pick: "rubble_pickaxe", ore: MINE_ORES, veined: MINE_VEINED}}; // a miner digs the ore he sees and his pick lifts (rubble pick: copper), else the gallery on: what the blocks drop, all to the crate. The rubble tier is main's ruling, not approved by the owner (stopgap vein, minevein.js)
/** The goods of a pit that are spoil, not ore: what the crate cannot take goes on the heap (spoilheap.js); ore always goes in the crate. */
const SPOIL = ["rubble", "dirt"];
// the gallery's lower block is stone (rubble), the upper one is the ground's dirt (what the world holds)
/** Torches a TEST RIG's named fixture gives a pit worker (tests/pit_fixture.mjs). The product gives him none: his torches come by the ladder (own crate, buy, by hand: torchchain.js). Not approved by owner. */
export const TORCHES = 16;
/** What the card says while the errand's step is under way. */
const DOING = {ground: "waits for the ground to load", noFace: "has no block he can dig now", digging: "works at the stone face", other: "is going to the quarry", noTorch: "has no torch: is digging where the daylight reaches", byHand: "has no logs and no one sells any: is breaking logs by hand for his tools"};
/** A loop over the dig order reads one block each turn: it ends at the first solid block, and this is the guard against an endless open void (a technical limit, not a rule of the trade). */
const SEARCH_LIMIT = 100000;
/** Seconds a body waits after an errand it could not do before it tries again, so the town log is not filled with one refusal each frame. Not approved by owner. */
const RETRY_SECONDS = 30;
/** A miner who cannot make a pick (lumps or logs missing, pickchain.js) tries again a day later: the lumps come with the next day's digging of others and the logs with the woodcutters' day. Not approved by owner. */
/** Seconds with no block to dig before the town log says so (not approved by the owner: a gap of a frame or two between two faces is no news). */
const NO_FACE_TELL_SECONDS = 60;
const WOOD_TIER = "wood", WOOD_PICK = pickKeyOf(WOOD_TIER), WOOD_SHORT_LABEL = "take what the pickaxe is made of", NO_TREE = /no tree stands/;
const PICK_RETRY_DAYS = 1, PICK_SHORT_LABEL = "take what the pick is made of", TORCH_SHORT_LABEL = "take what the torches are made of";
/** The labels of the steps of a dig errand that are about the block dug (digging.js digSteps, actorwork.js near/onto steps): a refusal there puts the block aside; any other refusal (pick, light, ladder) waits RETRY_SECONDS. */
const CELL_STEPS = /^(break the block|walk to within reach|walk up to the drop|pick it up)/;
/** Times a block is tried when the body could not see it (it may have been caught still stepping down a ramp at its spot, a block above the spot it walks to). Not approved by owner. */
const SIGHT_TRIES = 2;

/**
 * Pure function. The first block of the gallery's dig order that is solid in the world and not skipped.
 * @param {number[]} origin - [x, z] of the shaft @param {(x: number, y: number, z: number) => number} get - block id @param {Set<string>} skip - cell keys not to take (refused before)
 * @returns {{x: number, y: number, z: number}|null}
 * @example nextFace([10, 10], (x, y, z) => (x === 11 && y === 36 && z === 8 ? 1 : 0), new Set()) // {x: 11, y: 36, z: 8}
 */
export function nextFace(origin, get, skip) {
  for (let i = 0; i < SEARCH_LIMIT; i++) {
    const [x, y, z] = faceCell(origin, i);
    if (get(x, y, z) > 0 && !skip.has(`${x},${y},${z}`)) return {x, y, z};
  }
  return null;
}

/**
 * Pure function. The walk steps along the shaft's ladder: going down, first to the lip (the standable ground beside the shaft, east of it, where the rung's plate is), then the body takes hold of the
 * ladder and rides it to the height asked (the body layer climbs, the walker gives the player's climbing speed). Going up there is only the ride.
 * @param {number[]} origin - [x, z] @param {number} from - y at the start @param {number} to - y at the end @returns {Array<{label: string, walk: Function}>}
 * @example climbSteps([10, 10], 41, 36).map(s => s.label) // ["walk to the shaft", "climb down the ladder"]
 * @example climbSteps([10, 10], 36, 41).map(s => s.label) // ["climb up the ladder"]
 */
export function climbSteps(origin, from, to) {
  const [x, z] = ladderStand(origin).stand, lip = {label: "walk to the shaft", walk: () => ({x: origin[0] + 1.5, y: from, z: origin[1] + 0.5})};
  return [...(to < from ? [lip] : []), {label: `climb ${to < from ? "down" : "up"} the ladder`, walk: () => ({x, z, y: to, climb: {x, z, y0: from, y1: to}})}];
}

/** Blocks a walk back along a heading goes in one hop. Technical reason: bodies.js routes a goal nearer than SEARCH_AHEAD (24) whole; a goal 200 blocks off is clipped, the route reads as blocked, and the errand fails each frame while the body still walks (town 4, days 8 to 11: 285 failed climbs). */
export const BACK_STRIDE = 16;
/** Cells from the feet's cell to the first cell above the head (a body is two cells high: feet, head). */
const HEAD_CELLS = 2;
/** The lowest block row of the world: a drop cannot fall below it (technical: the fall loop in dropReachable must end over an open void). */
const WORLD_BOTTOM = 0;

/**
 * Pure function. The spots along a miner's own heading from where he stands back toward the shaft, at most `stride` blocks apart (the last is the heading's first cell). The heading is the tunnel he dug, so the way back is known.
 * @param {number[]} origin - [x, z] of the shaft @param {number} rank - crew rank (heading.js) @param {number} floor - the heading's floor y @param {{x: number, z: number}} from - where the body stands @param {number} [stride]
 * @returns {Array<{x: number, y: number, z: number}>} spots (feet), nearest to the body first; empty when the body is already within a stride of the heading's start
 * @example headingBack([10, 10], 0, 34, {x: 70.5, z: 10.5}, 20).map(p => p.x) // [50.5, 30.5, 12.5]
 * @example headingBack([10, 10], 0, 34, {x: 13.5, z: 10.5}, 20) // [] (inside the stride)
 * @example headingBack([10, 10], 0, 34, {x: 25.5, z: 50.5}, 20).map(p => [p.x, p.z]) // [[25.5, 30.5], [25.5, 10.5]] (in a branch 40 blocks to the left of the trunk, 15 columns out: along the branch to the trunk; the trunk way back is inside the stride)
 * @example headingBack([10, 10], 0, 34, {x: -38.5, z: 10.5}).map(p => [p.x, p.y, p.z]) // [] (behind the shaft on the trunk's line)
 * @example headingBack([10, 10], 0, 34, {x: -38.5, z: 30.5}).map(p => [p.x, p.y, p.z]) // [[12.5, 36, 10.5]] (behind the shaft in another tunnel: the heading's first cell, never y 86)
 */
export function headingBack(origin, rank, floor, from, stride = BACK_STRIDE) {
  const {dir, lane} = headingOf(rank), side = [-dir[1], dir[0]], cx = Math.floor(from.x) - origin[0], cz = Math.floor(from.z) - origin[1], spots = []; // cell offsets from the shaft
  const along = cx * dir[0] + cz * dir[1], across = cx * side[0] + cz * side[1] - lane, away = Math.sign(across);
  const spotAt = (s, w) => ({x: origin[0] + dir[0] * s + side[0] * (lane + w) + 0.5, y: columnYs(s - FIRST_STEP, floor)[0], z: origin[1] + dir[1] * s + side[1] * (lane + w) + 0.5});
  if (along < FIRST_STEP && across !== 0) return [spotAt(FIRST_STEP, 0)]; // behind the shaft (another rank's tunnel): no cell of his heading lies there, and columnYs of a negative step reads y 86; the way is the heading's first cell, off the shaft's chamber
  for (let w = across - away * stride; away !== 0 && Math.sign(w) === away; w -= away * stride) spots.push(spotAt(along, w)); // along the branch to the trunk
  if (across !== 0) spots.push(spotAt(along, 0));
  for (let s = along - stride; s > FIRST_STEP; s -= stride) spots.push(spotAt(s, 0)); // along the trunk to the shaft
  if (along - stride > FIRST_STEP) spots.push(spotAt(FIRST_STEP, 0));
  return spots;
}

/**
 * Pure function. Whether a body is in the pit's gallery (a place only the shaft's ladder leads out of): in the shaft's 3 x 3 chamber below the ground, or below the ground with rock over his head. Below the ground alone is not
 * enough: a body wading in a lake (water surface under GROUND_Y) or standing in a hollow is below GROUND_Y with open sky over him, and the way back along a heading he never entered leads nowhere (town 2, miners 33 to 51 blocks from their lot).
 * @param {{x: number, y: number, z: number}} body - feet @param {number[]} origin - [x, z] of the shaft @param {(x: number, y: number, z: number) => number} get - block id
 * @returns {boolean}
 * @example inGallery({x: 63.5, y: 34, z: 20.5}, [61, 20], (x, y, z) => (y >= 36 && y < GROUND_Y ? 1 : 0)) // true (a heading: rock over the head)
 * @example inGallery({x: 61.5, y: 36, z: 20.5}, [61, 20], () => 0) // true (the shaft's foot: open to the sky)
 * @example inGallery({x: 120.5, y: 39.4, z: 90.5}, [61, 20], () => 0) // false (wading in a lake far from the pit)
 */
export function inGallery(body, origin, get) {
  if (body.y >= GROUND_Y) return false;
  if (Math.abs(Math.floor(body.x) - origin[0]) <= 1 && Math.abs(Math.floor(body.z) - origin[1]) <= 1) return true;
  for (let y = Math.floor(body.y) + HEAD_CELLS; y <= GROUND_Y; y++) { const id = get(Math.floor(body.x), y, Math.floor(body.z)); if (id > 0 && blocks[id].cat !== "liquid") return true; } // water over his head is a lake, not a roof
  return false;
}

/**
 * Query. Whether the drop of the block at `cell` can be picked up once the block is broken: a stand within the player's pickup radius exists in the world as it will be with the cell air (nearDrop). A floor cell under unbroken
 * rock fails: its drop lies in a cell the body cannot enter and no neighbour stand is near enough (town 4, 735,35,590: a sealed cavity).
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number}} cell @param {{body: {x: number, z: number}}} actor
 * @returns {boolean}
 * @example dropReachable({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, {x: 3, y: 39, z: 3}, {body: {x: 3.5, z: 3.5}}) // true (a top block: the body stands on the hole's floor level beside it)
 */
export function dropReachable(world, cell, actor) {
  const open = Object.assign(Object.create(world), {getBlock: (x, y, z) => (x === cell.x && y === cell.y && z === cell.z ? 0 : world.getBlock(x, y, z))}); // the world as it will be, everything else of it unchanged
  const rest = {...cell};
  while (rest.y > WORLD_BOTTOM && open.getBlock(rest.x, rest.y - 1, rest.z) === 0) rest.y--; // the drop falls through the air under the hole and lies where it lands (a ceiling ore over the chamber drops to the chamber's floor)
  return nearDrop(open)(rest)[0].walk(actor) !== null;
}

export class PitErrands {
  /** @param {import("./actorwork.js").ActorWork} work */
  constructor(work) {
    this.work = work;
    /** @type {Map<number, {errand: object|null, deliver: boolean}>} */
    this.states = new Map();
    /** Blocks an errand failed at (cell keys): not tried again until a block changes within the player's reach of one (blockChanged), the way the builders park a refused block (crew.js). */
    this.failedAt = new Set(); /** The keys of failedAt put there by a refused errand (finish): the ones a changed block lets go (the others are refusals of the heading code, passed by for good). */ this.parked = new Set();
    work.rt.g.world?.on?.("block", (x, y, z) => this.blockChanged(x, y, z)); // a bare block grid in a test has no changes to tell (as crew.js)
    /** Mines: "x0,z0" of the lot -> {cells: the ore cells painted there so far (minevein.js), columns: the "i,j" keys of the columns veined so far}. */
    this.mines = new Map(); this.ranDry = new Set(); this.sightFails = new Map();
    /** What each miner remembers of the ore his pick could not lift when he saw it: person id -> Map of cell key -> {x, y, z} (the block's drop is read from the world when he weighs it). */
    this.hard = new Map();
    /** The spoil heaps (spoilheap.js): lot key "x0,z0" -> {n: columns of the pyramid looked at}; the miners of a lot share one. */
    this.heaps = new Map();
    /** Trees a hand-log errand failed to reach (trade tree keys): not chosen again until none else stands (handLogs). */
    this.handTrees = new Set();
    /** What happened, for tests and reports: [{person, what, cell?, why?, log}]. */
    this.record = [];
  }

  /** Command. One frame: every shown villager of a converted pit job is followed and, when the work is on and they have no errand, given the next. */
  tick() {
    const rt = this.work.rt, tod = rt.timeOfDay();
    this.work.releaseFormer(this.states, e => !!PIT_JOBS[e.person.job] && this.work.converted(e.person.job), (e, s, why, cut) => this.finish(e, s, why, cut));
    for (const e of rt.avatars.entries.values()) {
      if (!PIT_JOBS[e.person.job] || !this.work.converted(e.person.job)) continue;
      const s = this.states.get(e.person.id) ?? {errand: null, deliver: true, hung: new Map()};
      this.states.set(e.person.id, s);
      this.work.guard(`pit ${e.person.job} ${e.person.name} (${e.person.id})`, () => { // a fault stays his: the other villagers go on (actorwork.js guard)
        if (s.errand) this.follow(e, s);
        if (s.errand) return;
        if ((s.groundWait || s.noFace?.told) && e.goTo) e.goTo.doing = s.groundWait ? DOING.ground : DOING.noFace; // the card keeps the words between two tries of the wait
        if (this.mayBegin(e, tod)) { if (!(rt.clock < (s.retryAt ?? 0))) this.begin(e, s); } else { s.deliver = true; s.tunnel = null; if (!(rt.clock < (s.retryAt ?? 0))) this.leave(e, s); } // a climb out that failed (finish sets retryAt) is tried again after RETRY_SECONDS, not every frame (acts21 rig: 13034 failed errands in 3 days)
      }, error => this.work.fault(e, s, error));
    }
  }

  /** Query. Whether a villager may be given an errand now (as tradeerrands.js). */
  mayBegin(e, tod) {
    const av = this.work.rt.avatars;
    return !!e.mob && !e.chat && !e.indoors && ofWorkingAge(e.person) && workingNow(e, tod, av.emergent) && !av.alarmOf(e.town) && e.places.workLot?.kind === `workplace:${e.person.job}`;
  }

  /** Command. Follows an errand under way: sets the card's text, ends it when over or when the work ended. */
  follow(e, s) {
    const errand = s.errand, rt = this.work.rt;
    if (!e.mob) { this.work.cancel(errand); this.finish(e, s, "the creature went away (the player left)"); return; }
    if (errand.over) { this.finish(e, s, errand.failed ? `${errand.failed.label}: ${errand.failed.why}` : null); return; }
    const emergent = rt.avatars.emergent;
    if (!s.leaving && emergent?.covers(e) && e.day && !workingNow(e, rt.timeOfDay(), emergent)) { this.work.cancel(errand); this.finish(e, s, null, "the work ended: what is in the pack stays in the pack"); return; }
    this.work.hold(e, s.byHand ? DOING.byHand : errand.actor.job?.verb !== "break" ? DOING.other : PIT_JOBS[e.person.job]?.ore && errand.actor.count(TORCH_KEY) === 0 ? DOING.noTorch : DOING.digging);
  }

  /**
   * Command. A block of the world changed: the blocks put aside by a refused errand (parked) within the player's reach (REACH.survival, each axis: the stands, the sight lines and the drops of a block all lie inside it) of it are let go, to be tried again. Mutates `failedAt`.
   * @param {number} x @param {number} y @param {number} z
   * @example pits.blockChanged(10, 36, 12) // "12,37,9" is let go (2, 1, 3 blocks away); "30,37,9" stays
   */
  blockChanged(x, y, z) {
    for (const key of this.parked) {
      const [cx, cy, cz] = key.split(",").map(Number);
      if (Math.abs(cx - x) <= REACH.survival && Math.abs(cy - y) <= REACH.survival && Math.abs(cz - z) <= REACH.survival) { this.failedAt.delete(key); this.parked.delete(key); }
    }
  }

  /** Command. An errand ended: recorded; a refusal is said once in the town log and its block is not tried again. Mutates `failedAt`, `record`, the town log. */
  finish(e, s, why, cut = null) {
    const rt = this.work.rt, cell = s.cell;
    this.record.push({person: e.person.id, what: why ? "failed" : cut ? "cut short" : "done", cell, why, cut, log: s.errand?.log ?? []});
    if (why && s.errand?.failed) {
      const aboutCell = cell && CELL_STEPS.test(s.errand.failed.label); // the step that failed is about the block itself (not the pick, the light, the ladder)
      if (aboutCell && (!s.errand.failed.label.startsWith("break") || this.givenUp(cell, why))) { this.failedAt.add(cell); this.parked.add(cell); } // the block of the refused errand (a sight failed once is tried once more) is put aside until a block changes round it (blockChanged); the miner goes on with another block at once, not after a timer
      if (s.errand.failed.label.startsWith(WOOD_SHORT_LABEL) && NO_TREE.test(why)) s.noWoodUntil = rt.clock + PICK_RETRY_DAYS; // not a log to be had by purchase or from a tree: the last rung, stone by hand (pickToMake), for a day; not approved by the owner
      const copperTry = s.errand.failed.label.startsWith(PICK_SHORT_LABEL) && s.makingCopper; // a miner who still holds a pick and could not make the copper one works on with the pick he has
      const torchTry = s.errand.failed.label.startsWith(TORCH_SHORT_LABEL); // a miner who could not make torches goes on digging by the light he has (the dark face refuses in words)
      const handFailed = s.byHand && !!s.handTree, shortRetry = RETRY_SECONDS / rt.g.ages.daySeconds, itemsRetry = handFailed ? shortRetry : PICK_RETRY_DAYS; // a hand-log trip that failed at one tree says nothing about the logs of the others: the next tree is tried after RETRY_SECONDS, not a day later (a day of waiting cost the quarrier a day of work: 2 breaks)
      if (handFailed) this.handTrees.add(s.handTree); // the tree he could not get logs from is left alone for now
      const heapTry = s.heaping; // the errand was one block for the heap (a failed walk or place): the next errand takes the next column at once (the refusal is still told in the town log below)
      if (torchTry) s.noTorchUntil = rt.clock + itemsRetry;
      else if (heapTry) s.retryAt = 0;
      else if (copperTry) s.noCopperUntil = rt.clock + PICK_RETRY_DAYS;
      else if (!aboutCell || s.errand.failed.label.startsWith(PICK_SHORT_LABEL)) s.retryAt = rt.clock + (s.errand.failed.label.startsWith(PICK_SHORT_LABEL) ? itemsRetry : shortRetry);
      if (s.errand.failed.label !== GROUND_WAIT) rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} could not dig: ${why}`, body: true}); // the ground wait is told once at its start and once at its end (tellGround), not at every try
    }
    if (!why) s.buyUntil = null; // an errand done: the next shortage starts its own wait (tradeerrands.js buyWait)
    if (s.handTree) { rt.actors.trades.claimed.delete(s.handTree); s.handTree = null; } // his claim on the tree ends with the errand, for any reason (done, failed, cut short)
    s.errand = null; s.cell = null; s.leaving = false; s.makingCopper = false; s.byHand = false; s.heaping = false;
  }

  /**
   * Query. The steps out of the gallery: a miner with a heading walks back along it in hops of BACK_STRIDE (worked out when the step's turn comes, from where he stands then), then climbs the ladder; a quarrier only climbs.
   * @param {object} e - villager entry @param {number[]} origin - [x, z] of the shaft @returns {Array}
   */
  climbOut(e, origin) {
    const job = PIT_JOBS[e.person.job], back = {label: "walk back along the heading", steps: a => headingBack(origin, crewRank(this.crewOf(e), e.person.id), this.floorOf(job), a.body).map(spot => ({label: "walk back along the heading", walk: () => spot}))};
    return [...(job.ore ? [back] : []), ...climbSteps(origin, LOWER_Y, LADDER_TOP)];
  }

  /** Command. The work is over and the body is still in the gallery: it climbs out by the ladder (the day cannot walk it up a shaft). Starts an errand of the climb; does nothing on the surface. */
  leave(e, s) {
    const actor = this.work.byPerson.get(e.person.id);
    if (!actor || !e.places.workLot) return;
    const origin = pitOrigin(e.places.workLot), world = this.work.rt.g.world;
    if (!inGallery(actor.body, origin, (x, y, z) => world.getBlock(x, y, z))) return;
    s.leaving = true;
    s.errand = this.work.start(actor, this.climbOut(e, origin), e);
  }

  /**
   * Command. Tells the town log once when no block is left that he can dig now (the idle starts) and once when one is (it ends, with the seconds); keeps `s.noFace` for the card. Mutates `s.noFace` and the town log.
   * @param {object} e @param {object} s @param {boolean} idle - whether begin found no block to dig
   * @example pits.tellNoFace(e, s, true) // "Ada has no block to dig now (see the refusals above)"; later tellNoFace(e, s, false) // "Ada digs again after 600 s"
   */
  tellNoFace(e, s, idle) {
    const rt = this.work.rt, tell = text => rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text, body: true});
    const idleSeconds = () => (rt.clock - s.noFace.since) * rt.g.ages.daySeconds;
    if (idle && !s.noFace) s.noFace = {since: rt.clock, told: false};
    if (idle && !s.noFace.told && idleSeconds() >= NO_FACE_TELL_SECONDS) { s.noFace.told = true; tell(`${e.person.name} has no block to dig now: none within his reach (his tunnels are worked out or cut off)`); } // a gap of a frame or two between two faces is not told
    if (!idle && s.noFace) { if (s.noFace.told) tell(`${e.person.name} digs again after ${Math.round(idleSeconds())} s`); s.noFace = null; }
  }

  /**
   * Query. The steps of a miner making a WOODEN pickaxe by the tool ladder (toolladder.js, as the woodcutter's axe): a finished one in his crate or house crate, else planks and sticks from his pack and crates, logs bought or broken by hand (buyLogs), the bench by his crate, the pick crafted at it. It lifts stone (tier 0): the rubble he digs makes the rubble pick.
   * @param {object} e - villager entry @param {object} lot - his work lot @param {{x: number, y: number, z: number}} chest - his crate @returns {Array} errand steps
   */
  woodPickChain(e, lot, chest) {
    const houseCrate = this.houseCrateOf(e);
    return toolSteps({kind: "pickaxe", tiers: [WOOD_TIER], crates: [{crate: chest, name: "crate"}, ...(houseCrate ? [{crate: houseCrate, name: "house crate"}] : [])], near: this.work.near, benchSpotOf: () => stationCell(lot, e.person.job, "workbench"), buy: {head: () => [], logs: (a, n) => this.buyLogs(e, n), canBuyHead: () => false}});
  }

  /** Command. The next errand: carry what the pack holds when the work begins again or the pack has no room for another stack; else dig the next block. */
  begin(e, s) {
    const rt = this.work.rt, world = rt.g.world, get = (x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 && blocks[id].cat === "light" ? 0 : id; }, job = PIT_JOBS[e.person.job], lot = e.places.workLot;
    const origin = pitOrigin(lot), chest = storeCell(lot, e.person.job);
    if (!chest) return;
    const actor = this.work.actorOfPerson(e, rt.packsOn ? [[job.pick]] : []), {near, onto} = this.work; // his pick comes from his own store when the sim has packs (packdesk.js issueKit); a sim without packs gives him nothing: he makes the pick and the torches by the ladder (own crate, buy, by hand). No torches are ever given
    const inPit = inGallery(actor.body, origin, get);
    const guard = crateGuard({rt, e, s, chest, houseCrate: houseCrateCell(e.places.homeLot), near, buyLogs: (a, n) => this.buyLogs(e, n)}); // an unloaded column (his crate's or his house crate's) is a wait in words, never a throw (it stopped every villager's errand on the page); no crate at the store cell: he makes and sets one by the ladder
    if (guard) { s.errand = this.work.start(actor, [...(inPit && !isGroundWait(guard) ? this.climbOut(e, origin) : []), ...guard], e); return; }
    const below = inPit, held = job.goods.filter(k => actor.count(k) > 0), carrying = held.length > 0, full = job.goods.some(k => !actor.inv.canFit(ITEM[k], maxStack(ITEM[k])));
    if (carrying && (s.deliver || full)) {
      s.deliver = false;
      const crate = inventoryOver(actor.slotsAt(chest)), onHeap = k => SPOIL.includes(k) && !!lot.heap && !crate.canFit(ITEM[k], actor.count(k)); // rubble the crate cannot take is set on the heap (spoilheap.js): a full crate never idles him
      const jammed = k => !SPOIL.includes(k) && !crate.canFit(ITEM[k], actor.count(k)), ruble = SPOIL.find(k => crate.count(k) > 0 && !!lot.heap); // ore that finds the crate full of spoil: he takes a stack of the spoil out and heaps it, then the ore fits (the player's way of making room)
      const stored = held.filter(k => !onHeap(k) && !jammed(k)), spoil = held.find(onHeap); s.heaping = !!spoil || (held.some(jammed) && !!ruble);
      if (!spoil && ruble && held.some(jammed)) {
        const n = Math.min(crate.count(ruble), maxStack(ITEM[ruble]));
        s.errand = this.work.start(actor, [...(below ? this.climbOut(e, origin) : []), ...near(chest), {label: `take ${n} ${ruble} out of the crate to make room`, job: a => a.takeJob(chest, ruble, n)}, ...this.heapSteps(e, lot, ruble, n, near)], e);
        return;
      } // a stack of spoil per errand (the climb out is the dear part, so he sets as many as he has room to dig on for); a column he cannot reach ends the errand and the next errand takes the next column at once
      s.errand = this.work.start(actor, [...(below ? this.climbOut(e, origin) : []), ...(stored.length ? near(chest) : []), ...stored.map(k => ({label: `put the ${k} in the crate`, job: a => a.putJob(chest, k, a.count(k))})), ...(spoil ? this.heapSteps(e, lot, spoil, Math.min(actor.count(spoil), maxStack(ITEM[spoil])), near) : [])], e);
      return;
    }
    const picks = this.picksHeld(actor, job), making = this.pickToMake(e, actor, chest, picks, get);
    if (making === "wood") { s.errand = this.work.start(actor, [...(below ? this.climbOut(e, origin) : []), ...this.woodPickChain(e, lot, chest)], e); return; } // no pick and no rubble: the wooden pick by the ladder (toolladder.js)
    if (making === "rubble" || making === "copper") { s.makingCopper = making === "copper"; s.errand = this.work.start(actor, [...(below ? this.climbOut(e, origin) : []), ...this.pickChain(e, lot, chest, making)], e); return; } // no pick, or the copper one pays: he makes it (pickchain.js)
    const takeDown = job.ore && actor.count(TORCH_KEY) === 0 ? this.takeDownSteps(e, s, origin, get, near, onto) : []; // no torch in the pack: first the ones hung too far behind his face to light it (torchreuse.js)
    if (takeDown.length) { s.errand = this.work.start(actor, [...(below ? [] : climbSteps(origin, LADDER_TOP, LOWER_Y)), ...takeDown], e); return; }
    if (job.ore && actor.count(TORCH_KEY) === 0 && !(rt.clock < (s.noTorchUntil ?? 0))) { s.errand = this.work.start(actor, [...(below ? this.climbOut(e, origin) : []), ...this.torchChain(e, lot, chest)], e); return; } // no torch in the pack: he makes a batch (torchchain.js)
    const striking = job.ore && !carrying ? this.strikeErrand(e, s, actor, lot, chest, get) : null; // the morning chore: coin from the metal in the crate
    if (striking) { s.errand = this.work.start(actor, [...(below ? this.climbOut(e, origin) : []), ...striking], e); return; }
    const handDig = making === "hand", cell = job.ore ? (handDig ? this.handFace(e, origin, get, actor) : this.oreWork(e, actor, lot, origin, get, picks)) : nextFace(origin, get, this.failedAt);
    this.tellNoFace(e, s, !cell);
    if (!cell) return; // no block he can dig now: the card says so (tellNoFace) and he looks again at the next frame, as before (a wait here cost the miner of frontier_minedaily half his breaks)
    s.deliver = false; s.cell = `${cell.x},${cell.y},${cell.z}`;
    const tier = blockTier(get(cell.x, cell.y, cell.z)), lifts = handDig ? null : pickFor(tier, picks), pick = handDig ? null : lifts ?? picks[picks.length - 1]; // the cheapest pick that lifts the block; none does: the strongest he has clears it, the block gives nothing
    const light = {label: "see to the light", steps: a => this.lightSteps(a, cell, near, s)};
    s.errand = this.work.start(actor, [...(below ? [] : climbSteps(origin, LADDER_TOP, LOWER_Y)), light, ...digSteps(cell, {pick, near: c => this.tightly(near(c)), onto: nearDrop(world), shared: true, through: !handDig && !lifts})], e);
  }

  /**
   * Query. The steps that set `count` blocks of spoil on the pit lot's heap (spoilheap.js): each step looks for its column when its turn comes (the world changes as he walks), walks to a place that reaches it, and sets the block with the player's place verb.
   * @param {object} e - villager entry @param {{x0: number, z0: number, heap: number[]}} lot @param {string} key - the item set (rubble, dirt) @param {number} count @param {Function} near - cell => walk steps @returns {Array}
   */
  heapSteps(e, lot, key, count, near) {
    const rt = this.work.rt, world = rt.g.world, lotKey = `${lot.x0},${lot.z0}`, heap = this.heaps.get(lotKey) ?? this.heaps.set(lotKey, {n: 0}).get(lotKey), centre = heapCentre(lot.heap);
    const column = {getBlock: (x, y, z) => world.getBlock(x, y, z), topY: (x, z) => { let y = rt.ground.heightAt(x, z); while (world.getBlock(x, y + 1, z) !== 0 && !blocks[world.getBlock(x, y + 1, z)].replaceable) y++; return y; }}; // the ground block of the column, then up over whatever stands on it (the heap, a tree) but not over grass: a block set on tall grass replaces it (blockwork.js), and a column skipped for its grass stayed a hole in the heap that walled the quarrier in (3 days: 0 breaks on days 2 and 3)
    return Array.from({length: count}, () => ({label: `set a ${key} block on the spoil heap`, steps: () => {
      const cell = nextSpoilBlock(heap, centre, column,(x, z) => groundFree(e.town, x, z), id => canCarryHeap(blocks[id]));
      return [...near({...cell, y: cell.y - 1}), {label: `set the ${key} on the heap at ${cell.x},${cell.y},${cell.z}`, job: a => a.placeJob(cell, key)}];
    }}));
  }

  /** Query. The pick keys in a pack, cheapest tier first (a copper pick from a kit counts as one). @param {object} actor @param {{pick: string}} job @returns {string[]} @example this.picksHeld(actor, PIT_JOBS.miner) // ["rubble_pickaxe"] */
  picksHeld(actor, job) {
    return [...new Set([...PICK_TIERS.map(pickKeyOf), job.pick])].filter(k => actor.count(k) > 0).sort((p, q) => PICK_TIERS.indexOf(p.split("_")[0]) - PICK_TIERS.indexOf(q.split("_")[0]));
  }

  /**
   * Command (reachableFace: when it refuses a face it mutates `failedAt` and tells the town log once). The block his bare hands would break next, by the check the dig itself makes: a miner's heading face when its drop can be picked up (handFace), a quarrier's next face (nextFace); null when there is none.
   * @param {object} e - villager entry @param {object} actor @param {Function} get - block id of a cell with the lamps read as air @returns {{x: number, y: number, z: number}|null}
   */
  handBlock(e, actor, get) {
    const origin = pitOrigin(e.places.workLot);
    return PIT_JOBS[e.person.job].ore ? this.handFace(e, origin, get, actor) : nextFace(origin, get, this.failedAt);
  }

  /**
   * Query. What a miner makes next, by the cheapest tier that does the job (main's ruling, not approved by the owner): "copper" when he holds no copper pick, his crate holds the lumps and what the tier-2 ore he remembers would
   * fetch is more than the pick costs (pickpolicy.js copperPickPays); "rubble" when he holds no pick; "hand" when he holds none, neither his pack nor his crate holds the rubble and a block can be broken and picked up by hand (handBlock); "wood" (the wooden pick by the ladder) when he holds none and no hand block exists (the hands again when no log can be had at all); else null.
   * @returns {"copper"|"wood"|"rubble"|"hand"|null}
   */
  pickToMake(e, actor, chest, picks, get) {
    const s = this.states.get(e.person.id), crate = inventoryOver(actor.slotsAt(chest)), price = copperPickPrice();
    if (!picks.includes(pickKeyOf("copper")) && !(this.work.rt.clock < (s.noCopperUntil ?? 0)) && crate.count(LUMP_KEY) >= price.lumps && this.copperPays(e, get)) return "copper";
    if (picks.some(k => k !== WOOD_PICK)) return null; // he holds a rubble or better pick
    if (actor.count(RUBBLE_KEY) + crate.count(RUBBLE_KEY) >= pickNeeds(recipes, "rubble").headN) return "rubble"; // the rubble of the stone he dug with the wooden pick (or what he holds): the rubble pick
    if (picks.length > 0) return null; // the wooden pick digs stone for the rubble
    if (this.handBlock(e, actor, get)) return "hand"; // no pick, no rubble, and a block his hands can break and pick up: the bare-hand route first (main's ruling, not approved by the owner: on the quarry rig a rubble pick takes 3.5 game h by hand against 5.5 h by the wooden pick)
    return this.work.rt.clock < (s.noWoodUntil ?? 0) ? "hand" : "wood"; // no hand block (the page: every drop would fall where nobody can stand): the wooden pick by the ladder (logs bought or by hand, planks, sticks, the bench); only when no log can be had at all does he go back to the hands
  }

  /** Query. Whether the tier-2 ore this miner remembers would fetch more than a copper pick costs (pickpolicy.js copperPickPays). @returns {boolean} */
  copperPays(e, get) {
    const price = copperPickPrice(), seen = [...(this.hard.get(e.person.id)?.values() ?? [])].filter(c => blocks[get(c.x, c.y, c.z)]?.drop && blockTier(get(c.x, c.y, c.z)) > 1).map(c => blocks[get(c.x, c.y, c.z)].drop);
    return copperPickPays(seen, price.strokes, price.lumps, price.makingSeconds, price.secondsPerLump).pays;
  }

  /**
   * Command. The miner's morning chore (once a sim day, after he has put his pack in the crate): strike the metal in his crate into coin (strike.js: smelt copper at the kiln, strike at the forge beside his crate). Copper lumps for
   * a copper pick he would make are kept back (the reserve). Returns the errand's steps, or null when it is not time or there is nothing to strike. Mutates the state's `struckDay`.
   * @returns {Array|null}
   */
  strikeErrand(e, s, actor, lot, chest, get) {
    const day = Math.floor(this.work.rt.clock);
    if (s.struckDay === day) return null;
    s.struckDay = day;
    const crate = inventoryOver(actor.slotsAt(chest)), reserve = this.copperPays(e, get) ? copperPickPrice().lumps : 0;
    if (!strikePlan(Object.fromEntries([...STRIKE_OF.map(x => x.lump), COAL_KEY].map(k => [k, crate.count(k)])), reserve).length) return null;
    return strikeSteps({crate: chest, kiln: stationCell(lot, "miner", "kiln"), forge: stationCell(lot, "miner", "forge"), near: this.work.near, reserve});
  }

  /**
   * Command (sets the state's `tunnel`; says once in the town log when nothing is left). The next face of the miner's work: the first solid cell of the tunnel he works this trip. At the start of a trip (his tunnel is unset), or when his tunnel is cut off, he chooses the tunnel whose
   * next face is the shortest walk from the shaft (heading.js chooseTunnel: the trunk, or a branch off it), and stays in it until the trip ends. Mutates `states`, the town log.
   * @returns {{x: number, y: number, z: number}|null}
   */
  tunnelFaceOf(e, origin, get) {
    const s = this.states.get(e.person.id), rank = crewRank(this.crewOf(e), e.person.id), floor = this.floorOf(PIT_JOBS[e.person.job]);
    const kept = s.tunnel === null || s.tunnel === undefined ? null : tunnelFace(origin, rank, s.tunnel, get, this.failedAt, floor); // the tunnel of this trip, if it still has a face he can reach
    if (kept) return kept;
    const next = chooseTunnel(origin, rank, get, this.failedAt, floor);
    s.tunnel = next ? next.k : null;
    if (!next) this.sayWorkedOut(e);
    return next ? next.face : null;
  }

  /** Query (see reachableFace). The face a pickless miner breaks by hand for the rubble of his first pick: the next block of his own heading, when its drop can be picked up. @returns {{x: number, y: number, z: number}|null} */
  handFace(e, origin, get, actor) {
    const face = this.tunnelFaceOf(e, origin, get);
    return face && this.reachableFace(e, actor, face, get);
  }

  /**
   * Query. The steps of a miner's pick chain (pickchain.js) at the kiln and the workbench beside his crate, taking the logs from his own pack, crate and house crate, else buying them (buyLogs).
   * @param {object} e - villager entry @param {object} lot - his work lot @param {{x: number, y: number, z: number}} chest - his crate @returns {Array} errand steps
   */
  pickChain(e, lot, chest, tier) {
    return pickSteps({crate: chest, kiln: stationCell(lot, e.person.job, "kiln"), bench: stationCell(lot, e.person.job, "workbench"), houseCrate: this.houseCrateOf(e), buyLogs: (a, n) => this.buyLogs(e, n), near: this.work.near, tier});
  }

  /**
   * Command (registers his house crate with the books). His house crate when a container stands there, else null: the chains read the slots of every crate they are given (actor.slotsAt refuses a cell with no container: "is not a container"), and begin has made sure the ground is loaded.
   * @param {object} e - villager entry @returns {{x: number, y: number, z: number}|null}
   */
  houseCrateOf(e) {
    const rt = this.work.rt, cell = houseCrateCell(e.places.homeLot);
    if (cell) rt.packs?.registerHouseCrate(cell, e.person.id, e.person.home?.head ?? e.person.id); // his own household's crate (the cell the market puts what a person buys in, stallbuy.js stow): he takes from it as his own
    return cell && crateStands(rt.g.world, cell) ? cell : null;
  }

  /**
   * Query. The steps of a miner's batch of torches (torchchain.js) at the workbench beside his crate, taking the coal and the log from his own pack, crate and house crate, else buying the log (buyLogs).
   * @param {object} e - villager entry @param {object} lot - his work lot @param {{x: number, y: number, z: number}} chest - his crate @returns {Array} errand steps
   */
  torchChain(e, lot, chest) {
    const rt = this.work.rt;
    return torchSteps({crate: chest, bench: stationCell(lot, e.person.job, "workbench"), kiln: stationCell(lot, e.person.job, "kiln"), coalSold: !!rt.shoppingOn && !!GOOD_ITEM.coal, houseCrate: this.houseCrateOf(e), buyLogs: (a, n) => this.buyLogs(e, n), buyCoal: (a, n) => this.buyCoal(e, n), near: this.work.near});
  }

  /**
   * Command. A miner with no coal of his own for torches sends himself to buy it (rt.shop.errand: a stall or a seller's door, paid in his own coin, put in his house crate), then this errand refuses in words and the chain is tried again a day later (torchTry).
   * Coal is not a sim good yet (goods.js GOOD_ITEM has none; the ledger owner books it): until it is, this says so in words instead of starting an errand. Mutates the shop desk (one errand). Throws ActorRefusal in every case.
   * @param {object} e @param {number} missing - coal short
   */
  buyCoal(e, missing) {
    const shop = this.work.rt.shop, id = e.person.id;
    if (!this.work.rt.shoppingOn) throw new ActorRefusal(`cannot make torches: no coal in his pack, crate or house, and this sim has no market to buy it in`);
    if (!GOOD_ITEM.coal) throw new ActorRefusal(`cannot make torches: no coal in his pack, crate or house, and coal is not a sim good yet (goods.js GOOD_ITEM), so nobody can sell it to him`);
    if (!shop.errandOf(id)) shop.errand(id, "coal", missing);
    throw new ActorRefusal(`cannot make torches: no coal, he is sent to buy ${missing} (${shop.errandOf(id).state})`);
  }

  /**
   * Command. A miner short of logs for his pick sends himself to buy them (market9: rt.shop.errand: a stall or a seller's door, paid in his own coin, put in his house crate); this errand then refuses in words, and the chain is tried again a day later with the logs in his crate.
   * Mutates the shop desk (one errand). Throws ActorRefusal while the purchase is under way (until the end of the sim day, as the woodcutter's: tradeerrands.js buyWait); where nobody sells enough wood (no shopping in this sim, no stall lists it) or the day's wait is over, returns the steps of breaking the logs by hand (handLogs).
   * @param {object} e @param {number} missing - logs short
   */
  buyLogs(e, missing) {
    const trades = this.work.trades, shop = this.work.rt.shop, id = e.person.id;
    if (trades.buyable(e, this.states.get(id), "wood", missing)) trades.buyWait(e, this.states.get(id), "wood", missing, "logs", "tools", trades.handPatience(e, missing)); // the woodcutter's rule (tradeerrands.js): somebody of his town lists enough wood: the purchase is tried for as long as breaking the logs by hand would take; throws while it is under way
    if (shop?.activeErrand(id)) shop.cancelErrand(id); // no one sells wood enough (or there is no market), or his day's wait is over: the player's way, he breaks the logs of a tree by hand (farm/handlogs.js)
    return this.handLogs(e, missing);
  }

  /**
   * Query (reads the ground and the blocks). The steps of a pit worker getting `missing` logs with his bare hands, as a player with no axe does (farm/handlogs.js, main's ruling, not approved by the owner): the nearest standing tree to his crate (the woodcutter's far tree search),
   * its logs from the foot up broken and picked up. A trunk shorter than `missing` gives fewer; the chain is tried again. The card says so (s.byHand). Throws ActorRefusal when no tree stands.
   * @param {object} e - villager entry @param {number} missing - logs wanted @returns {Array} steps
   */
  handLogs(e, missing) {
    const rt = this.work.rt, trades = this.work.trades, get = (x, y, z) => rt.g.world.getBlock(x, y, z), rules = rulesOf(blocks), chest = storeCell(e.places.workLot, e.person.job), s = this.states.get(e.person.id);
    const report = {}, found = trades.farTreeRetry(e, {x: chest.x, z: chest.z}, get, this.handTrees, report); // when only failed trees are left they are tried again (fieldwork.js handLogs)
    if (!found) {
      const go = trades.beyondSteps(e, report, get); // the nearest trees stand beyond the land in view: he walks toward them (the aggregate takes him past the draw distance), he does not fail (tradeerrands.js beyondSteps)
      if (go) { trades.saySearchFailed(e, s, report); return go; }
      throw new ActorRefusal(`cannot make his tools: ${missing} logs short, no one sells wood and ${noTreeWords(report)}`);
    }
    s.byHand = true; s.handTree = trades.keyOf(e.town.id, found.tree); trades.claimed.add(s.handTree); // the first to set out owns the tree: the shared set every tree search skips (farTree), released when his errand ends (finish), so a miner, a farmer and a woodcutter never go to one tree for logs another has taken
    const actor =this.work.byPerson.get(e.person.id), cells = trunkCells(get, rules.isLog, found.foot[0], missing), standable = cells.findIndex(c => !this.work.near(c)[0].walk(actor)); // a crown can hide the upper logs of a trunk: the walk to a log nobody can reach would end the errand before the logs lying on the ground are picked up, so the trunk is cut where his hands reach
    const reach = standable < 0 ? cells : cells.slice(0, standable);
    if (!reach.length) throw new ActorRefusal(`no place to stand within reach of the foot of the tree at ${found.foot[0].x},${found.foot[0].y},${found.foot[0].z}`);
    return handLogSteps({cells: reach, near: this.work.near, onto: nearDrop(rt.g.world)});
  }

  /**
   * Command. Veins the columns of the mine's ground that a body at `cell` looks round, once each (minevein.js columnCells: the game's own ore table, seeded from the lot, painted into rock only, never refilled).
   * Mutates the world and `mines`. @returns {object} the mine {cells, columns}
   */
  veinAround(e, lot, origin, cell) {
    const world = this.work.rt.g.world, key = `${lot.x0},${lot.z0}`, mine = this.mines.get(key) ?? {cells: [], columns: new Set()};
    this.mines.set(key, mine);
    for (const c of columnsAround(origin, cell)) {
      if (mine.columns.has(c)) continue;
      mine.columns.add(c);
      const [i, j] = c.split(",").map(Number);
      mine.cells.push(...paintMine(world, columnCells(origin, lot, i, j, PIT_JOBS[e.person.job].veined ?? PIT_JOBS[e.person.job].ore)));
    }
    return mine;
  }

  /**
   * Command. The heading's face has ground that runs (sand, gravel) directly over it: it falls into the cell the moment the cell opens, and a plank cannot be placed into a roof cell that is still sand. Said once per face in the
   * town log, in words; the body does not dig there. (A heading deeper under the running ground, by a ramp, is not built.) Mutates the town log and `ranDry`.
   */
  refuseRunning(e, face) {
    const key = `${e.person.id}:${face.x},${face.y},${face.z}`, rt = this.work.rt;
    if (this.ranDry.has(key)) return;
    this.ranDry.add(key);
    rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} could not drive the heading: the ground over it runs (sand or gravel) and would fall into the cell as it opens; no plank can be set under it first`, body: true});
  }

  /**
   * Command (counts in `sightFails`). Whether a block whose break failed is not tried again: any failure but a sight one gives it up at once; a block the body could not see is given up on the SIGHT_TRIES-th time.
   * @param {string} cell - "x,y,z" @param {string} why - the failure in words @returns {boolean}
   */
  givenUp(cell, why) {
    if (!why.includes("cannot see")) return true;
    const times = (this.sightFails.get(cell) ?? 0) + 1;
    this.sightFails.set(cell, times);
    return times >= SIGHT_TRIES;
  }

  /**
   * Query. The floor of a trade's heading: the height where the ore he wants is densest (heading.js densestFloor), or `floorOverride` when a test sets one (the depth experiments: a miner made to work a shallower or deeper floor).
   * @param {{ore?: string[]}} job @returns {number}
   * @example this.floorOf(PIT_JOBS.miner) // 34
   */
  floorOf(job) {
    return this.floorOverride ?? densestFloor(ORES, job.ore);
  }

  /** Command. Says once per man in the town log that no face of his mine can be reached (every tunnel is worked out or cut off by a block that would not break): the card of a man with nothing to do is never silent. Mutates `ranDry` and the town log. */
  sayWorkedOut(e) {
    const key = `${e.person.id}:worked out`, rt = this.work.rt;
    if (this.ranDry.has(key)) return;
    this.ranDry.add(key);
    rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} has no face left to dig: every tunnel of his mine is worked out or cut off by a block that would not break`, body: true});
  }

  /** Query. The people of the town working the same pit and trade as `e` (the crew), by person id. */
  crewOf(e) {
    return [...this.work.rt.avatars.entries.values()].filter(x => x.places.workLot === e.places.workLot && x.person.job === e.person.job).map(x => x.person.id);
  }

  /**
   * Command. The next block of a mine: the nearest ore the body SEES (exposed, lit above the game's DARK_SPAWN, in view), else the next block of the miner's own heading (heading.js: each man of the crew drives a tunnel
   * of his own, so no two work one face). The ground is veined (by the game's own ore table) in each column the heading enters, once; ore is never made again. Mutates `mines` and the world (veins, first time per column).
   * @returns {{x: number, y: number, z: number}|null}
   */
  oreWork(e, actor, lot, origin, get, picks) {
    const rt = this.work.rt, world = rt.g.world, floor = this.floorOf(PIT_JOBS[e.person.job]), face = this.tunnelFaceOf(e, origin, get);
    if (!face) return null;
    if (isLoose(get(face.x, face.y + 1, face.z))) { this.refuseRunning(e, face); this.failedAt.add(`${face.x},${face.y},${face.z}`); this.states.get(e.person.id).tunnel = null; return null; } // passed by; the next trip chooses a tunnel again
    const mine = this.veinAround(e, lot, origin, face), reach = oreLeft(mine.cells, get).filter(c => inBand(c, face.y));
    const skyScale = rt.g.mobs.skyScale ?? 1, opaque = (x, y, z) => get(x, y, z) > 0;
    const openLight = c => Math.max(-1, ...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter(([dx, dy, dz]) => get(c.x + dx, c.y + dy, c.z + dz) === 0).map(([dx, dy, dz]) => readLight(world, c.x + dx, c.y + dy, c.z + dz)).filter(l => l).map(l => lightLevel(l, skyScale))); // a face beside a cell nobody has lit is not counted (unknown, lightread.js)
    const seen = seenOre(reach, actor.body, openLight, opaque, this.failedAt), lifts = c => pickFor(blockTier(get(c.x, c.y, c.z)), picks), memory = this.hard.get(e.person.id) ?? new Map();
    this.hard.set(e.person.id, memory);
    for (const c of seen.filter(c => !lifts(c))) memory.set(`${c.x},${c.y},${c.z}`, c); // ore his pick cannot lift stays where it is, and he remembers where
    const here = seen.find(c => lifts(c) && dropReachable(world, c, actor));
    if (here) return here;
    const back = nearestWorthwhileOre(origin, oreLeft([...memory.values()], get).filter(c => lifts(c) && !this.failedAt.has(`${c.x},${c.y},${c.z}`) && dropReachable(world, c, actor)), face.distance); // ore he saw and could not lift, now that his pick lifts it: he goes back when it is no farther than his next face
    return back ?? this.reachableFace(e, actor, face, get); // ore whose drop would fall where he cannot stand is left (he sees it again once the rock over it is gone)
  }

  /**
   * Command (when it refuses: mutates `failedAt`, `ranDry` and the town log). The face of the heading when its drop can be picked up after it is broken (dropReachable); null when it cannot: the heading's own order digs a column top down, so this holds unless a cell
   * above was refused; the body does not break the cell then (it is passed by), and the town log says so once.
   * @returns {{x: number, y: number, z: number}|null}
   */
  reachableFace(e, actor, face, get) {
    if (dropReachable(this.work.rt.g.world, face, actor)) return face;
    const key = `${e.person.id}:sealed:${face.x},${face.y},${face.z}`, rt = this.work.rt;
    this.failedAt.add(`${face.x},${face.y},${face.z}`); // passed by: the heading goes on with the next cell
    if (!this.ranDry.has(key)) { this.ranDry.add(key); rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} did not break the block at ${face.x},${face.y},${face.z}: its drop would fall where nobody can stand to take it`, body: true}); }
    return null;
  }

  /**
   * Query. The walk steps of `steps` with the body's arrival tightened to LEAN blocks of the spot: the body layer counts a body at its spot within 0.6 blocks, which in a tunnel one block wide lets him stop at the edge of the cell,
   * where the corner of the side wall hides the block he is to break ("cannot see: a block is in the way").
   * @param {Array<{label: string, walk: Function}>} steps - walk steps (actorwork.js near) @returns {Array} the same steps whose spot carries `within: LEAN`
   * @example this.tightly(near(cell))[0].walk(actor).within // 0.2
   */
  tightly(steps) {
    return steps.map(step => ({...step, walk: a => { const spot = step.walk(a); return spot && {...spot, within: LEAN}; }}));
  }

  /**
   * Command (when its steps are made: forgets the torches it takes down). The steps that take down the torches this miner hung too far behind his next face to light it (torchreuse.js torchesBehind), with the player's break verb, picking them up again:
   * the player's way of carrying light forward in a long tunnel. Nothing when none hangs behind. Mutates the state's `hung` and, when the steps run, the world and his pack.
   * @param {object} e @param {object} s - his state @param {number[]} origin @param {Function} get - block read (torches as air) @param {Function} near - cell => walk steps @param {Function} onto - cell => walk steps onto a drop
   * @returns {Array} errand steps
   */
  takeDownSteps(e, s, origin, get, near, onto) {
    const face = this.tunnelFaceOf(e, origin, get), world = this.work.rt.g.world;
    if (!face) return [];
    const cells = torchesBehind(s.hung, face, TORCH_REACH).filter(c => blocks[world.getBlock(c.x, c.y, c.z)]?.key === TORCH_KEY);
    for (const key of [...s.hung.keys()]) if (blocks[world.getBlock(...key.split(",").map(Number))]?.key !== TORCH_KEY) s.hung.delete(key); // a torch that is gone (broken by someone) is not his to take down
    for (const c of cells) s.hung.delete(`${c.x},${c.y},${c.z}`);
    s.downTotal = (s.downTotal ?? 0) + cells.length; // counted for the tables: torches hung and taken down over the run
    return cells.flatMap(c => digSteps(c, {pick: null, near, onto: nearDrop(world), shared: true}));
  }

  /** Query. The steps that hang a torch (a real block) beside the place the body will stand when the light there is under TORCH_BELOW: none when it is lit enough. The hung torch is noted in his state (hung) with the tunnel he works in. */
  lightSteps(a, cell, near, s) {
    const world = this.work.rt.g.world, spot = near(cell)[0].walk(a);
    if (!spot) return [];
    const x = Math.floor(spot.x), y = Math.floor(spot.y), z = Math.floor(spot.z), l = readLight(world, x, y, z);
    if (!l) return []; // UNKNOWN light at the spot (lightread.js): no torch is hung and no refusal is made on a light nobody has read
    if (seesToWork(lightLevel(l, this.work.rt.g.mobs.skyScale ?? 1))) return [];
    if (a.count("torch") === 0) return [{label: "see the face", job: () => ({verb: "check", seconds: 0, finish: () => { throw new ActorRefusal("it is too dark at the face to work and there is no torch in the pack"); }})}];
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({x: x + dx, y, z: z + dz})).find(c => world.getBlock(c.x, c.y, c.z) === 0 && world.getBlock(c.x, c.y - 1, c.z) > 0);
    const note = {label: "note the torch", job: () => ({verb: "check", seconds: 0, finish: () => { s.hung.set(`${side.x},${side.y},${side.z}`, s.tunnel ?? 0); s.hungTotal = (s.hungTotal ?? 0) + 1; return {}; }})}; // the trunk (0) when his tunnel is not set: its torches stay
    return side ? [...near(cell), {label: "hang a torch", job: b => b.placeJob(side, "torch")}, note] : [];
  }
}

/** Blocks short of the player's pickup radius (droplist.js PICKUP_RADIUS) a body stands from a drop it walks up to, so it is picked up at the first look. Not approved by owner. */
const PICKUP_MARGIN = ARRIVED_GAP; // a body stops up to ARRIVED_GAP short of its spot (bodies.js), and may stop on the far side
/** Blocks a body's centre may lean from the middle of a cell toward a neighbour: half a block less the half width of its box (walk.js BODY). */
const LEAN = 0.5 - BODY.w / 2;

/**
 * Query. The walk step to a drop lying in a cell: the nearest standable spot (walk.js standLevels: the real collision boxes, so a one-block hole is not entered) from which the player's pickup rule takes it.
 * @param {{getBlock: Function}} world @returns {(cell: {x: number, y: number, z: number}) => Array<{label: string, walk: Function}>}
 * @example nearDrop(world)({x: 5, y: 36, z: 5})[0].label // "walk up to the drop at 5,36,5"
 */
export const nearDrop = world => cell => [{label: `walk up to the drop at ${cell.x},${cell.y},${cell.z}`, walk: a => {
  const drop = [cell.x + 0.5, cell.y + 0.25, cell.z + 0.5], found = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const y of standLevels(world, cell.x + dx, cell.z + dz, cell.y - 2, cell.y + 1)) {
    const lean = (c, d) => Math.max(-LEAN, Math.min(LEAN, d - c)), cx = cell.x + dx + 0.5, cz = cell.z + dz + 0.5; // the body stands as near the drop as its box keeps inside the cell
    const spot = {x: cx + lean(cx, drop[0]), y, z: cz + lean(cz, drop[2])};
    if (Math.hypot(spot.x - drop[0], spot.y + PICKUP_BODY_HEIGHT - drop[1], spot.z - drop[2]) < PICKUP_RADIUS - PICKUP_MARGIN) found.push({spot, d: Math.hypot(spot.x - a.body.x, spot.z - a.body.z)});
  }
  return found.sort((p, q) => p.d - q.d)[0]?.spot ?? null;
}}];
