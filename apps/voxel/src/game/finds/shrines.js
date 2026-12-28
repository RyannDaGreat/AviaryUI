/**
 * The doorways of the ancient portal shrines (structures/portalshrine.js). A shrine is dormant stone. It wakes when the player walks up to the
 * front of the arch with no portals open, when they use it (right click on the arch or the plinth), or when a Portal Gun shot lands on it. A
 * woken doorway is an ordinary portal in slot 0 whose partner is a far link (portalgun/far.js) to a pedestal of another world of the belt
 * (space/pedestals.js): walking in is the Portal Gun's own far trip, and that world holds the way back. It falls asleep again when the player
 * walks away (and closes only the portals it opened).
 */
import {makePortal} from "../portals.js";
import {BODIES, bodyById} from "../space/belt.js";

/** Worlds a shrine can lead to: every cube world of the belt (not the home world they stand in). */
const WORLDS = BODIES.filter(b => b.id !== "home");
/** How close (blocks, flat) the player walks up to the front of the arch to wake it, and how far they go before it sleeps again. */
const WAKE_RANGE = 3.5, SLEEP_RANGE = 30;
/**
 * The solid parts of a shrine, in blocks from the doorway's centre: the arch (five wide, two deep behind the portal, from the plaza to a block over
 * the wall) and the plinth (one block, two and a half blocks out along the normal from the doorway face). Used to tell a use or a shot on the shrine from one on the plaza.
 */
const ARCH = {across: 2.6, behind: 1.6, below: 1.1, above: 3.6}, PLINTH = {at: 2.5, across: 0.6, below: 1.1, above: 0.6};
/** Faces of a cube world, and bits of the roll skipped to choose the face (the low bits choose the world). */
const FACES = 6, FACE_SHIFT = 8;

/**
 * Pure function. Whether a block is part of a shrine's arch or plinth.
 *
 * @param {{c: number[], n: number[]}} spec - doorway centre and normal (portalshrine.js doorway)
 * @param {number} x @param {number} y @param {number} z - block
 * @example onShrine({c: [10.5, 66, 20], n: [0, 0, -1]}, 10, 65, 20) // true  (the doorway's own block)
 * @example onShrine({c: [10.5, 66, 20], n: [0, 0, -1]}, 12, 66, 20) // true  (the arch's end)
 * @example onShrine({c: [10.5, 66, 20], n: [0, 0, -1]}, 10, 65, 17) // true  (the plinth, three blocks out)
 * @example onShrine({c: [10.5, 66, 20], n: [0, 0, -1]}, 10, 65, 12) // false (the plaza)
 */
export function onShrine({c, n}, x, y, z) {
  const px = x + 0.5 - c[0], pz = z + 0.5 - c[2], dy = y + 0.5 - c[1], along = px * n[0] + pz * n[2], across = Math.abs(px * n[2] - pz * n[0]);
  const arch = across <= ARCH.across && along >= -ARCH.behind && along <= 0.5 && dy >= -ARCH.below && dy <= ARCH.above;
  const plinth = Math.abs(along - PLINTH.at) <= PLINTH.across && across <= PLINTH.across && dy >= -PLINTH.below && dy <= PLINTH.above;
  return arch || plinth;
}

/**
 * Pure function. The far world and face a shrine's roll chooses.
 *
 * @param {number} roll - the shrine's hash (a uint32)
 * @returns {{body: string, face: number}}
 * @example shrineDestination(0) // {body: "moon", face: 0}
 * @example shrineDestination(1).body // "garden"
 */
export const shrineDestination = roll => ({body: WORLDS[roll % WORLDS.length].id, face: (roll >>> FACE_SHIFT) % FACES});

export class Shrines {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    /** @type {Map<string, {spec: object, col: number, P: object, awake: boolean, link: object|null}>} */
    this.list = new Map();
    this.byColumn = new Map();
  }

  /** Command. A shrine record from a generated column: spec {c: portal centre, n: its normal, roll, heading}. */
  add(spec, colKey) {
    const key = `${Math.floor(spec.c[0])},${Math.floor(spec.c[2])}`;
    if (this.list.has(key)) return;
    this.list.set(key, {spec, col: colKey, P: makePortal(spec.c, spec.n, [0, 1, 0]), awake: false, link: null});
    if (!this.byColumn.has(colKey)) this.byColumn.set(colKey, []);
    this.byColumn.get(colKey).push(key);
  }

  /** Command. The column of a shrine unloaded: its doorway goes, and closes if it is open. */
  removeColumn(colKey) {
    for (const key of this.byColumn.get(colKey) ?? []) { this.sleep(this.list.get(key)); this.list.delete(key); }
    this.byColumn.delete(colKey);
  }

  /** Command. Forgets everything (leaving a world). */
  clear() { this.list.clear(); this.byColumn.clear(); }

  /** Query. Whether the doorway is still the open one of slot 0 with its own far link in slot 1 (the player may have shot their own portals since). */
  owns(s) { const P = this.g.portals; return s.awake && P.list[0] === s.P && P.far[1] === s.link; }

  /** Query. Whether the player has no portal open and none on its way. */
  portalsFree() { const P = this.g.portals; return !P.list[0] && !P.list[1] && !P.far[0] && !P.far[1] && !this.g.portalGun.shots.length; }

  /**
   * Command. Wakes a doorway: opens its portal in slot 0 and a far link to its pedestal in slot 1 (the pair's other slot, as a shot at a far body does).
   * The far link is made like the gun's (PortalGun.farLink), facing the way a walker through the arch heads, so they keep their heading.
   */
  wake(s) {
    const g = this.g;
    if (s.awake || g.loading || g.portalGun.travelling) return;
    const {body, face} = shrineDestination(s.spec.roll), b = bodyById(body);
    s.link = g.portalGun.farLink({body, face, u: b.N / 2, v: b.N / 2, name: b.name}, s.spec.heading);
    g.portals.commit(0, s.P); g.portals.setFar(1, s.link);
    s.awake = true;
    g.sound("pgun_open", s.spec.c[0], s.spec.c[1], s.spec.c[2]);
    g.say(`The old arch hums and opens. It leads to ${b.name.replace(/^The /, "the ")}.`);
  }

  /** Command. Puts a doorway to sleep, closing the portals it opened (and only those). */
  sleep(s) {
    if (!s?.awake) return;
    if (this.owns(s)) this.g.portals.clear();
    s.awake = false; s.link = null;
  }

  /** Query. The shrine a block belongs to (its arch or plinth), or null. */
  at(x, y, z) {
    for (const s of this.list.values()) if (onShrine(s.spec, x, y, z)) return s;
    return null;
  }

  /** Command. A use (right click) on a block of a shrine wakes it. Returns whether it was a shrine's. */
  useAt(target) {
    const s = target && this.at(target.x, target.y, target.z);
    if (!s) return false;
    this.wake(s);
    return true;
  }

  /** Command. A Portal Gun shot at a block of a shrine wakes it instead of opening a portal there. Returns whether it was a shrine's. */
  shotAt(hit) { return this.useAt(hit); }

  /** Command. Each frame: wakes the doorway the player walks up to, and puts to sleep those they have left. */
  update() {
    const p = this.g.player.body;
    for (const s of this.list.values()) {
      const [cx, , cz] = s.spec.c, [nx, , nz] = s.spec.n, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (s.awake) { if (d > SLEEP_RANGE) this.sleep(s); }
      else if (d < WAKE_RANGE && dx * nx + dz * nz > 0 && this.portalsFree()) this.wake(s);
    }
  }
}
