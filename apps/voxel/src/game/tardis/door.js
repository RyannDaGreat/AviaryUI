/**
 * The door of the Tardis as a state machine (outside: the box's front; inside: the door in the console room's north wall). The door is shut until someone opens it: walking up to its front swings it
 * open (or a right click), and it swings shut again behind whoever walks away or through. A shut door is solid: no portal is open for the body (portals.js `shut`), so the box is a box.
 * Only the open door lets you in. Pure numbers: the prop that draws the leaves (props.js), the manager and the console runtime read `p` (0 shut .. 1 wide open) and `angle`.
 */

/** Seconds a shut door takes to swing wide open, and a wide open one to shut. */
export const OPEN_SECONDS = 0.8, CLOSE_SECONDS = 0.6;
/** Share of the swing (0..1) from which the doorway is clear enough to walk through: before it a leaf still stands across it. */
export const ENTER_AT = 0.6;
/** How far (blocks) in front of the door plane, and how far to the side of its middle, a visitor must stand for a shut door to start opening. */
export const OPEN_RANGE = 2.4, OPEN_SIDE = 1.6;
/** How far (blocks) in front, and to the side, an open door stays open: a visitor who steps back a little does not see it slam. */
export const KEEP_RANGE = 4.5, KEEP_SIDE = 3;
/** Distance (blocks) beyond which a door kept open (or kept shut) by a hand goes back to opening for whoever is near. */
export const LATCH_RANGE = 9;
/** Angle (radians) a leaf swings to: a little past a right angle, so it lies clear of the doorway. */
export const OPEN_ANGLE = Math.PI * 0.58;
/** In front of the door plane the visitor is "in the doorway" and the door never swings shut on them, up to this depth (blocks behind the plane, in front of it). */
const DOORWAY_DEPTH = 0.7;

/**
 * Pure function. Where a point is relative to a door: how far in front of its plane (positive on the side the door faces) and how far to the side of its middle, in blocks, flat (height ignored).
 *
 * @param {number[]} c - the door's middle [x, y, z]
 * @param {number[]} n - the unit normal of the door, the side it opens toward [nx, ny, nz] (flat: ny is 0)
 * @param {number[]} at - the point [x, y, z]
 * @returns {{ahead: number, side: number}}
 *
 * @example spotOf([0.5, 65, -10], [0, 0, 1], [0.5, 65, -6.5]) // {ahead: 3.5, side: 0}
 * @example spotOf([10.5, 64, 4], [0, 0, -1], [11.5, 64, 1]) // {ahead: 3, side: 1} (a door facing north: the visitor is north of it, to its east)
 */
export function spotOf(c, n, at) {
  const dx = at[0] - c[0], dz = at[2] - c[2];
  return {ahead: dx * n[0] + dz * n[2], side: Math.abs(dx * -n[2] + dz * n[0])};
}

/**
 * Pure function. Whether the door should be (or stay) open for a visitor standing at `spot`: a shut door opens for one in its front zone, an open one stays open a good deal wider, and
 * stays open for anyone standing in the doorway.
 *
 * @param {{ahead: number, side: number}|null} spot - null when nobody is near
 * @param {boolean} isOpen - whether the door is open or opening now
 * @returns {boolean}
 *
 * @example zoneWants({ahead: 2, side: 0}, false) // true
 * @example zoneWants({ahead: 3.5, side: 0}, false) // false (too far to open)
 * @example zoneWants({ahead: 3.5, side: 0}, true) // true (but it stays open at this distance)
 * @example zoneWants({ahead: -2, side: 0}, false) // false (behind the door: the back of the box)
 * @example zoneWants({ahead: -0.3, side: 0.1}, true) // true (standing in the doorway)
 */
export function zoneWants(spot, isOpen) {
  if (!spot) return false;
  const {ahead, side} = spot;
  if (isOpen && ahead > -DOORWAY_DEPTH && ahead < DOORWAY_DEPTH && side < OPEN_SIDE) return true;
  return ahead > 0 && ahead < (isOpen ? KEEP_RANGE : OPEN_RANGE) && side < (isOpen ? KEEP_SIDE : OPEN_SIDE);
}

/**
 * Pure function. The swing share after `dt` seconds of the door moving toward open (`want` true) or shut.
 *
 * @param {number} p - 0 shut .. 1 wide open
 * @param {boolean} want - whether the door is opening
 * @param {number} dt - seconds
 * @returns {number} 0..1
 *
 * @example stepSwing(0, true, 0.4) // 0.5
 * @example stepSwing(0.9, true, 1) // 1
 * @example stepSwing(1, false, 0.3) // 0.5
 */
export function stepSwing(p, want, dt) {
  return Math.min(1, Math.max(0, p + (want ? dt / OPEN_SECONDS : -dt / CLOSE_SECONDS)));
}

/**
 * Pure function. The angle (radians) of a leaf at swing share p: a smooth start and stop.
 *
 * @example swingAngle(0) // 0
 * @example swingAngle(1) === OPEN_ANGLE // true
 * @example swingAngle(0.5) // OPEN_ANGLE / 2
 */
export const swingAngle = p => OPEN_ANGLE * (p * p * (3 - 2 * p));

export class Door {
  /** @param {number} [latchRange] - distance beyond which a hand's choice (hold) lets go: LATCH_RANGE outside; the console's door switch inside holds for good (Infinity) */
  constructor(latchRange = LATCH_RANGE) {
    this.latchRange = latchRange;
    /** Swing share, 0 shut .. 1 wide open. */
    this.p = 0;
    /** What the door is doing for the visitor: true when it is opening or open. */
    this.opening = false;
    /** Whether the door may open for a visitor yet: false for someone who has just stepped out of it, until they have walked off from its front. */
    this.armed = true;
    /** A hand's choice: "open" keeps it open, "shut" keeps it shut, until the visitor goes beyond LATCH_RANGE; null lets it follow whoever stands near. */
    this.hold = null;
  }

  /** Query. Whether the doorway is clear enough to walk through (the door is open far enough). */
  get walkable() { return this.p >= ENTER_AT; }
  /** Query. The angle of a leaf now. */
  get angle() { return swingAngle(this.p); }

  /**
   * Command. A right click on the door: an open or opening door shuts (and stays shut while the visitor is near), a shut one opens (and stays open).
   * @param {number} [latchRange] - beyond this distance the hand's choice lets go (Infinity from the console room's door switch: it holds until it is thrown again)
   * @returns {boolean} whether it is now meant to open
   */
  toggle(latchRange = this.latchRange) { this.latchRange = latchRange; this.hold = this.opening ? "shut" : "open"; return this.hold === "open"; }

  /**
   * Command. One step of dt seconds with a visitor at `spot` (see spotOf; null when none is near). Mutates the door.
   * @returns {"opened"|"shut"|null} "opened" on the step the door starts to open, "shut" on the step it reaches shut after having been open, else null
   */
  step(dt, spot) {
    if (this.hold && (!spot || Math.hypot(spot.ahead, spot.side) > this.latchRange)) this.hold = null;
    if (!this.armed && !zoneWants(spot, false)) this.armed = true;
    const want = this.hold ? this.hold === "open" : this.armed && zoneWants(spot, this.opening), before = this.p, was = this.opening;
    this.opening = want;
    this.p = stepSwing(this.p, want, dt);
    if (want && !was) return "opened";
    if (!want && before > 0 && this.p === 0) return "shut";
    return null;
  }

  /** Command. The visitor is standing at the door having just come through it: it stays shut until they have left its front zone once (so it does not swing open at their back). */
  disarm() { this.armed = false; }

  /** Command. Swings the door shut for dt seconds whatever stands near (the door's portal is gone: the box is in flight). */
  forceShut(dt) { this.opening = false; this.p = stepSwing(this.p, false, dt); }

  /** Command. Puts the door back to shut at once (the door falls asleep, or a new world starts). */
  reset() { this.p = 0; this.opening = false; this.hold = null; this.armed = true; }
}
