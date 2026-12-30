/**
 * The woodcutter's plans (rigplan.js): fetch the axe from the rack by the workshop door and walk to the tree, chop the standing tree, cut a felled trunk into logs where it lies, carry a log
 * to the woodpile, and bring the axe back to the rack. Pure geometry and steps; workview.js decides WHEN (the sim's wood) and plays them.
 *
 * Glossary: rack = where the woodcutters' axes hang (rigthings.js rackOf); stand = where the person's feet are for a step; face = the vertical plane of a trunk the axe head must touch and never pass;
 * cut = chopping a lying trunk across, CUT_STROKES blows, the end log then lies loose; lift = taking that log into both arms; pile = where the carried logs are laid (rigthings.js pileSlot).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {ROUND_WALK_SPEED} from "./rounds.js";
import {STRIKE_CYCLE} from "./rigacts.js";
import {lyingAt, LOG_THICK} from "./rigthings.js";

/** Blows to cut one log from a lying trunk. Not approved by owner. */
export const CUT_STROKES = 2;
/** Blocks from a log's middle that a person stands to lift it: the log is then 0.4 ahead of the feet, where every body reaches it with both hands (probe_ground: all adult and elder bodies). */
export const LIFT_STAND = 0.4;
/** Blocks ahead of and to the right of the feet a tool is laid down on the ground (every body reaches there bending over). */
export const LAY_AHEAD = 0.35, LAY_RIGHT = 0.35;
/** The sounds [name, volume] of a blow of the axe on wood (the recorded dig_wood, as activities.js chop) and of a log laid on the rick (crate_thump). Played on the frame the blow lands / the hand opens. */
export const CHOP_SOUND = ["dig_wood", 0.7], LOG_SOUND = ["crate_thump", 0.3];
/** Half the width of a trunk block: where its face is from its middle. */
const HALF_BLOCK = 0.5;

/** Pure function. Yaw (0 faces -z) of a person at `stand` looking at `at`. @example faceYaw([0, 1], [0, 0]) // 0 */
export const faceYaw = (stand, at) => Math.atan2(-(at[0] - stand[0]), -(at[1] - stand[1]));

/**
 * Pure function. The vertical face of a block-sized trunk that a person at `stand` chops: the plane through the trunk's near face (half a block from its middle toward the person), facing the person.
 * @param {number[]} stand - [x, z] @param {number[]} centre - [x, z] of the trunk's middle @returns {{n: number[], d: number}} allowed where dot(n, p) >= d
 * @example faceSurface([0, 2], [0, 0]) // {n: [0, 0, 1], d: 0.5}
 */
export function faceSurface(stand, centre) {
  const dx = stand[0] - centre[0], dz = stand[1] - centre[1], len = Math.hypot(dx, dz), n = [dx / len, 0, dz / len];
  return {n, d: n[0] * (centre[0] + n[0] * HALF_BLOCK) + n[2] * (centre[1] + n[2] * HALF_BLOCK)};
}

/** Pure function. A station {x, z, yaw}: stand at `at`, facing `target`. */
export const stationAt = (at, target) => ({x: at[0], z: at[1], yaw: faceYaw(at, target)});

/** Pure function. The world place of a tool lying on the ground in front of the right hand of a person at a station (handle forward, head forward on the ground). @param {{x: number, z: number, yaw: number}} st @param {number} ground */
export function layingPlace(st, ground) {
  const fwd = [-Math.sin(st.yaw), -Math.cos(st.yaw)], right = [Math.cos(st.yaw), -Math.sin(st.yaw)];
  return lyingAt("axe", [st.x + fwd[0] * LAY_AHEAD + right[0] * LAY_RIGHT, st.z + fwd[1] * LAY_AHEAD + right[1] * LAY_RIGHT], ground, st.yaw + Math.PI / 2, Math.PI / 2);
}

/** Pure function. A walk step along a path. @param {number[][]} path - waypoints [x, z], the last is where the walk ends */
export const walk = path => ({kind: "walk", path, speed: ROUND_WALK_SPEED});

/** Pure function. The axe object of a plan: in the hand when the plan starts. */
export const AXE_IN_HAND = {thing: "tool", model: "axe", hold: "one_hand", held: true};

/**
 * Pure function. Fetch the axe: stand at the rack, take it from its peg, walk to the tree and stand ready, facing it, holding the axe (the last step goes on until workview.js replaces the plan).
 * @param {{start: number[], rack: {peg: number[], stand: number[], yaw: number}, route: number[][], tree: {stand: number[], face: number[]}, id: string}} g - start [x, z]; route = waypoints from the rack stand to the tree stand
 * @returns {object} plan
 */
export function fetchPlan(g) {
  const rackSt = {x: g.rack.stand[0], z: g.rack.stand[1], yaw: g.rack.yaw}, pegAt = {pos: g.rack.peg, rot: [0, g.rack.yaw, 0]};
  return {start: {x: g.start[0], z: g.start[1], yaw: g.rack.yaw}, objects: {[g.id]: {thing: "tool", model: "axe", place: pegAt, hold: "one_hand"}}, steps: [
    {kind: "take", id: g.id, thing: "tool", hold: "one_hand", place: pegAt, st: rackSt}, walk(g.route), {kind: "hold", st: stationAt(g.tree.stand, g.tree.face)}]};
}

/**
 * Pure function. Walk to a tree and stand ready, holding the axe (the tree being cut changed, or the person came back from another job).
 * @param {{start: {x: number, z: number, yaw: number}, route: number[][], tree: {stand: number[], face: number[]}, id: string}} g @returns {object} plan
 */
export function walkPlan(g) { return {start: g.start, objects: {[g.id]: AXE_IN_HAND}, steps: [walk(g.route), {kind: "hold", st: stationAt(g.tree.stand, g.tree.face)}]}; }

/**
 * Pure function. The point on a surface a person at a station strikes: the station's spot moved straight onto the plane, at a height above the ground.
 * @param {{x: number, z: number}} st @param {{n: number[], d: number}} surface @param {number} y @returns {number[]} world [x, y, z]
 * @example facePoint({x: 0, z: 2}, {n: [0, 0, 1], d: 0.5}, 41.3) // [0, 41.3, 0.5]
 */
export const facePoint = (st, surface, y) => { const off = surface.n[0] * st.x + surface.n[2] * st.z - surface.d; return [st.x - surface.n[0] * off, y, st.z - surface.n[2] * off]; };

/**
 * Pure function. Return the axe: walk to the rack (holding the axe), hang it on its peg, and stand there.
 * @param {{start: {x: number, z: number, yaw: number}, rack: {peg: number[], stand: number[], yaw: number}, route: number[][], id: string}} g @returns {object} plan
 */
export function returnPlan(g) {
  const rackSt = {x: g.rack.stand[0], z: g.rack.stand[1], yaw: g.rack.yaw}, pegAt = {pos: g.rack.peg, rot: [0, g.rack.yaw, 0]};
  return {start: g.start, objects: {[g.id]: AXE_IN_HAND}, steps: [walk(g.route), {kind: "put", id: g.id, thing: "tool", hold: "one_hand", place: pegAt, st: rackSt}, {kind: "hold", st: rackSt}]};
}

/**
 * Pure function. Rest at the rack: the axe hangs on its peg and the person stands at the rack (nothing to cut at the moment; the last step goes on until the plan is replaced).
 * @param {{rack: {peg: number[], stand: number[], yaw: number}, id: string}} g @returns {object} plan
 * @example restPlan({rack: {peg: [1, 41.8, 2], stand: [1, 3], yaw: 0}, id: "axe:7"}).steps[0].kind // "hold"
 */
export function restPlan(g) {
  const rackSt = {x: g.rack.stand[0], z: g.rack.stand[1], yaw: g.rack.yaw};
  return {start: rackSt, objects: {[g.id]: {thing: "tool", model: "axe", place: {pos: g.rack.peg, rot: [0, g.rack.yaw, 0]}, hold: "one_hand"}}, steps: [{kind: "hold", st: rackSt}]};
}

/**
 * Pure function. The chop of a standing tree: stand at the tree, strike its face `strikes` times (Infinity: until the plan is replaced), holding the axe, then stand.
 * @param {{start: {x: number, z: number, yaw: number}, stand: number[], centre: number[], strikes: number, id: string}} g @returns {object} plan
 */
export function chopPlan(g) {
  const st = stationAt(g.stand, g.centre);
  return {start: g.start, objects: {[g.id]: AXE_IN_HAND}, steps: [{kind: "strike", tag: "fell", sound: CHOP_SOUND, id: g.id, tool: "axe", strikes: g.strikes, st, style: "chop", surface: faceSurface(g.stand, g.centre)}, ...(Number.isFinite(g.strikes) ? [{kind: "hold", st}] : [])]};
}

/**
 * Pure function. Haul one log: walk to the side of the lying trunk's cell, cut the log from the trunk (the log then lies loose), lay the axe on the ground, step in, lift the log into both arms, carry it to
 * the pile and lay it on the pile's top, walk back to the axe, take it up and walk back to the tree, holding it (the last step goes on).
 *
 * @param {{start: {x: number, z: number, yaw: number}, id: string, logId: string, cut: {stand: number[], centre: number[], ground: number}, lift: {stand: number[]}, logPlace: {pos: number[], rot: number[]},
 *   pile: {stand: number[], yaw: number, place: {pos: number[], rot: number[]}}, route: (a: number[], b: number[]) => number[][], tree: {stand: number[], face: number[]}, groundAt: (x: number, z: number) => number}} g
 * @returns {object} plan; the log is `g.logId` (hidden until the cut's last blow)
 */
export function haulPlan(g) {
  const cutSt = stationAt(g.cut.stand, g.cut.centre), liftSt = stationAt(g.lift.stand, g.cut.centre), pileSt = {x: g.pile.stand[0], z: g.pile.stand[1], yaw: g.pile.yaw}, lay = layingPlace(cutSt, g.groundAt(cutSt.x, cutSt.z));
  return {start: g.start, objects: {[g.id]: AXE_IN_HAND, [g.logId]: {thing: "log", model: "log", place: g.logPlace, hold: "two_hands", hidden: true, appearsAtHit: 1}}, steps: [
    walk(g.route([g.start.x, g.start.z], g.cut.stand)),
    {kind: "strike", tag: "cut", sound: CHOP_SOUND, id: g.id, tool: "axe", strikes: CUT_STROKES, st: cutSt, style: "chop", surface: faceSurface(g.cut.stand, g.cut.centre)},
    {kind: "put", id: g.id, thing: "tool", hold: "one_hand", place: lay, st: cutSt},
    walk([g.lift.stand]),
    {kind: "take", tag: "lift", id: g.logId, thing: "log", hold: "two_hands", place: g.logPlace, st: liftSt},
    walk(g.route(g.lift.stand, g.pile.stand)),
    {kind: "put", tag: "drop", sound: LOG_SOUND, id: g.logId, thing: "log", hold: "two_hands", place: g.pile.place, st: pileSt},
    walk(g.route(g.pile.stand, g.cut.stand)),
    {kind: "take", id: g.id, thing: "tool", hold: "one_hand", place: lay, st: cutSt},
    walk(g.route(g.cut.stand, g.tree.stand)),
    {kind: "hold", st: stationAt(g.tree.stand, g.tree.face)}]};
}

/** Pure function. The world place of a cut log lying where its cell was: along the trunk (`dir`), resting on the ground of the cell. @param {number[]} centre - [x, z] of the cell @param {number[]} dir - [dx, dz] of the trunk @param {number} ground */
export const looseLog = (centre, dir, ground) => lyingAt("log", centre, ground, Math.atan2(-dir[1], dir[0]));


export {STRIKE_CYCLE, LOG_THICK};
