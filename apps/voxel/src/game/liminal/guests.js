/**
 * The guests of the Backrooms' pools (the owner's playtest: "the rooftop pool has no people"): quiet people in swimming clothes who stand by the water of the Terror Hotel's pool deck
 * and of the Yellow Rooms' pool halls. They are creatures of mobs.js (kind `pool_guest`, drawn by the people designer with the outfit `pool_guest`), harmless, and they stay in the
 * Backrooms: only the runtimes of the levels that have a pool make them (`GuestPost`), and only near the pool.
 *
 * Behaviour: a guest stands at its spot, turns to face the player who comes within NOTICE_RANGE, shifts its weight now and then, and answers a right click with one line (one line, as the
 * talk style asks: talk/style.js). It does not talk, trade or fight. `GuestPost` makes the guests of a list of spots when the player is near, and takes them out again when the player is far.
 */
import {acquireLook} from "../people/designer.js";
import {makeAppearance} from "../people/appearance.js";
import {isPresent} from "../targeting.js";
import {WINGS, floorY, POOL_STOREYS} from "./levels/hotel/plan.js";
import {toWorld} from "./frame.js";
import {FLOOR, PIECE} from "./layout.js";

/** Blocks within which a guest turns to the player, seconds a guest rests between small steps (least, extra), blocks it may step from its spot. */
const NOTICE_RANGE = 6, REST = [6, 10], HOME_RADIUS = 1;
/** Guests are about as tall as a citizen (the 1.7 block human template). */
const PERSON_SIZE = [0.6, 1.8];
/** The player is this near (blocks) to a spot: its guest is made. Farther than RELEASE_RANGE the guest is taken out again (a pool deck is about 60 blocks across). */
const SPAWN_RANGE = 40, RELEASE_RANGE = 80;
/** A spot on another storey is not near: the most the player's feet may differ in height (blocks) from a spot for it to count. */
const SAME_STOREY = 12;
/** Seconds between two looks at which guests are due. */
const CHECK_EVERY = 1;
/** The one line a guest says (original, in the plain voice of the other Backrooms lines). */
const LINES = ["\"The water is lovely. It is always lovely.\"", "\"Have you been in yet? Nobody ever goes in.\"", "\"We were only going to stay the afternoon.\"", "\"The towels are warm. They are always warm.\""];
/** Where the guests of the hotel's pool deck stand: local (u, v) in the north wing's frame (pool.js): the deck either side of the long pool and beside the diving tower. */
const HOTEL_DECK_SPOTS = [[17, 10], [25, 38], [33, 10], [41, 38], [47, 25]];
/** Where the guests of a pool hall stand: local (u, v) of the piece (pieces.js "pools"): dry deck between the basins and the channel. */
const POOL_HALL_SPOTS = [[20, 12], [20, 30], [41, 20], [6, 22]];

/**
 * Pure function. The appearance record of one guest: an adult in the `pool_guest` outfit, drawn from a seed.
 *
 * @param {string|number} seed - the identity of the guest
 * @returns {object} appearance record (people/appearance.js)
 * @example poolGuestAppearance("a").outfit // "pool_guest"
 * @example poolGuestAppearance("a").key === poolGuestAppearance("a").key // true
 */
export const poolGuestAppearance = seed => makeAppearance({seed: `pool:${seed}`, kind: "pool_guest", template: "human", role: "pool_guest", age: "adult"});

/** Counter that gives every guest of a visit its own seed. */
let made = 0;

const poolGuest = {
  def: {name: "Pool Guest", note: "Stands by the pool in swimming clothes. Quiet, and in no hurry.", size: PERSON_SIZE, health: 40, speed: 1.1, cap: 12, danger: 0, hostile: false, designer: true, drops: [],
    snd: {idle: "bst_person_hurt", hurt: "bst_person_hurt", die: "bst_person_die"},
    interact(mobs, m) { m.lines = (m.lines ?? Math.floor(Math.random() * LINES.length)) + 1; mobs.hooks.say(`Pool guest: ${LINES[m.lines % LINES.length]}`); return true; }},
  model: v => acquireLook(v.appearance, {tool: true}), // the look is given back when the creature goes (mobs.js buildModel: def.designer)
  variant: () => { const a = poolGuestAppearance(made++); return {appearance: a, look: a.key}; },
  ai(a) {
    const {m, dist, toP, face, wanderHome, ctx} = a;
    m.bst ??= {};
    if (m.fleeTimer > 0) a.flee(); // a blow sends the guest off, as it would anyone
    else if (dist < NOTICE_RANGE && isPresent(ctx.player)) { m.state = "greet"; face(toP); }
    else { if (m.state === "greet") m.state = "idle"; wanderHome(HOME_RADIUS, REST); }
    return false; // the generic steering of mobs.js moves the body
  },
  anim(m, c) {
    const {set, swing} = c, sway = Math.sin(m.age * 0.7 + m.id) * 0.05;
    set("legL", swing); set("legR", -swing); set("armL", -swing * 0.8 + sway); set("armR", swing * 0.3 - sway);
    set("head", 0, m.state === "greet" ? Math.sin(m.age * 1.1) * 0.12 : 0);
  },
};

/** Entries for the enemy plug-in table (enemies/index.js spreads SPOOK_ENEMIES, liminal/entities.js). */
export const GUEST_ENEMIES = {pool_guest: poolGuest};

/**
 * Pure function. The world spots [{key, x, y, z}] of the hotel's pool deck guests (feet on the deck, in the middle of the cell).
 *
 * @returns {{key: string, x: number, y: number, z: number}[]}
 * @example hotelDeckSpots().length // 5
 * @example hotelDeckSpots()[0].key // "hotel:17,10"
 */
export function hotelDeckSpots() {
  const {rect, rot} = WINGS.north, y = floorY(POOL_STOREYS[0]) + 1;
  return HOTEL_DECK_SPOTS.map(([u, v]) => { const [x, z] = toWorld(rect, rot, u, v); return {key: `hotel:${u},${v}`, x: x + 0.5, y, z: z + 0.5}; });
}

/**
 * Query. The world spots of the guests of every pool hall in the piece cells round a point (the 3 x 3 cells round the one it is in).
 *
 * @param {object} gen - the Yellow Rooms generator (`plan(x, z)`)
 * @param {number} x @param {number} z - world position
 * @returns {{key: string, x: number, y: number, z: number}[]}
 */
export function poolHallSpots(gen, x, z) {
  const out = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const plan = gen.plan(x + dx * PIECE, z + dz * PIECE);
    if (plan?.piece.id !== "pools") continue;
    for (const [u, v] of POOL_HALL_SPOTS) { const [wx, wz] = toWorld(plan.rect, plan.rot, u, v); out.push({key: `pool:${plan.rect[0]},${plan.rect[1]}:${u},${v}`, x: wx + 0.5, y: FLOOR + 1, z: wz + 0.5}); }
  }
  return out;
}

/**
 * The maker of the guests of one level: every CHECK_EVERY seconds it asks `spotsOf()` for the spots near the player, makes a guest at each spot the player is within SPAWN_RANGE of
 * (once), and takes a guest out when the player is farther than RELEASE_RANGE. Mutates game.mobs (spawn, remove).
 */
export class GuestPost {
  /** @param {object} game - the Game @param {() => {key: string, x: number, y: number, z: number}[]} spotsOf - Query: the spots that may hold a guest now */
  constructor(game, spotsOf) { this.g = game; this.spotsOf = spotsOf; this.guests = new Map(); this.checkIn = 0; }

  /** Command. One game step. */
  update(dt) {
    if ((this.checkIn -= dt) > 0) return;
    this.checkIn = CHECK_EVERY;
    const b = this.g.player.body, mobs = this.g.mobs;
    for (const [key, m] of this.guests) if (m.removed || Math.hypot(m.body.x - b.x, m.body.z - b.z) > RELEASE_RANGE) { if (!m.removed) mobs.remove(m); this.guests.delete(key); }
    for (const s of this.spotsOf()) {
      if (this.guests.has(s.key) || Math.hypot(s.x - b.x, s.z - b.z) > SPAWN_RANGE || Math.abs(s.y - b.y) > SAME_STOREY) continue;
      this.guests.set(s.key, mobs.spawn("pool_guest", s.x, s.y, s.z, {home: [s.x, s.z]}));
    }
  }

  /** Command. Takes every guest out of the world (the level is left). */
  dispose() { for (const m of this.guests.values()) if (!m.removed) this.g.mobs.remove(m); this.guests.clear(); }
}
