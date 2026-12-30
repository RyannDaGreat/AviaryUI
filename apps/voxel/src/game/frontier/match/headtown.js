/**
 * A Frontier town run WITHOUT a browser: the real sim, the real plan, real block columns from the terrain generator, the real Avatars (the day's places) and the real Bodies (walking on the blocks
 * with the game's own physics). No renderer, no creatures with models: a creature here is `{body}`. This is what lets the match harness run a town for many game days in node.
 * Glossary: head town = the stand-in runtime of one town (`rt`), its block world, and its villagers' entries; step = one tick of game seconds in which every villager's body chases the place the day gives.
 */
import {iterations} from "../index.js";
import {DEMO} from "../world/age.js";
import {createAgeTerrain} from "../../ages/terrainAge.js";
import {ageSeed} from "../../ages/catalog.js";
import {colIndex, CS, MAX_Y} from "../../constants.js";
import {ID} from "../../blocks.js";
import {Avatars, paceOf} from "../world/life.js";
import {fishSite} from "../world/sites.js";
import {timeOfDay} from "../world/calendar.js";
import {DAY_SECONDS} from "../../weather/model.js";
import {TILE_SIZE} from "../../textures.js";
import {WorkView} from "../world/workview.js";
import {FarmFx} from "../world/farmfx.js";
import {pileSpot} from "../world/marketcarry.js";
import {attachBuilders} from "./builders.js";

/** The walking speed life.js gives a villager at pace 1 (blocks per second): a COPY of life.js WALK_SPEED, which is not exported (asked body2 to export it; test frontier_match checks the two agree once it is). */
export const WALK_SPEED = 1.7;

/** Height of a villager's body box (blocks): walk.js BODY. */
const BODY_W = 0.6, BODY_H = 1.25;
/** Where the player stands: far from every town, so nothing is "still" for the player's room and no body is dropped by a distance rule. */
export const FAR_AWAY = -1e7;

/**
 * Query (generates columns on demand). A block world over the terrain generator of a Frontier seed: getBlock reads generated columns, setBlock writes an overlay (so edits are kept), unloaded space does not exist (every column can be generated).
 * @param {object} terrain - createAgeTerrain result @returns {{getBlock: Function, setBlock: Function, terrain: object, edits: Map<string, number>, columnsMade: () => number}}
 * @example makeBlockWorld(createAgeTerrain(ageSeed("frontier", "v7"))).getBlock(856, 39, 349) // a block id (stone or dirt), 0 for air above the ground
 */
export function makeBlockWorld(terrain) {
  const columns = new Map(), edits = new Map();
  const column = (cx, cz) => { const k = cx + "," + cz; let c = columns.get(k); if (!c) columns.set(k, c = terrain.generateColumn(cx, cz)); return c; };
  const getBlock = (x, y, z) => {
    if (y < 0) return ID.bedrock;
    if (y >= MAX_Y) return 0;
    const e = edits.get(x + "," + y + "," + z);
    if (e !== undefined) return e;
    return column(x >> 4, z >> 4).blocks[colIndex(x & (CS - 1), y, z & (CS - 1))];
  };
  const setBlock = (x, y, z, id) => { edits.set(x + "," + y + "," + z, id); };
  const getLight = () => ({sky: 15, block: 0}); // lighting only tints props; full daylight keeps every run the same
  return {getBlock, setBlock, getLight, terrain, edits, columnsMade: () => columns.size};
}

/**
 * Command (runs the sim for `years` years: seconds in node). A sim made the way the world makes it: the demo seed stepped to the demo's year.
 * @param {string} simId - "v7", "v8" ... @returns {{sim: object, perYear: number}}
 */
export function makeSim(simId) {
  const sim = iterations[simId].create(DEMO.seed), perYear = sim.snapshot().daysPerYear;
  sim.step(DEMO.years * perYear);
  return {sim, perYear};
}

/**
 * Command. A head town: the stand-in runtime and Avatars of ONE town of the demo plan, the block world, and a body for each person who has a day outdoors. Nothing is drawn.
 * @param {{simId?: string, townId?: number, sim?: object}} options - sim: an already-made sim (the plan is the terrain's year-100 plan, so the sim must be at that year)
 * @returns {object} {rt, av, world, town, sim, people (entries), step(dt), clock}
 */
export function makeHeadTown({simId = DEMO.iteration, townId = 0, sim: given, work = false, builders = false} = {}) {
  const {sim, perYear} = given ? {sim: given, perYear: given.snapshot().daysPerYear} : makeSim(simId);
  const terrain = createAgeTerrain(ageSeed("frontier", simId)), world = makeBlockWorld(terrain), plan = terrain.frontierPlan, ground = terrain.frontierGround;
  const town = plan.towns.find(t => t.id === townId);
  if (!town) throw new Error(`headtown: the plan has no town ${townId}`);
  const mobs = {list: [], remove(m) { const i = this.list.indexOf(m); if (i >= 0) this.list.splice(i, 1); }}, g = {ages: {daySeconds: DAY_SECONDS}, world, mobs, player: {body: {x: FAR_AWAY, y: 0, z: FAR_AWAY}}, sound() {}};
  const rt = {events: [], clock: 0, speed: 1, g, plan, base: plan, ground, goods: Object.keys(plan.towns[0].stock), state: null, sitesOf: t => ({fish: fishSite(t, ground)}),
    timeOfDay() { return timeOfDay(this.clock); }, animStep: dt => Math.min(dt, 0.25)};
  const head = {rt, world, town, sim, perYear, simId, av: null, entries: [], day: -1};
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
 * Command. Adds the working trades to a head town: the real WorkView (woods, pits, workshops, farms, fishers: the crews that play the rig plans) on a stand-in renderer, and the work sites rounds ask for.
 * Without this the villagers do the day's places but no trade's rounds. Mutates `head.rt` (work, farm, live, rig stand-ins, sitesOf).
 * @param {object} head - makeHeadTown result @returns {object} the WorkView
 */
export function attachWork(head) {
  const {rt} = head, g = rt.g, ground = rt.ground;
  Object.assign(g, {renderer: {scene: {add() {}, remove() {}}, crackTextures: [], tileData: new Uint8Array(TILE_LAYERS_STAND_IN * TILE_SIZE * TILE_SIZE * 4)}, particles: {burst() {}}});
  rt.live = {setWorks() {}, setFields() {}};
  rt.farm = new FarmFx(rt);
  rt.work = new WorkView(rt);
  const cache = new Map();
  rt.sitesOf = town => { if (!cache.has(town.id)) cache.set(town.id, {fish: fishSite(town, ground), wood: rt.work.woodSite(town.id), pit: {view: rt.work.pits, town: town.id}, shop: {view: rt.work.shops, town: town.id}, fisher: {view: rt.work.fishers, town: town.id}, grain: pileSpot(town, "grain")}); return cache.get(town.id); };
  rt.work.take(rt.state.snap);
  return rt.work;
}

/**
 * Command. Reads the sim's newest snapshot and every town's people into `rt.state` (the stand-in of what the worker sends the page).
 * @param {object} head - makeHeadTown result
 */
export function readSim(head) {
  const {rt, sim} = head, snap = sim.snapshot(), people = {};
  for (const t of rt.plan.towns) people[t.id] = sim.people(t.id);
  rt.state = {snap, people}; head.day = snap.day;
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
