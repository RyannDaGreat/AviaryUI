/**
 * The nine test chambers. `buildChamber(k, spec)` writes one chamber's blocks into the plan and records its devices.
 *
 * Chamber frame: cu runs from the entry (0) to the exit gate (17), cv across the room (-7 north .. 7 south, 0 in the middle, where the doors are),
 * y up from the floor surface (0). On the tier that runs east to west the frame is mirrored, so "forward" is always cu up. Pits are PIT_DEPTH
 * deep and cross the whole room, so there is no way around them.
 *
 * Each chamber teaches one thing and the later ones combine:
 *  1 gates across a pit      2 a cube and two buttons      3 a fall turned into a fling      4 a launch pad over glass
 *  5 a cube holds a bridge   6 two mirrors and a lamp      7 a shuttle that wipes gates      8 a bridge bent through a gate
 *  9 mirrors light the bridge, a cube crosses it
 * The Old Annex under the Deep Lift (2.3) puts two lessons together in each:
 * 10 gates twice over two pits   11 a cube carried through gates   12 two pads by way of an island   13 the shuttle carries the cube
 * 14 two cubes: one holds the bridge, one crosses it   15 gates, then a pad
 */
import {CH_W, MID_V, PIT_DEPTH, EXIT_WALL, DOOR_W, DOOR_H} from "./constants.js";
import {mirrorFacingEW} from "./geometry.js";

/** Last interior column (cu), the gate column and the field column. */
const LAST = CH_W - 1, GATE = CH_W, FIELD = CH_W + EXIT_WALL - 1;
/** Half width of the doorways (cv from -1 to 1). */
const DOOR_HALF = DOOR_W >> 1;
/** Height of a white wall strip (3 for a gate, plus none above) and of the windows (rows 1 to 3). */
const STRIP_H = 3;
/** The ceiling row of the interior (y offset). Hatches sit here. */
const TOP = 6;
/** Part height above the floor: parts stand on a one-block plinth. */
const PART_Y = 1;

/**
 * Command. Builds chamber `n` (1..9) of tier `t` into the plan context `k`.
 *
 * @param {object} k - plan context from plan.js ({lab, X, Z, op, lbox, lput})
 * @param {{n: number, t: number, F: number, dir: number, u0: number, room: object, build?: Function, players?: number}} spec - number, tier, floor y, direction
 *   (1 east, -1 west), interior west u, its room; `build` lays out a chamber that is not one of CHAMBERS (the co-op wing, coop.js), `players` how many it is for
 */
export function buildChamber(k, spec) {
  const {n, t, F, dir, u0} = spec, {lab, X, Z, lbox} = k;
  const U = cu => dir > 0 ? u0 + cu : u0 + LAST - cu;
  const cb = (cu0, y0, cv0, cu1, y1, cv1, key) => lbox(U(cu0), F + y0, cv0, U(cu1), F + y1, cv1, key);
  const cput = (cu, y, cv, key) => cb(cu, y, cv, cu, y, cv, key);
  const pt = (cu, cv) => [X(U(cu)), Z(cv)];
  const face = f => dir > 0 ? f : mirrorFacingEW(f);
  const vec = (du, dz) => [dir * du, dz];
  const ch = {n, tier: t, F, dir, u0, name: `chamber${n}`, gate: [], buttons: [], lamp: null, solvedFlag: `lab:solved:${n}`, players: spec.players ?? 1};
  const [sx, sz] = pt(1, 0), [ex, ez] = pt(LAST, 0), xs = [X(U(0)), X(U(LAST))];
  ch.box = {x0: Math.min(...xs), x1: Math.max(...xs), y0: F - PIT_DEPTH, y1: F + TOP, z0: Z(-MID_V), z1: Z(MID_V)};
  ch.start = [sx + 0.5, F, sz + 0.5];
  ch.exitCell = [ex + 0.5, F, ez + 0.5];
  lab.chambers.push(ch);
  lab.resets.push({chamber: n, box: ch.box, floorY: F, respawn: ch.start});
  const ctx = {n, F, cb, cput, pt, face, vec, ch, lab, dir, k};

  // doorway in, gate and field out, windows from the rest room into the chamber, the sign
  cb(-1, 0, -DOOR_HALF, -1, DOOR_H - 1, DOOR_HALF, "air");
  cb(GATE, 0, -DOOR_HALF, GATE, DOOR_H - 1, DOOR_HALF, "lab_gate");
  cb(FIELD, 0, -DOOR_HALF, FIELD, DOOR_H - 1, DOOR_HALF, "lab_field");
  for (let cv = -DOOR_HALF; cv <= DOOR_HALF; cv++) for (let y = 0; y < DOOR_H; y++) { const [gx, gz] = pt(GATE, cv); ch.gate.push([gx, F + y, gz]); }
  cb(GATE, 1, -5, FIELD, 3, -3, "lab_glass"); cb(GATE, 1, 3, FIELD, 3, 5, "lab_glass");
  cput(-1, 4, 0, `lab_num_${n}`);
  if (n !== 8 && !spec.build) cb(9, 1, MID_V + 1, 14, 3, MID_V + 1, "lab_glass"); // observation windows into the corridor (chamber 8 keeps its south wall for a gate; the co-op rows have no corridor)

  (spec.build ?? CHAMBERS[n - 1])(ctx);
  if (!ch.need) throw new Error(`testlab: chamber ${n} has no solve rule`);
}

/** Command. Carves a pit across the room from cu0 to cu1: air to PIT_DEPTH below the floor and a striped bottom. */
export function pit({cb}, cu0, cu1) {
  cb(cu0, -PIT_DEPTH, -MID_V, cu1, -1, MID_V, "air");
  cb(cu0, -PIT_DEPTH - 1, -MID_V, cu1, -PIT_DEPTH - 1, MID_V, "lab_hazard");
}

/** Command. A white wall strip: panels that take a gate. `wall` is "n" (cv -8), "s" (cv 8), or "w" (the entry wall at cu -1). */
export function strip({cb}, wall, a, b, y0 = 0) {
  if (wall === "n") cb(a, y0, -MID_V - 1, b, y0 + STRIP_H - 1, -MID_V - 1, "lab_panel_white");
  else if (wall === "s") cb(a, y0, MID_V + 1, b, y0 + STRIP_H - 1, MID_V + 1, "lab_panel_white");
  else cb(-1, y0, a, -1, y0 + STRIP_H - 1, b, "lab_panel_white"); // west wall: a..b is cv
}

/** Command. A floor button at (cu, cv); `role` "gate" counts toward the exit, "bridge" holds a bridge emitter. Returns its id. */
export function button({cput, pt, F, ch, lab, n}, cu, cv, role) {
  const id = `c${n}b${ch.buttons.length}`, [x, z] = pt(cu, cv);
  cput(cu, 0, cv, "lab_button");
  lab.buttons.push({id, x, y: F, z, chamber: n, role});
  ch.buttons.push(id);
  return id;
}

/** Command. A cube hatch in the ceiling at (cu, cv) and the cube that hangs below it. */
export function hatch({cput, pt, F, lab, n}, cu, cv) {
  const [x, z] = pt(cu, cv);
  cput(cu, TOP, cv, "lab_hatch");
  lab.cubes.push({chamber: n, hatch: [x, F + TOP, z], spawn: [x, F + TOP - 1, z]});
}

/**
 * Command. A light part (beam lantern, mirror or lamp) on a plinth at (cu, cv). `facing` is the first facing (0..7 clockwise from north, in the
 * chamber's west-to-east frame); `solve` is the facing that completes the beam path (for tests and notes; the player turns the part by hand).
 */
function part({cput, pt, F, face, lab, n}, kind, name, cu, cv, facing, solve) {
  const [x, z] = pt(cu, cv);
  cput(cu, 0, cv, "lab_panel_dark");
  cput(cu, PART_Y, cv, `beam_${kind}`);
  lab.parts.push({id: `c${n}:${name}`, kind, x, y: F + PART_Y, z, facing: facing === undefined ? undefined : face(facing), solve: solve === undefined ? undefined : face(solve), chamber: n});
  return `c${n}:${name}`;
}

/** Command. A bridge emitter block at (cu, cv) on the floor, shooting along (du, dz) in chamber axes; it needs a button or a lamp to be on. */
export function emitter({cput, pt, F, vec, lab, n}, cu, cv, du, dz, need) {
  const [x, z] = pt(cu, cv);
  cput(cu, 0, cv, "lab_node");
  lab.emitters.push({id: `c${n}e${lab.emitters.filter(e => e.chamber === n).length}`, x, y: F, z, dir: vec(du, dz), chamber: n, need});
}

/** The nine chambers, in order. Each gets the context of `buildChamber`. */
const CHAMBERS = [
  // 1. First Gate: two gates on the white strips take you across the pit
  c => {
    pit(c, 6, 11); strip(c, "n", 1, 4); strip(c, "n", 12, 15);
    const b = button(c, 14, 0, "gate");
    c.ch.need = {buttons: [b]};
  },
  // 2. a cube on one button, you on the other
  c => {
    pit(c, 6, 11); strip(c, "n", 1, 4); strip(c, "n", 12, 15);
    hatch(c, 2, -4);
    const far = button(c, 14, 0, "gate"), near = button(c, 3, 3, "gate");
    c.ch.need = {buttons: [far, near]};
  },
  // 3. fall from the tower into the white floor, come out of the white pylon at speed
  c => {
    const {cb} = c;
    cb(0, 0, -MID_V, 3, 4, -4, "lab_panel_dark"); cb(1, 0, -3, 1, 4, -3, "ladder_s");
    cb(0, -1, -2, 4, -1, 2, "lab_floor_white");
    cb(5, 0, -MID_V, 5, 5, -2, "lab_panel_white");
    pit(c, 7, 13);
    const b = button(c, 15, 0, "gate");
    c.ch.need = {buttons: [b]};
  },
  // 4. a launch pad flings you over a glass wall
  c => {
    const {cb} = c;
    pit(c, 6, 13); cb(9, -PIT_DEPTH, -MID_V, 9, 2, MID_V, "lab_glass");
    pad(c, 4, 0, 15, -2);
    const b = button(c, 15, 3, "gate");
    c.ch.need = {buttons: [b]};
  },
  // 5. a cube on the button keeps the bridge lit; cross it and press the far button
  c => {
    pit(c, 6, 13); hatch(c, 2, -4);
    const hold = button(c, 2, 3, "bridge");
    emitter(c, 5, 0, 1, 0, {button: hold});
    const b = button(c, 15, 0, "gate");
    c.ch.need = {buttons: [b]};
  },
  // 6. two mirrors turn the beam round the wall and into the lamp
  c => {
    const {cb, cput} = c;
    cb(5, 0, -2, LAST, 6, -2, "lab_panel_dark"); cput(8, PART_Y, -2, "lab_grate");
    part(c, "lantern", "lantern", 2, -5, 2);
    part(c, "mirror", "m1", 8, -5, 3, 5); // turned wrong on purpose: east -> south needs facing 5 (light/beam.js mirrorDir)
    part(c, "mirror", "m2", 8, 4, 7, 1); // south -> east needs 1
    c.ch.lamp = part(c, "lamp", "lamp", 15, 4);
    c.ch.need = {lamp: c.ch.lamp};
  },
  // 7. the shuttle carries you over; its field wipes your gates and cube, so the cube comes back through gates
  c => {
    const {cb, pt, F, lab, n} = c;
    pit(c, 5, 13); strip(c, "n", 1, 4); strip(c, "n", 12, 15);
    cb(9, 0, -MID_V, 9, TOP, MID_V, "lab_field");
    hatch(c, 15, -4);
    const b = button(c, 2, 0, "gate");
    const [wx, wz] = pt(6, 0), [ex] = pt(12, 0);
    lab.shuttles.push({chamber: n, y: F - 1, z: wz, west: wx, east: ex, side: 3});
    c.ch.need = {buttons: [b]};
  },
  // 8. the emitter's bridge runs along the floor to the south wall; catch it with a gate and let it out of the west wall
  c => {
    pit(c, 6, 12);
    strip(c, "s", 1, 5); strip(c, "w", 2, 6);
    emitter(c, 3, -MID_V, 0, 1, {always: true});
    const b = button(c, 15, -3, "gate");
    c.ch.need = {buttons: [b]};
  },
  // 9. mirrors light the lamp, the lamp lights the bridge, a cube crosses it onto the last button
  c => {
    pit(c, 5, 13); hatch(c, 1, 2);
    part(c, "lantern", "lantern", 1, -5, 2);
    part(c, "mirror", "m1", 3, -5, 3, 5);
    part(c, "mirror", "m2", 3, 5, 7, 1);
    c.ch.lamp = part(c, "lamp", "lamp", 15, 5);
    emitter(c, 4, 0, 1, 0, {lamp: c.ch.lamp});
    const b = button(c, 15, -3, "gate");
    c.ch.need = {buttons: [b]};
  },
  // --- the Old Annex (under the Deep Lift): each chamber puts two things the first nine taught together ---
  // 10. two pits: gates to the middle platform, then gates again to the far side
  c => {
    pit(c, 4, 6); pit(c, 11, 13);
    strip(c, "n", 1, 3); strip(c, "n", 8, 10); strip(c, "n", 14, 16); // every strip has room for a gate (1 by 2: portals.js PORTAL_W, PORTAL_H)
    const b = button(c, 15, 0, "gate");
    c.ch.need = {buttons: [b]};
  },
  // 11. freight: carry the cube through a gate pair across the pit; the cube on one far button, you on the other
  c => {
    pit(c, 6, 11); strip(c, "n", 1, 4); strip(c, "n", 12, 15);
    hatch(c, 2, -4);
    const a = button(c, 14, -3, "gate"), b = button(c, 14, 3, "gate");
    c.ch.need = {buttons: [a, b]};
  },
  // 12. stepping stones: a pad throws you onto an island in the pit, a pad on the island throws you to the far side
  c => {
    const {cb} = c;
    pit(c, 4, 14);
    cb(8, -PIT_DEPTH - 1, -MID_V, 10, -2, MID_V, "lab_panel_dark"); cb(8, -1, -MID_V, 10, -1, MID_V, "lab_floor"); // the island
    pad(c, 2, 0, 9, -3); pad(c, 9, 3, 15, -2);
    const b = button(c, 15, 3, "gate");
    c.ch.need = {buttons: [b]};
  },
  // 13. shuttle freight: no white panels at all; ride the shuttle with the cube, the cube on one far button, you on the other
  c => {
    const {pt, F, lab, n} = c;
    pit(c, 5, 13); hatch(c, 2, -4);
    const [wx, wz] = pt(6, 0), [ex] = pt(12, 0);
    lab.shuttles.push({chamber: n, y: F - 1, z: wz, west: wx, east: ex, side: 3});
    const a = button(c, 15, -3, "gate"), b = button(c, 15, 3, "gate");
    c.ch.need = {buttons: [a, b]};
  },
  // 14. two cubes: one holds the bridge button on the near side, the other crosses the bridge with you onto a far button
  c => {
    pit(c, 6, 13); hatch(c, 2, -4); hatch(c, 3, 4);
    const hold = button(c, 2, -1, "bridge");
    emitter(c, 5, 0, 1, 0, {button: hold});
    const a = button(c, 15, -3, "gate"), b = button(c, 15, 3, "gate");
    c.ch.need = {buttons: [a, b]};
  },
  // 15. the gauntlet: gates over the first pit, then a pad over the second, then the last button
  c => {
    pit(c, 4, 6); strip(c, "n", 1, 3); strip(c, "n", 7, 9);
    pit(c, 11, 14);
    pad(c, 9, 0, 15, -2);
    const b = button(c, 15, 3, "gate");
    c.ch.need = {buttons: [b]};
  },
];

/** Height of a launch pad's arc over the floor (blocks): the arc of chamber 4, which clears a 6-block glass wall over 11 blocks. */
const PAD_APEX = 4.2;

/** Command. A launch pad at (cu, cv) that throws a body to land on the middle of cell (tu, tv). */
export function pad({cput, pt, F, lab, n}, cu, cv, tu, tv) {
  cput(cu, 0, cv, "lab_pad");
  const [px, pz] = pt(cu, cv), [tx, tz] = pt(tu, tv);
  lab.pads.push({x: px, y: F, z: pz, target: [tx + 0.5, F, tz + 0.5], apex: F + PAD_APEX, chamber: n});
}
