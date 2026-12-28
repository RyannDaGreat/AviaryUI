/**
 * The sled models. The Sled: two iron-shod runners with curled noses, two bearers, a deck of slats and a pull rope; it carries one rider. The Toboggan: two long flat
 * boards with a curled front, crosspieces, low side rails and a pull rope; it carries two (the player in front, a friend behind). The group is placed on the ground under
 * the middle and turned by the heading; the body inside it tilts with the slope. The same model is the sled whether it is placed, ridden or found.
 *
 * Frame of the model: forward is -z (the nose), +x is the right-hand side, y is up from the ground under the middle.
 */
import * as THREE from "three";
import {skinnedBox} from "../skins/index.js";
import "../skins/specs.js"; // registers the skins of the prop kinds
import {levelMaterial} from "../shaders/mob.js";

const SLAT = "#a8794a", BEARER = "#6a4528", RUNNER = "#6c727a", ROPE = "#c8b080", BOARD = "#b88a52", RAIL = "#7a5230";
/** Sled size in blocks: length, width, the deck's height over the ground, a slat's thickness and length along the sled, the gap between slats. */
export const SLED = {length: 1.7, width: 0.7, deck: 0.16, slatThick: 0.04, slatLength: 0.26, slatGap: 0.06};
/** Toboggan size, same fields. A flat board bed sits low on the ground. */
export const TOBOGGAN = {length: 2.7, width: 0.85, deck: 0.12, slatThick: 0.05, slatLength: 0.3, slatGap: 0.1};
/**
 * What differs between the kinds: `item` (the item that puts one down and that a hit gives back), the size, how high the rider's eye sits over the deck (a sitter on a
 * low sled looks over the nose), where each rider sits along the sled (offsets from the middle, positive toward the tail; the first seat is the player's) and how
 * well the rider steers (a long flat toboggan answers the lean slowly).
 */
export const SHAPES = {
  sled: {item: "sled", ...SLED, seatEye: 0.78, seats: [0], steer: 1},
  toboggan: {item: "toboggan", ...TOBOGGAN, seatEye: 0.7, seats: [-0.35, 0.7], steer: 0.7},
};
/** Slats along the deck, and the runner and bearer sizes: runner [thickness, height, length], inset from the side, the nose curl's length and its lift (radians). */
const SLATS = 5, RUNNER_SIZE = [0.06, 0.1, 1.45], RUNNER_INSET = 0.07, CURL_LENGTH = 0.32, CURL_LIFT = 0.5, BEARER_SIZE = [0.05, 0.05, 1.4];
/** The pull rope: size [thickness, thickness, length], how far ahead of the deck it hangs and its lift (radians). */
const ROPE_SIZE = [0.03, 0.03, 0.55], ROPE_LIFT = 0.25;
/** Where the sled's rider sits along the deck (positive is toward the tail). */
const SEAT_Z = 0.15;
/** Toboggan parts: crosspieces, the two bed boards' width and thickness, the curl of the front (length, lift in radians), the side rails' height and thickness. */
const CROSS = 7, BOARD_WIDTH = 0.3, BOARD_THICK = 0.06, FRONT_CURL = [0.5, 0.6], RAIL_SIZE = [0.05, 0.09];

/** The skin kind of each tint: iron runners, a hemp rope, and wood for the rest. */
const SKIN_OF = {[RUNNER]: "prop_metal", [ROPE]: "prop_cloth"};

/** Command. A box mesh on a parent at an offset, tilted about x, painted from its skin (lit by the mob material, so no baked face shade). */
function box(parent, size, hex, offset, material, tiltX = 0) {
  const mesh = new THREE.Mesh(skinnedBox(SKIN_OF[hex] ?? "prop_wood", size, hex, false), material);
  mesh.position.set(...offset);
  mesh.rotation.x = tiltX;
  parent.add(mesh);
  return mesh;
}

/** Command. The parts of the sled (runners, bearers, slats, rope) on `body`. */
function sledParts(body, lit) {
  const {length, width, deck, slatThick, slatLength, slatGap} = SLED, half = width / 2 - RUNNER_INSET, runnerTop = RUNNER_SIZE[1];
  for (const s of [-1, 1]) {
    box(body, RUNNER_SIZE, RUNNER, [s * half, RUNNER_SIZE[1] / 2, 0.1], lit);
    box(body, [RUNNER_SIZE[0], RUNNER_SIZE[1], CURL_LENGTH], RUNNER, [s * half, runnerTop / 2 + 0.05, -RUNNER_SIZE[2] / 2 - CURL_LENGTH / 2 * Math.cos(CURL_LIFT) + 0.1], lit, CURL_LIFT);
    box(body, BEARER_SIZE, BEARER, [s * half, runnerTop + BEARER_SIZE[1] / 2, 0.1], lit);
  }
  const first = -((SLATS - 1) / 2) * (slatLength + slatGap);
  for (let k = 0; k < SLATS; k++) box(body, [width, slatThick, slatLength], SLAT, [0, deck - slatThick / 2, first + k * (slatLength + slatGap) + 0.1], lit);
  box(body, ROPE_SIZE, ROPE, [0, deck + 0.02, -length / 2 - 0.1], lit, ROPE_LIFT);
}

/** Command. The parts of the toboggan (two flat bed boards with a curled front, crosspieces, side rails, rope) on `body`. */
function tobogganParts(body, lit) {
  const {length, width, deck, slatThick} = TOBOGGAN, [curlLength, curlLift] = FRONT_CURL, bed = length - curlLength, bedZ = curlLength / 2, side = width / 2 - BOARD_WIDTH / 2;
  for (const s of [-1, 1]) {
    box(body, [BOARD_WIDTH, BOARD_THICK, bed], BOARD, [s * side, BOARD_THICK / 2, bedZ], lit);
    box(body, [BOARD_WIDTH, BOARD_THICK, curlLength], BOARD, [s * side, BOARD_THICK / 2 + curlLength / 2 * Math.sin(curlLift), bedZ - bed / 2 - curlLength / 2 * Math.cos(curlLift)], lit, curlLift);
    box(body, [RAIL_SIZE[0], RAIL_SIZE[1], bed], RAIL, [s * (width / 2 - RAIL_SIZE[0] / 2), deck + RAIL_SIZE[1] / 2, bedZ], lit);
  }
  const span = bed - 0.1;
  for (let k = 0; k < CROSS; k++) box(body, [width, slatThick, 0.12], SLAT, [0, deck - slatThick / 2, bedZ - span / 2 + (span * k) / (CROSS - 1)], lit);
  box(body, ROPE_SIZE, ROPE, [0, deck + 0.04, -length / 2 - 0.05], lit, ROPE_LIFT);
}

const PARTS = {sled: sledParts, toboggan: tobogganParts};

/**
 * Command. Builds one sled of a kind.
 *
 * @param {"sled"|"toboggan"} [kind]
 * @returns {{group: THREE.Group, body: THREE.Group, seat: THREE.Object3D, lit: THREE.ShaderMaterial}} group: placed on the ground under the middle and turned by the
 *   heading; body: tilts with the slope (rotation.x is the pitch, nose up positive; rotation.z the roll, right side up positive); seat: the first rider's seat surface
 */
export function buildSled(kind = "sled") {
  const parts = PARTS[kind];
  if (!parts) throw new Error(`sleds: no model for kind ${kind}`);
  const lit = levelMaterial(), group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  parts(body, lit);
  const seat = new THREE.Object3D();
  seat.position.set(0, SHAPES[kind].deck, kind === "sled" ? SEAT_Z : SHAPES[kind].seats[0]);
  body.add(seat);
  return {group, body, seat, lit};
}
