/**
 * The finished town wall as a list of blocks, the way underway.js gives a building: what the painter (walls.js paintWall) puts over the ground, in the order a crew could lay it
 * (lowest course first, round the ring clockwise from the north-west corner). Walls, towers, gates (the castle door and its lintel), stairs and ladders are all in it; the ground
 * and the paths at ground level are not (they are not the wall).
 */
import {GROUND_Y} from "./paint.js";
import {paintWall, ringGeometry} from "./walls.js";

/** Memo by the wall's signature: a wall is a pure function of its plan, and painting it is the expensive part. */
const MODELS = new Map();

/**
 * Pure function. The signature of a town's wall: everything paintWall reads.
 * @param {{id: number, wall: number, cx: number, cz: number, guards?: number, gates?: object[]}} town
 * @returns {string}
 * @example wallSigOf({id: 0, wall: 10, cx: 0, cz: 0, guards: 0, gates: []}) // "0|10|0,0|false|[]"
 */
export const wallSigOf = t => `${t.id}|${t.wall}|${t.cx},${t.cz}|${(t.guards ?? 0) > 0}|${JSON.stringify(t.gates ?? [])}`;

/**
 * Query (runs the painter, memoised). The blocks of a finished wall in laying order.
 *
 * @param {{id: number, wall: number, cx: number, cz: number, guards?: number, gates?: object[]}} town - a town whose wall is built (not wallUnderway)
 * @returns {{blocks: number[][], total: number}} blocks = [x, y, z, id]
 * @example wallModel({id: 0, wall: 12, cx: 0, cz: 0, guards: 0, gates: []}, {}).total > 100 // true
 */
export function wallModel(town, ground) {
  const key = wallSigOf(town);
  if (MODELS.has(key)) return MODELS.get(key);
  const written = new Map(), geo = ringGeometry(town);
  paintWall((x, y, z, id) => { if (y > GROUND_Y) written.set(`${x},${y},${z}`, [x, y, z, id]); }, {...town, wallUnderway: false}, ground, {gatesOpen: true});
  const blocks = [...written.values()].filter(b => b[3] !== 0).sort((a, b) => a[1] - b[1] || geo.share(a[0], a[2]) - geo.share(b[0], b[2]) || a[0] - b[0] || a[2] - b[2]);
  const model = {blocks, total: blocks.length};
  MODELS.set(key, model);
  return model;
}
