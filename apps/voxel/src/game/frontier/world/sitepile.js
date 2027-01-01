/**
 * The block in the builders' arms (crew.js). The materials of a project lie at its work in a real site crate holding real game items (crewstock.js; the sim took them out of the town's store when it decided to build,
 * v8 sim.js reserve), and a builder takes what they carry from it with the game's own take verb. What a builder holds is drawn as a small stack of cubes, each of the block's own colour.
 * Every number here is invented, not approved by owner.
 *
 * Glossary: stack = the cubes drawn in the arms for the blocks a builder carries (a picture of up to ARMS_SHOWN of them, two side by side, two high, two deep); the count carried is the pack's, not the picture's.
 */
import {PROPS, MOUNT} from "./activities.js";

/** The block in the arms: edge (blocks), and where it is held (body part, offset) so it rests against the belly. */
export const UNIT_SIZE = 0.34, UNIT_AT = {part: "body", at: [0, 0.08, -0.55]};
/** Cubes the picture of an armful has (two side by side, two high, two deep: the shape of the prop, a drawing; a builder carries as many blocks as the pack holds). */
export const ARMS_SHOWN = 8;

/**
 * Command. Registers the prop of an armful (a small cube of each block's own colour, two side by side, stacked two high and two deep) once, and returns its name. More than ARMS_SHOWN colours draw the first ARMS_SHOWN.
 * @param {string[]} hexes - colours of the blocks held @returns {string}
 * @example stackProp(["#aa8855"]) // "stack_#aa8855"
 * @example stackProp(Array(20).fill("#aa8855")) === stackProp(Array(8).fill("#aa8855")) // true (the picture shows eight)
 */
export function stackProp(hexes) {
  const shown = hexes.slice(0, ARMS_SHOWN), name = `stack_${shown.join("_")}`;
  PROPS[name] ??= shown.map((hex, i) => ({size: [UNIT_SIZE, UNIT_SIZE, UNIT_SIZE], at: [shown.length === 1 ? 0 : (i % 2 - 0.5) * UNIT_SIZE, (Math.floor(i / 2) % 2) * UNIT_SIZE, Math.floor(i / 4) * UNIT_SIZE], hex}));
  MOUNT[name] ??= UNIT_AT;
  return name;
}
