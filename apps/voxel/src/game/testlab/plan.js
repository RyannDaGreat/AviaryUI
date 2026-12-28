/**
 * The plan of the Larkspur Deep Annex: a pure function of (origin, ground level). It returns the block writes (`ops`) and every device
 * (buttons, gates, pads, bridge emitters, cube hatches, light parts, lifts, the shuttle, notes) in world coordinates, so the generator
 * draws the blocks and the runtime reads the devices from the same plan (no scanning of blocks).
 *
 * Frame: the origin (ox, oz) is the middle of the entrance shaft. Local u runs east, v south, y is the world height. The entrance hall is
 * on the first tier under the shaft; the tiers run one way, then back, then forward again:
 *   tier 1 (floor y 32): hall, chamber 1, rest, chamber 2, rest, chamber 3, lift      (west to east)
 *   tier 2 (floor y 19): lift, chamber 4, rest, chamber 5, rest, chamber 6, lift      (east to west)
 *   tier 3 (floor y  6): lift, chamber 7, rest, chamber 8, rest, chamber 9, the Deep Lift (west to east)
 *   tier 4 (floor y -220, the Old Annex): Deep Lift, chamber 10, rest, chamber 11, rest, chamber 12, lift (east to west)
 *   tier 5 (floor y -233): lift, chamber 13, rest, chamber 14, rest, chamber 15, end room (west to east)
 * Every tier has a maintenance corridor along its south side, with two offices. See constants.js for the sizes.
 */
import {ID} from "../blocks.js";
import {levelTerrain, discTarget} from "../structures/kit.js";
import {hash3} from "../noise.js";
import {KIND, CH_W, CH_H, MID_V, PIT_DEPTH, TIER_Y, EXIT_WALL, REST_W, RUIN_RADIUS, LIFT_SIDE, HALL_W, DEEP_TIER, DEEP_LIFT_SPEED} from "./constants.js";
import {buildChamber} from "./chambers.js";
import {facilityZones} from "./geometry.js";
import {buildCoopWing, wingFits, wingRect} from "./coop.js";
import {ENTRY, buildEntryUnder, entryView, drawCornfield, drawDoor, drawRainforest, INTAKE, GROUND_BLEND} from "./entrances.js";
import {NOTES, END_NOTE} from "./lines.js";

/** Layout numbers (local u): the first chamber, the stride between chambers, and the lift rooms at both ends. */
const FIRST_CH_U = 6, REST_AFTER = CH_W + EXIT_WALL, STRIDE = CH_W + EXIT_WALL + REST_W + 1;
const END_ROOM = [79, 85], START_ROOM = [-2, 4], HALL = [-HALL_W >> 1, HALL_W >> 1];
/** Hull of one tier (local u and v), and the corridor and office extents (v). */
const HULL_U = [-6, 87], HULL_V = [-9, 16], CORR_V = [9, 11], OFFICE_V = [12, 15], CORR_U = [-4, 85];
/** Room depth (v, half) and the doorway of a room into the corridor (cells wide, tall). */
const ROOM_HALF_V = 7, CORR_DOOR_W = 2, CORR_DOOR_H = 3;
/** Corridor and office ceiling height above the floor (cells). */
const CORR_H = 3;
/** Ceiling lights: every this many cells along a corridor. */
const CORR_LIGHT_STEP = 8;
/** Lift shaft: lining margin and the plate depth. The platform is LIFT_SIDE square. */
const LIFT_LINING = 1;
/** "Inside the facility" (where the steward talks, geometry.js facilityZones): blocks of hull around each room, and how high over the ruin floor the entrance still counts. */
const ZONE_PAD = 2, RUIN_TALK_HEIGHT = 12;
/** The rainforest entrance levels a wider disc than the ruin alone: the weed mat over the drop shaft stands on it too (entrances.js INTAKE, 18 west). */
const RAIN_GROUND_RADIUS = 22;

/** Pure function. The u range of a chamber's interior and the u of the way through: `chamberU(k, dir)`. @example chamberU(0, 1) // 6 */
export const chamberU = (k, dir) => dir > 0 ? FIRST_CH_U + STRIDE * k : END_ROOM[0] - 1 - CH_W - STRIDE * k;

/**
 * Pure function. Hash-driven choice, the same for every column: a number in [0, 1) from three integers.
 *
 * @example hashUnit(1, 2, 3) === hashUnit(1, 2, 3) // true
 */
export const hashUnit = (a, b, c) => (hash3(a, b, c, 7771) >>> 0) / 4294967296;

/**
 * Pure function. The plan of the annex.
 *
 * @param {object} gen - terrain generator (only its seed is read)
 * @param {{ox: number, oz: number, L: number, fill?: boolean, entry?: string, coop?: boolean|null}} o - origin, ground level there, whether to build the ground up under the whole
 *   footprint (forced demos), the surface entrance (entrances.js ENTRY: ruin, cornfield or rainforest), and whether to build the co-op wing
 *   (coop.js; null: where the ground covers it, always on built-up ground)
 * @returns {object} {kind, rect, parts, lab}: `lab` holds ox, oz, L, entrance (ENTRY), ops, chambers, buttons, gates, pads, emitters, cubes, parts (light), lifts, shuttle, notes, rooms, case, entry
 */
export function planLab(gen, {ox, oz, L, fill = false, entry = ENTRY.ruin, coop = null}) {
  const lab = {ox, oz, L, entrance: entry, seed: gen.seed, ops: [], chambers: [], buttons: [], pads: [], emitters: [], cubes: [], parts: [], lifts: [], shuttles: [], notes: [], rooms: [], resets: [], entries: [], case: null};
  const X = u => ox + u, Z = v => oz + v;
  const op = (x0, y0, z0, x1, y1, z1, key, extra = {}) => {
    if (key !== "air" && ID[key] === undefined) throw new Error(`testlab plan: unknown block key "${key}"`);
    lab.ops.push({x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1), key, ...extra});
  };
  /** local u, v box */
  const lbox = (u0, y0, v0, u1, y1, v1, key) => op(X(u0), y0, Z(v0), X(u1), y1, Z(v1), key);
  const lput = (u, y, v, key) => lbox(u, y, v, u, y, v, key);
  const k = {lab, X, Z, op, lbox, lput};

  for (let t = 0; t < TIER_Y.length; t++) buildTier(k, t);
  buildLifts(k);
  buildNotes(k);
  buildEntrance(k);
  buildEntryUnder(k, entry);
  lab.coop = coop ?? (fill || wingFits((x, z) => gen.surfaceY(x, z), ox, oz));
  if (lab.coop) buildCoopWing(k);

  const westU = entry === ENTRY.rainforest ? INTAKE.u[0] - 1 : HULL_U[0];
  const hull = [ox + westU, oz + HULL_V[0], ox + HULL_U[1], oz + HULL_V[1]], wing = wingRect(ox, oz);
  const under = lab.coop ? [hull[0], wing[1], hull[2], hull[3]] : hull;
  const {view, rect: surface, centre} = entryView(lab, entry), groundR = entry === ENTRY.rainforest ? RAIN_GROUND_RADIUS : RUIN_RADIUS;
  const ruinR = groundR + 8, ruin = [ox - ruinR, oz - ruinR, ox + ruinR, oz + ruinR];
  const union = rects => rects.reduce((a, r) => [Math.min(a[0], r[0]), Math.min(a[1], r[1]), Math.max(a[2], r[2]), Math.max(a[3], r[3])]);
  const rect = union([under, ruin, surface ?? ruin]), coreRect = union([hull, ruin, surface ?? ruin]); // what natural.js keeps clear of other structures: all but the co-op wing (deep underground); for a ruin the rect of 2.3
  lab.rect = rect;
  lab.entries.push({x0: ox - RUIN_RADIUS, y0: L - 2, z0: oz - RUIN_RADIUS, x1: ox + RUIN_RADIUS, y1: L + RUIN_TALK_HEIGHT, z1: oz + RUIN_RADIUS}); // the ruin on top
  lab.zones = facilityZones(lab, ZONE_PAD, PIT_DEPTH + ZONE_PAD);
  lab.groundR = groundR;
  const drawGround = b => levelTerrain(b, discTarget(ox, oz, L, groundR, GROUND_BLEND), 18);
  const drawRuinTop = b => drawRuin(b, lab);
  const drawUnder = b => { if (fill) footing(b, lab); for (const o of lab.ops) if (b.hits([o.x0, o.z0, o.x1, o.z1])) drawOp(b, o); };
  const trees = new Map(), drawForest = b => drawRainforest(b, lab, trees);
  // the order matters: the ground is levelled first, the shafts are cut through it, and the ruin, door, corn and trees stand on top
  const parts = entry === ENTRY.cornfield ? [{rect: surface, draw: b => drawCornfield(b, lab)}, {rect: under, draw: drawUnder}, {rect: surface, draw: b => drawDoor(b, lab)}]
    : entry === ENTRY.rainforest ? [{rect: ruin, draw: drawGround}, {rect: under, draw: drawUnder}, {rect: ruin, draw: drawRuinTop}, {rect: surface, draw: drawForest}]
    : [{rect: ruin, draw: drawGround}, {rect: under, draw: drawUnder}, {rect: ruin, draw: drawRuinTop}];
  const claim = parts.filter(part => part.rect !== under).map(part => part.rect); // what stands on the surface: the wide rooms under the ground do not claim the ground over them (structures/claims.js)
  return {kind: KIND, rect, coreRect, wingRect: lab.coop ? wing : null, top: L, lab, view, centre, radius: RUIN_RADIUS, parts, claim};
}

/** Command. Writes one op through the column builder. */
function drawOp(b, o) {
  if (o.mb) { b.mb(o.mb.key, o.x0, o.y0, o.z0, o.mb.facing, o.mb.opts); return; }
  b.fill(o.x0, o.y0, o.z0, o.x1, o.y1, o.z1, o.key === "air" ? 0 : ID[o.key], o.only ? id => o.only(id) : undefined);
}

/** Command. Fills the footprint with stone up to the plateau, where the ground is lower (forced demos on low ground). */
function footing(b, lab) {
  const [x0, z0, x1, z1] = [lab.ox + HULL_U[0], lab.oz + (lab.coop ? wingRect(lab.ox, lab.oz)[1] : HULL_V[0]), lab.ox + HULL_U[1], lab.oz + HULL_V[1]];
  b.fill(Math.max(x0, b.x0), TIER_Y[2] - 8, Math.max(z0, b.z0), Math.min(x1, b.x1), lab.L - 1, Math.min(z1, b.z1), ID.stone, id => id === 0 || id === ID.water);
}

/**
 * Command. One tier: the hull, the rooms in order, chambers, rest rooms, corridor and offices. Appends its rooms to `lab.rooms`.
 *
 * @param {object} k - plan context
 * @param {number} t - tier index 0..2
 */
function buildTier(k, t) {
  const {lab, X, Z, lbox, lput} = k, F = TIER_Y[t], dir = tierDir(t), rooms = lab.rooms, last = t === TIER_Y.length - 1;
  const room = (kind, u0, u1, extra = {}) => {
    lbox(u0, F, -ROOM_HALF_V, u1, F + CH_H - 1, ROOM_HALF_V, "air");
    lbox(u0, F - 1, -ROOM_HALF_V, u1, F - 1, ROOM_HALF_V, kind === "chamber" ? "lab_floor" : "lab_floor_white");
    lbox(u0, F + CH_H, -ROOM_HALF_V, u1, F + CH_H, ROOM_HALF_V, "lab_ceiling");
    for (let u = u0 + 3; u <= u1 - 1; u += 5) for (const v of [-4, 0, 4]) lput(u, F + CH_H, v, "lab_light");
    const r = {kind, tier: t, y0: F, y1: F + CH_H - 1, x0: X(u0), x1: X(u1), z0: Z(-ROOM_HALF_V), z1: Z(ROOM_HALF_V), ...extra};
    rooms.push(r);
    return r;
  };
  lbox(HULL_U[0], F - PIT_DEPTH - 2, HULL_V[0], HULL_U[1], F + CH_H, HULL_V[1], "lab_panel_dark");
  // maintenance corridor and the doors to it
  lbox(CORR_U[0], F, CORR_V[0], CORR_U[1], F + CORR_H - 1, CORR_V[1], "air");
  lbox(CORR_U[0], F - 1, CORR_V[0], CORR_U[1], F - 1, CORR_V[1], "lab_floor");
  lbox(CORR_U[0], F + CORR_H, CORR_V[0], CORR_U[1], F + CORR_H, CORR_V[1], "lab_ceiling");
  for (let u = CORR_U[0] + 4; u < CORR_U[1]; u += CORR_LIGHT_STEP) lput(u, F + CORR_H, CORR_V[0] + 1, "lab_light");
  rooms.push({kind: "corridor", tier: t, y0: F, y1: F + CORR_H - 1, x0: X(CORR_U[0]), x1: X(CORR_U[1]), z0: Z(CORR_V[0]), z1: Z(CORR_V[1])});
  const door = (u, kind) => { // doorway in the south wall (v 8) of a room, framed by hazard stripes
    lbox(u, F, ROOM_HALF_V + 1, u + CORR_DOOR_W - 1, F + CORR_DOOR_H - 1, ROOM_HALF_V + 1, "air");
    lbox(u - 1, F + CORR_DOOR_H, ROOM_HALF_V + 1, u + CORR_DOOR_W, F + CORR_DOOR_H, ROOM_HALF_V + 1, "lab_hazard");
    lbox(u - 1, F, ROOM_HALF_V + 1, u - 1, F + CORR_DOOR_H - 1, ROOM_HALF_V + 1, "lab_hazard");
    lbox(u + CORR_DOOR_W, F, ROOM_HALF_V + 1, u + CORR_DOOR_W, F + CORR_DOOR_H - 1, ROOM_HALF_V + 1, "lab_hazard");
  };
  const c0 = 3 * t, sequence = [t === 0 ? "hall" : "lift", c0, "rest", c0 + 1, "rest", c0 + 2, last ? "end" : "lift"];
  let chIndex = 0, restIndex = 0;
  for (const what of sequence) {
    if (what === "lift") continue;
    if (typeof what === "number") {
      const n = what + 1, u0 = chamberU(chIndex++, dir);
      const r = room("chamber", u0, u0 + CH_W - 1, {n});
      buildChamber(k, {n, t, F, dir, u0, room: r});
    } else if (what === "rest") {
      const ru0 = dir > 0 ? chamberU(restIndex, 1) + REST_AFTER : chamberU(restIndex, -1) - EXIT_WALL - REST_W;
      room("rest", ru0, ru0 + REST_W - 1);
      restRoom(k, F, ru0);
      door(ru0 + 3, "rest");
      officeAt(k, t, F, ru0, restIndex);
      restIndex++;
    } else if (what === "hall") { room("hall", HALL[0], HALL[1]); door(HALL[0] + 7, "hall"); }
    else if (what === "end") { room("end", END_ROOM[0], END_ROOM[1]); door(END_ROOM[0] + 3, "end"); endRoom(k, F); }
    // lift rooms are carved after the loop
  }
  // lift rooms: a tier that runs east (dir 1) starts at START_ROOM and ends at END_ROOM, one that runs west the other way round; the first tier
  // starts at the hall and the last ends at the end room
  const [startLift, endLift] = dir > 0 ? [START_ROOM, END_ROOM] : [END_ROOM, START_ROOM];
  const liftRooms = [...(t > 0 ? [startLift] : []), ...(last ? [] : [endLift])];
  for (const [u0, u1] of liftRooms) { room("lift", u0, u1); door(u0 + 2, "lift"); }
}

/** Pure function. The way a tier runs: 1 east (even tiers), -1 west (odd tiers). @example tierDir(0) // 1 @example tierDir(3) // -1 */
export const tierDir = t => t % 2 ? -1 : 1;

/** Command. Rest room furniture: a bench, plants and a ceiling lamp strip. */
function restRoom(k, F, u0) {
  const {lbox, lput} = k;
  lput(u0 + 3, F, -6, "bench_oak@2");
  lput(u0 + 1, F, 6, "plant_fern");
  lput(u0 + 5, F, 6, "plant_monstera");
}

/** Command. An office in the corridor widening under a rest room: a desk, a chair, a lamp, shelves, a plant. */
function officeAt(k, t, F, u0, index) {
  const {lab, X, Z, lbox, lput} = k, mid = u0 + 3;
  lbox(u0, F, OFFICE_V[0], u0 + REST_W - 1, F + CORR_H - 1, OFFICE_V[1], "air");
  lbox(u0, F - 1, OFFICE_V[0], u0 + REST_W - 1, F - 1, OFFICE_V[1], "lab_floor_white");
  lbox(u0, F + CORR_H, OFFICE_V[0], u0 + REST_W - 1, F + CORR_H, OFFICE_V[1], "lab_ceiling");
  lput(mid, F + CORR_H, OFFICE_V[1] - 1, "lab_light");
  lput(mid, F, OFFICE_V[1], "desk_oak");
  lput(mid, F + 1, OFFICE_V[1], "lamp_desk");
  lput(mid, F, OFFICE_V[1] - 1, "chair_office_black");
  lput(u0, F, OFFICE_V[1], "bookshelf"); lput(u0, F + 1, OFFICE_V[1], "bookshelf");
  lput(u0 + REST_W - 1, F, OFFICE_V[1], "bookshelf"); lput(u0 + REST_W - 1, F + 1, OFFICE_V[1], "bookshelf");
  lput(u0 + 1, F, OFFICE_V[0] + 1, "plant_fern");
  lbox(u0 + 1, F + 2, OFFICE_V[1] + 1, u0 + REST_W - 2, F + 2, OFFICE_V[1] + 1, "lab_frost");
  lab.rooms.push({kind: "office", tier: t, index, y0: F, y1: F + CORR_H - 1, x0: X(u0), x1: X(u0 + REST_W - 1), z0: Z(OFFICE_V[0]), z1: Z(OFFICE_V[1])});
  lab.officeAt = lab.officeAt ?? [];
  lab.officeAt.push({tier: t, index, x: X(mid), y: F, z: Z(OFFICE_V[1] - 3)});
}

/** Command. The end room: a vault chest, a desk with a chair that is meant to be sat in, a plaque. */
function endRoom(k, F) {
  const {lab, X, Z, lbox, lput} = k, [u0, u1] = END_ROOM, mid = (u0 + u1) >> 1;
  lput(mid, F, -6, "vault_chest");
  lput(mid - 2, F, -6, "plant_fern"); lput(mid + 2, F, -6, "plant_monstera");
  lput(mid, F, 0, "desk_oak"); lput(mid, F, 1, "chair_office_black@2");
  lput(mid, F + 1, 0, "lamp_desk");
  lbox(u0, F, 6, u0, F + 1, 6, "bookshelf"); lbox(u1, F, 6, u1, F + 1, 6, "bookshelf");
  lput(mid, F, 4, "lab_memo");
  lab.notes.push({x: X(mid), y: F, z: Z(4), text: END_NOTE});
  lab.end = {x: X(mid), y: F, z: Z(0), chest: [X(mid), F, Z(-6)], plaque: [X(mid), F, Z(4)], room: {x0: X(u0), x1: X(u1), z0: Z(-ROOM_HALF_V), z1: Z(ROOM_HALF_V), y0: F, y1: F + CH_H - 1}};
}

/**
 * Command. The three lifts: the entrance lift (surface to the hall), the lift between tiers 1 and 2 at the east end, and the one between
 * tiers 2 and 3 at the west end. Each is a LIFT_SIDE square plate, a shaft cut through the rock and a lining of dark panels.
 */
function buildLifts(k) {
  const {lab, X, Z, lbox} = k, half = LIFT_SIDE >> 1;
  const shaft = (uc, yTop, yBot, name, speed) => {
    const u0 = uc - half, u1 = uc + half;
    // the lining only where the shaft runs through rock: from the lower room's ceiling up to the upper floor; the air from the plate cell under the lower floor up to the plate cell of the upper floor
    lbox(u0 - LIFT_LINING, yBot + CH_H, -half - LIFT_LINING, u1 + LIFT_LINING, yTop - 1, half + LIFT_LINING, "lab_panel_dark");
    lbox(u0, yBot - 1, -half, u1, yTop - 1, half, "air");
    lab.lifts.push({name, x: X(uc), z: Z(0), half, yTopFloor: yTop, yBotFloor: yBot, cells: LIFT_SIDE, ...(speed ? {speed} : {})});
  };
  // the entrance shaft is cut in buildEntrance (it reaches the surface); each inner shaft goes from the end of one tier down to the start of the next:
  // the east end under a tier that runs east, the west end under one that runs west; the shaft into the Old Annex is the Deep Lift
  for (let t = 0; t + 1 < TIER_Y.length; t++) {
    const east = tierDir(t) > 0, deep = t + 1 === DEEP_TIER;
    shaft(east ? LIFT_U.east : LIFT_U.west, TIER_Y[t], TIER_Y[t + 1], deep ? "deep" : `${east ? "east" : "west"} ${t + 1}`, deep ? DEEP_LIFT_SPEED : 0);
  }
}

/** Local u of the inner lift shafts at the east and west ends of the tiers. */
const LIFT_U = {east: 82, west: 1};

/** Command. The notes: one memo block per note in the corridor or an office of its tier, with its text kept in the plan. */
function buildNotes(k) {
  const {lab, X, Z, lput} = k;
  const used = {};
  for (const note of NOTES) {
    const F = TIER_Y[note.tier], key = `${note.tier}:${note.at}`, i = used[key] = (used[key] ?? -1) + 1;
    if (note.at === "office") {
      const off = lab.officeAt.filter(o => o.tier === note.tier)[i % 2];
      lput(off.x - X(0) + 1, F, off.z - Z(0), "lab_memo");
      lab.notes.push({x: off.x + 1, y: F, z: off.z, text: note.text});
    } else {
      const u = 14 + 22 * i + (note.tier * 3) % 7;
      lput(u, F, CORR_V[0] + 1, "lab_memo");
      lab.notes.push({x: X(u), y: F, z: Z(CORR_V[0] + 1), text: note.text});
    }
  }
}

/**
 * Command. The entrance: the shaft from the hall to the surface and the ruin on top (drawn in `drawRuin`); here the lift records.
 * The platform rides from the surface plate (y L) to the hall plate (y first floor - 1).
 */
function buildEntrance(k) {
  const {lab, X, Z, lbox, lput} = k, F = TIER_Y[0], half = LIFT_SIDE >> 1, L = lab.L;
  lbox(-half - LIFT_LINING, F + CH_H, -half - LIFT_LINING, half + LIFT_LINING, L - 1, half + LIFT_LINING, "lab_panel_dark");
  lbox(-half, F - 1, -half, half, L, half, "air"); // from the cell the plate rests in when it is down up to the surface
  lab.lifts.push({name: "entrance", x: X(0), z: Z(0), half, yTopFloor: L + 1, yBotFloor: F, cells: LIFT_SIDE, entrance: true});
  // a second case with a Portal Gun, on the east wall of the hall (the first stands on a pedestal by the ruin, drawRuin)
  lput(HALL[1] - 1, F, -3, "lab_panel_dark");
  lput(HALL[1] - 1, F + 1, -3, "lab_case");
  lab.case = [X(HALL[1] - 1), F + 1, Z(-3)];
  lput(0, F + 3, 7, "lab_num_1");
  lab.entry = {x: X(0), y: F, z: Z(5)};
}

/**
 * Command. The ruin on the surface: a broken vestibule of mossy brick around the shaft, an overgrown vault door, pillars, vines, ferns and moss.
 * Deterministic per cell (hash of the plan origin), drawn in every column that touches it.
 *
 * @param {object} b - column builder
 * @param {object} lab - plan context (`ox`, `oz`, `L`, `seed`)
 */
/** Where the pedestal with the Portal Gun stands, from the shaft centre (x, z): beside the path, two steps ahead of the start view. */
const PEDESTAL_AT = [-2, RUIN_RADIUS - 5];

function drawRuin(b, lab) {
  const {ox, oz, L, seed} = lab, W = 4, WALL_H = 4;
  const rnd = (x, z, s) => hashUnit(seed + s, x, z);
  const brick = (x, z) => rnd(x, z, 1) < 0.45 ? ID.mossy_brick : ID.stone_brick;
  for (let z = oz - W; z <= oz + W; z++) for (let x = ox - W; x <= ox + W; x++) {
    if (!b.inside(x, z)) continue;
    const edge = Math.abs(x - ox) === W || Math.abs(z - oz) === W, hole = Math.abs(x - ox) <= 1 && Math.abs(z - oz) <= 1;
    if (hole) continue;
    b.set(x, L, z, rnd(x, z, 2) < 0.3 ? ID.mossstone : ID.stone_brick);
    if (!edge) continue;
    const door = z === oz + W && Math.abs(x - ox) <= 1;
    const h = WALL_H - Math.floor(rnd(x, z, 3) * 3);
    if (!door) for (let y = L + 1; y <= L + h; y++) b.set(x, y, z, brick(x, z));
    if (!door && h < WALL_H) b.set(x, L + h + 1, z, ID.hangvine);
  }
  b.mb("door_vault", ox + 1, L + 1, oz + W, 2, {open: 1});
  for (const [px, pz] of [[-W - 1, -W - 1], [W + 1, -W - 1], [-W - 1, W + 1], [W + 1, W + 1]]) {
    const h = 5 - Math.floor(rnd(ox + px, oz + pz, 4) * 3);
    for (let y = L + 1; y <= L + h; y++) b.set(ox + px, y, oz + pz, y === L + h ? ID.mossy_brick : ID.stone_brick);
    for (let y = L + 1; y <= L + h; y++) if (rnd(ox + px, oz + pz, 5 + y) < 0.4) b.set(ox + px + (px < 0 ? 1 : -1), y, oz + pz, ID.hangvine);
  }
  for (let z = oz - RUIN_RADIUS; z <= oz + RUIN_RADIUS; z++) for (let x = ox - RUIN_RADIUS; x <= ox + RUIN_RADIUS; x++) {
    if (!b.inside(x, z) || Math.abs(x - ox) <= W + 1 && Math.abs(z - oz) <= W + 1) continue;
    const r = rnd(x, z, 6), above = b.get(x, L + 1, z);
    if (above !== 0 && above !== -1) continue;
    if (r < 0.10) b.set(x, L + 1, z, ID.fern);
    else if (r < 0.17) b.set(x, L + 1, z, ID.fern_big);
    else if (r < 0.24) b.set(x, L + 1, z, ID.moss_patch);
    else if (r < 0.27) { b.set(x, L + 1, z, ID.oak_leaves); b.set(x, L + 2, z, ID.oak_leaves); }
    if (r < 0.2 && b.get(x, L, z) !== 0) b.set(x, L, z, ID.lushmoss);
  }
  // the Portal Gun in a case on a pedestal beside the path, a few steps ahead of where a visit starts (plan view: RUIN_RADIUS - 3 south)
  const [gx, gz] = [ox + PEDESTAL_AT[0], oz + PEDESTAL_AT[1]];
  if (b.inside(gx, gz)) { b.set(gx, L + 1, gz, ID.lab_panel_dark); b.set(gx, L + 2, gz, ID.lab_case); }
}
