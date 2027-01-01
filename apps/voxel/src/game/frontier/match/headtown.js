/**
 * A Frontier town run WITHOUT a browser: the real sim, the real plan, real block columns from the terrain generator, the real Avatars (the day's places) and the real Bodies (walking on the blocks
 * with the game's own physics). No renderer, no creatures with models: a creature here is `{body}`. This is what lets the match harness run a town for many game days in node.
 * Glossary: head town = the stand-in runtime of one town (`rt`), its block world, and its villagers' entries; step = one tick of game seconds in which every villager's body chases the place the day gives.
 */
import {createDemoSim, setBodySettings} from "../world/demosim.js";
import {DEMO} from "../world/age.js";
import {createAgeTerrain} from "../../ages/terrainAge.js";
import {ageSeed} from "../../ages/catalog.js";
import {colIndex, CS, MAX_Y} from "../../constants.js";
import {ID, blocks} from "../../blocks.js";
import {Avatars, paceOf} from "../world/life.js";
import {fishSite} from "../world/sites.js";
import {timeOfDay} from "../world/calendar.js";
import {DAY_SECONDS} from "../../weather/model.js";
import {TILE_SIZE} from "../../textures.js";
import {WorkView} from "../world/workview.js";
import {FarmFx} from "../world/farmfx.js";
import {pileSpot} from "../world/marketcarry.js";
import {attachBuilders} from "./builders.js";
import {MultiBlocks} from "../../multiblock/manager.js";
import {ActorWork} from "../world/actorwork.js";
import {attachedSupported} from "../../support.js";
import {makeRealLight} from "./reallight.js";

/** The one walking speed of a villager at pace 1 (blocks per second): walkspeed.js, the same value life.js and rounds.js use (no copy). */
export {WALK_SPEED} from "../world/walkspeed.js";

/** Height of a villager's body box (blocks): walk.js BODY. */
const BODY_W = 0.6, BODY_H = 1.25;
/** Where the player stands: far from every town, so nothing is "still" for the player's room and no body is dropped by a distance rule. */
export const FAR_AWAY = -1e7;

/**
 * Command (reads nothing, writes nothing yet: the returned manager writes door blocks through `g.sim.set`). The game's own multi-block manager (multiblock/manager.js: constructAt, cellsOf, toggle, bodyInWay, the rules of every door and gate) without its renderer: `start` (the swing's picture, which writes the renderer's chunk arrays) does nothing, so a door is open or shut the moment toggle writes its blocks. The same stand-in tests/actor.mjs uses. Bodies (bodies.js) open doors through it exactly as in the browser.
 * @param {object} g - the stand-in game: world, mobs, player, sim.set @returns {MultiBlocks}
 */
function makeDoorManager(g) {
  const mb = Object.create(MultiBlocks.prototype);
  Object.assign(mb, {g, anims: new Map(), cellAnim: new Map(), pending: new Map(), releases: [], specials: new Map(), removing: new Set(), quiet: false, moving: ID.mb_moving, start() {}});
  return mb;
}

/**
 * Query (generates columns on demand). A block world over the terrain generator of a Frontier seed: getBlock reads generated columns, setBlock writes an overlay (so edits are kept), unloaded space does not exist (every column can be generated), getLight is the page's own light (reallight.js).
 * @param {object} terrain - createAgeTerrain result @returns {{getBlock: Function, setBlock: Function, terrain: object, edits: Map<string, number>, columnsMade: () => number}}
 * @example makeBlockWorld(createAgeTerrain(ageSeed("frontier", "v7"))).getBlock(856, 39, 349) // a block id (stone or dirt), 0 for air above the ground
 */
export function makeBlockWorld(terrain) {
  const columns = new Map(), edits = new Map(), columnEdits = new Map(); // columns and columnEdits by a number key (a string key made per block read was a third of an unlimited match run: getBlock is the hottest call of the physics and the route search); edits is the same overlay by "x,y,z", kept for the light (reallight.js) and the tests
  const COLUMN_KEY_SPAN = 2 ** 25; // a column coordinate is under this in size (a double holds cx * span + cz exactly up to 2^53); the key is then unique
  const columnKey = (cx, cz) => cx * COLUMN_KEY_SPAN + cz;
  const column = (cx, cz) => { const k = columnKey(cx, cz); let c = columns.get(k); if (!c) columns.set(k, c = terrain.generateColumn(cx, cz)); return c; };
  const getBlock = (x, y, z) => {
    if (y < 0) return ID.bedrock;
    if (y >= MAX_Y) return 0;
    const cx = x >> 4, cz = z >> 4, at = colIndex(x & (CS - 1), y, z & (CS - 1)), e = columnEdits.get(columnKey(cx, cz))?.get(at);
    return e !== undefined ? e : column(cx, cz).blocks[at];
  };
  const blockListeners = []; // the game world tells "block" listeners (x, y, z, old, id) of every change: the builders' crews wake a parked block by it
  const setBlock = (x, y, z, id) => {
    const old = getBlock(x, y, z), k = columnKey(x >> 4, z >> 4);
    edits.set(x + "," + y + "," + z, id);
    if (!columnEdits.has(k)) columnEdits.set(k, new Map());
    columnEdits.get(k).set(colIndex(x & (CS - 1), y, z & (CS - 1)), id);
    for (const fn of blockListeners) fn(x, y, z, old, id);
  };
  const on = (type, fn) => { if (type === "block") blockListeners.push(fn); }; // the other events (mesh, unload, gen, ready) never happen in a headless world
  const world = {getBlock, setBlock, on, columnOf: column, terrain, edits, columnsMade: () => columns.size};
  const {getLight, isLit, stats} = makeRealLight(world); // the page's own light (match/reallight.js), not a stub: villagers work, walk home and see by it
  return Object.assign(world, {getLight, isLit, lightStats: stats});
}

/**
 * Command (runs the sim for `years` years: seconds in node). A sim made the way the world makes it: the demo seed stepped to the demo's year.
 * @param {string} simId - "v7", "v8" ... @returns {{sim: object, perYear: number}}
 */
export function makeSim(simId) {
  const sim = createDemoSim(simId, DEMO.seed), perYear = sim.snapshot().daysPerYear;
  sim.step(DEMO.years * perYear);
  return {sim, perYear};
}

/**
 * Command. A head town: the stand-in runtime and Avatars of ONE town of the demo plan, the block world, and a body for each person who has a day outdoors. Nothing is drawn.
 * @param {{simId?: string, townId?: number, sim?: object}} options - sim: an already-made sim (the plan is the terrain's year-100 plan, so the sim must be at that year)
 * @returns {object} {rt, av, world, town, sim, people (entries), step(dt), clock}
 */
export function makeHeadTown({simId = DEMO.iteration, townId = 0, sim: given, work = false, builders = false, terrain: givenTerrain} = {}) {
  const {sim, perYear} = given ? {sim: given, perYear: given.snapshot().daysPerYear} : makeSim(simId);
  const terrain = givenTerrain ?? createAgeTerrain(ageSeed("frontier", simId)), world = makeBlockWorld(terrain), plan = terrain.frontierPlan, ground = terrain.frontierGround;
  const town = plan.towns.find(t => t.id === townId);
  if (!town) throw new Error(`headtown: the plan has no town ${townId}`);
  setBodySettings(simId); // the bodies hunger rate and day rule of this sim (demosim.js), the way runtime.js sets them
  const mobs = {list: [], remove(m) { const i = this.list.indexOf(m); if (i >= 0) this.list.splice(i, 1); }}, g = {ages: {daySeconds: DAY_SECONDS}, world, mobs, player: {body: {x: FAR_AWAY, y: 0, z: FAR_AWAY}}, sound() {}, sim: {set: world.setBlock, supported: (x, y, z, d) => attachedSupported(world, x, y, z, d)}};
  g.mb = makeDoorManager(g);
  const rt = {events: [], clock: 0, speed: 1, g, plan, base: plan, ground, goods: Object.keys(plan.towns[0].stock), state: null, sitesOf: t => ({fish: fishSite(t, ground)}),
    timeOfDay() { return timeOfDay(this.clock); }, animStep: dt => Math.min(dt, 0.25)};
  const head = {rt, world, town, sim, perYear, simId, av: null, entries: [], day: -1};
  rt.actors = new ActorWork(rt); // villagers' errands (off until switched on); the real game's runtime has the same field
  rt.avatars = head.av = new Avatars(rt);
  readSim(head);
  if (work) attachWork(head);
  if (builders) attachBuilders(head);
  refresh(head);
  return head;
}

/** Texture layers the stand-in renderer pretends to have (the crews only read the array's size; tests/frontier_woods.mjs uses the same stand-in). */
const TILE_LAYERS_STAND_IN = 4096;

/**
 * Command. The stand-in of live.js setWorks: the work items (workview.js: groves, pit galleries with their ladders and lamps) are painted into the block world the way live.js paints them, an item again when its sig changed. Without this a pit has no shaft and a miner's body is stopped at the ladder (needs: climb), a felled tree stays standing.
 * Mutates `head.world` (its edit overlay) when the returned function is called.
 * @param {object} head - makeHeadTown result @returns {(items: Array<{id: string, sig: string, paint: Function}>) => void}
 */
function paintWorks(head) {
  const applied = new Map(), put = (x, y, z, id) => head.world.setBlock(x, y, z, id);
  return items => { for (const item of items) if (applied.get(item.id) !== item.sig) { item.paint(put); applied.set(item.id, item.sig); } };
}

/**
 * Command. Adds the working trades to a head town: the real WorkView (woods, pits, workshops, farms, fishers: the crews that play the rig plans) on a stand-in renderer, and the work sites rounds ask for.
 * Without this the villagers do the day's places but no trade's rounds. Mutates `head.rt` (work, farm, live, rig stand-ins, sitesOf).
 * @param {object} head - makeHeadTown result @returns {object} the WorkView
 */
export function attachWork(head) {
  const {rt} = head, g = rt.g, ground = rt.ground;
  Object.assign(g, {renderer: {scene: {add() {}, remove() {}}, crackTextures: [], tileData: new Uint8Array(TILE_LAYERS_STAND_IN * TILE_SIZE * TILE_SIZE * 4)}, particles: {burst() {}, add() {}, chips() {}}}); // the sight is not tested here: a placing or tilling throws chips
  rt.live = {setWorks: paintWorks(head), setFields() {}};
  rt.farm = new FarmFx(rt);
  rt.work = new WorkView(rt);
  rt.work.nearAll = true; // the whole head town is near (world/near.js): its pits, groves, shops and fish are watched, the bodies' strokes are the work
  const cache = new Map();
  rt.sitesOf = town => { if (!cache.has(town.id)) cache.set(town.id, {fish: fishSite(town, ground), wood: rt.work.woodSite(town.id), pit: {view: rt.work.pits, town: town.id}, shop: {view: rt.work.shops, town: town.id}, fisher: {view: rt.work.fishers, town: town.id}, grain: pileSpot(town, "grain")}); return cache.get(town.id); };
  rt.work.take(rt.state.snap);
  return rt.work;
}

/**
 * Command. Reads the sim's newest snapshot and every town's people into `rt.state` (the stand-in of what the worker sends the page). The head town's plan is fixed (the terrain's year-100 plan)
 * and the sim goes on founding towns after it (v7: a town 44 days after year 100); the real runtime re-lays its plan for them (runtime.js), the head town cannot, so the snapshot it reads holds the
 * towns the plan has (a town the plan has no lots for has no workshop, field or house on the rig to read it).
 * @param {object} head - makeHeadTown result
 */
export function readSim(head) {
  const {rt, sim} = head, snap = sim.snapshot(), people = {};
  snap.towns = snap.towns.filter(t => rt.plan.towns.some(p => p.id === t.id));
  for (const t of rt.plan.towns) people[t.id] = sim.people(t.id);
  rt.state = {snap, people, capabilities: sim.capabilities ?? []}; head.day = snap.day; // capabilities: as simworker.js sends them (the desks of the stall, shop and pack read them)
}

/**
 * Command. Makes sure every person of the town has an entry (Avatars: their places for the day) from the people in `rt.state`.
 * @param {object} head - makeHeadTown result
 */
export function refresh(head) {
  const {rt, town, av} = head;
  head.entries = rt.state.people[town.id].map(p => av.entry(p, town));
}

/**
 * Command. Gives an entry a body box standing at the place the day puts it now (the floor under it), unless it already has one.
 * @param {object} head @param {object} e - Avatars entry @param {{x: number, z: number}} at
 */
export function spawnBody(head, e, at) {
  if (e.mob) return;
  const y = head.av.standY(e, at.x, at.z);
  e.mob = {body: {x: at.x, y, z: at.z, w: BODY_W, h: BODY_H, vx: 0, vy: 0, vz: 0, onGround: false}};
  head.rt.g.mobs.list.push(e.mob);
}

/**
 * Command. Takes a body out (the person went indoors and out of the picture): the same as life.js drop, without a creature to remove.
 * @param {object} head @param {object} e
 */
export function dropBody(head, e) {
  if (!e.mob) return;
  head.av.kept.set(e.person.id, {x: e.mob.body.x, y: e.mob.body.y, z: e.mob.body.z, pass: head.av.pass});
  const i = head.rt.g.mobs.list.indexOf(e.mob); if (i >= 0) head.rt.g.mobs.list.splice(i, 1);
  e.mob = null; e.bd = null;
}

export {paceOf, DAY_SECONDS};
