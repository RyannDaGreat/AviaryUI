/**
 * The tools, swings and things of the workshop trades (smith, sawyer, baker, papermaker, firework maker, stall keeper, fisher) on the rig, registered into the rig layer's tables so that no
 * generic rig file needs an edit per trade: rigacts.js TOOLS (the head that touches the work is the head that is drawn), strikes.js STYLES (how the arm swings) and rigthings.js MODELS (what a
 * piece of work looks like). Imported once for its effect (shops.js), like a trade registers its round.
 *
 * Glossary: head = the boxes of a tool that may touch the work (`head: true`); style = the swing of a tool as a function of the body (strikes.js); piece = a thing a trade makes or takes in
 * (a bar, a plank, a loaf, a sheet); grip = the origin of a tool or thing's frame (where the hand is on it).
 * Every size, angle and colour below not taken from the game is invented and not approved by the owner.
 */
import {TOOLS} from "./rigacts.js";
import {STYLES} from "./strikes.js";
import {MODELS} from "./rigthings.js";
import {shoulderAt} from "../../people/limbs.js";
import {GOOD_MODELS} from "./goodsmodels.js";

/** Blocks long the smith hammer handle is (the work surface of a gnome smith is a half block: a slab with a plate, the head comes down on a bar lying on it from a hand about shoulder high). Not approved by owner. */
export const SMITH_HANDLE = 0.5;
/** Radians the hammer is held with its head above the hand at the blow (the hand cannot get lower than the anvil top plus the head's half height, so the head rises from the hand a little). Not approved by owner. */
const HAMMER_HEAD_UP = -0.45;
/** Radians the hammer head is raised above the hand at the top of the swing. Not approved by owner. */
const HAMMER_WIND_UP = 0.9;

TOOLS.smithhammer = {boxes: [
  {size: [0.05, SMITH_HANDLE, 0.05], at: [0, -SMITH_HANDLE / 2 + 0.03, 0], hex: "#7a5a34"},
  {size: [0.22, 0.12, 0.12], at: [0, -SMITH_HANDLE, 0], hex: "#6a6e78", head: true},
]};

/** Pure function. The shoulder of the right arm (root frame). @param {object} rig */
const shoulder = rig => shoulderAt(rig, "R", [0, 0, 0], 0);

STYLES.smithhammer = rig => {
  const sh = shoulder(rig), hand = [sh[0] - 0.02, sh[1] + 0.05, -0.1];
  return {windHand: [hand[0], hand[1], hand[2] + 0.06], hitHand: hand, windRot: [Math.PI / 2 + HAMMER_WIND_UP, 0, 0], hitRot: [Math.PI / 2 + HAMMER_HEAD_UP, 0, 0]};
};


MODELS.smithhammer = TOOLS.smithhammer.boxes;

/** Blocks above a carried piece's foot that its frame origin (where the hands grip) is: the hands take pieces from grips 0.15 to 0.7 above the soles (tests/rig_shops.mjs: the smallest body, a youth of 0.88, reaches a piece on the half-block slab and one on the ground). Not approved by owner. */
export const GRIP_RISE = 0.15;

/**
 * Pure function. A model lifted into a carried piece's frame: its lowest point at -GRIP_RISE, so that a piece lying on a surface has its grip GRIP_RISE above it.
 * @param {Array<{size: number[], at: number[], hex: string}>} boxes @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example gripFrame([{size: [1, 0.2, 1], at: [0, 0.1, 0], hex: "#fff"}])[0].at // [0, -0.2, 0]
 */
export const gripFrame = boxes => {
  const bottom = Math.min(...boxes.map(b => b.at[1] - b.size[1] / 2));
  return boxes.map(b => ({...b, at: [b.at[0], b.at[1] - bottom - GRIP_RISE, b.at[2]]}));
};

/** Share of a good's own model size a carried piece is drawn at (a lump of ore at 0.44 blocks is a boulder to a gnome of 1.25 blocks; at this size the two hands, 0.4 apart, close on its sides). Not approved by owner. */
export const PIECE_SCALE = 0.75;

/**
 * Pure function. A good's model as a carried piece: scaled to PIECE_SCALE about its base middle, then lifted into the grip frame.
 * @param {Array<{size: number[], at: number[], hex: string}>} boxes @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example pieceOf([{size: [0.4, 0.2, 0.4], at: [0, 0.1, 0], hex: "#fff"}])[0].size // [0.3, 0.15, 0.3]
 */
export const pieceOf = boxes => gripFrame(boxes.map(b => ({...b, size: b.size.map(v => v * PIECE_SCALE), at: b.at.map(v => v * PIECE_SCALE)})));

/** Pure function. The hot bar of the forge (what a lump of ore becomes before it is struck into a tool). */
const HOT_BAR = [{size: [0.4, 0.08, 0.1], at: [0, 0.04, 0], hex: "#e8662a"}];
/** The anvil plate that stands on the smith's half-block slab: a flat face to strike on and a horn (its top is the surface the hammer head touches: PLATE_TOP above the slab). Not approved by owner. */
export const PLATE_TOP = 0.02;
const ANVIL_PLATE = [{size: [0.5, PLATE_TOP, 0.3], at: [0, PLATE_TOP / 2, 0], hex: "#4a4e58"}, {size: [0.2, 0.05, 0.12], at: [0.34, 0.045, 0], hex: "#5a5e68"}];

for (const good of Object.keys(GOOD_MODELS)) MODELS["piece_" + good] = pieceOf(GOOD_MODELS[good]);
MODELS.hotbar = gripFrame(HOT_BAR);
MODELS.anvilplate = ANVIL_PLATE;
