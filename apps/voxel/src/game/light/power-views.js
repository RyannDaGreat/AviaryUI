/**
 * Models of the power parts (power.js): a small water wheel, a great water wheel five blocks across and windmill sails. Pure functions of
 * the part and the view context (views.js piecesOf), in the piece format of machine-views.js. Every model is made along local z (the axle)
 * and turns about it by the network angle.
 */
import {axisQuat, faceQuat, qmul} from "./machine-views.js";
import {SAIL_LENGTH, axleFace} from "./power.js";

const WOOD = "#8a6038", DARK_WOOD = "#5a3a22", IRON = "#5c616e", CLOTH = "#efe6d0";
/** Paddles and rim segments of each wheel (one rim on each side), and how wide the wheels are along the axle (blocks). */
const PADDLES = 8, WHEEL_WIDTH = {water_wheel: 0.7, great_water_wheel: 0.9};
/** Radius (blocks) of each wheel's rim, and the inner end of its paddles. */
const RIM = {water_wheel: 0.75, great_water_wheel: 2.3}, PADDLE_IN = {water_wheel: 0.3, great_water_wheel: 1.7};

/**
 * Pure function. The pieces of a water wheel of a kind at a turn angle.
 *
 * @param {string} kind - water_wheel or great_water_wheel
 * @param {number[]} spin - quaternion: the part's facing then its turn about the axle
 * @returns {object[]}
 *
 * @example wheelPieces("water_wheel", [0, 0, 0, 1]).length // 26
 */
export function wheelPieces(kind, spin) {
  const rim = RIM[kind], width = WHEEL_WIDTH[kind], inner = PADDLE_IN[kind], great = kind === "great_water_wheel";
  const at = a => qmul(spin, axisQuat(2, a)), step = Math.PI * 2 / PADDLES, segment = 2 * rim * Math.sin(step / 2) + 0.05;
  const out = [
    {c: [0, 0, 0], s: [great ? 0.3 : 0.14, great ? 0.3 : 0.14, 1], color: IRON, turn: spin},
    {c: [0, 0, 0], s: great ? [0.7, 0.7, 0.8] : [0.3, 0.3, 0.5], color: DARK_WOOD, turn: spin},
  ];
  for (let k = 0; k < PADDLES; k++) {
    out.push({c: [(inner + rim) / 2, 0, 0], s: [rim - inner + 0.1, 0.08, width], color: WOOD, turn: at(k * step)});
    for (const side of [-1, 1]) out.push({c: [rim * Math.cos(step / 2), 0, side * width / 2], s: [0.1, segment, 0.1], color: DARK_WOOD, turn: at(k * step + step / 2)});
  }
  if (great) for (let k = 0; k < 4; k++) out.push({c: [0, 0, 0], s: [2 * rim, 0.16, 0.16], color: DARK_WOOD, turn: at(k * Math.PI / 4)});
  return out;
}

/**
 * Pure function. The pieces of windmill sails: a hub on the axle and four lattice arms with cloth on their front.
 *
 * @param {number[]} spin - quaternion: the part's facing then its turn about the axle
 * @returns {object[]}
 *
 * @example sailPieces([0, 0, 0, 1]).length // 18
 */
export function sailPieces(spin) {
  const out = [{c: [0, 0, 0], s: [0.5, 0.5, 0.5], color: DARK_WOOD, turn: spin}, {c: [0, 0, 0.4], s: [0.22, 0.22, 0.7], color: IRON, turn: spin}];
  for (let k = 0; k < 4; k++) {
    const t = qmul(spin, axisQuat(2, k * Math.PI / 2));
    out.push(
      {c: [0, SAIL_LENGTH / 2 + 0.2, -0.12], s: [0.12, SAIL_LENGTH, 0.1], color: WOOD, turn: t},
      {c: [0.42, SAIL_LENGTH * 0.58 + 0.2, -0.16], s: [0.72, SAIL_LENGTH * 0.76, 0.04], color: CLOTH, turn: t},
      {c: [0.42, SAIL_LENGTH * 0.2 + 0.2, -0.13], s: [0.84, 0.08, 0.08], color: DARK_WOOD, turn: t},
      {c: [0.42, SAIL_LENGTH * 0.96 + 0.2, -0.13], s: [0.84, 0.08, 0.08], color: DARK_WOOD, turn: t},
    );
  }
  return out;
}

/**
 * Pure function. The pieces of a power part, or null when `part.kind` is not one.
 *
 * @param {object} part - {kind, facing}
 * @param {{angle: number}} ctx - radians the network has turned the part about its axle's turn axis (power.js turnAxis(axleFace))
 * @returns {object[]|null}
 *
 * @example powerPieces({kind: "windmill_sails", facing: 6}, {angle: 0}).length // 18
 * @example powerPieces({kind: "saw", facing: 0}, {angle: 0}) // null
 */
export function powerPieces(part, ctx) {
  switch (part.kind) {
    case "water_wheel": case "great_water_wheel": return wheelPieces(part.kind, qmul(faceQuat(part.facing), axisQuat(2, ctx.angle)));
    case "windmill_sails": { // a model facing the other way round from its axle turns the other way about its own z
      const sign = axleFace(part.facing) === part.facing ? 1 : -1;
      return sailPieces(qmul(faceQuat(part.facing), axisQuat(2, sign * ctx.angle)));
    }
    default: return null;
  }
}
