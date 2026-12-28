/**
 * Portal Gun portals: two linked rectangles on block faces, one red, one blue (portalgun/gun.js shoots them). Walking into one puts you out of the other, with your motion and
 * facing turned to match. This file holds the geometry (pure functions), placing and the teleport; drawing is in shaders/portal.js.
 *
 * A portal frame is (r, u, n): r right, u up, n the outward normal (the open side), with r x u = n. A point in front of one
 * portal (local z > 0) leaves the other one flipped half a turn about its up axis: local (x, y, z) becomes (-x, y, -z).
 *
 * Passing through is exact (owner msg 158: the look through was "slightly off"): while both portals are open, the wall cells behind
 * each opening are open for the player's body (`body.holes`, physics.js), so you step into the opening like into a doorway, and the
 * teleport happens the moment the eye reaches the plane. The eye then comes out at the very point the portal view (shaders/portal.js)
 * was drawn from, so the picture does not jump. NEAR_CLEAR keeps the eye just off both planes at the end of a frame, so the camera's
 * near plane (PORTAL_NEAR near portals) never reaches through the wall.
 *
 * A ring gate's horizon (gates/) is a portal of its own size (`w`, `h`) with `gate: true` and a `back` frame: the same opening seen from the other side, so it
 * can be entered from both.
 *
 * A slot may instead hold a far link: its portal opened on another world (a shot at the Moon, portalgun/far.js). The portal here then
 * leads there: walking into it calls `onFar`, and the Portal Gun takes the player to that world (Ages link) out of the far portal.
 */
import {blocks, OPAQUE} from "./blocks.js";
import {fitsAt} from "./physics.js";
import {portalCue} from "./portalgun/cues.js";

/** Opening size in blocks: wide (along right) and tall (along up). Portal Gun portals are 1 by 2 (owner msg 162). */
export const PORTAL_W = 1, PORTAL_H = 2;
/** Colours of the two portals (linear rgb): the first red, the second blue (owner msg 148), so you can tell the ends apart. */
export const PORTAL_COLORS = [[1.0, 0.2, 0.08], [0.12, 0.5, 1.0]];
/** Camera near plane (blocks) while the eye is near a portal opening (shaders/portal.js sets it; the usual one is 0.06). */
export const PORTAL_NEAR = 0.015;
/**
 * Least distance (blocks) of the eye from a portal plane at the end of a frame inside the opening: the far corner of the near plane, at
 * PORTAL_NEAR, a 100 degree view and a 2.4 : 1 screen, is 0.045 from the eye; nearer than that a corner of the screen would show the wall.
 */
export const NEAR_CLEAR = 0.045;
/** Half a cell, and the margin that keeps a cell that only touches the edge of an opening closed (a gun portal beside another cell: centres 1 apart, 0.5 + 0.5 is not less than 1). */
const HALF_CELL = 0.5, HOLE_EPS = 1e-6;
/** How deep (cells) the open cells behind an opening go: a floor portal takes the body down to the eye (1.62), the others less than one cell. */
const HOLE_DEPTH_FLOOR = 2, HOLE_DEPTH = 1;
/** Slowest speed (blocks per second) out of a floor portal: slower, you would fall straight back in. */
const EXIT_SPEED_FLOOR = 7;
/** Player body: width and height (player.js), to keep a body that leaves a wall portal inside its opening. */
const BODY_W = 0.6, BODY_H = 1.8;
/** Falling onto a floor portal: within this height (blocks) over it, a falling body is drawn toward the opening's middle at this rate (1/s), so a fall that is a little off still goes in. */
const FUNNEL_HEIGHT = 4, FUNNEL_RATE = 10;

/** A shot, creature or item comes out of a portal this far (blocks) in front of its plane, so it does not cross the plane again. */
const EXIT_LIFT = 0.05;
/** A shot that meets a portal's plane no later than this far (blocks) before the wall block behind it goes through (the plane is the wall's face; floats differ in the last digits). */
export const PORTAL_REACH_SLACK = 1e-3;
/** Creatures and items farther than this (blocks) from an open portal are not looked at: they cannot cross it this frame. */
const CARRY_RANGE = 4;
/** Distances (blocks) tried, nearest first, when the place a body comes out is taken: out of the portal, up, sideways. */
const NUDGES = [0.5, 1, 1.5, 2];
/** Speed (blocks per second) of a player sent out of a portal by another player: a step out, as if walking out of it. */
const SENT_SPEED = 3;
/** How far (blocks) out of the portal's plane a player sent through it stands. */
const EMERGE_OUT = 0.6;
/** The volume of a creature's or item's pass sound (the player's walk-in sound is full). */
const PASS_VOLUME_ENTITY = 0.5;
/** The glow of a ring gate's horizon (0..1 each), the colour of its sparks when you go through. */
const GATE_RGB = [0.3, 0.8, 1];

/**
 * Pure function. The colour of the sparks of an opening: the gate's blue for a ring gate's horizon (or its back), else its slot's colour.
 *
 * @param {object} P - a portal frame
 * @param {number} slot - 0 or 1
 * @returns {number[]} rgb, 0..1 each
 *
 * @example colourOf({gate: true}, 0) // [0.3, 0.8, 1]
 * @example colourOf({}, 1) // [0.12, 0.5, 1]
 */
export const colourOf = (P, slot) => P.gate || P.door ? GATE_RGB : PORTAL_COLORS[slot];
/** A remote player's body counts as in the way when within this horizontal distance (blocks) and BODY_H vertically. */
const AVATAR_CLEARANCE = BODY_W;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * Pure function. A portal from the centre of its opening, outward normal and up axis (unit axis vectors).
 * @example makePortal([0, 2, 0], [0, 0, 1], [0, 1, 0]).r // [1, 0, 0]
 */
export function makePortal(c, n, u) { return {c, n, u, r: cross(u, n), w: PORTAL_W, h: PORTAL_H}; }

/** Pure function. A world point in a portal's local coordinates [right, up, out]. @example toLocal(makePortal([0, 2, 0], [0, 0, 1], [0, 1, 0]), [1, 3, 2]) // [1, 1, 2] */
export function toLocal(P, p) { const d = sub(p, P.c); return [dot(d, P.r), dot(d, P.u), dot(d, P.n)]; }

/** Pure function. Local coordinates [right, up, out] back to a world point. @example fromLocal(makePortal([0, 2, 0], [0, 0, 1], [0, 1, 0]), [1, 1, 2]) // [1, 3, 2] */
export function fromLocal(P, l) { return add(add(add(P.c, P.r, l[0]), P.u, l[1]), P.n, l[2]); }

/** Pure function. A world vector leaving portal B when it enters portal A: local (x, y, z) becomes (-x, y, -z). @example mapVector(A, B, [0, 0, -1]) // B.n when entering straight against A.n */
export function mapVector(A, B, v) { return add(add(mulv(B.r, -dot(v, A.r)), B.u, dot(v, A.u)), B.n, -dot(v, A.n)); }
const mulv = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

/** Pure function. A world point entering portal A, as it leaves portal B (the flip about the up axis). */
export function mapPoint(A, B, p) { const [x, y, z] = toLocal(A, p); return fromLocal(B, [-x, y, -z]); }

/**
 * Pure function. Whether a cell is one of the open cells behind a portal's opening (the body may enter it): its middle inside the opening's
 * rectangle (across: any cell the opening overlaps, so a door in the middle of a two-cell front, on the line between two cells, opens both) and up to
 * HOLE_DEPTH cells (HOLE_DEPTH_FLOOR for a floor portal) behind the plane.
 * @param {object} P - portal
 * @param {number} x @param {number} y @param {number} z - cell
 * @returns {boolean}
 * @example inHole(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), 0, 1, -1) // true: the lower wall cell behind a 1 by 2 opening
 * @example inHole(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), 1, 1, -1) // false: beside it
 * @example inHole({...makePortal([0, 1, 0], [0, 0, 1], [0, 1, 0]), w: 0.8, h: 1.9}, -1, 0, -1) // true: a 0.8 wide door on the line between two cells opens the cell on its left...
 * @example inHole({...makePortal([0, 1, 0], [0, 0, 1], [0, 1, 0]), w: 0.8, h: 1.9}, 0, 0, -1) // true: ...and the one on its right
 * @example inHole(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), 0, 1, -2) // false: one cell deep only
 */
export function inHole(P, x, y, z) {
  const [lx, ly, lz] = toLocal(P, [x + 0.5, y + 0.5, z + 0.5]), depth = P.n[1] > 0 ? HOLE_DEPTH_FLOOR : HOLE_DEPTH;
  return Math.abs(lx) < P.w / 2 + HALF_CELL - HOLE_EPS && Math.abs(ly) < P.h / 2 && lz < 0 && lz > -depth;
}

/**
 * Pure function. Whether the eye moving from a to b goes into portal P this frame: it crosses the plane inside the opening, or it
 * ends nearer than NEAR_CLEAR in front of it, inside the opening, coming closer.
 * @param {object} P @param {number[]} a - eye before @param {number[]} b - eye now
 * @returns {boolean}
 * @example entersPortal(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), [0.5, 2, 0.3], [0.5, 2, -0.05]) // true: crossed
 * @example entersPortal(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), [0.5, 2, 0.3], [0.5, 2, 0.02]) // true: too near to draw
 * @example entersPortal(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), [1.5, 2, 0.3], [1.5, 2, -0.05]) // false: beside the opening
 */
export function entersPortal(P, a, b) {
  const la = toLocal(P, a), lb = toLocal(P, b);
  if (!(la[2] > lb[2] && la[2] >= 0 && lb[2] < NEAR_CLEAR)) return false;
  const f = lb[2] <= 0 ? la[2] / (la[2] - lb[2]) : 1; // where along the move the plane was crossed (or the end, when it was not)
  const x = la[0] + (lb[0] - la[0]) * f, y = la[1] + (lb[1] - la[1]) * f;
  return Math.abs(x) < P.w / 2 && Math.abs(y) < P.h / 2;
}

/**
 * Pure function. Where a player who goes into portal A comes out of portal B: the eye maps through the pair (and stays NEAR_CLEAR out of
 * B's plane at least), velocity and look direction turn with it. Out of a wall the body is kept inside the opening; out of a floor it
 * gets EXIT_SPEED_FLOOR at least; from a floor or ceiling into a wall it leaves level (the camera does not roll).
 *
 * @param {object} A @param {object} B - portal frames
 * @param {number[]} eye - eye position at A
 * @param {number} eyeUp - eye height over the feet
 * @param {number[]} vel - body velocity
 * @param {number[]} dir - look direction (unit)
 * @returns {{feet: number[], v: number[], look: {yaw: number, pitch: number}, at: number[]}} at: the eye out of B
 * @example passage(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), makePortal([10.5, 2, 5], [0, 0, -1], [0, 1, 0]), [0.5, 2, 0.01], 1.62, [0, 0, -4], [0, 0, -1])
 * // {feet: [10.5, 1, 4.955], v: [0, 0, -4], look: {yaw: 0, pitch: 0}, at: [10.5, 2, 4.955]}: walking on through a wall portal facing the same way
 */
export function passage(A, B, eye, eyeUp, vel, dir, size = {w: BODY_W, h: BODY_H}) {
  const at = mapPoint(A, B, eye), out = dot(sub(at, B.c), B.n);
  if (out < NEAR_CLEAR) for (let k = 0; k < 3; k++) at[k] += B.n[k] * (NEAR_CLEAR - out);
  const v = mapVector(A, B, vel);
  if (B.n[1] > 0) { const along = dot(v, B.n); if (along < EXIT_SPEED_FLOOR) for (let k = 0; k < 3; k++) v[k] += B.n[k] * (EXIT_SPEED_FLOOR - along); }
  const look = lookAngles(mapVector(A, B, dir));
  if (A.n[1] !== 0 && B.n[1] === 0) { const speed = Math.hypot(...v); v[0] = B.n[0] * speed; v[1] = 0; v[2] = B.n[2] * speed; look.pitch = 0; }
  let feet = [at[0], at[1] - eyeUp, at[2]];
  if (B.n[1] === 0) { // the body must fit the opening: feet on or over its bottom edge, head under its top, sides inside
    const [lx, ly, lz] = toLocal(B, feet), side = Math.max(0, B.w / 2 - size.w / 2);
    feet = fromLocal(B, [Math.max(-side, Math.min(side, lx)), Math.max(-B.h / 2, Math.min(B.h / 2 - size.h, ly)), lz]);
  }
  return {feet, v, look, at};
}

/**
 * Pure function. Yaw and pitch (radians) of a look direction; yaw 0 looks toward -z, as the player does.
 * @example lookAngles([0, 0, -1]) // {yaw: 0, pitch: 0}
 * @example lookAngles([-1, 0, 0]).yaw // Math.PI / 2
 */
export function lookAngles(d) { return {yaw: Math.atan2(-d[0], -d[2]), pitch: Math.asin(Math.max(-1, Math.min(1, d[1])))}; }

/** Pure function. The horizontal unit axis a yaw angle points along (the larger component wins). @example horizontalAxis(0) // [0, 0, -1] */
export function horizontalAxis(yaw) {
  const x = -Math.sin(yaw), z = -Math.cos(yaw);
  return Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0, 0] : [0, 0, Math.sign(z)];
}

/**
 * Pure function. Where the centre of an opening `size` cells long goes along an axis, nearest to a point: an odd size centres on a
 * cell, an even size on the edge between two cells.
 * @param {number} at - the point's coordinate along the axis
 * @param {number} size - cells
 * @returns {number}
 * @example snapCentre(4.7, 1) // 4.5
 * @example snapCentre(4.7, 2) // 5
 * @example snapCentre(-0.2, 3) // -0.5
 */
export function snapCentre(at, size) { return size % 2 ? Math.floor(at) + 0.5 : Math.round(at); }

/**
 * Pure function. The wall cells a portal is attached to: the PORTAL_W by PORTAL_H cells directly behind its opening.
 * @param {object} P - portal
 * @returns {number[][]} [x, y, z] integer cells
 * @example wallCells(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0])) // [[0, 1, -1], [0, 2, -1]]
 * @example wallCells(makePortal([10, 2, 0.5], [-1, 0, 0], [0, 1, 0])) // [[10, 1, 0], [10, 2, 0]]
 */
export function wallCells(P) {
  const cells = [];
  for (let i = 0; i < PORTAL_W; i++) for (let j = 0; j < PORTAL_H; j++) {
    cells.push(add(add(add(P.c, P.r, i - (PORTAL_W - 1) / 2), P.u, j - (PORTAL_H - 1) / 2), P.n, -0.5).map(Math.floor));
  }
  return cells;
}

/**
 * Pure function. Where a ray goes into a portal's opening from the front: the distance (blocks) along it, or null when it does not cross
 * the opening within `len`, comes from behind, or runs along the plane.
 * @param {object} P - portal
 * @param {number[]} from - ray start
 * @param {number[]} dir - unit direction
 * @param {number} len - farthest distance looked at
 * @returns {number|null}
 * @example rayCrossing(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), [0.5, 2, 5], [0, 0, -1], 10) // 5
 * @example rayCrossing(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), [0.5, 2, 5], [0, 0, -1], 3) // null: stops short
 * @example rayCrossing(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), [3.5, 2, 5], [0, 0, -1], 10) // null: beside the opening
 * @example rayCrossing(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), [0.5, 2, -5], [0, 0, 1], 10) // null: from behind the wall
 */
export function rayCrossing(P, from, dir, len) {
  const [lx, ly, lz] = toLocal(P, from), approach = -dot(dir, P.n);
  if (approach <= 0 || lz < 0) return null;
  const t = lz / approach;
  if (t > len) return null;
  const x = lx + dot(dir, P.r) * t, y = ly + dot(dir, P.u) * t;
  return Math.abs(x) < P.w / 2 && Math.abs(y) < P.h / 2 ? t : null;
}

/**
 * Pure function. Where a player stands who is sent out of portal B by another player: a step out of the opening with the feet on its bottom edge (a floor portal:
 * just over it; a ceiling portal: hanging under it), leaving at SENT_SPEED (EXIT_SPEED_FLOOR from a floor) and looking out.
 * @param {object} B - the portal the player comes out of
 * @returns {{feet: number[], v: number[], look: {yaw: number, pitch: number}}}
 * @example emergence(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0])) // {feet: [0.5, 1, 0.6], v: [0, 0, 3], look: {yaw: -Math.PI, pitch: 0}}: out of a wall portal
 * @example emergence(makePortal([0.5, 1, 0.5], [0, 1, 0], [0, 0, -1])).v // [0, 7, 0]: out of a floor portal
 */
export function emergence(B) {
  const wall = B.n[1] === 0, feet = add(B.c, B.n, EMERGE_OUT);
  if (wall) feet[1] -= B.h / 2; else if (B.n[1] < 0) feet[1] -= BODY_H;
  return {feet, v: mulv(B.n, B.n[1] > 0 ? EXIT_SPEED_FLOOR : SENT_SPEED), look: wall ? lookAngles(B.n) : {yaw: 0, pitch: 0}};
}

/**
 * Pure function. The places nearest first, as world offsets, to try when a body that comes out of portal B is in the way of something:
 * out of the portal, up, then to either side.
 * @param {object} B - the portal the body comes out of
 * @returns {number[][]} offset vectors [dx, dy, dz]
 * @example nudgeOffsets(makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0])).slice(0, 2) // [[0, 0, 0.5], [0, 0.5, 0]]
 */
export function nudgeOffsets(B) {
  return NUDGES.flatMap(d => [mulv(B.n, d), [0, d, 0], mulv(B.r, d), mulv(B.r, -d)]);
}

/**
 * Pure function. The first place from `spot` out of `offsets` that is not blocked (the place itself first); the place itself when all are.
 * @param {number[]} spot - [x, y, z]
 * @param {number[][]} offsets
 * @param {(p: number[]) => boolean} blocked
 * @returns {number[]}
 * @example freeSpot([0, 0, 0], [[0, 1, 0], [0, 2, 0]], p => p[1] < 2) // [0, 2, 0]
 * @example freeSpot([0, 0, 0], [[0, 1, 0]], () => false) // [0, 0, 0]
 */
export function freeSpot(spot, offsets, blocked) {
  if (!blocked(spot)) return spot;
  for (const o of offsets) { const p = add(spot, o); if (!blocked(p)) return p; }
  return spot;
}

export class Portals {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.list = [null, null];
    this.next = 0;
    /** The player's eye at the end of the last update (the teleport looks at the move since then). */
    this.lastEye = null;
    /** Optional test of a wall block id: when set, a portal only fits on walls it accepts (under the test facility, white panels only: testlab/runtime.js gateRule). */
    this.accept = null;
    /** Far links per slot (portalgun/far.js): a slot holds a portal here (list) or a link to one on another world (far), not both. */
    this.far = [null, null];
    /** Called with the list after every change; the renderer draws from it. */
    this.onChange = () => {};
    /** Called when the eye goes into portal A (slot `slot`) whose partner is a far link: (A, link, slot) => void (portalgun/gun.js travel). */
    this.onFar = () => {};
    /** Called after the player has walked through a door pair (the Tardis's: `door` frames), with the door entered, the door left by and the eye before the pass: (A, B, eye) => void (tardis/manager.js `passed`). */
    this.onPass = () => {};
  }

  /** Command. Removes both portals and far links. */
  clear() { this.list = [null, null]; this.far = [null, null]; this.next = 0; this.onChange(this.list); }

  /**
   * Query. Whether portal slot i leads somewhere: it is open here and its partner is open here or on another world. A portal with `shut` set (the door of the Tardis while its leaves are not
   * open far enough, tardis/door.js) leads nowhere: no cell behind it is open for the body and walking into it does nothing.
   */
  linked(i) { return !!this.list[i] && !this.list[i].shut && (!!this.list[1 - i] || !!this.far[1 - i]); }

  /**
   * Query. Why the opening does not fit, or null when it does: every wall cell must be a solid full block (opaque: no door, glass or
   * slab) and every cell in front of it passable.
   * @returns {string|null} a short reason for the player
   */
  misfit(c, n, u) {
    const w = this.g.world, r = cross(u, n);
    for (let i = 0; i < PORTAL_W; i++) for (let j = 0; j < PORTAL_H; j++) {
      const cell = add(add(add(c, r, i - (PORTAL_W - 1) / 2), u, j - (PORTAL_H - 1) / 2), n, -0.5);
      const wall = cell.map(Math.floor), front = add(wall, n);
      const wd = blocks[w.getBlock(...wall)], fd = blocks[w.getBlock(...front)];
      if (!wd || !wd.solid || wd.liquid || !OPAQUE[w.getBlock(...wall)]) return `a portal needs a flat ${PORTAL_W} by ${PORTAL_H} patch of solid surface`; // OPAQUE: full blocks only, no doors, glass or slabs
      if (this.accept && !this.accept(w.getBlock(...wall))) return "that panel does not take portals";
      if (fd && fd.liquid) return "there is water in front of that wall";
      if (fd && fd.solid && !fd.gatePass) return "something stands in front of that wall"; // gatePass: hard light bridge plates (testlab/) let a gate open over them
    }
    return null;
  }

  /** Query. Whether the opening is free (see `misfit`). */
  fits(c, n, u) { return this.misfit(c, n, u) === null; }

  /** Query. Whether the floor under a wall opening is solid (so the bottom edge rests on the ground). */
  hasFloor(c, n, u) {
    const w = this.g.world, below = add(add(c, u, -PORTAL_H / 2 - 0.5), n, 0.5);
    const d = blocks[w.getBlock(...below.map(Math.floor))];
    return !!d && d.solid;
  }

  /**
   * Query. Where a portal for `slot` would open on the face a ray hit, or why it cannot: the opening is snapped to the cells nearest
   * the hit point, nudged one cell along its length when that fits better, and on a wall it prefers resting on the floor. Floor and
   * ceiling portals lie along the look direction.
   * @param {{x: number, y: number, z: number, nx: number, ny: number, nz: number, t: number}|null} t - raycast hit
   * @param {number[]} eye
   * @param {number[]} dir - unit ray direction
   * @param {number} yaw - player yaw; chooses the up axis of floor and ceiling portals
   * @param {number} slot - 0 or 1
   * @returns {{portal: object}|{reason: string}}
   */
  plan(t, eye, dir, yaw, slot) {
    if (!t) return {reason: "Aim at a wall, floor or ceiling"};
    const n = [t.nx, t.ny, t.nz];
    const u = n[1] !== 0 ? horizontalAxis(yaw) : [0, 1, 0], r = cross(u, n);
    const hit = add(eye, dir, t.t), face = [t.x + 0.5 + n[0] * 0.5, t.y + 0.5 + n[1] * 0.5, t.z + 0.5 + n[2] * 0.5];
    const onR = add(face, r, snapCentre(dot(hit, r), PORTAL_W) - dot(face, r)), mid = add(onR, u, snapCentre(dot(hit, u), PORTAL_H) - dot(onR, u));
    const spots = [0, 1, -1].map(k => add(mid, u, k)).filter(c => this.fits(c, n, u));
    const c = spots.find(s => n[1] !== 0 || this.hasFloor(s, n, u)) ?? spots[0];
    if (!c) return {reason: `No room: ${this.misfit(mid, n, u) ?? "a portal needs open space in front of a flat surface"}`};
    const other = this.list[1 - slot];
    if (other && dot(other.n, n) === 1 && Math.abs(dot(sub(other.c, c), n)) < 0.01 && Math.abs(dot(sub(other.c, c), r)) < PORTAL_W && Math.abs(dot(sub(other.c, c), u)) < PORTAL_H) {
      return {reason: "Too close to the other portal"};
    }
    return {portal: makePortal(c, n, u)};
  }

  /** Command. Opens a planned portal in a slot (replacing the one there, or its far link); the other slot is next. */
  commit(slot, portal) {
    this.list[slot] = portal; this.far[slot] = null;
    this.next = 1 - slot;
    this.onChange(this.list);
  }

  /** Command. Puts a far link in a slot (its portal is on another world; portalgun/far.js), replacing what was there; the other slot is next. */
  setFar(slot, link) {
    this.list[slot] = null; this.far[slot] = link;
    this.next = 1 - slot;
    this.onChange(this.list);
  }

  /**
   * Command. Places the next portal at once on the face the player aims at (alternates between the two). Says why when it cannot.
   * The Portal Gun (portalgun/gun.js) plans the portal when it fires and commits it when its shot lands instead.
   * @returns {boolean} whether a portal was placed
   */
  place(t, eye, dir, yaw) {
    const g = this.g, planned = this.plan(t, eye, dir, yaw, this.next);
    if (!planned.portal) { g.say(planned.reason); return false; }
    const c = planned.portal.c;
    this.commit(this.next, planned.portal);
    g.sound("portal_open", c[0], c[1], c[2]);
    return true;
  }

  /**
   * Command. One frame of the player and the portals: opens the cells behind every linked opening for the body, draws a falling body
   * toward a floor portal's middle, and when the eye goes into an opening (see `entersPortal`) teleports, or hands a far trip to onFar.
   */
  update(dt) {
    const p = this.g.player, b = p.body, eye = p.eye;
    const last = this.lastEye ?? eye;
    this.lastEye = eye;
    const on = [0, 1].filter(i => this.linked(i));
    b.holes = on.length ? this.holes : null;
    for (const i of on) this.funnel(this.list[i], dt);
    for (const i of on) {
      for (const A of [this.list[i], this.list[i].back]) { // a gate's horizon (gates/portal.js) is two-sided: `back` is its frame seen from behind
        if (!A || !entersPortal(A, last, eye)) continue;
        if (this.list[1 - i]) this.enter(A, this.list[1 - i], eye); else this.onFar(A, this.far[1 - i], i);
        return;
      }
    }
  }

  /**
   * Query (bound once, handed to physics as body.holes): whether a cell is open for the player's body. Checks that the opening is still
   * linked: a pair can be closed between two updates (a reset field, another player), and physics runs before the next update.
   */
  holes = (x, y, z) => (this.linked(0) && inHole(this.list[0], x, y, z)) || (this.linked(1) && inHole(this.list[1], x, y, z));

  /** Command. A body falling onto a floor portal is drawn sideways toward the opening's long middle line, so it drops in. */
  funnel(P, dt, b = this.g.player.body) {
    if (P.n[1] <= 0) return;
    const [lx, ly, lz] = toLocal(P, [b.x, b.y, b.z]);
    if (b.vy >= 0 || lz <= 0 || lz > FUNNEL_HEIGHT || Math.abs(lx) > P.w / 2 + BODY_W / 2 || Math.abs(ly) > P.h / 2) return;
    const pull = Math.min(1, FUNNEL_RATE * dt), keep = P.h / 2 - BODY_W / 2;
    const move = [-lx * pull, Math.max(-keep, Math.min(keep, ly)) - ly];
    b.x += P.r[0] * move[0] + P.u[0] * move[1]; b.z += P.r[2] * move[0] + P.u[2] * move[1];
  }

  /**
   * Command. Moves the player from portal A out of portal B (where, how fast and facing where: `passage`) and plays the pass sound.
   */
  enter(A, B, eye) {
    const p = this.g.player, b = p.body;
    const {feet, v, look, at} = passage(A, B, eye, eye[1] - b.y, [b.vx, b.vy, b.vz], p.dir);
    const slotA = this.list.findIndex(P => P === A || P?.back === A), slotB = this.list.indexOf(B);
    if (!A.door) portalCue(this.g, "portal_enter", A.c, {P: A, rgb: colourOf(A, slotA)}); // a door is a door: no sparks and no whoosh, the one door sound (manager.js)
    this.land(feet, v, look, B);
    if (A.door) this.onPass(A, B, eye);
    else portalCue(this.g, "portal_exit", at, {P: B, rgb: colourOf(B, slotB)});
  }

  /**
   * Command. Puts the player at `feet` with velocity `v` and look `look` after a portal. When something is in the way at the place (a block
   * or another player), the player is nudged to the nearest free place (`nudgeOffsets`) instead of keeping the spot: the speed is kept either
   * way, a bumped exit must not kill the momentum of a long fall.
   */
  land(feet, v, look, B) {
    const p = this.g.player, b = p.body;
    const spot = freeSpot(feet, nudgeOffsets(B), q => this.blockedAt(q));
    p.teleport(spot[0], spot[1], spot[2]);
    p.flung = true; // the speed of a fall or a launch survives the trip through the air (player.js)
    Object.assign(b, {vx: v[0], vy: v[1], vz: v[2], onGround: false});
    p.yaw = look.yaw; p.pitch = look.pitch;
    this.lastEye = p.eye;
  }

  /** Query. Whether the player's body standing with its feet at `feet` overlaps a block (the open cells behind a portal do not count) or another player's body. */
  blockedAt(feet) {
    const g = this.g, b = g.player.body, body = {x: feet[0], y: feet[1], z: feet[2], w: b.w, h: b.h, holes: this.holes};
    if (!fitsAt(g.world, body, 0, 0, 0)) return true;
    const peers = g.net?.online?.hiPeers() ?? [];
    return peers.some(o => o.pose && Math.hypot(o.pose.x - feet[0], o.pose.z - feet[2]) < AVATAR_CLEARANCE && o.pose.y < feet[1] + b.h && o.pose.y + b.h > feet[1]);
  }

  /**
   * Command. A player sent by another player through a portal: they come out of portal `slot` of the pair they hold, a step out of it, as if they
   * had walked out of it (`emergence`). Out of a floor portal they leave at EXIT_SPEED_FLOOR.
   */
  emerge(slot) {
    const B = this.list[slot];
    if (!B) { this.g.say("That portal has closed."); return; }
    const {feet, v, look} = emergence(B);
    this.land(feet, v, look, B);
    portalCue(this.g, "portal_exit", B.c, {P: B, rgb: colourOf(B, slot)});
  }

  /**
   * Command. A wall block changed: a portal whose wall cell is no longer a solid full block closes (a portal is painted on its wall; nothing is
   * left to hold it). Every player runs this on their own copy, so the portal closes everywhere without a message. Called by world "block".
   */
  blockChanged(x, y, z) {
    for (let i = 0; i < 2; i++) {
      const P = this.list[i];
      if (!P || P.gate || P.door || !wallCells(P).some(c => c[0] === x && c[1] === y && c[2] === z) || this.wallIntact(P)) continue;
      this.closeOne(i);
    }
  }

  /** Query. Whether every wall cell behind a portal is still a solid full block (a cell in a column that is not loaded counts as intact: nothing is known). */
  wallIntact(P) {
    const w = this.g.world;
    return wallCells(P).every(c => { const id = w.getBlock(...c); return id < 0 || (!!blocks[id]?.solid && !blocks[id].liquid && !!OPAQUE[id]); });
  }

  /** Command. Closes one portal (its wall is gone) with a puff and the close sound; the other one stays open. */
  closeOne(slot) {
    const P = this.list[slot], g = this.g;
    portalCue(g, "portal_close", P.c, {P, rgb: colourOf(P, slot)});
    this.list[slot] = null;
    this.onChange(this.list);
  }

  /**
   * Query. The first portal a straight move of a point meets: where along it (`t`), where and which way it comes out of the partner, and
   * the two portals. Null when none is open or the move crosses none within `len`. Costs nothing while no pair is open.
   * @param {number[]} pos @param {number[]} dir - unit @param {number} len
   * @returns {{t: number, pos: number[], dir: number[], A: object, B: object}|null}
   */
  thread(pos, dir, len) {
    if (!this.list[0] || !this.list[1]) return null;
    let best = null;
    for (const i of [0, 1]) {
      for (const A of [this.list[i], this.list[i].back]) {
        const t = A ? rayCrossing(A, pos, dir, len) : null;
        if (t !== null && (!best || t < best.t)) best = {t, A, B: this.list[1 - i]};
      }
    }
    if (!best) return null;
    const {t, A, B} = best;
    return {t, pos: add(mapPoint(A, B, add(pos, dir, t)), B.n, EXIT_LIFT), dir: mapVector(A, B, dir), A, B};
  }

  /**
   * Command. Sends a flying thing ({pos, vel}: a bullet, rocket, arrow, shell) through a portal when its step crosses one before `limit`: it comes out
   * of the other portal with its speed turned with the pair, and goes on for the rest of the step. Returns whether it went through.
   * @param {{pos: number[], vel: number[]}} s - changed
   * @param {number[]} dir - unit direction of the step
   * @param {number} len - length of the step
   * @param {number} limit - the farthest the crossing may be: where the step meets a block (the portal's own wall) or a target
   */
  carryShot(s, dir, len, limit) {
    const hop = this.thread(s.pos, dir, Math.min(len, limit + PORTAL_REACH_SLACK));
    if (!hop) return false;
    s.vel = mulv(hop.dir, Math.hypot(...s.vel));
    s.pos = add(hop.pos, hop.dir, len - hop.t);
    return true;
  }

  /**
   * Command. One frame of the creatures and dropped items round an open pair: they may enter the open cells behind an opening, and a body whose
   * middle goes into one comes out of the other with its velocity turned with the pair (animals, village gnomes and other creatures, items on the
   * ground). Creatures owned by another player (puppets) are moved by their owner. Looks only at what is near a portal.
   */
  carry(dt) {
    if (!this.list[0] || !this.list[1]) return;
    const g = this.g;
    for (const m of g.mobs.list) if (!m.puppet && !m.removed) this.carryBody(m.body, m, dt);
    for (const d of g.drops.list) this.carryBody(d.body, d, dt);
  }

  /** Command. One creature or item (`owner`, with `body`) against the pair: see `carry`. */
  carryBody(b, owner, dt) {
    const centre = [b.x, b.y + b.h / 2, b.z], near = [0, 1].filter(i => Math.hypot(centre[0] - this.list[i].c[0], centre[1] - this.list[i].c[1], centre[2] - this.list[i].c[2]) < CARRY_RANGE);
    const last = owner.portalLast;
    owner.portalLast = near.length ? centre : null;
    if (!near.length) return;
    b.holes = this.holes;
    for (const i of near) this.funnel(this.list[i], dt, b);
    if (!last) return;
    for (const i of near) {
      for (const A of [this.list[i], this.list[i].back]) {
        if (!A || !entersPortal(A, last, centre)) continue;
        const B = this.list[1 - i], {feet, v} = passage(A, B, centre, b.h / 2, [b.vx, b.vy, b.vz], [0, 0, -1], {w: b.w, h: b.h});
        Object.assign(b, {x: feet[0], y: feet[1], z: feet[2], vx: v[0], vy: v[1], vz: v[2], onGround: false});
        if (owner.yaw !== undefined && A.n[1] === 0 && B.n[1] === 0) { const turn = lookAngles(mapVector(A, B, [0, 0, -1])).yaw; owner.yaw += turn; if (owner.dir !== undefined) owner.dir += turn; }
        owner.portalLast = null;
        this.g.sound("pgun_pass", feet[0], feet[1], feet[2], {occlude: false, volume: PASS_VOLUME_ENTITY});
        return;
      }
    }
  }
}
