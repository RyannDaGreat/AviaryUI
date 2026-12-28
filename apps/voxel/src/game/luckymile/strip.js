/**
 * The Strip of Lucky Mile: the boulevard (two one-way carriageways round a palm median, sidewalks with palms, lamps and neon pylons), its crosswalks, the pedestrian
 * bridges and the two arches at its ends. Drawn in the district frame (layout.js): u along the Strip, v across it, y relative to the ground level L.
 * Every function draws only the part of the Strip inside the slice it is given, so a column does the work of its own 16 blocks.
 */
import {stairId} from "../structures/kit.js";
import {STRIP_HALF, LOT_U, LOT_HALF, GAP, MEDIAN, ROAD_INNER, ROAD_OUTER, WALK_INNER, WALK_OUTER, stripCell, LANE_SOUTH} from "./layout.js";
import {blockId, palm, lamp, neon, scatter} from "./kit.js";

/** Crosswalks, three blocks wide: at every lot middle and near each end. The gaps between the middle lot and the flank lots hold the bridges. */
export const CROSSWALK_U = [-(STRIP_HALF - 8), ...LOT_U, STRIP_HALF - 8];
const CROSSWALK_HALF = 1;
/** Bridges over the Strip at these u, their deck height over the ground, the half width of the deck and the steps of their stairs (one block of height each). */
export const BRIDGE_U = [-(LOT_HALF + GAP / 2), LOT_HALF + GAP / 2], BRIDGE_DECK = 6, BRIDGE_HALF = 2;
/** Spacing along u of the median palms, the median lamps and the sidewalk palms; the sidewalk lamp spacing; the pylon sign spacing. */
const MEDIAN_PALM = 9, MEDIAN_LAMP = 18, WALK_PALM = 8, WALK_LAMP = 16, PYLON_EVERY = 48;
/** Height of a median lamp and a sidewalk lamp, and of an end arch (the beam is at ARCH_HEIGHT). */
const LAMP_HEIGHT = 6, ARCH_HEIGHT = 14;
/** The slogans of the end arches and the bridge signs. Invented, not approved by the owner. */
const ARCH_LINES = ["WELCOME TO", "LAS VEGAS", "OPEN ALL NIGHT"], BRIDGE_LINES = ["LAS VEGAS", "MIND YOUR STEP"];

/** Pure function. Whether a cell at u is inside a crosswalk. @example onCrosswalk(0) // true @example onCrosswalk(30) // false */
export const onCrosswalk = u => CROSSWALK_U.some(c => Math.abs(u - c) <= CROSSWALK_HALF);
/** Pure function. Whether a cell at u is under or beside a bridge (its stairs and deck run over the sidewalks and the Strip). @example nearBridge(60, 0) // true @example nearBridge(30, 0) // false */
export const nearBridge = (u, margin = 0) => BRIDGE_U.some(c => Math.abs(u - c) <= BRIDGE_HALF + margin);

/** Command. One cell of the Strip floor and what stands on it (palms, lamps, stripes). `L` is the ground level. */
function drawCell(f, u, v, L, kind) {
  const a = Math.abs(v), dark = blockId(scatter(u, v, 1, 4) ? "basalt_brick" : "deep_brick"), cross = onCrosswalk(u);
  switch (kind) {
    case "road":
      f.set(u, L, v, cross ? blockId((v + u) % 2 ? "chalk_brick" : "basalt_brick") : dark);
      if (a === ROAD_INNER && !cross) f.set(u, L, v, blockId("chalk_brick")); // the kerb line of the median side
      break;
    case "kerb": f.set(u, L, v, blockId("chalk_brick")); break;
    case "median":
      f.set(u, L, v, blockId(a === MEDIAN ? "chalk_brick" : "pavers_sand"));
      if (a < MEDIAN && !cross && !nearBridge(u, 1)) {
        if (v === 0 && u % MEDIAN_PALM === 0) palm(f, u, L + 1, v, 5 + scatter(u, 0, 2, 2));
        else if (v === 0 && u % MEDIAN_LAMP === 4) lamp(f, u, L + 1, v, LAMP_HEIGHT);
        else if (a === 1 && u % MEDIAN_PALM === 4) f.set(u, L + 1, v, blockId("plant_bush"));
      }
      break;
    case "walk": {
      f.set(u, L, v, blockId(cross ? "chalk_brick" : (u + v) % 8 === 0 ? "tile_checker" : "pavers_sand"));
      if (nearBridge(u, 1) || cross) break;
      if (a === WALK_INNER + 2 && (u + (v < 0 ? 4 : 0)) % WALK_PALM === 0) palm(f, u, L + 1, v, 5 + scatter(u, v, 3, 2));
      else if (a === WALK_OUTER && u % WALK_LAMP === 8) lamp(f, u, L + 1, v, LAMP_HEIGHT);
      else if (a === WALK_OUTER && u % PYLON_EVERY === 24) f.set(u, L + 1, v, blockId("planter_box"));
      break;
    }
  }
  if (kind !== "median" && kind !== "walk") f.fill(u, L + 1, v, u, L + 8, v, 0, id => id !== 0); // the sky over the carriageways stays clear
}

/**
 * Command. Draws the Strip floor and street furniture between u0 and u1.
 *
 * @param {object} f - district frame (origin the middle of the Strip) @param {number} L - ground level
 */
export function drawStrip(f, L, u0, u1) {
  for (let u = Math.max(u0, -STRIP_HALF); u <= Math.min(u1, STRIP_HALF); u++) for (let v = -WALK_OUTER; v <= WALK_OUTER; v++) {
    const kind = stripCell(u, v);
    if (kind) drawCell(f, u, v, L, kind);
  }
}

/** Command. The glowing pylon signs along the sidewalks: a mast with a neon board, every PYLON_EVERY blocks, facing the Strip. */
export function drawPylons(f, L, u0, u1, names) {
  for (let u = Math.ceil((u0 - 24) / PYLON_EVERY) * PYLON_EVERY + 24; u <= u1; u += PYLON_EVERY) {
    if (u < u0 || u > Math.min(u1, STRIP_HALF) || nearBridge(u, 3) || onCrosswalk(u)) continue;
    const i = Math.abs(u / PYLON_EVERY | 0), side = i % 2 ? 1 : -1, v = side * (WALK_OUTER - 1);
    f.fill(u, L + 1, v, u, L + 11, v, blockId("fence"));
    neon(f, u, L + 13, v, side > 0 ? 0 : 2, 6, 3, [names[i % names.length], "LAS VEGAS", "OPEN 24 HOURS"], ["pink", "gold", "cyan", "green"][i % 4]);
  }
}

/** Command. A pedestrian bridge: stairs up from each sidewalk, a deck over both carriageways, glass rails and a lit sign. Drawn for the slice [u0, u1]. */
export function drawBridge(f, L, uc) {
  const deck = L + BRIDGE_DECK;
  for (let du = -BRIDGE_HALF; du <= BRIDGE_HALF; du++) {
    const u = uc + du;
    for (const side of [-1, 1]) for (let k = 0; k < BRIDGE_DECK; k++) {
      const v = side * (WALK_OUTER - k), top = L + 1 + k;
      f.fill(u, L + 1, v, u, top - 1, v, blockId("chalk_brick"));
      f.set(u, top, v, stairId("chalk_brick", f.face(side > 0 ? 0 : 2))); // the stairs climb toward the middle
      f.fill(u, top + 1, v, u, top + 4, v, 0);
    }
    f.fill(u, deck, -(WALK_OUTER - BRIDGE_DECK), u, deck, WALK_OUTER - BRIDGE_DECK, blockId("polished"));
    f.fill(u, deck + 1, -(WALK_OUTER - BRIDGE_DECK), u, deck + 4, WALK_OUTER - BRIDGE_DECK, 0);
  }
  const vEnd = WALK_OUTER - BRIDGE_DECK;
  for (const du of [-BRIDGE_HALF, BRIDGE_HALF]) {
    f.fill(uc + du, deck + 1, -vEnd, uc + du, deck + 2, vEnd, blockId("glass_tower"));
    for (const side of [-1, 1]) for (let k = 0; k < BRIDGE_DECK; k++) f.set(uc + du, L + 2 + k, side * (WALK_OUTER - k), blockId("fence"));
  }
  for (const v of [-vEnd, 0, vEnd]) f.set(uc, deck + 5, v, blockId("lumen"));
  f.fill(uc - BRIDGE_HALF, deck + 5, -vEnd, uc + BRIDGE_HALF, deck + 5, vEnd, blockId("polished"), id => id === 0);
  f.fill(uc, deck + 6, 0, uc, deck + 6, 0, blockId("lumen"));
  neon(f, uc + BRIDGE_HALF + 0.55, deck + 3, 0, 1, 7, 1.6, BRIDGE_LINES, "cyan");
  neon(f, uc - BRIDGE_HALF - 0.55, deck + 3, 0, 3, 7, 1.6, BRIDGE_LINES, "cyan");
}

/** Command. The arch at an end of the Strip: two piers on the sidewalks, a beam over both carriageways and a neon welcome sign. `side` is -1 west, 1 east. */
export function drawArch(f, L, side) {
  const u = side * STRIP_HALF;
  for (const v of [-WALK_OUTER, WALK_OUTER]) for (let du = 0; du < 3; du++) f.fill(u - side * du, L + 1, v, u - side * du, L + ARCH_HEIGHT, v, blockId(du === 1 ? "gold_block" : "pillar_sandstone_brick"));
  f.fill(u - side * 2, L + ARCH_HEIGHT, -WALK_OUTER, u, L + ARCH_HEIGHT + 3, WALK_OUTER, blockId("sandstone_brick"));
  f.fill(u - side * 2, L + ARCH_HEIGHT, -WALK_OUTER + 2, u, L + ARCH_HEIGHT, WALK_OUTER - 2, blockId("lumen"));
  neon(f, u - side * 1, L + ARCH_HEIGHT + 2, 0, side > 0 ? 3 : 1, 18, 3, ARCH_LINES, "gold");
  neon(f, u - side * 1, L + ARCH_HEIGHT + 2, 0, side > 0 ? 1 : 3, 18, 3, ARCH_LINES, "gold");
}

/** Pure function. The lanes of the traffic network (vehicles/lanes.js lines): the south carriageway runs east, the north one west, for `half` blocks each way from the middle. */
export function trafficLines(cx, cz, half) {
  return [LANE_SOUTH, -LANE_SOUTH].map(c => {
    const dir = c > 0 ? 1 : -1;
    return {axis: "x", c, dir, centre: cx, half, lane: cz + c + 0.5, hx: dir, hz: 0, cars: [], crossings: []};
  });
}
