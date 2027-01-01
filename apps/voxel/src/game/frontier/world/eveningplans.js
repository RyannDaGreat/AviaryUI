/**
 * The plans of the evening at home (rigplan.js): a household's lantern hangs on the peg of the tool post by the door all day; at dusk someone takes it from the peg, carries it to the lantern place and sets it
 * down there (where it burns as a real lantern block: homeworld.js), goes to the bench by the door and sits for the evening, and before going in takes the lantern up again and hangs it back on its peg.
 * Pure geometry and steps; evening.js decides WHO does WHAT and WHEN, and plays them.
 *
 * Glossary: peg = where the lantern hangs on the tool post (the grip point); post = the fence post the peg is on (places.js tool); lamp = the ground cell the lantern is set on (homekit.js lantern); seat = a place on the bench
 * (homekit.js bench.seats); sit step = a `hold` step tagged "sit": the person sits on the seat for its duration (activities.js plays the sitting pose over the rig's stance); tag = a step's name for the reader.
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import "./homestyles.js";
import {LANTERN_HEIGHT} from "./homestyles.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {yawOfFacing} from "./homekit.js";
import {lineOf, TURN_SECONDS} from "./rigplan.js";
import {TAKE_SECONDS} from "./rigacts.js";

/** Unit vectors of the direction OUT of a house on the lane side, by the face of its lot (as rigthings.js OUT). */
const OUT = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]};
/** Blocks from the post's middle out to the peg (the post is a quarter block thick: the peg is on its lane face), blocks in front of the peg the person stands, and blocks to the left of the peg the person's body is so the right shoulder is over it (rigthings.js STAND_OFF, SHOULDER_X). Not approved by owner. */
/** The household's lantern is kept in a crate by the door (the tool place of the house). The hand goes into the crate: PEG_OUT blocks from its middle out to the lane (0: the middle), CRATE_HAND_Y blocks above the ground (the lantern lies on the crate's floor), the person stands STAND_OFF blocks out from that point (past the crate's face and a body's reach), and SHOULDER_X blocks to the left so the right shoulder is over it. Not approved by owner. */
/** Blocks above the ground the lantern lies inside the crate (hidden by the crate's blocks until the hand takes it). Not approved by owner. */
const CRATE_INSIDE_Y = 0.4;
const PEG_OUT = 0.4, CRATE_HAND_Y = 0.55, STAND_OFF = 0.4, SHOULDER_X = 0.32;
/** Blocks from the lantern's middle that a person stands to set it down or take it up: a body's half width past the cell's edge (0.5 + 0.2), where the hand reaches the ground with the torso leaned (tests/evening_plans.mjs). Not approved by owner. */
const LAMP_STAND = 0.85;
/** Blocks the lantern is set down short of the lamp cell's middle, towards the person: the player's place verb refuses a block where a body stands, so the keeper stands clear of the cell (LAMP_STAND) and the hand reaches the near part of it. The block itself stands at the middle. Not approved by owner. */
const LAMP_NEAR = 0.3;
/** Id of the lantern in the plans (one lantern of a household: `lantern:` + the lot's key). */
export const lanternId = key => `lantern:${key}`;

/**
 * Pure function. Where the lantern hangs on a tool post and where a person stands to take it or hang it: the peg (world [x, y, z]), the stand [x, z] and the yaw to face the post.
 * @param {{x: number, z: number}} post - the post's cell centre @param {string} face - the lot's face (n, e, s, w) @param {number} ground - y of the surface under it
 * @returns {{peg: number[], stand: number[], yaw: number, place: {pos: number[], rot: number[]}}} place = the lantern's place on the peg
 * @example pegOf({x: 10.5, z: 20.5}, "s", 41).peg // [10.5, 41.8, 20.7]
 */
export function pegOf(post, face, ground) {
  const out = OUT[face], yaw = Math.atan2(out[0], out[1]), right = [Math.cos(yaw), -Math.sin(yaw)];
  const peg = [post.x + out[0] * PEG_OUT, ground + CRATE_HAND_Y, post.z + out[1] * PEG_OUT];
  return {peg, stand: [peg[0] + out[0] * STAND_OFF - right[0] * SHOULDER_X, peg[2] + out[1] * STAND_OFF - right[1] * SHOULDER_X], yaw, place: {pos: peg, rot: [0, yaw, 0]}, inside: {pos: [post.x, ground + CRATE_INSIDE_Y, post.z], rot: [0, yaw, 0]}};
}

/**
 * Pure function. The lantern standing on the ground at the lamp cell: its place (the handle's origin LANTERN_HEIGHT over the ground) and the stand a person takes it from, a step out in the lane facing it.
 * @param {{x: number, y: number, z: number, stand: {x: number, z: number}}} lamp - homekit.js lantern @returns {{stand: number[], yaw: number, place: {pos: number[], rot: number[]}}}
 * @example lampOf({x: 10.5, y: 41, z: 20.5, stand: {x: 10.5, z: 21.5}}).place.pos // [10.5, 41.4, 20.5]
 */
export function lampOf(lamp) {
  const away = Math.hypot(lamp.stand.x - lamp.x, lamp.stand.z - lamp.z), out = [(lamp.stand.x - lamp.x) / away, (lamp.stand.z - lamp.z) / away], yaw = Math.atan2(out[0], out[1]), right = [Math.cos(yaw), -Math.sin(yaw)];
  const stand = [lamp.x + out[0] * LAMP_STAND - right[0] * SHOULDER_X, lamp.z + out[1] * LAMP_STAND - right[1] * SHOULDER_X]; // the right shoulder over the lantern: the arm is short
  return {stand, yaw, place: {pos: [lamp.x + out[0] * LAMP_NEAR, lamp.y + LANTERN_HEIGHT, lamp.z + out[1] * LAMP_NEAR], rot: [0, 0, 0]}};
}

/** Pure function. A walk step along the points of a path (waypoints [x, z]). */
const walk = path => ({kind: "walk", path, speed: ROUND_WALK_SPEED});

/** Pure function. The station of a person sitting on a seat of the bench: on the seat's spot, looking the way the bench faces. @param {{x: number, z: number}} seat @param {number} facing - the bench's world facing */
export const seatStation = (seat, facing) => ({x: seat.x, z: seat.z, yaw: yawOfFacing(facing)});

/**
 * Pure function. The evening of a person who keeps the household's lantern: the lantern from the peg to the lamp (lit there), `sit` seconds on the bench, the lantern from the lamp back to the peg, home.
 * Every step starts where the one before ended; the last step goes on until the plan is replaced.
 *
 * @param {{start: {x: number, z: number, yaw: number}, key: string, kit: object, post: {x: number, z: number}, face: string, ground: number, home: number[], seat: number, sit: number|null}} g - kit = places.js housePlaces(lot).kit;
 *   post = places.js tool; seat = which seat of the bench (0 or 1); sit = seconds on the bench (null: the evening has no time for the bench)
 * @returns {object} plan; tags: take_lantern, set_lantern, sit, take_lamp, hang_lantern
 */
export function keeperPlan(g) {
  const id = lanternId(g.key), back = lanternId(g.key) + ":back", peg = pegOf(g.post, g.face, g.ground), lamp = lampOf(g.kit.lantern), pegSt = {x: peg.stand[0], z: peg.stand[1], yaw: peg.yaw}, lampSt = {x: lamp.stand[0], z: lamp.stand[1], yaw: lamp.yaw};
  const lantern = {thing: "lantern", hold: "one_hand"}, seat = g.kit.bench.seats[g.seat], seatSt = seatStation(seat, g.kit.bench.facing), homeSt = {x: g.home[0], z: g.home[1], yaw: yawOfFacing(g.kit.bench.facing)};
  const sitSteps = g.sit === null ? [] : [walk([g.kit.bench.stand ? [g.kit.bench.stand.x, g.kit.bench.stand.z] : [seat.x, seat.z], [seat.x, seat.z]]), {kind: "hold", tag: "sit", dur: g.sit, st: seatSt}];
  return {start: g.start, objects: {[id]: {...lantern, model: "lantern", place: peg.inside}, [back]: {...lantern, model: "lantern", place: peg.inside}} /* two pieces of the rig for the one real lantern: the trip out (drawn until set down) and the trip back (in the crate, hidden, until the hand takes it from the lamp) */, steps: [
    walk([peg.stand]), {kind: "take", tag: "take_lantern", id, ...lantern, place: peg.place, st: pegSt},
    walk([lamp.stand]), {kind: "put", tag: "set_lantern", id, ...lantern, becomes: "nothing", place: lamp.place, st: lampSt},
    ...sitSteps,
    walk([lamp.stand]), {kind: "take", tag: "take_lamp", id: back, ...lantern, place: lamp.place, st: lampSt},
    walk([peg.stand]), {kind: "put", tag: "hang_lantern", id: back, ...lantern, becomes: "nothing", place: peg.place, st: pegSt},
    walk([g.home]), {kind: "hold", st: homeSt}]};
}

/**
 * Pure function. The evening of a person who does not keep the lantern and spends it on the bench: walk to the bench, sit, walk home.
 * @param {{start: {x: number, z: number, yaw: number}, kit: object, home: number[], seat: number, sit: number}} g @returns {object} plan; tag: sit
 */
export function benchPlan(g) {
  const seat = g.kit.bench.seats[g.seat], seatSt = seatStation(seat, g.kit.bench.facing), homeSt = {x: g.home[0], z: g.home[1], yaw: yawOfFacing(g.kit.bench.facing)};
  return {start: g.start, objects: {}, steps: [walk([[g.kit.bench.stand.x, g.kit.bench.stand.z], [seat.x, seat.z]]), {kind: "hold", tag: "sit", dur: g.sit, st: seatSt}, walk([[g.kit.bench.stand.x, g.kit.bench.stand.z], g.home]), {kind: "hold", st: homeSt}]};
}

/**
 * Pure function. Seconds from the start of a plan to the start of its last step (everything but the step that goes on), counting the sit step's own duration.
 * @param {object} plan @returns {number}
 */
export const plannedSeconds = plan => lineOf(plan).at(-1).start;

/**
 * Pure function. The second (from the start of a plan) at which a tagged step's hand lets go (a put: the lantern is set down) or closes (a take: the lantern is taken up): when the lantern block appears or goes.
 * @param {object} plan @param {string} tag @returns {number} seconds
 */
export function handAt(plan, tag) {
  const e = lineOf(plan).find(x => x.step.tag === tag);
  if (!e) throw new Error(`eveningplans: no step tagged ${tag}`);
  return e.start + TURN_SECONDS + (e.step.kind === "put" ? TAKE_SECONDS.open : TAKE_SECONDS.close);
}
