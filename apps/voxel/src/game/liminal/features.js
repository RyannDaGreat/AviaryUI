/**
 * Drawing of the vertical features of a Backrooms district (the plan is stack.js): stair towers between storeys, a double-height atrium with a
 * bridge and railings, railed pits and bare holes down to the storey below, a sunken room and a low platform. Every draw is clipped to the
 * column by the column kit (ages/kit.js), so each feature comes out whole across columns. All functions are Commands (they write blocks).
 */
import {FLOOR, CEIL} from "./layout.js";
import {STOREY} from "./stack.js";

/** Cells of a stair tower's ring (the edge of the 5 x 5 inside a 7 x 7 tower), in the order the stair winds; the first stands behind the lower door. */
const RING = [[3, 5], [2, 5], [1, 5], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [4, 5]];
/**
 * What each ring cell is: F flat floor behind the door, S a stair, C a flat corner, L a landing at the upper carpet. A stair is always met head
 * on (a game stair does not join into a corner, so a turn on a stair block would stop a walking player), so stairs run straight and the turns are flat.
 * The stairs add up to STOREY (stack.js) rows of rise: 1 + 3 + 3 + 3.
 */
const RING_KIND = "FSCSSSCSSSCSSSLL";
/** Letter of the facing of a one-cell step (dx, dz): a stair climbs toward its facing. */
const FACING = {"0,-1": "n", "1,0": "e", "0,1": "s", "-1,0": "w"};
/** Light spacing on a tower's core (steps), and the row above a step it sits at. */
const TOWER_LIGHT_EVERY = 2, TOWER_LIGHT_ROW = 3;
/** Atrium: size across, where the bridge crosses (blocks from the north edge, two wide), pillar inset. */
const BRIDGE_AT = 5, PILLAR_INSET = 2;
/** Sunken room: depth below the carpet, in blocks. */
const SUNK_DEPTH = 2;

/**
 * Command. A stair tower: a concrete shell with a 3 x 3 core and a ring stair of STOREY steps winding up the inside from a flat cell behind the door at the bottom
 * storey to a landing and a door at the top one. `lower` is the carpet y of the lower storey.
 */
function tower(c, [x0, z0], lower, id) {
  const upper = lower + STOREY, conc = id.rock;
  c.box(x0, lower, z0, x0 + 6, upper + 4, z0 + 6, conc);
  c.box(x0 + 1, lower + 1, z0 + 1, x0 + 5, upper + 3, z0 + 5, 0);
  c.box(x0 + 2, lower + 1, z0 + 2, x0 + 4, upper + 3, z0 + 4, conc);
  let risen = 0; // stairs climbed so far: the top of the previous cell is lower + 1 + risen
  RING.forEach(([u, v], k) => {
    const x = x0 + u, z = z0 + v, kind = RING_KIND[k];
    if (kind === "S") {
      const [nu, nv] = RING[k + 1], y = lower + 1 + risen++;
      if (y > lower + 1) c.box(x, lower + 1, z, x, y - 1, z, conc);
      c.set(x, y, z, id.stoneStairs[FACING[`${nu - u},${nv - v}`]]);
      if (risen % TOWER_LIGHT_EVERY === 0) c.set(x0 + u + Math.sign(3 - u), y + TOWER_LIGHT_ROW, z0 + v + Math.sign(3 - v), id.dim);
    } else if (kind === "C" || kind === "L") {
      const top = kind === "L" ? upper : lower + risen;
      if (top - 1 > lower) c.box(x, lower + 1, z, x, top - 1, z, conc);
      c.set(x, top, z, kind === "L" ? id.carpet : conc);
    }
  });
  c.box(x0 + 3, lower + 1, z0 + 6, x0 + 3, lower + 3, z0 + 6, 0); // the door at the bottom, south side
  c.box(x0 + 6, upper + 1, z0 + 4, x0 + 6, upper + 3, z0 + 5, 0); // the door at the top, east side
}

/** Command. Bars on the open cells of a rectangle's outline (the ring one block outside `r`), standing on carpet at y, except where `gap(x, z)` is true. */
function rail(c, r, y, id, gap = () => false) {
  for (let x = r[0] - 1; x <= r[2] + 1; x++) for (const z of [r[1] - 1, r[3] + 1]) if (!gap(x, z)) c.set(x, y, z, id.bars);
  for (let z = r[1]; z <= r[3]; z++) for (const x of [r[0] - 1, r[2] + 1]) if (!gap(x, z)) c.set(x, y, z, id.bars);
}

/** Command. The atrium: a hall two storeys tall, the upper floor cut away round it, railings on the upper rim, pillars, and a bridge across the void. */
function atrium(c, r, id) {
  const upper = FLOOR + STOREY, bridgeZ = [r[1] + BRIDGE_AT, r[1] + BRIDGE_AT + 1];
  c.box(r[0], FLOOR + 1, r[1], r[2], upper + 3, r[3], 0);
  c.box(r[0], FLOOR, r[1], r[2], FLOOR, r[3], id.carpet);
  c.box(r[0] + PILLAR_INSET, FLOOR + 1, r[1] + PILLAR_INSET, r[0] + PILLAR_INSET, upper + 3, r[1] + PILLAR_INSET, id.rock);
  c.box(r[2] - PILLAR_INSET, FLOOR + 1, r[3] - PILLAR_INSET, r[2] - PILLAR_INSET, upper + 3, r[3] - PILLAR_INSET, id.rock);
  c.box(r[0] - 1, upper, bridgeZ[0], r[2] + 1, upper, bridgeZ[1], id.carpet);
  const onBridge = (x, z) => z >= bridgeZ[0] && z <= bridgeZ[1] && (x < r[0] || x > r[2]);
  rail(c, r, upper + 1, id, onBridge);
  c.box(r[0], upper + 1, bridgeZ[0] - 1, r[2], upper + 1, bridgeZ[0] - 1, id.bars);
  c.box(r[0], upper + 1, bridgeZ[1] + 1, r[2], upper + 1, bridgeZ[1] + 1, id.bars);
}

/** Command. A railed pit: the carpet and the slab under it cut away down to the storey below, bars round the rim. */
function pit(c, r, id) {
  c.box(r[0], FLOOR - STOREY + 1, r[1], r[2], FLOOR, r[3], 0);
  rail(c, r, FLOOR + 1, id);
}

/**
 * Command. Two bare 2 x 2 holes in the carpet of the open zone south of a down tower, with no rail. You land in the same open zone on the storey
 * below, right by that tower's lower door, so a fall never leaves you in some walled-off corner (the zone has no walls on either storey).
 */
function holes(c, r, id) {
  for (const u of [0, 5]) c.box(r[0] + u, FLOOR - STOREY + 1, r[1] + 7, r[0] + u + 1, FLOOR, r[1] + 8, 0);
}

/** Command. A sunken room: the floor SUNK_DEPTH lower, with two stair steps up the west side. */
function sunk(c, r, id) {
  const [x0, z0] = r;
  c.box(x0 + 3, FLOOR - SUNK_DEPTH + 1, z0 + 1, x0 + 9, FLOOR, z0 + 6, 0);
  c.box(x0 + 4, FLOOR - SUNK_DEPTH, z0 + 1, x0 + 9, FLOOR - SUNK_DEPTH, z0 + 6, id.carpet);
  for (let z = z0 + 1; z <= z0 + 6; z++) {
    c.set(x0 + 3, FLOOR - 1, z, id.stairs.w);
    c.set(x0 + 2, FLOOR - 1, z, id.rock); c.set(x0 + 2, FLOOR, z, id.stairs.w);
  }
}

/** Command. A low platform one block up (two open rows above it), with a step on the west side. */
function platform(c, r, id) {
  c.box(r[0], FLOOR + 1, r[1], r[2], FLOOR + 1, r[3], id.carpet);
  for (let z = r[1] + 2; z <= r[1] + 3; z++) c.set(r[0] - 1, FLOOR + 1, z, id.stairs.e);
}

/** Command. A dark crawl space over the ceiling tiles (two rows high) with two tiles missing, a duct column and a ladder up to it. No light of its own. */
function plenum(c, [x0, z0], id) {
  c.box(x0 + 1, CEIL + 1, z0 + 1, x0 + 7, CEIL + 2, z0 + 7, 0);
  c.box(x0 + 3, CEIL, z0 + 4, x0 + 4, CEIL, z0 + 4, 0); // two tiles missing, side by side: the ladder is in the west one, and the tile north of it is the step off the ladder
  c.box(x0 + 3, FLOOR + 1, z0 + 5, x0 + 3, CEIL + 2, z0 + 5, id.rock);
  c.box(x0 + 3, FLOOR + 1, z0 + 4, x0 + 3, CEIL + 1, z0 + 4, id.ladder); // the ladder stands against the duct, facing north into the hole
}

/**
 * Command. Draws one planned feature into a column.
 *
 * @param {object} c - the column (ages/kit.js makeColumn)
 * @param {{kind: string, rect: number[]}} f - a stack.js feature
 * @param {object} id - block ids of gen.js
 */
export function drawFeature(c, f, id) {
  const r = f.rect;
  switch (f.kind) {
    case "tower_up": return tower(c, r, FLOOR, id);
    case "tower_down": tower(c, r, FLOOR - STOREY, id); return holes(c, r, id);
    case "atrium": return atrium(c, r, id);
    case "pit": return pit(c, r, id);
    case "sunk": return sunk(c, r, id);
    case "platform": return platform(c, r, id);
    case "plenum": return plenum(c, r, id);
    default: throw new Error(`liminal features: unknown kind "${f.kind}"`);
  }
}
