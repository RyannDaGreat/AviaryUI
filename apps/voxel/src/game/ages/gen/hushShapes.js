/**
 * Shapes of Hushbell shared by its generator and its machine: each tower's base, door side, shutter and bell, the carved map of the
 * settings beside the gate, and the ice of the gate. All pure.
 */
import {HUSH, HUSH_TOWERS, HUSH_RISE, HUSH_TUNE, HUSH_GATE, HUSH_PANEL} from "../placeLayouts.js";

/** Height of a tower's bell above its base; the map's scale: blocks of valley per panel cell across, and per panel row up (from the south end). */
const BELL_UP = 8, MAP_X = 5, MAP_Z = 14, MAP_SOUTH = 60;

/** Pure function. Top block y of every tower's rise. @example towerBase() // 47 */
export const towerBase = () => HUSH.floor + HUSH_RISE;

/**
 * Pure function. The x step from tower i toward the middle of the valley: its door and shutter are on that wall.
 *
 * @example towerFace(0) // 1
 * @example towerFace(1) // -1
 */
export const towerFace = i => HUSH_TOWERS[i][0] < 0 ? 1 : -1;

/**
 * Pure function. The shutter cell of tower i: in the wall that faces the valley, at head height, beside the door.
 *
 * @example shutterCell(0) // [-18, 49, -35]
 */
export function shutterCell(i) {
  const [x, z] = HUSH_TOWERS[i];
  return [x + towerFace(i) * 2, towerBase() + 2, z + 1];
}

/** Pure function. The bell cell of tower i, in its open belfry. @example bellCell(2) // [-18, 55, 8] */
export const bellCell = i => [HUSH_TOWERS[i][0], towerBase() + BELL_UP, HUSH_TOWERS[i][1]];

/**
 * Pure function. Where tower i's setting is carved on the map panel: across by the tower's x, up by how far north it stands.
 *
 * @example plaqueCell(0) // [8, 52, -64]
 * @example plaqueCell(3) // [16, 47, -64]
 */
export function plaqueCell(i) {
  const [x, z] = HUSH_TOWERS[i], mid = Math.round((HUSH_PANEL.x0 + HUSH_PANEL.x1) / 2);
  return [mid + Math.round(x / MAP_X), HUSH_PANEL.y0 + Math.round((MAP_SOUTH - z) / MAP_Z), HUSH_PANEL.z];
}

/** Pure function. The block carved for tower i: a shutter showing its wanted setting. @example plaqueBlock(1) // "hush_shutter_0" */
export const plaqueBlock = i => `hush_shutter_${HUSH_TUNE[i]}`;

/**
 * Pure function. Whether the towers' settings play the gate's tune.
 *
 * @example tuneMatches([2, 0, 3, 1]) // true
 * @example tuneMatches([0, 0, 0, 0]) // false
 */
export const tuneMatches = notes => notes.every((n, i) => n === HUSH_TUNE[i]);

/**
 * Pure function. The ice of the gate, top row first (the order it cracks away).
 *
 * @example iceCells().length // 216
 * @example iceCells()[0][1] // 52
 */
export function iceCells() {
  const g = HUSH_GATE, out = [];
  for (let y = g.y1; y >= g.y0; y--) for (let z = g.z0; z <= g.z1; z++) for (let x = g.x0; x <= g.x1; x++) out.push([x, y, z]);
  return out;
}
