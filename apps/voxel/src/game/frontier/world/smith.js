/**
 * The smith on the rig. A smith's tools hang on the rack at the workshop door. A piece of work: the smith lays the hammer down at the anvil, walks to the heap of ore beside the door, takes a lump in both hands,
 * carries it to the forge in the front margin and lays it on the coals; when it is hot (the lump is now a glowing bar) takes it out, carries it in to the anvil plate on the half-block slab at their station,
 * takes up the hammer and strikes the bar (the head touches the bar, the sound is on the blow), lays the hammer down, takes the finished tool in both hands and carries it to the heap of tools beside the door.
 * With nothing to do the smith hangs the hammer back on its rack. What lies on the heaps is the sim's stock of ore and of tools (shopsync.js).
 *
 * Glossary: slab = the painted half-block work surface (paint.js WORKSHOP.smith.station); plate = the rig's anvil plate lying on the slab (shopstyles.js); bar = the lump while it is worked;
 * forge = the painted forge block in the front margin (buildings.js TRADE_MARKS).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {registerShop} from "./shopround.js";
import {markCell} from "./buildings.js";
import {stationFor, outOf} from "./shopplaces.js";
import {lyingAt} from "./rigthings.js";
import {PlanBuilder, toolLayPlace, standing} from "./shopplans.js";
import {PLATE_TOP} from "./shopstyles.js";
import {stationsOf} from "./paint.js";

/** Blocks from the soles to the middle of the bar on the plate at the blow (the hammer head's reach with the arm about shoulder high; tests/rig_shops.mjs checks all four bodies). Not approved by owner. */
export const SMITH_REACH = 0.55;
/** Blocks high the painted slab is (paint.js: stone_brick_slab, a half block) and thick a bar is: the plane the hammer head touches is the slab, the plate and the bar above the floor. */
const SLAB_TOP = 0.5, BAR_THICKNESS = 0.08, STRIKE_HEIGHT = SLAB_TOP + PLATE_TOP + BAR_THICKNESS;
/** Blocks high the coals of the painted forge lie (the forge block's coal bed is 9/16 of a block) and how far toward the street from the forge's middle a lump lies, and how far further out the smith stands. Not approved by owner. */
const FORGE_TOP = 0.56, FORGE_LUMP_OUT = 0.2, FORGE_STAND_OUT = 0.4;
/** Seconds a lump lies on the coals, blows the hammer strikes on a bar, and the sound of a blow (the recorded hammer_tap, volume). Not approved by owner. */
const HEAT_SECONDS = 2, BLOWS = 5, HAMMER_SOUND = ["hammer_tap", 0.6];
/** Sparks of a blow: [r, g, b], count, speed (blocks/s), size, seconds alive, gravity (as workview.js LAND_PUFF). Not approved by owner. */
const SPARKS = {colour: [1, 0.6, 0.2], count: 10, speed: 2, size: 0.06, life: 0.5, gravity: 6};

/**
 * Pure function. Where the lump lies on the forge and where the smith stands to lay it or take it out.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} ground @returns {{place: {pos: number[], rot: number[]}, st: {x: number, z: number, yaw: number}}}
 * @example forgeOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 41).st.yaw // 0
 */
export function forgeOf(lot, ground) {
  const [cx, cz] = markCell(lot, "smith", "forge"), out = outOf(lot), c = [cx + 0.5, cz + 0.5], lump = [c[0] + out[0] * FORGE_LUMP_OUT, c[1] + out[1] * FORGE_LUMP_OUT];
  const stand = [lump[0] + out[0] * FORGE_STAND_OUT, lump[1] + out[1] * FORGE_STAND_OUT], st = standing(stand, c);
  return {place: lyingAt("hotbar", lump, ground + FORGE_TOP, st.yaw), st};
}

/** Pure function. The place of a bar on the anvil plate of a station: the middle of the work cell, lying across the person's hands. @param {number[]} cell @param {number} ground @param {number} yaw */
export const barOn = (cell, ground, yaw) => lyingAt("hotbar", [cell[0] + 0.5, cell[1] + 0.5], ground + SLAB_TOP + PLATE_TOP, yaw);

/** Pure function. The rig things that stand in every workshop of the trade: an anvil plate on each painted slab. @param {object} lot @param {number} ground @returns {Array<{key: string, model: string, place: object}>} */
export function smithFixtures(lot, ground) {
  return stationsOf(lot, "smith").spots.map((s, i) => {
    const c = [s.target[0] + 0.5, s.target[1] + 0.5], face = standing([s.stand[0] + 0.5, s.stand[1] + 0.5], c);
    return {key: `plate${i}`, model: "anvilplate", place: lyingAt("anvilplate", c, ground + SLAB_TOP, face.yaw)};
  });
}

/** Pure function. A person's station at a heap slot. @param {{stand: number[], yaw: number}} slot @returns {{x: number, z: number, yaw: number}} */
const slotSt = slot => ({x: slot.stand[0], z: slot.stand[1], yaw: slot.yaw});

/**
 * Pure function. The plans of one piece of work of a smith (the shape is written above), from the station with the hammer in the right hand to the same, ending with the hammer in hand again.
 * @param {object} g - shopcrew.js unitPlans: {station, ground, lot, toolId, inId, outId, inModel, outModel, inSlot, outSlot, route}
 * @returns {object[]} the phases (rigplan.js plans)
 */
export function smithUnit(g) {
  const {station, ground, lot, toolId, inId, outId, outModel, inModel, inSlot, outSlot, route} = g, st = station.st, hotId = `hot:${g.id}`;
  const forge = forgeOf(lot, ground), inSt = slotSt(inSlot), outSt = slotSt(outSlot), hammerAt = toolLayPlace("smithhammer", st, ground), plate = barOn(station.cell, ground, st.yaw);
  const way = (a, b) => route([a.x, a.z], [b.x, b.z]);
  return new PlanBuilder(st)
    .object(toolId, "tool", "smithhammer", "one_hand", {held: true})
    .object(inId, "block", inModel, "two_hands", {place: inSlot.place})
    .put(toolId, hammerAt, st)
    .walk(way(st, inSt)).take(inId, inSt, {tag: "pick"})
    .walk(way(inSt, forge.st)).put(inId, forge.place, forge.st)
    .pause(forge.st, HEAT_SECONDS)
    .next(forge.st, {[inId]: {id: hotId, model: "hotbar"}})
    .take(hotId, forge.st)
    .walk(way(forge.st, st)).put(hotId, plate, st)
    .take(toolId, st)
    .strike({id: toolId, style: "smithhammer", surface: {n: [0, 1, 0], d: ground + STRIKE_HEIGHT}, strikes: BLOWS, st, tag: "forge", sound: HAMMER_SOUND})
    .put(toolId, hammerAt, st)
    .next(st, {[hotId]: {id: outId, model: outModel}})
    .take(outId, st)
    .walk(way(st, outSt)).put(outId, outSlot.place, outSt, {tag: "drop"})
    .walk(way(outSt, st)).take(toolId, st)
    .finish(st);
}

/** Command. Sparks fly from the bar at each blow (effects only; the sound is the plan's). @param {{type: string, step: {tag: string, st: {x: number, z: number, yaw: number}}}} ev @param {{view: object, mob: {body: {y: number}}}} ctx */
function sparks(ev, {view, mob}) {
  if (ev.type !== "hit" || ev.step.tag !== "forge") return;
  const {st} = ev.step, at = [st.x - Math.sin(st.yaw) * SMITH_REACH, mob.body.y + STRIKE_HEIGHT, st.z - Math.cos(st.yaw) * SMITH_REACH];
  view.g.particles.burst(at, SPARKS.colour, SPARKS.count, SPARKS.speed, SPARKS.size, SPARKS.life, SPARKS.gravity);
}

registerShop({job: "smith", tool: "smithhammer", inGood: "ore", outGood: "tools", perPiece: 1, station: (lot, turn) => stationFor(lot, "smith", turn, SMITH_REACH), unit: smithUnit, fixtures: smithFixtures, effect: sparks});
