/**
 * The set pieces of Act IV (draw.js hands them the same column kit and helpers as draw_big.js, draw_act2.js and draw_act3.js): the prison camp's cage and the depot's ammunition dump. The camp's huts,
 * lookouts and stockades, the airfield's hangars and towers and the depot's braziers are the older pieces. Each takes (c, p, I, K): the column kit, the piece {x, z, gy, mission}, the block ids
 * (draw.js `ids`) and the helpers {pad, hash01, bagOf}. Like every piece they face west and are at most 2 * pieces.js REACH + 1 wide along x.
 */
import {LIFELINE} from "./act4.js";

/** Cage: bar height over the floor, and the roof's height (blocks). Dump: radius of the sandbag ring round the keg, and the lamp post's offset west of the keg and its height. */
const CAGE = {bars: 3, roof: 4}, DUMP = {ring: 2, lampAt: -4, lampUp: 4};

export const ACT4_DRAW = {
  /**
   * A cage: a 7 block square pen with a grating floor, plate corner posts, a grating roof and bars (every other block of grating) on the west, north and south sides. The east side is open
   * so the player can walk up and right click the prisoner. The prisoner (a creature, hostage.js) stands in the middle.
   */
  cage(c, p, I, K) {
    const {x, z, gy} = p, h = LIFELINE.cageHalf;
    K.pad(c, I, p, x - h - 3, z - h - 3, x + h + 3, z + h + 3);
    c.box(x - h, gy, z - h, x + h, gy, z + h, I.grating);
    c.box(x - h, gy + CAGE.roof, z - h, x + h, gy + CAGE.roof, z + h, I.grating);
    for (const [cx, cz] of [[-h, -h], [-h, h], [h, -h], [h, h]]) c.box(x + cx, gy + 1, z + cz, x + cx, gy + CAGE.roof, z + cz, I.plate);
    for (let k = -h + 1; k < h; k += 2) {
      c.box(x - h, gy + 1, z + k, x - h, gy + CAGE.bars, z + k, I.grating); // west
      c.box(x + k, gy + 1, z - h, x + k, gy + CAGE.bars, z - h, I.grating); // north
      c.box(x + k, gy + 1, z + h, x + k, gy + CAGE.bars, z + h, I.grating); // south
    }
  },
  /**
   * An ammunition dump: a sandbag ring (open to the east) round a Blast Keg, ammunition crates on the ring's west side and a lamp on a post. The keg is the one block of the piece the mission
   * lights (steps4.js reads its place: the anchor, one block over the ground).
   */
  dump(c, p, I, K) {
    const {x, z, gy} = p, r = DUMP.ring, bag = K.bagOf(I, p);
    K.pad(c, I, p, x - 7, z - 7, x + 7, z + 7);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && !(dx === r && Math.abs(dz) <= 1)) c.set(x + dx, gy + 1, z + dz, bag);
    c.set(x, gy + 1, z, I.keg);
    for (const dz of [-3, -1, 1, 3]) c.box(x - r - 2, gy + 1, z + dz, x - r - 2, gy + 2, z + dz, dz % 2 ? I.ammo : I.supply);
    c.box(x + DUMP.lampAt, gy + 1, z + 5, x + DUMP.lampAt, gy + DUMP.lampUp, z + 5, I.plate); c.set(x + DUMP.lampAt, gy + DUMP.lampUp + 1, z + 5, I.lantern);
  },
};
