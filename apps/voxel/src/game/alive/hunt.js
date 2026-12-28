/**
 * Hunts (living-world plan A4, agents/plans/alive.md). A hungry pack of wild dogs picks a deer near it, stalks it low and slow, rushes
 * when close, and sometimes catches it; the pack eats (heads down), leaves a bone, rests in a heap, and is full for a while. A cat stalks a finch
 * sitting on a perch (alive/perch.js) and pounces; it sometimes catches it. A full predator does not hunt, which keeps numbers down without
 * a kill cap. Owner default (coordinator): predators sometimes kill on screen; cats sometimes catch birds.
 * A pack's hunt lives on its group record (mobs.js `groups`); a lone hunter keeps it on itself.
 */

/** Seconds after a meal before a predator is hungry again ([least, extra random]). */
export const FULL_SECONDS = [180, 120];
/** What each predator hunts, how far it looks for it (blocks), and how often it looks while hungry (seconds). */
const PREY = {dog: "deer", cat: "finch"}, LOOK_RADIUS = {dog: 32, cat: 12}, LOOK_EVERY = 2;
/** Stalking pace (share of its speed); the rush starts this close to the prey (blocks), at this pace, and gives up after RUSH_SECONDS. */
const STALK_PACE = {dog: 0.45, cat: 0.3}, RUSH_AT = {dog: 7, cat: 3}, RUSH_PACE = {dog: 1.95, cat: 2.4}, RUSH_SECONDS = {dog: 5, cat: 1.5};
/** A rush ends in a catch this close to the prey (blocks); a cat's pounce lands with this chance (owner: "sometimes"). */
const CATCH_NEAR = 1.1, CAT_CATCH = 0.35;
/** Prey this far above or below the hunter is out of reach (a finch on a tree top, a deer on a cliff). */
const REACH_UP = 2;
/** Seconds a pack eats, then lies by the bone, and how far from the kill each dog stands (blocks). */
const EAT_SECONDS = 15, REST_SECONDS = 30, EAT_RING = 1.2;
/** While eating, a dog makes a low sound about every GROWL_EVERY seconds at this volume. */
const GROWL_EVERY = 4, GROWL_VOLUME = 0.6;
/** A stalk that has not reached the prey in this many seconds is given up (it walked off, or the way is blocked). */
const STALK_SECONDS = 40;

/**
 * Pure function. Whether a predator is hungry at time `t` (seconds), from when it last ate.
 * @param {number} t @param {number} fullUntil - the time it stops being full
 * @returns {boolean}
 * @example hungry(100, 250) // false
 * @example hungry(300, 250) // true
 */
export const hungry = (t, fullUntil) => t >= fullUntil;

/**
 * Pure function. A hunt record, full until `until` (seconds of mobs time).
 * @param {number} until
 * @returns {{phase: string, until: number, prey: object|null, lookAt: number, at: number[]|null}}
 * @example newHunt(0) // {phase: "full", until: 0, prey: null, lookAt: 0, at: null}  (hungry now)
 */
export const newHunt = until => ({phase: "full", until, prey: null, lookAt: 0, at: null});

/**
 * Pure function. Where dog `i` of `n` stands to eat around a kill at (x, z).
 * @returns {number[]} [x, z]
 * @example eatSpot(0, 0, 0, 2).map(v => +v.toFixed(2)) // [1.2, 0]
 */
export function eatSpot(x, z, i, n) {
  const a = (i / n) * Math.PI * 2;
  return [x + Math.cos(a) * EAT_RING, z + Math.sin(a) * EAT_RING];
}

/**
 * Command. One step of a predator's hunt. Returns true when the hunt drives it this step (the caller's own AI waits), false when it is
 * full or found nothing to hunt. Sets `m.crouch` while stalking, `m.eating` while eating and `m.sitting` while resting (the animations
 * read them; the caller clears them each step).
 * @param {object} ai - the AI context of mobs.js `think` (mobs with its near grid `grid`, m, dt, walk, face)
 * @param {{mobs: object[]}} group - the pack (animals.js groupOf); a lone hunter's own record is used when it has none
 * @returns {boolean}
 */
export function hunt(ai, group) {
  const {mobs, m, walk, face} = ai, b = m.body, t = mobs.time, kind = m.kind;
  const pack = group.mobs.length ? group : (m.ownHunt ??= {mobs: [m]});
  const h = pack.hunt ??= newHunt(t + FULL_SECONDS[0] * Math.random()); // a new pack has eaten some time in the last few minutes
  if (h.phase === "full") {
    if (!hungry(t, h.until) || t < h.lookAt) return false;
    h.lookAt = t + LOOK_EVERY;
    const prey = mobs.grid.nearest(b.x, b.z, LOOK_RADIUS[kind], o => o.kind === PREY[kind] && !o.removed && !o.friend && Math.abs(o.body.y - b.y) < REACH_UP && (kind !== "cat" || o.perched));
    if (!prey) return false;
    h.prey = prey; h.phase = "stalk"; h.until = t + STALK_SECONDS;
  }
  if (h.phase === "eat" && t >= h.until) { h.phase = "rest"; h.until = t + REST_SECONDS; mobs.hooks.drop("bone", 1, h.at[0], b.y + 0.4, h.at[1]); } // fed: a bone is left (once: the phase has changed for the rest of the pack)
  if (h.phase === "rest" && t >= h.until) { h.phase = "full"; h.until = t + FULL_SECONDS[0] + FULL_SECONDS[1] * Math.random(); return false; }
  if (h.phase === "eat" || h.phase === "rest") {
    const [ex, ez] = eatSpot(h.at[0], h.at[1], pack.mobs.indexOf(m), pack.mobs.length), dx = ex - b.x, dz = ez - b.z;
    if (Math.hypot(dx, dz) > EAT_RING / 3) { walk(Math.atan2(-dx, -dz), m.def.speed * STALK_PACE[kind] * 2); return true; }
    face(Math.atan2(-(h.at[0] - b.x), -(h.at[1] - b.z))); walk(m.dir, 0);
    if (h.phase === "rest") { m.sitting = true; return true; }
    m.eating = true;
    if (Math.random() < ai.dt / GROWL_EVERY) mobs.hooks.sound(m.def.snd.idle, b.x, b.y + 0.4, b.z, {volume: GROWL_VOLUME}); // no growl sample yet: a low pant
    return true;
  }
  const prey = h.prey;
  if (!prey || prey.removed || t >= h.until) { h.phase = "full"; h.until = t + LOOK_EVERY; h.prey = null; return false; } // lost it: look again soon
  const p = prey.body, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), toward = Math.atan2(-dx, -dz);
  if (h.phase === "stalk") {
    m.crouch = true;
    walk(toward, m.def.speed * STALK_PACE[kind]);
    if (d < RUSH_AT[kind]) { h.phase = "rush"; h.until = t + RUSH_SECONDS[kind]; if (kind === "dog") startle(prey, m); } // a deer sees the pack come; a cat's pounce is the surprise
    return true;
  }
  walk(toward, m.def.speed * RUSH_PACE[kind]); // the rush
  if (d < CATCH_NEAR && Math.abs(p.y - b.y) < REACH_UP) {
    if (kind === "cat" && Math.random() >= CAT_CATCH) { h.phase = "full"; h.until = t + FULL_SECONDS[0] / 4; h.prey = null; startle(prey, m); return true; } // the bird got away
    h.at = [p.x, p.z];
    mobs.kill(prey, true); // eaten: no drops but the bone after the meal
    if (kind === "cat") { h.phase = "full"; h.until = t + FULL_SECONDS[0] + FULL_SECONDS[1] * Math.random(); h.prey = null; return true; }
    h.phase = "eat"; h.until = t + EAT_SECONDS; h.prey = null;
  }
  return true;
}

/** Command. The prey notices: a deer bolts from the hunter (its herd follows, animals.js herd), a finch's flock lifts (animals.js finch). */
function startle(prey, hunter) {
  if (prey.kind === "finch") { prey.scatter = 2.5; return; }
  prey.fleeTimer = Math.max(prey.fleeTimer, RUSH_SECONDS.dog); prey.fleeFrom = hunter.body;
}
