/**
 * The sawyer on the rig. A sawyer's saw hangs on the rack at the workshop door. A piece of work: the sawyer lays the saw down at the bench, walks to the heap of logs beside the door, takes a log in both hands,
 * carries it to the bench (the painted half-block slab at their station) and lays it along the bench, takes up the saw and saws it (the blade lies on the log and stays on the wood, the sound is on the stroke),
 * lays the saw down, takes the cut planks in both hands and carries them to the heap of planks beside the door. With nothing to do the sawyer hangs the saw back on its rack.
 * What lies on the heaps is the sim's stock of wood and of planks (shopsync.js).
 *
 * Glossary: bench = the painted half-block work surface (paint.js WORKSHOP.sawyer.station, an oak planks slab); stroke = one pressing of the saw onto the log (the rig's strike: the blade comes down level onto the wood).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {registerShop} from "./shopround.js";
import {stationFor, slotStation} from "./shopplaces.js";
import {lyingAt, MODELS} from "./rigthings.js";
import {PlanBuilder, toolLayPlace} from "./shopplans.js";
import {SAW_HEAD_AHEAD, SAW_SIDE} from "./shopstyles.js"; // (also registers the saw and the pieces)

/** Blocks from the soles to the middle of the work cell: the half-block bench is 0.5 to its edge, so the feet stand beyond it (tests/rig_shops.mjs checks all four bodies). Not approved by owner. */
export const SAW_STAND = 0.6;
/** Blocks the log lies toward the person from the middle of the cell: the blade's middle is SAW_HEAD_AHEAD ahead of the feet. */
const LOG_NEAR = SAW_STAND - SAW_HEAD_AHEAD;
/** Blocks high the painted bench is (paint.js: oak_planks_slab, a half block). */
const BENCH_TOP = 0.5;
/** Strokes of the saw on one log, and the sound of a stroke (the recorded saw_cut, volume). Not approved by owner. */
const STROKES = 4, SAW_SOUND = ["saw_cut", 0.6];
/** Sawdust of a stroke: [r, g, b], count, speed (blocks/s), size, seconds alive, gravity (as workview.js LAND_PUFF). Not approved by owner. */
const SAWDUST = {colour: [0.85, 0.7, 0.45], count: 4, speed: 0.8, size: 0.04, life: 0.5, gravity: 4};

/**
 * Pure function. How high a model stands: the top of its highest box above the bottom of its lowest.
 * @param {Array<{size: number[], at: number[]}>} boxes @returns {number}
 * @example heightOf([{size: [1, 0.2, 1], at: [0, 0.1, 0]}, {size: [0.1, 0.3, 0.1], at: [0, 0.15, 0]}]) // 0.3
 */
export const heightOf = boxes => Math.max(...boxes.map(b => b.at[1] + b.size[1] / 2)) - Math.min(...boxes.map(b => b.at[1] - b.size[1] / 2));

/**
 * Pure function. The place of a log lying on the bench of a station: toward the person from the middle of the work cell, its length across the person's front (the blade lies along it).
 * @param {number[]} cell - [x, z] of the work cell @param {number} ground - y of the floor @param {number} yaw - the way the person faces
 * @returns {{pos: number[], rot: number[]}}
 * @example logOn([3, 4], 41, 0).pos // [3.5, 41.65, 4.75] (a person facing -z stands on the +z side)
 */
export const logOn = (cell, ground, yaw) => lyingAt("piece_wood", [cell[0] + 0.5 + Math.sin(yaw) * LOG_NEAR + Math.cos(yaw) * SAW_SIDE, cell[1] + 0.5 + Math.cos(yaw) * LOG_NEAR - Math.sin(yaw) * SAW_SIDE], ground + BENCH_TOP, yaw);

/**
 * Pure function. The plans of one piece of work of a sawyer (the shape is written above), from the station with the saw in the right hand to the same, ending with the saw in hand again.
 * @param {object} g - shopcrew.js unitPlans: {station, ground, toolId, inId, outId, inModel, outModel, inSlot, outSlot, route}
 * @returns {object[]} the phases (rigplan.js plans)
 */
export function sawyerUnit(g) {
  const {station, ground, toolId, inId, outId, outModel, inModel, inSlot, outSlot, route} = g, st = station.st, sawAt = toolLayPlace("saw", st, ground), logAt = logOn(station.cell, ground, st.yaw);
  const inSt = slotStation(inSlot), outSt = slotStation(outSlot), way = (a, b) => route([a.x, a.z], [b.x, b.z]), cutTop = ground + BENCH_TOP + heightOf(MODELS.piece_wood);
  return new PlanBuilder(st)
    .object(toolId, "tool", "saw", "one_hand", {held: true})
    .object(inId, "block", inModel, "two_hands", {place: inSlot.place})
    .put(toolId, sawAt, st)
    .walk(way(st, inSt)).take(inId, inSt, {tag: "pick"})
    .walk(way(inSt, st)).put(inId, logAt, st)
    .take(toolId, st)
    .strike({id: toolId, style: "saw", surface: {n: [0, 1, 0], d: cutTop}, strikes: STROKES, st, tag: "cut", sound: SAW_SOUND})
    .put(toolId, sawAt, st)
    .next(st, {[inId]: {id: outId, model: outModel}})
    .take(outId, st)
    .walk(way(st, outSt)).put(outId, outSlot.place, outSt, {tag: "drop"})
    .walk(way(outSt, st)).take(toolId, st)
    .finish(st);
}

/** Command. Sawdust falls at each stroke (effects only; the sound is the plan's). @param {{type: string, step: {tag: string, st: {x: number, z: number, yaw: number}}}} ev @param {{view: object, mob: {body: {y: number}}}} ctx */
function sawdust(ev, {view, mob}) {
  if (ev.type !== "hit" || ev.step.tag !== "cut") return;
  const {st} = ev.step, at = [st.x - Math.sin(st.yaw) * SAW_HEAD_AHEAD + Math.cos(st.yaw) * SAW_SIDE, mob.body.y + BENCH_TOP + heightOf(MODELS.piece_wood), st.z - Math.cos(st.yaw) * SAW_HEAD_AHEAD - Math.sin(st.yaw) * SAW_SIDE];
  view.g.particles.burst(at, SAWDUST.colour, SAWDUST.count, SAWDUST.speed, SAWDUST.size, SAWDUST.life, SAWDUST.gravity);
}

registerShop({job: "sawyer", tool: "saw", inGood: "wood", outGood: "plank", perPiece: 1, station: (lot, turn) => stationFor(lot, "sawyer", turn, SAW_STAND), unit: sawyerUnit, effect: sawdust});
