/**
 * The plans (rigplan.js) of the miners and quarrymen: take the pick from the rack outside the pit's door, go in and down the ladder of the shaft (the pick slung on the back: both hands are for the rungs),
 * strike the rock face with the pick, carry the broken rock up in the rubble basket and tip it on the heap in the yard, and bring the pick back to the rack. Pure geometry and steps; minecrew.js decides WHEN
 * (the sim's stone and ore) and plays them.
 *
 * Glossary: top = y of the soles on the lot's floor; floor = y of the soles in the gallery (top + GALLERY_LIFT); ladder = the shaft ladder (pits.js ladderStand: the climber faces east); rack = where the picks
 * hang (rigthings.js rackOf); face = the block being dug; load = the rubble put into the basket where the broken block lay; tip = the basket set down at the heap's foot, leaning on it, and emptied;
 * heap = the pile of rock in the yard, one piece for each unit of the town's stone (or ore) in store (a cone of small pieces, heapSlot). Every number below not taken from the game is invented and not
 * approved by the owner.
 */
import {walk, stationAt, faceSurface} from "./woodplans.js";
import {lyingAt, restHeight, MODELS} from "./rigthings.js";
import {eulerMatrix, eulerOf, mul} from "../../people/limbs.js";
import {findPath} from "./pathfind.js";
import {pitRoute, ladderStand} from "./pits.js";
import {doorOf} from "./paint.js";

/** The sounds [name, volume] of a blow of the pick on rock (the recorded dig_stone, as workacts.js WORK_CONTACTS), of the rubble shovelled into the basket and of the basket emptied on the heap. */
export const PICK_SOUND = ["dig_stone", 0.8], LOAD_SOUND = ["crate_thump", 0.3], TIP_SOUND = ["dig_stone", 0.5];
/** Blocks ahead of the feet a basket stands to be lifted or set down (every body reaches it with both hands: woodplans.js LIFT_STAND). */
export const BASKET_AHEAD = 0.4;
/** Blocks the loading stand is back from the middle of the open cell it is in, so the basket put down before the rubble cell does not stand in the rubble. */
const LOAD_BACK = 0.1;
/** Blocks ahead of and to the right of the feet a pick is laid on the gallery floor while both hands carry the basket (woodplans.js LAY_AHEAD, LAY_RIGHT). */
const LAY_AHEAD = 0.35, LAY_RIGHT = 0.35;
/** Radians the basket is tipped forward on the heap's foot (its mouth toward the heap). Not approved by owner. */
const TIP_TILT = -1.1;
/** Blocks a piece of the heap is on each side, the steepest slope of the heap (height over radius of a heap of broken rock), the middle of the heap (cells west of the shaft, cells to the side) and the blocks between the heap's foot and the feet of the person tipping. */
export const HEAP_PIECE = 0.25, HEAP_SLOPE = 0.7, HEAP_BACK = 2, HEAP_SIDE = 1.5, TIP_GAP = BASKET_AHEAD + 0.25;
/** Blocks west of the shaft's cell centre that a person tipping never stands further east than (the shaft mouth is there: the ladder stands against its east side). */
const TIP_STAND_LIMIT = 0.9;
/** The models of a heap's piece, by trade (the rubble block's colour: paint's cobble and iron ore). */
export const HEAP_MODELS = {quarrier: "heap_stone", miner: "heap_ore"};

/** Pure function. Consecutive equal points of a path removed (a route that ends where the next begins). @example dedupe([[1, 2], [1, 2], [3, 4]]) // [[1, 2], [3, 4]] */
export const dedupe = path => path.filter((p, i) => i === 0 || p[0] !== path[i - 1][0] || p[1] !== path[i - 1][1]);

/** Pure function. The middle of a cell. @example mid([3, 4]) // [3.5, 4.5] */
export const mid = c => [c[0] + 0.5, c[1] + 0.5];

/**
 * Pure function. The way from a point outside the lot (the rack) through the door to a point inside it, or back: the street route to the doorstep cell, the door, the cell inside it, the point.
 * @param {object} lot @param {(a: number[], b: number[]) => number[][]} outside - the street route (waypoints after a, up to b) @param {number[]} from @param {number[]} to - [x, z], one inside the lot, the other outside
 * @returns {number[][]} waypoints after `from`
 * @example routeThrough({x0: 0, z0: 0, x1: 6, z1: 6, face: "n"}, (a, b) => [b], [3.5, 4], [1.5, -3.5]) // [[3.5, 1.5], [3.5, 0.5], [3.5, -0.5], [1.5, -3.5]]
 */
export function routeThrough(lot, outside, from, to) {
  const out = mid(doorOf(lot).out), inside = p => p[0] >= lot.x0 + 1 && p[0] <= lot.x1 && p[1] >= lot.z0 + 1 && p[1] <= lot.z1;
  return inside(to) ? dedupe([...outside(from, out), ...pitRoute(lot, out, to)]) : dedupe([...pitRoute(lot, from, out), ...outside(out, to)]);
}

/**
 * Pure function. The pieces of a heap in the order they are laid, as lattice cells [i, j, l] (i, j along the ground, l the layer up): the cell nearest the middle and the ground first, then outward and upward, so
 * the heap is a cone of the given slope and every piece lies on another (or the ground). A heap of n pieces is the first n: adding a piece never moves another.
 * @param {number} n @returns {number[][]} the first n cells
 * @example heapCells(3).length // 3
 * @example heapCells(1)[0] // [0, 0, 0]
 */
export function heapCells(n) {
  while (HEAP_CELLS.length < n) growHeap();
  return HEAP_CELLS.slice(0, n);
}
/** The cells made so far, nearest-first, and the largest ground distance (in pieces) among the first k of them. */
const HEAP_CELLS = [], HEAP_REACH = [];
let heapSpan = 2;
/** Command. Makes the list longer: all cells within twice the span of the last (every cell nearer than the span is in it, so the first n of the sorted list are right). */
function growHeap() {
  const keyOf = (i, j, l) => i * i + j * j + (l / HEAP_SLOPE) ** 2, span = heapSpan * 2, all = [];
  for (let l = 0; l <= span * HEAP_SLOPE; l++) for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) if (keyOf(i, j, l) <= span * span) all.push([i, j, l, keyOf(i, j, l)]);
  all.sort((a, b) => a[3] - b[3] || a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
  HEAP_CELLS.length = 0; HEAP_REACH.length = 0;
  let far = 0;
  for (const [i, j, l] of all) { HEAP_CELLS.push([i, j, l]); far = Math.max(far, Math.hypot(i, j)); HEAP_REACH.push(far); }
  heapSpan = span;
}

/**
 * Pure function. The middle of a pit's heap: in the yard (the lot's floor) at the side of the shaft away from the ladder (west), in the corner away from the door.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @returns {number[]} [x, z]
 * @example heapSite({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}) // [1.5, 4.5]
 */
export function heapSite(lot) {
  const [ox, oz] = [(lot.x0 + lot.x1) >> 1, (lot.z0 + lot.z1) >> 1], door = doorOf(lot).door, side = door[1] > oz ? -1 : 1;
  return [ox + 0.5 - HEAP_BACK, oz + 0.5 + side * HEAP_SIDE];
}

/**
 * Pure function. Where piece n of a heap lies (world): its lattice cell on the heap's site, resting on the ground.
 * @param {number[]} site - [x, z] @param {number} ground - y of the surface @param {number} n - piece number @returns {{pos: number[], rot: number[]}}
 * @example heapSlot([1.5, 4.5], 41, 0).pos // [1.5, 41.125, 4.5]
 */
export function heapSlot(site, ground, n) {
  const [i, j, l] = heapCells(n + 1)[n];
  return {pos: [site[0] + i * HEAP_PIECE, ground + (l + 0.5) * HEAP_PIECE, site[1] + j * HEAP_PIECE], rot: [0, 0, 0]};
}

/**
 * Pure function. Blocks from the middle of a heap of `count` pieces to the outside of its furthest piece along the ground.
 * @param {number} count @returns {number}
 * @example heapRadius(0) // 0
 * @example heapRadius(1) // 0.125
 */
export function heapRadius(count) {
  if (count <= 0) return 0;
  heapCells(count);
  return HEAP_REACH[count - 1] * HEAP_PIECE + HEAP_PIECE / 2;
}

/**
 * Pure function. Where a person stands to tip the basket on a heap of `count` pieces, the way they face, and where the basket then stands (leaning at the heap's foot, its mouth to the heap). The stand is east
 * of the heap, never as far east as the shaft mouth.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} count - pieces on the heap when the basket is tipped @param {number} ground
 * @returns {{st: {x: number, z: number, yaw: number}, place: {pos: number[], rot: number[]}}}
 */
export function tipSpot(lot, count, ground) {
  const site = heapSite(lot), ox = (lot.x0 + lot.x1) >> 1, x = Math.min(site[0] + heapRadius(count) + TIP_GAP, ox + 0.5 - TIP_STAND_LIMIT), st = stationAt([x, site[1]], site);
  const ahead = [x - Math.sin(st.yaw) * BASKET_AHEAD, site[1] - Math.cos(st.yaw) * BASKET_AHEAD], rot = eulerOf(mul(eulerMatrix([0, st.yaw, 0]), eulerMatrix([TIP_TILT, 0, 0])));
  return {st, place: {pos: [ahead[0], ground + restHeight(MODELS.basket_full, rot), ahead[1]], rot}};
}

/**
 * Pure function. Where the basket stands in the gallery when nobody carries it, and where a person stands to take it: on the floor of the cell west of the shaft's foot (the chamber's, never rubble).
 * @param {number[]} origin - [x, z] of the shaft @param {number} floor - y of the gallery floor @returns {{st: {x: number, z: number, yaw: number}, place: {pos: number[], rot: number[]}}}
 * @example basketSpot([10, 10], 36).st.x // 9.9
 */
export function basketSpot(origin, floor) {
  const at = [origin[0] - 0.5, origin[1] + 0.5], st = stationAt([at[0] + BASKET_AHEAD, at[1]], at);
  return {st, place: lyingAt("basket", at, floor, st.yaw)};
}

/**
 * Pure function. Where a person stands to load the rubble of the column `rubble` cells (the open cell it was dug from, and the way to it) and where the basket stands before them.
 * @param {number[]} origin - [x, z] of the shaft @param {{stand: number[], dir: number[], col: number[]}} face - pits.js digFace of the first block of the rubble's column @param {number} floor
 * @returns {{st: {x: number, z: number, yaw: number}, place: {pos: number[], rot: number[]}}}
 */
export function loadSpot(origin, face, floor) {
  const cell = [origin[0] + 0.5 + face.stand[0], origin[1] + 0.5 + face.stand[1]], stand = [cell[0] - face.dir[0] * LOAD_BACK, cell[1] - face.dir[1] * LOAD_BACK];
  const st = stationAt(stand, [stand[0] + face.dir[0], stand[1] + face.dir[1]]);
  return {st, place: lyingAt("basket", [stand[0] + face.dir[0] * BASKET_AHEAD, stand[1] + face.dir[1] * BASKET_AHEAD], floor, st.yaw)};
}

/** Pure function. The world place of the pick laid on the floor ahead of and to the right of a station (the handle along the ground, the head forward). @param {{x: number, z: number, yaw: number}} st @param {number} floor */
export function pickLay(st, floor) {
  const fwd = [-Math.sin(st.yaw), -Math.cos(st.yaw)], right = [Math.cos(st.yaw), -Math.sin(st.yaw)];
  return lyingAt("pick", [st.x + fwd[0] * LAY_AHEAD + right[0] * LAY_RIGHT, st.z + fwd[1] * LAY_AHEAD + right[1] * LAY_RIGHT], floor, st.yaw + Math.PI / 2, Math.PI / 2);
}

/** Pure function. A step on the gallery floor: the step with the height of the soles named. @param {object} step @param {number} floor @example onFloor({kind: "hold"}, 36) // {kind: "hold", y: 36} */
export const onFloor = (step, floor) => ({...step, y: floor});

/**
 * Pure function. A walk under ground between two points over the open cells, on the floor: to the middle of the cell the walk starts in, along the way found between the middles of the two cells (the way is
 * over whole open cells, so a straight stretch never clips the corner of a pillar), and from the middle of the last cell to the point.
 * @param {(x: number, z: number) => boolean} open @param {number[]} from @param {number[]} to @param {number} floor @throws {Error} when no way is open
 * @example walkUnder(() => true, [0.2, 0.7], [3.9, 0.5], 36).path // [[0.5, 0.5], [3.5, 0.5], [3.9, 0.5]]
 */
export function walkUnder(open, from, to, floor) {
  const [a, b] = [from, to].map(p => mid([Math.floor(p[0]), Math.floor(p[1])])), path = findPath(open, a, b);
  if (!path) throw new Error(`mineplans: no way through the gallery from ${from} to ${to}`);
  return onFloor(walk(dedupe([a, ...path, to])), floor);
}

/** The pick object of a plan: hanging on its peg, or in the hand when the plan starts. */
const pickObject = (place, held) => ({thing: "tool", model: "pick", hold: "one_hand", ...(held ? {held: true} : {place})});
/** The basket object of a plan: standing at its place in the gallery. */
const basketObject = place => ({thing: "basket", model: "basket", hold: "two_hands", place});

/**
 * Pure function. The steps of the way down: the pick slung on the back at the top of the ladder, the climb, the pick back in the hand at the bottom.
 * @param {{ladder: {st: object}, top: number, floor: number, pickId: string}} g @returns {object[]}
 */
export function descentSteps(g) {
  const {st} = g.ladder;
  return [{kind: "wear", id: g.pickId, thing: "tool", from: "one_hand", to: "back", st, y: g.top}, {kind: "climb", st, y0: g.top, y1: g.floor}, onFloor({kind: "wear", id: g.pickId, thing: "tool", from: "back", to: "one_hand", st}, g.floor)];
}

/**
 * Pure function. Fetch the pick: take it from its peg, walk in through the door to the ladder, climb down with the pick on the back, and walk to the face, standing ready (the last step goes on).
 * @param {{lot: object, origin: number[], rack: {peg: number[], stand: number[], yaw: number}, outside: Function, open: Function, top: number, floor: number, pickId: string, stand: number[], face: number[]}} g - stand/face: [x, z] of the miner's place and the point it faces
 * @returns {object} plan
 */
export function fetchPlan(g) {
  const rackSt = {x: g.rack.stand[0], z: g.rack.stand[1], yaw: g.rack.yaw}, pegAt = {pos: g.rack.peg, rot: [0, g.rack.yaw, 0]}, ladder = ladderStand(g.origin), ladderSt = stationAt(ladder.stand, ladder.face);
  return {start: rackSt, objects: {[g.pickId]: pickObject(pegAt, false)}, steps: [
    {kind: "take", id: g.pickId, thing: "tool", hold: "one_hand", place: pegAt, st: rackSt},
    walk(routeThrough(g.lot, g.outside, g.rack.stand, ladder.stand)),
    ...descentSteps({...g, ladder: {st: ladderSt}}),
    walkUnder(g.open, ladder.stand, g.stand, g.floor),
    onFloor({kind: "hold", st: stationAt(g.stand, g.face)}, g.floor)]};
}

/**
 * Pure function. Stand at the face and strike it `strikes` times with the pick (Infinity: until the plan is replaced), then stand.
 * @param {{start: {x: number, z: number, yaw: number}, stand: number[], face: number[], layer: number, strikes: number, floor: number, pickId: string}} g @returns {object} plan
 */
export function strikePlan(g) {
  const st = stationAt(g.stand, g.face);
  return {start: g.start, objects: {[g.pickId]: pickObject(null, true)}, steps: [
    onFloor({kind: "strike", tag: "dig", sound: PICK_SOUND, id: g.pickId, tool: "pick", strikes: g.strikes, st, style: g.layer >= 2 ? "pick_high" : "pick_low", surface: faceSurface(g.stand, g.face)}, g.floor),
    ...(Number.isFinite(g.strikes) ? [onFloor({kind: "hold", st}, g.floor)] : [])]};
}

/** Pure function. Walk to a new stand in the gallery and stand ready, holding the pick (the face moved on). @param {{start: object, open: Function, from: number[], stand: number[], face: number[], floor: number, pickId: string}} g @returns {object} plan */
export function shiftPlan(g) {
  return {start: g.start, objects: {[g.pickId]: pickObject(null, true)}, steps: [walkUnder(g.open, g.from, g.stand, g.floor), onFloor({kind: "hold", st: stationAt(g.stand, g.face)}, g.floor)]};
}

/**
 * Pure function. Haul one block of rubble out: lay the pick on the floor, take the basket from its place, put it down by the rubble and fill it (the rubble block goes), lift it, sling it on the back, climb
 * the ladder, take it off at the top, tip it on the heap, carry it back down the same way, stand it in its place, take the pick up again and walk back to the face, holding it (the last step goes on).
 *
 * @param {{start: {x: number, z: number, yaw: number}, lot: object, origin: number[], open: Function, top: number, floor: number, pickId: string, basketId: string, stand: number[], face: number[],
 *   basketAt: {st: object, place: object}, load: {st: object, place: object}, tip: {st: object, place: object}}} g - stand/face: the miner's place at the face
 * @returns {object} plan; the load step has tag "load", the tip step tag "tip"
 */
export function haulPlan(g) {
  const faceSt = stationAt(g.stand, g.face), lay = pickLay(faceSt, g.floor), ladder = ladderStand(g.origin), ladderSt = stationAt(ladder.stand, ladder.face), basket = {thing: "basket", id: g.basketId};
  const under = (a, b) => walkUnder(g.open, a, b, g.floor), at = st => [st.x, st.z];
  const upToTop = [
    onFloor({kind: "wear", id: g.basketId, thing: "basket", from: "two_hands", to: "back", st: ladderSt}, g.floor), {kind: "climb", st: ladderSt, y0: g.floor, y1: g.top},
    {kind: "wear", id: g.basketId, thing: "basket", from: "back", to: "two_hands", st: ladderSt, y: g.top}];
  const downToFloor = [
    {kind: "wear", id: g.basketId, thing: "basket", from: "two_hands", to: "back", st: ladderSt, y: g.top}, {kind: "climb", st: ladderSt, y0: g.top, y1: g.floor},
    onFloor({kind: "wear", id: g.basketId, thing: "basket", from: "back", to: "two_hands", st: ladderSt}, g.floor)];
  return {start: g.start, objects: {[g.pickId]: pickObject(null, true), [g.basketId]: basketObject(g.basketAt.place)}, steps: [
    onFloor({kind: "put", id: g.pickId, thing: "tool", hold: "one_hand", place: lay, st: faceSt}, g.floor),
    under(g.stand, at(g.basketAt.st)),
    onFloor({kind: "take", id: g.basketId, ...basket, hold: "two_hands", place: g.basketAt.place, st: g.basketAt.st}, g.floor),
    under(at(g.basketAt.st), at(g.load.st)),
    onFloor({kind: "put", tag: "load", sound: LOAD_SOUND, id: g.basketId, ...basket, hold: "two_hands", place: g.load.place, st: g.load.st, becomes: "basket_full"}, g.floor),
    onFloor({kind: "take", id: g.basketId, ...basket, hold: "two_hands", place: g.load.place, st: g.load.st}, g.floor),
    under(at(g.load.st), ladder.stand),
    ...upToTop,
    {...walk(dedupe(pitRoute(g.lot, ladder.stand, at(g.tip.st)))), y: g.top},
    {kind: "put", tag: "tip", sound: TIP_SOUND, id: g.basketId, ...basket, hold: "two_hands", place: g.tip.place, st: g.tip.st, becomes: "basket", y: g.top},
    {kind: "take", id: g.basketId, ...basket, hold: "two_hands", place: g.tip.place, st: g.tip.st, y: g.top},
    {...walk(dedupe(pitRoute(g.lot, at(g.tip.st), ladder.stand))), y: g.top},
    ...downToFloor,
    under(ladder.stand, at(g.basketAt.st)),
    onFloor({kind: "put", id: g.basketId, ...basket, hold: "two_hands", place: g.basketAt.place, st: g.basketAt.st}, g.floor),
    under(at(g.basketAt.st), g.stand),
    onFloor({kind: "take", id: g.pickId, thing: "tool", hold: "one_hand", place: lay, st: faceSt}, g.floor),
    onFloor({kind: "hold", st: faceSt}, g.floor)]};
}

/**
 * Pure function. Return the pick: walk to the ladder (holding the pick), climb up with the pick on the back, walk out through the door to the rack, hang the pick on its peg, and stand there.
 * @param {{start: {x: number, z: number, yaw: number}, lot: object, origin: number[], rack: object, outside: Function, open: Function, top: number, floor: number, pickId: string, from: number[]}} g - from: [x, z] where the person is (under ground) @returns {object} plan
 */
export function returnPlan(g) {
  const rackSt = {x: g.rack.stand[0], z: g.rack.stand[1], yaw: g.rack.yaw}, pegAt = {pos: g.rack.peg, rot: [0, g.rack.yaw, 0]}, ladder = ladderStand(g.origin), ladderSt = stationAt(ladder.stand, ladder.face);
  return {start: g.start, objects: {[g.pickId]: pickObject(null, true)}, steps: [
    walkUnder(g.open, g.from, ladder.stand, g.floor),
    onFloor({kind: "wear", id: g.pickId, thing: "tool", from: "one_hand", to: "back", st: ladderSt}, g.floor), {kind: "climb", st: ladderSt, y0: g.floor, y1: g.top},
    {kind: "wear", id: g.pickId, thing: "tool", from: "back", to: "one_hand", st: ladderSt, y: g.top},
    walk(routeThrough(g.lot, g.outside, ladder.stand, g.rack.stand)),
    {kind: "put", id: g.pickId, thing: "tool", hold: "one_hand", place: pegAt, st: rackSt},
    {kind: "hold", st: rackSt}]};
}

/** Pure function. Rest at the rack: the pick hangs on its peg and the person stands there (the last step goes on until the plan is replaced). @param {{rack: {peg: number[], stand: number[], yaw: number}, pickId: string}} g @returns {object} plan */
export function restPlan(g) {
  const rackSt = {x: g.rack.stand[0], z: g.rack.stand[1], yaw: g.rack.yaw};
  return {start: rackSt, objects: {[g.pickId]: pickObject({pos: g.rack.peg, rot: [0, g.rack.yaw, 0]}, false)}, steps: [{kind: "hold", st: rackSt}]};
}
