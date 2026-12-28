/**
 * The medieval fair: the castle (a keep with curtain wall, four corner towers, a gate and a drop ride up the keep), the jousting lane (two horses charge down their lanes), the tavern
 * (half-timbered, open front, beer garden, a sign that swings) and the market (stalls with striped awnings, a well and the stocks). Walls are stone, brick and plaster; roofs are thatch
 * stairs along the u axis (the stairs face north or south only, so a mirrored bay still looks right). `outline`, `lampPost`, `cone` and `gableRoof` are exported for farm.js.
 */
import {ID} from "../../blocks.js";
import {makePath} from "../frame.js";
import {clockOf} from "../drive.js";
import {TowerController, towerRingBlocks} from "../rides.js";
import {cells, plaster, slab, seat, trainSpecs, basin} from "./kit.js";

/** Pure function. The sign of a number's evenness as a bit: 1 for odd, 0 for even (also for negatives). @example parity(-3) // 1 @example parity(4) // 0 */
const parity = n => n & 1;

/** Command. The outline of a rectangle of cells (inclusive corners) at one height. */
export function outline(F, u0, v0, u1, v1, y, id) {
  F.fill(u0, y, v0, u1, y, v0, id); F.fill(u0, y, v1, u1, y, v1, id); F.fill(u0, y, v0, u0, y, v1, id); F.fill(u1, y, v0, u1, y, v1, id);
}

/** Command. A pole of fence blocks from y0 to y1 with a pennant (a slab of a colour) that flies toward `dir` (+1 or -1 along u) from its top. */
function pennant(F, u, v, y0, y1, key, dir = 1) {
  F.fill(u, y0, v, u, y1, v, ID.fence); F.set(u + dir, y1, v, slab(key)); F.set(u + 2 * dir, y1, v, slab(key));
}

/** Command. A lamp post: a fence post of `height` blocks with the theme's lamp head on top. */
export function lampPost(F, look, u, v, height = 3) {
  F.fill(u, 1, v, u, height, v, ID.fence); F.set(u, height + 1, v, ID[look.lamp]);
}

/**
 * Command. A stepped pointed roof over a square of cells: layers shrinking by one cell on every side, from the full size at `y`, ending in a single block.
 * @param {object} F @param {number} cu @param {number} cv - middle @param {number} half - half size of the first layer @param {number} y - first layer @param {number} id
 */
export function cone(F, cu, cv, half, y, id) {
  for (let k = 0; half - k >= 0; k++) F.fill(cu - half + k, y + k, cv - half + k, cu + half - k, y + k, cv + half - k, id);
}

/**
 * Command. A thatched gable roof along u over the cells u0..u1: stairs on both slopes, a solid thatch core between the gable walls, a ridge block, and a plaster gable wall at each end.
 * The first layer (`y`) overhangs the walls (which stand at |v - vm| <= half - 1) by one cell. The stairs face north or south only.
 *
 * @param {object} F @param {number} u0 @param {number} u1 - the walls' length (the roof overhangs both ends by one) @param {number} vm - the ridge's v @param {number} half - roof half width at the eaves
 * @param {number} y - height of the eaves layer @param {object} o - {stair: block family key, gable: block id for the gable walls}
 */
export function gableRoof(F, u0, u1, vm, half, y, {stair = "thatch", gable = ID.plaster_white} = {}) {
  for (let k = 0; k <= half; k++) {
    const r = half - k, h = y + k;
    if (r === 0) { F.fill(u0 - 1, h, vm, u1 + 1, h, vm, ID[stair]); continue; }
    F.fill(u0 - 1, h, vm - r, u1 + 1, h, vm - r, ID[`${stair}_stair_s`]); F.fill(u0 - 1, h, vm + r, u1 + 1, h, vm + r, ID[`${stair}_stair_n`]);
    F.fill(u0 + 1, h, vm - r + 1, u1 - 1, h, vm + r - 1, ID[stair]);
    F.fill(u0, h, vm - r + 1, u0, h, vm + r - 1, gable); F.fill(u1, h, vm - r + 1, u1, h, vm + r - 1, gable);
  }
}

/**
 * Controller of a hanging thing that swings about a horizontal axis through a pivot (a tavern sign, a stall sign): the angle follows the clock. The pose is a pure function of the
 * clock. It writes into one reused array (no allocation per frame).
 */
class Sway {
  /** @param {{at: number[], pivot: number[], axis: "x"|"z", amplitude: number, period: number, phase?: number, now?: () => number}} o - at: world point of the pivot; pivot: the same point in the block list's own coordinates */
  constructor({at, pivot, axis, amplitude, period, phase = 0, now = Date.now}) { Object.assign(this, {at, pivot, axis, amplitude, period, phase, now}); this.pos = [0, 0, 0]; this.quat = [0, 0, 0, 1]; }

  /** Command. Swings the thing where the clock says. */
  update(dt, asm) {
    void dt;
    const a = this.amplitude * Math.sin(2 * Math.PI * clockOf(this.now) / this.period + this.phase), c = Math.cos(a), s = Math.sin(a), [px, py, pz] = this.pivot, [x, y, z] = this.at, {pos, quat} = this;
    if (this.axis === "z") { pos[0] = x - (c * px - s * py); pos[1] = y - (s * px + c * py); pos[2] = z - pz; quat[0] = 0; quat[1] = 0; quat[2] = Math.sin(a / 2); }
    else { pos[0] = x - px; pos[1] = y - (c * py - s * pz); pos[2] = z - (s * py + c * pz); quat[0] = Math.sin(a / 2); quat[1] = 0; quat[2] = 0; }
    quat[3] = Math.cos(a / 2);
    asm.pos = pos; asm.quat = quat;
  }
}

/** Pure function. The world corner of the frame's cell (u, y, v). */
const cornerOf = (R, u, y, v) => [R.frame.O[0] + R.frame.centre[0] + R.frame.front * u, R.frame.O[1] + y, R.frame.O[2] + R.frame.centre[1] + v];

/**
 * Pure function. The block list of a hanging sign: two chains above a plaster board of `width` cells with a barrel for a badge. The board is one cell thick; it lies along `axis`
 * "z" (board runs along z, swings in the x-y plane) or "x" (runs along x, swings in the y-z plane). The chains' tops are at y = 1 (the pivot's height); the board is `drop` rows
 * under the chains (y = -1 down to -drop).
 */
function hangingSign(axis, width, drop, key) {
  const {put, list} = cells(), run = (i, j) => axis === "z" ? [0, j, i] : [i, j, 0], last = width - 1;
  put(...run(0, 0), ID.chain); put(...run(last, 0), ID.chain);
  for (let i = 0; i < width; i++) for (let j = 1; j <= drop; j++) put(...run(i, -j), plaster(key));
  put(...run(Math.floor(last / 2), -1), ID.barrel);
  return list();
}

/** Pure function. A sign's pivot in its block list: the middle of the chains' top (a cell is 1 wide and starts at its index). */
const signPivot = (axis, width) => axis === "z" ? [0.5, 1, width / 2] : [width / 2, 1, 0.5];

/**
 * Query. The assembly spec of a swinging sign. The frame's cell (u, y, v) is the chains' cell: for axis "z" the first cell of the row (the row runs along v), for axis "x" the
 * MIDDLE cell of the row (an odd `width`, so the row is the same cells in a mirrored bay).
 */
function swingingSign(R, [u, y, v], {axis, width, drop = 2, key, phase = 0}) {
  const pivot = signPivot(axis, width), corner = cornerOf(R, u, y, v);
  if (axis === "x") corner[0] -= (width - 1) / 2;
  const at = [corner[0] + pivot[0], corner[1] + 1, corner[2] + pivot[2]];
  return {kind: "funfair_sign", name: "Hanging sign", cells: hangingSign(axis, width, drop, key), pivot: [0, 0, 0], seats: null, at, controller: new Sway({at, pivot, axis, amplitude: SIGN_SWING, period: SIGN_PERIOD, phase, now: R.now})};
}
/** The sign's swing: half angle (radians) and the time of a swing there and back (seconds). */
const SIGN_SWING = 0.16, SIGN_PERIOD = 4.5;

/** The ride: a drop ring up the keep. A tower controller whose seats are held while the ring is in the air (the loader asks `state().moving`). */
class CastleDrop extends TowerController {
  /** Query. The cycle's state with `moving`: the seats are held from the start of the climb to the end of the brake. */
  state() { const s = super.state(); return {...s, moving: s.belted}; }
}

/** The mast of the keep: half width (cells either side of the middle: the ring's hole is 7 wide, so 5 wide leaves a cell of play) and the heights of its crown. */
const KEEP = {half: 2, top: 42, crown: 43};

const castle = {
  /** Command. The curtain wall with a walk and merlons, four corner towers with red caps, a gatehouse with a portcullis and two turrets on the walk side, a flagstone courtyard with a pit for the ring, the keep tower that the ring climbs, and props. */
  draw(F, look) {
    const {trim, accent} = look.colours, red = plaster(accent), white = plaster(trim);
    F.fill(-12, 0, -12, 12, 0, 12, ID.flagstone); F.fill(13, 0, -2, 15, 0, 2, ID.rubble_brick);
    F.fill(-6, 0, -6, 6, 0, 6, 0); F.fill(-6, -1, -6, 6, -1, 6, ID.basalt_brick); // the ring's floor lies level with the courtyard, in a pit
    for (let v = -14; v <= 14; v++) for (let u = -14; u <= 14; u++) { // the curtain wall: two cells thick, a parapet on its outer line with merlons
      const edge = Math.max(Math.abs(u), Math.abs(v));
      if (edge < 13) continue;
      F.set(u, 1, v, ID.rubble_brick); F.fill(u, 2, v, u, 5, v, ID.stone_brick);
      if (edge === 14) { F.set(u, 6, v, ID.stone_brick); if (!parity(u + v)) F.set(u, 7, v, ID.keep_brick); }
    }
    for (const t of [-8, -2, 4, 10]) for (const [u, v] of [[t, -14], [t, 14], [-14, t], [14, t]]) if (!(u === 14 && Math.abs(v) <= 4)) F.set(u, 8, v, ID[look.lamp]);
    for (const su of [-1, 1]) for (const sv of [-1, 1]) { // corner towers, 5 by 5
      const cu = 13 * su, cv = 13 * sv;
      F.fill(cu - 2, 1, cv - 2, cu + 2, 11, cv + 2, ID.stone_brick); F.fill(cu - 2, 1, cv - 2, cu + 2, 1, cv + 2, ID.rubble_brick);
      outline(F, cu - 2, cv - 2, cu + 2, cv + 2, 6, ID.keep_brick); outline(F, cu - 2, cv - 2, cu + 2, cv + 2, 11, ID.keep_brick);
      F.set(cu + 2 * su, 8, cv, ID.cage_bars); F.set(cu, 8, cv + 2 * sv, ID.cage_bars); F.set(cu + 2 * su, 3, cv, ID.cage_bars); F.set(cu, 3, cv + 2 * sv, ID.cage_bars);
      cone(F, cu, cv, 2, 12, red); F.fill(cu, 15, cv, cu, 17, cv, ID.fence); F.set(cu - su, 17, cv, slab(trim)); F.set(cu - 2 * su, 17, cv, slab(trim));
    }
    F.fill(13, 1, -2, 14, 4, 2, 0); F.fill(14, 3, -2, 14, 4, 2, ID.cage_bars); // the gate (toward the walk) and its portcullis, raised to a hand's height of the lintel
    for (const v of [-3, 3]) F.fill(13, 1, v, 14, 5, v, ID.keep_brick);
    F.fill(13, 6, -4, 14, 9, 4, ID.stone_brick); F.fill(14, 10, -4, 14, 10, 4, ID.stone_brick); F.set(14, 8, 0, ID.cage_bars);
    for (let v = -4; v <= 4; v++) if (!parity(v)) F.set(14, 11, v, ID.keep_brick);
    for (const sv of [-1, 1]) { // the two turrets either side of the gate
      const v0 = sv < 0 ? -6 : 4;
      F.fill(13, 1, v0, 15, 9, v0 + 2, ID.stone_brick); F.fill(13, 1, v0, 15, 1, v0 + 2, ID.rubble_brick); outline(F, 13, v0, 15, v0 + 2, 5, ID.keep_brick);
      F.set(15, 6, v0 + 1, ID.cage_bars); cone(F, 14, v0 + 1, 1, 10, red); F.fill(14, 12, v0 + 1, 14, 14, v0 + 1, ID.fence); F.set(13, 14, v0 + 1, slab(accent));
      F.fill(15, 6, sv * 2, 15, 9, sv * 2, red); F.set(15, 5, sv * 2, slab(trim)); lampPost(F, look, 15, sv * 3);
    }
    F.fill(-KEEP.half, 0, -KEEP.half, KEEP.half, KEEP.top, KEEP.half, ID.stone_brick); // the keep: a mast with a 5 by 5 body that the ring climbs (the ring's hole is 7 wide)
    F.fill(-KEEP.half, 0, -KEEP.half, KEEP.half, 2, KEEP.half, ID.keep_brick);
    for (let y = 8; y < KEEP.top; y += 8) outline(F, -KEEP.half, -KEEP.half, KEEP.half, KEEP.half, y, y & 8 ? red : white);
    for (const y of [14, 22, 30, 38]) for (const [u, v] of [[KEEP.half, 0], [-KEEP.half, 0], [0, KEEP.half], [0, -KEEP.half]]) F.set(u, y, v, ID.cage_bars);
    F.fill(-4, KEEP.crown, -4, 4, KEEP.crown + 1, 4, ID.keep_brick); outline(F, -4, -4, 4, 4, KEEP.crown + 2, ID.stone_brick);
    for (let t = -4; t <= 4; t++) for (const [u, v] of [[t, -4], [t, 4], [-4, t], [4, t]]) if (!parity(u + v)) F.set(u, KEEP.crown + 3, v, ID.keep_brick);
    F.fill(0, KEEP.crown + 2, 0, 0, KEEP.crown + 3, 0, ID.fence); F.set(1, KEEP.crown + 3, 0, slab(accent)); F.set(2, KEEP.crown + 3, 0, slab(accent));
    for (const [u, v] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) F.set(u, KEEP.top, v, ID.lantern_chained);
    for (let k = 0; k < 5; k++) { // stairs up to the wall walk, on the north and the south wall
      if (k) { F.fill(8, 1, -8 - k, 8, k, -8 - k, ID.stone_brick); F.fill(-8, 1, 8 + k, -8, k, 8 + k, ID.stone_brick); }
      F.set(8, 1 + k, -8 - k, ID.stone_brick_stair_n); F.set(-8, 1 + k, 8 + k, ID.stone_brick_stair_s);
    }
    for (const [u, v] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) lampPost(F, look, u, v);
    F.set(-12, 1, -12, ID.barrel); F.set(-11, 1, -12, ID.barrel); F.set(-12, 1, -11, ID.barrel); F.set(-12, 2, -12, ID.barrel); F.set(-10, 1, -12, ID.crate); F.set(-12, 1, -10, ID.crate); // the corner's stores
    F.fill(10, 1, -12, 12, 1, -12, ID.hay_bale); F.set(11, 2, -12, ID.hay_bale); F.set(12, 1, -11, ID.crate); // hay for the horses
    F.set(-3, 1, -12, ID.anvil); F.set(-1, 1, -12, ID.forge); F.set(1, 1, -12, ID.barrel); // a smithy at the north wall
    F.set(-8, 1, 0, ID.scarecrow); F.set(-8, 1, 3, ID.hay_bale); F.set(-8, 1, -3, ID.hay_bale); // the training dummy
    for (const t of [-9, -7, 7, 9]) { F.set(-15, 1, t, ID.bush); F.set(t, 1, -15, ID.bush); F.set(t, 1, 15, ID.bush); } // bushes at the foot of the wall, between the towers
    for (const v of [-8, 8]) F.set(15, 1, v, ID.bush);
  },
  /** Query. The castle drop: the ring (red, trimmed in white) rides up the keep's mast and drops, riders belted while it is in the air. */
  rides(R) {
    const {frame, look} = R, {main, trim, accent} = look.colours, at = [frame.O[0] + frame.centre[0], frame.O[1], frame.O[2] + frame.centre[1]];
    return {assemblies: [{kind: "funfair_tower", name: "Castle drop", cells: towerRingBlocks({main: accent, trim, accent: main}), pivot: [0, 0, 0], seats: "belt", at, controller: new CastleDrop(at, R.now)}], steppers: []};
  },
};

/** The lanes of the jousting field as paths [u, y, v]: one charges east, the other west, either side of the barrier at v = 0. */
const LANE_HALF = 10, LANE_V = 3;
const LANES = [[[-LANE_HALF, 1, -LANE_V], [LANE_HALF, 1, -LANE_V]], [[LANE_HALF, 1, LANE_V], [-LANE_HALF, 1, LANE_V]]];

/** Pure function. The blocks of a war horse and its knight's seat, nose toward -z: legs, body, a barding cloth in two colours along its flanks, neck, head, mane, tail, a saddle seat, a lance with a pennant, a shield. Floor layer y = 0 around cell (0, 0). */
function horseCells(body, mane, clothA, clothB) {
  const {put, fill, list} = cells();
  fill(0, 0, -1, 0, 1, -1, body); fill(0, 0, 2, 0, 1, 2, body); fill(0, 2, -1, 0, 2, 2, body);
  put(0, 3, -1, body); put(0, 4, -1, body); put(0, 4, -2, body); put(0, 4, -3, body); put(0, 3, -3, body); put(0, 5, -1, mane); put(0, 4, 0, mane); put(0, 5, -2, mane);
  put(0, 2, 3, mane); put(0, 1, 3, mane);
  for (const x of [-1, 1]) { put(x, 2, 0, clothA); put(x, 2, 1, clothB); put(x, 1, 0, clothA); put(x, 1, 1, clothB); }
  put(0, 3, 1, seat("red"));
  fill(1, 3, -3, 1, 3, 1, ID.fence); put(1, 3, -4, slab("red")); put(-1, 3, 0, ID.plaster_white); put(-1, 3, 1, clothA);
  return list();
}

const jousting = {
  /** Command. A sand lane with a striped tilt barrier down the middle and a rail under each horse; two raised stands with striped awnings at the ends; fences with lanterns; pennants. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, stripe = u => parity(u) ? plaster(accent) : plaster(trim);
    F.fill(-12, 0, -5, 12, 0, 5, ID.sand);
    for (const [from] of LANES) F.fill(-LANE_HALF, 0, from[2], LANE_HALF, 0, from[2], ID.iron_plate);
    for (let u = -LANE_HALF; u <= LANE_HALF; u++) { F.set(u, 1, 0, stripe(u)); F.set(u, 2, 0, ID.fence); }
    for (const sv of [-1, 1]) { F.fill(-11, 1, sv * 5, 11, 1, sv * 5, ID.fence); for (const u of [-9, -3, 3, 9]) lampPost(F, look, u, sv * 5, 2); }
    pennant(F, -LANE_HALF, 0, 3, 7, accent, 1); pennant(F, LANE_HALF, 0, 3, 7, trim, -1); // on the barrier's ends
    for (const side of [-1, 1]) { // a stand: four tiers of planks with benches, a striped awning on posts
      for (let k = 0; k < 4; k++) {
        const u = side * (12 + k);
        F.fill(u, 1, -6, u, 1 + k, 6, ID.oak_planks);
        for (let v = -4; v <= 4; v++) if (v !== 0) F.set(u, 2 + k, v, ID.bench_oak);
      }
      for (const v of [-6, 0, 6]) { F.fill(side * 11, 1, v, side * 11, 7, v, ID.oak_log); F.fill(side * 15, 5, v, side * 15, 7, v, ID.oak_log); }
      for (let u = 11; u <= 15; u++) for (let v = -6; v <= 6; v++) F.set(side * u, 8, v, parity(v) ? slab(accent) : slab(trim));
      F.fill(side * 11, 9, -6, side * 11, 10, -6, ID.fence); F.set(side * 10, 10, -6, slab(main)); F.fill(side * 11, 9, 6, side * 11, 10, 6, ID.fence); F.set(side * 10, 10, 6, slab(accent));
      F.set(side * 10, 4, -6, ID[look.lamp]); F.set(side * 10, 4, 6, ID[look.lamp]);
    }
  },
  /** Query. Two horses with knights, each on its own lane: they wait at the end, charge to the other end, wait, and trot back. Riders sit in the saddle and are belted while the horse moves. */
  rides(R) {
    const {trim, accent} = R.look.colours, horses = [[ID.plaster_black, ID.plaster_gray, plaster(accent), plaster(trim)], [ID.plaster_white, ID.plaster_gray, plaster(trim), plaster(accent)]];
    const assemblies = LANES.flatMap((pts, i) => {
      const path = makePath(pts, {rounds: 0}), cycle = {kind: "ping", length: path.length, speed: 8, backSpeed: 3.5, dwell: 9 + 3 * i};
      return trainSpecs(R, {path, cycle, cars: 1, gap: 0, make: () => horseCells(...horses[i]), kind: "funfair_horse", name: "War horse", seats: "belt"});
    });
    return {assemblies, steppers: []};
  },
};

/** Tavern: the building's walls stand at u in -9..-2 and v in -4..4; the roof overhangs by one. The long walls have a post in the middle at u = -6; the short walls every 4 cells of v. */
const TAVERN = {u0: -9, u1: -2, half: 4, floorY: 4, plateY: 7}, TAVERN_MID_POST = -6, TAVERN_POST_GAP = 4;

/** Pure function. The block of the tavern's wall at a cell of its outline and a height: posts and beams of logs, white plaster between, amber glass for windows. */
function tavernWall(u, v, y) {
  const {u0, u1, half, floorY, plateY} = TAVERN, longSide = Math.abs(v) === half, post = longSide ? [u0, TAVERN_MID_POST, u1].includes(u) : v % TAVERN_POST_GAP === 0;
  if (post || y === floorY || y === plateY) return ID.oak_log;
  const window = (y === 2 || y === 6) && (Math.abs(v) === half ? u === -7 || u === -4 : Math.abs(v) === 2);
  return window ? ID.glass_amber : ID.plaster_white;
}

const tavern = {
  /** Command. A two-storey half-timbered building (log posts and beams, plaster, amber windows) with a thatched roof, a chimney and an open ground floor with a bar toward the walk; a fenced beer garden with tables, stools and barrels; lanterns. */
  draw(F, look) {
    const {u0, u1, half, floorY} = TAVERN;
    F.fill(u0, 0, -half, u1, 0, half, ID.oak_planks); F.fill(-1, 0, -7, 9, 0, 7, ID.dirt);
    for (let v = -half; v <= half; v++) for (let u = u0; u <= u1; u++) {
      if (Math.abs(v) !== half && u !== u0 && u !== u1) continue;
      for (let y = 1; y <= TAVERN.plateY; y++) F.set(u, y, v, tavernWall(u, v, y));
    }
    F.fill(u1, 1, -half + 1, u1, 3, half - 1, 0); // the front of the ground floor stands open
    for (let v = -3; v <= 3; v++) if (v) F.set(u1, 1, v, ID.counter_oak);
    for (const v of [-half, half]) F.fill(u1, 1, v, u1, 3, v, ID.oak_log);
    F.fill(u0 + 1, floorY, -half + 1, u1 - 1, floorY, half - 1, ID.oak_planks);
    gableRoof(F, u0, u1, 0, half + 1, TAVERN.plateY + 1);
    F.set(u1, 10, 0, ID.glass_amber); F.set(u0, 10, 0, ID.glass_amber);
    F.fill(-8, 1, -3, -7, 13, -3, ID.stone_brick); F.set(-8, 1, -2, ID.forge); // the chimney and its hearth
    F.fill(u0 + 1, 1, -1, u0 + 1, 1, 3, ID.barrel); F.fill(u0 + 1, 2, 0, u0 + 1, 2, 2, ID.barrel); F.set(u0 + 1, 3, 1, ID.barrel);
    for (const v of [-2, 2]) { F.set(-6, 3, v, ID.chain); F.set(-6, 2, v, ID.lantern_brass); }
    for (const v of [-3, -1, 1, 3]) F.set(u1 + 1, 1, v, ID.stool_oak);
    for (let u = -1; u <= 9; u++) for (const v of [-8, 8]) F.set(u, 1, v, ID.fence);
    for (let v = -7; v <= 7; v++) if (Math.abs(v) > 1) F.set(9, 1, v, ID.fence);
    for (const [u, v] of [[3, -4], [3, 4], [7, -4], [7, 4], [5, 0]]) { F.set(u, 1, v, ID.table_round_oak); for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) F.set(u + du, 1, v + dv, ID.stool_oak); }
    F.set(0, 1, -7, ID.barrel); F.set(1, 1, -7, ID.barrel); F.set(0, 2, -7, ID.barrel); F.set(0, 1, 7, ID.barrel); F.set(1, 1, 7, ID.crate); F.set(8, 1, 7, ID.hay_bale); F.set(8, 1, -7, ID.barrel);
    for (const v of [-2, 2]) lampPost(F, look, 9, v);
    for (const [u, v] of [[-1, -7], [-1, 7]]) F.set(u, 1, v, ID.bush_bloom);
    F.fill(0, 1, 6, 0, 6, 6, ID.fence); F.fill(0, 6, 3, 0, 6, 5, ID.fence); // the post and arm of the sign (the board hangs from the arm: rides())
  },
  /** Query. The tavern's sign swings on its arm in front of the building. */
  rides(R) {
    return {assemblies: [swingingSign(R, [0, 5, 3], {axis: "z", width: 3, key: R.look.colours.accent})], steppers: []};
  },
};

/** The stalls of the market: their middle u, the side (-1 north, +1 south), the awning colour key and what lies on the counter. */
const STALLS = [
  {c: -10, side: -1, goods: [ID.fruit_apple, ID.fruit_apple, ID.fruit_apple]},
  {c: -5, side: -1, goods: [ID.crop_cabbage, ID.crop_sunflower, ID.crop_cabbage]},
  {c: 5, side: -1, goods: [ID.flower_pot, ID.goods_candles, ID.flower_pot]},
  {c: 10, side: -1, goods: [ID.hay_bale, ID.fruit_cherry, ID.hay_bale]},
  {c: -10, side: 1, goods: [ID.goods_candles, ID.fruit_apple, ID.goods_candles]},
  {c: -5, side: 1, goods: [ID.flower_pot, ID.flower_pot, ID.flower_pot]},
  {c: 5, side: 1, goods: [ID.crop_cabbage, ID.crop_cabbage, ID.fruit_apple]},
  {c: 10, side: 1, goods: [ID.fruit_cherry, ID.hay_bale, ID.fruit_cherry]},
];
/** Awning colours in turn, after the theme's accent: a market is colourful. */
const AWNINGS = ["accent", "blue", "yellow", "green", "orange", "accent", "teal", "pink"];

/** Command. One stall: four posts, a counter with goods, crates and a barrel at the back, a striped awning (flat at the back, lower at the front edge), a hanging lantern. */
function stall(F, look, {c, side, goods}, awning) {
  const {trim, accent} = look.colours, key = awning === "accent" ? accent : awning, back = 8 * side, counter = 5 * side, edge = 4 * side;
  for (const u of [c - 2, c + 2]) for (const v of [back, counter]) F.fill(u, 1, v, u, 4, v, ID.fence);
  for (let u = c - 1; u <= c + 1; u++) F.set(u, 1, counter, ID.counter_oak);
  goods.forEach((id, i) => F.set(c - 1 + i, 2, counter, id));
  F.fill(c - 1, 1, back, c + 1, 1, back, ID.crate); F.set(c, 2, back, ID.barrel); F.set(c + 1, 2, back, ID.crate); F.set(c - 2, 1, back - side, ID.barrel);
  F.set(c - 1, 1, back - side, ID.hay_bale);
  for (let u = c - 2; u <= c + 2; u++) {
    const colour = (u - c) & 1 ? trim : key;
    for (let v = Math.min(back, counter); v <= Math.max(back, counter); v++) F.set(u, 5, v, slab(colour));
    F.set(u, 4, edge, slab(colour));
  }
  F.set(c, 4, counter + side, ID[look.lamp]);
}

const market = {
  /** Command. Two rows of eight stalls under striped awnings round a paved yard with a roofed well (water in a sealed basin) and the stocks; lantern posts, hay and barrels. */
  draw(F, look) {
    const {trim, accent} = look.colours;
    F.fill(-13, 0, -3, 13, 0, 3, ID.rubble_brick);
    STALLS.forEach((s, i) => stall(F, look, s, AWNINGS[i]));
    basin(F, (u, v) => Math.abs(u) <= 1 && Math.abs(v) <= 1 ? 1 : 0, [-1, -1, 1, 1], {lining: () => ID.stone_brick, rim: () => ID.stone_brick, maxDepth: 1});
    outline(F, -2, -2, 2, 2, 1, ID.stone_brick);
    for (const [u, v] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) F.fill(u, 2, v, u, 4, v, ID.oak_log);
    F.fill(-2, 5, -2, 2, 5, 2, ID.thatch_slab); F.set(0, 5, 0, ID.thatch); F.fill(0, 3, 0, 0, 4, 0, ID.chain); F.set(0, 2, 0, ID.barrel);
    const stocksU = -8; // the stocks: two posts and a board with a bench behind
    F.fill(stocksU, 1, -1, stocksU, 3, -1, ID.oak_log); F.fill(stocksU, 1, 1, stocksU, 3, 1, ID.oak_log); F.set(stocksU, 2, 0, ID.oak_planks); F.set(stocksU, 4, 0, ID.oak_planks); F.fill(stocksU, 4, -1, stocksU, 4, 1, ID.oak_planks); F.set(stocksU + 2, 1, 0, ID.bench_oak);
    for (const [u, v] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) lampPost(F, look, u, v);
    F.fill(12, 1, 3, 13, 1, 3, ID.hay_bale); F.set(13, 2, 3, ID.hay_bale); F.set(12, 1, -3, ID.barrel); F.set(13, 1, -3, ID.barrel); F.set(-13, 1, 3, ID.crate); F.set(-13, 1, -3, ID.crate); F.set(-13, 2, -3, ID.crate);
    pennant(F, 13, 0, 1, 7, accent, -1); pennant(F, -13, 0, 1, 7, trim, 1);
  },
  /** Query. Two signs sway under the awnings of the north row's last stall and the south row's second. */
  rides(R) {
    const {accent, trim} = R.look.colours;
    const sign = ({c, side}, key, phase) => swingingSign(R, [c, 4, 5 * side], {axis: "x", width: 3, drop: 1, key, phase});
    return {assemblies: [sign(STALLS[3], accent, 0), sign(STALLS[5], trim, 2)], steppers: []};
  },
};

export const MEDIEVAL_SCENES = {castle, jousting, tavern, market};
