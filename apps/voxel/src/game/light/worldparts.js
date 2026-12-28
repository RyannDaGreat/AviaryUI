/**
 * Working light parts placed by world generation (a find's machine room): the generator writes the part's block, which the net registers
 * when its column loads (net.js onColumnReady), and a part record that gives it the facing and contents it was drawn with (net.js adopt,
 * routed from finds/index.js takeProps). Runs in the world workers: no game state here.
 */
import {ID} from "../blocks.js";
import {UP, DOWN} from "./constants.js";
import {PARTS} from "./parts.js";

/**
 * Pure function. A part facing in a drawing frame turned `rot` quarter turns (kit.js makeFrame), as a world facing: compass facings turn
 * with the frame, up and down stay.
 *
 * @param {number} facing - local facing: 0..7 compass (0 is local north, -v), 8 up, 9 down
 * @param {number} rot - quarter turns of the frame
 * @returns {number}
 *
 * @example turnPartFacing(2, 1) // 4 (local east is world south in a frame turned once)
 * @example turnPartFacing(8, 3) // 8
 */
export const turnPartFacing = (facing, rot) => (facing === UP || facing === DOWN ? facing : (facing + 2 * rot) & 7);

/**
 * Command. Draws a working part into a frame: its block, and a part record with its world facing and starting contents.
 *
 * @param {object} f - frame (kit.js makeFrame)
 * @param {string} kind - part kind (light/parts.js)
 * @param {number} u @param {number} y @param {number} v - local cell
 * @param {number} facing - local facing (see turnPartFacing)
 * @param {object} [extra] - more part fields, e.g. a chute's grain: {inv: {in: [{key: "grain", n: 16}], out: []}}
 */
export function framePart(f, kind, u, y, v, facing, extra) {
  const spec = PARTS.get(kind);
  if (!spec) throw new Error(`worldparts: unknown part kind ${kind}`);
  f.set(u, y, v, ID[spec.block]);
  f.prop("part", u, y, v, {part: kind, facing: turnPartFacing(facing, f.rot), ...(extra ? {extra} : {})});
}
