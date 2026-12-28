/**
 * Creatures notice each other and hear loud things (living-world plan A2, agents/plans/alive.md).
 *
 * The reaction table is data: a row {watcher, seen, within, act, chance, cooldown, hold} says that a creature of a `watcher` kind that sees
 * (or hears) `seen` within `within` blocks does `act` with this chance, at most once per `cooldown` seconds. New kinds join by adding rows.
 *   seen: "hostile" (a hostile creature that is not a friend), "fleeing" (a herd animal running from something: the snort spreads across
 *         kinds), "loud" (a sound on the hearing bus: shots, blasts), or a kind name.
 *   act:  "flee" (runs from it), "look" (stops and faces it for `hold` seconds), "scatter" (a flock lifts off), "bark" (a dog barks once
 *         and looks).
 * Each creature checks its rows every REACT_PERIOD seconds (staggered by id), inside the creature time budget. Loud sounds go on the
 * hearing bus once (game.sound posts every sound named in LOUD); a creature in range hears it after its own small delay, so heads turn one
 * by one, not all in the same frame.
 */
import {UNDERGROUND_REACTIONS, UNDERGROUND_LOUD} from "../bestiary/underground/reactions.js";

/** Seconds between two reaction checks of one creature. */
export const REACT_PERIOD = 0.4;
/** Creatures' first checks fall in this many slots across the period (by id), so they do not all check in the same frame. */
const REACT_STAGGER = 7;
/** A creature hears a sound this many seconds late at the most (its own delay, from its id), plus the sound's travel time. */
const HEAR_DELAY = 0.5;
/** Blocks per second sound travels in the world (as audio.js SPEED_OF_SOUND). */
const SOUND_SPEED = 343;
/** Seconds a sound stays on the hearing bus. */
const HEAR_KEEP = 2;
/** Seconds a fled creature keeps running after its last reason. */
const FLEE_SECONDS = 2.5;
/** Herd kinds: they flee from hunters and catch each other's panic. */
const HERD = ["sheep", "goat", "horse", "deer", "fluffback"];

/** Sounds loud enough for creatures to hear, and how far (blocks): guns, blasts, cannons. Named as in audio.js / sfx/. */
export const LOUD = {
  explosion: 64, explosion_small: 40, tank_fire: 72,
  gun_pebble: 24, gun_popper: 32, gun_bolt: 28, gun_cannon: 56, gun_frost: 20, gun_zap: 24,
  mil_pistol: 40, mil_revolver: 44, mil_rifle: 56, mil_shotgun: 48, mil_smg: 40, mil_sniper: 64, mil_rocket: 48, mil_thump: 40,
  ars_mortar: 40, ars_lance: 30,
  ug_worm_rumble: 36, // the dune worm's tell (bestiary/underground/ash.js)
  ...UNDERGROUND_LOUD,
};

/** The reaction table (see the top of this file). */
export const REACTIONS = [
  {watcher: HERD, seen: "hostile", within: 12, act: "flee", chance: 1, cooldown: 1},
  {watcher: [...HERD, "finch"], seen: "fleeing", within: 10, act: "flee", chance: 0.8, cooldown: 2},
  {watcher: HERD, seen: "loud", within: 18, act: "flee", chance: 1, cooldown: 1},
  {watcher: [...HERD, "gnome", "dog", "cat"], seen: "loud", within: 80, act: "look", chance: 1, cooldown: 3, hold: 1.6},
  {watcher: ["finch"], seen: "loud", within: 80, act: "scatter", chance: 1, cooldown: 2},
  {watcher: ["dog"], seen: "hostile", within: 12, act: "bark", chance: 0.6, cooldown: 8, hold: 1.2},
  {watcher: ["cat", "gnome"], seen: "hostile", within: 8, act: "flee", chance: 1, cooldown: 2},
  {watcher: ["zebra", "giraffe", "meerkat", "flamingo"], seen: "lion", within: 12, act: "flee", chance: 1, cooldown: 2}, // the savanna herds keep away from lions (bestiary/savanna.js)
  // the common animals (bestiary/farm.js, wild.js, birds.js): prey runs from the fox, everything small runs from wolves, farm herds from hostiles and bangs, birds lift off
  {watcher: ["rabbit", "chicken", "mouse", "duck"], seen: "fox", within: 9, act: "flee", chance: 1, cooldown: 2},
  {watcher: ["cow", "ox", "pig", "llama", "rabbit", "chicken", "mouse", "duck", "fox"], seen: "wolf", within: 14, act: "flee", chance: 1, cooldown: 2},
  {watcher: ["cow", "ox", "pig", "llama", "chicken", "rabbit", "fox"], seen: "bear", within: 12, act: "flee", chance: 1, cooldown: 2},
  {watcher: ["cow", "ox", "pig", "llama", "chicken", "rabbit", "mouse"], seen: "hostile", within: 12, act: "flee", chance: 1, cooldown: 1},
  {watcher: ["cow", "ox", "pig", "llama", "chicken", "rabbit", "mouse", "frog"], seen: "loud", within: 20, act: "flee", chance: 1, cooldown: 1},
  {watcher: ["cow", "ox", "pig", "llama"], seen: "fleeing", within: 10, act: "flee", chance: 0.8, cooldown: 2},
  {watcher: ["crow", "gull", "duck"], seen: "loud", within: 60, act: "scatter", chance: 1, cooldown: 2},
  // the Ash Dunes (bestiary/underground/ash.js): the oxen bolt from a rumble and from the dune worm
  {watcher: ["ash_ox"], seen: "loud", within: 36, act: "flee", chance: 1, cooldown: 1},
  {watcher: ["ash_ox"], seen: "dune_worm", within: 8, act: "flee", chance: 1, cooldown: 2},
  // the Lava Delta (bestiary/underground/delta.js): the school scatters from an eel
  {watcher: ["fire_minnow"], seen: "magma_eel", within: 10, act: "flee", chance: 1, cooldown: 1},
  ...UNDERGROUND_REACTIONS, // the later underground biomes keep their rows in bestiary/underground/reactions.js
];

/** Tests per `seen` value for creatures on the grid (a constant each, so no closure is made per check). */
const SEEN = {
  hostile: o => !!o.def.hostile && !o.friend && !o.removed,
  fleeing: o => o.fleeTimer > FLEE_SECONDS / 2 && HERD.includes(o.kind) && !!o.fleeFrom,
};
const kindTests = new Map();
/** Query. The grid test of a `seen` value (a kind name becomes a kind test, made once). */
const testOf = seen => SEEN[seen] ?? (kindTests.get(seen) ?? kindTests.set(seen, o => o.kind === seen && !o.removed).get(seen));

/**
 * Pure function. The reaction rows of each watcher kind.
 * @param {object[]} rows
 * @returns {Map<string, object[]>}
 * @example rowsByKind([{watcher: ["a", "b"], seen: "loud"}]).get("b").length // 1
 */
export function rowsByKind(rows) {
  const by = new Map();
  for (const r of rows) for (const k of r.watcher) { if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  return by;
}
const BY_KIND = rowsByKind(REACTIONS);

/**
 * Pure function. A creature's own hearing delay (seconds): its id spread over 0..HEAR_DELAY, plus the time the sound takes to reach it.
 * @param {number} id @param {number} distance - blocks
 * @returns {number}
 * @example hearDelay(0, 0) // 0
 * @example hearDelay(7, 343).toFixed(2) // "1.16" (0.16 s its own, 1 s on the way)
 */
export const hearDelay = (id, distance) => ((id * 0.618034) % 1) * HEAR_DELAY + distance / SOUND_SPEED;

export class HearingBus {
  constructor() { this.events = []; }

  /** Command. A loud sound at a place (radius: how far it carries) at time t. */
  post(name, x, y, z, radius, t) {
    this.events = this.events.filter(e => t - e.t < HEAR_KEEP);
    this.events.push({name, x, y, z, radius, t});
  }
}

/**
 * Command. One reaction check of a creature, run from mobs.js `think` before its own AI. Sets flee (`fleeTimer`, `fleeFrom`), look
 * (`look` = {x, z, until}), scatter or barks, from its rows and what it heard. Returns true while it stands looking (its AI is skipped).
 * @param {object} mobs - the manager (`grid` (alive/near.js), `hearing` bus, `time`, `hooks`)
 * @param {object} m - the creature
 * @returns {boolean}
 */
export function react(mobs, m) {
  const rows = BY_KIND.get(m.kind);
  if (!rows || m.friend || m.buddy) return false;
  const now = mobs.time, b = m.body;
  if (m.fleeTimer <= 0) m.fleeFrom = null;
  if (m.reactAt < 0) m.reactAt = now + (m.id % REACT_STAGGER) * REACT_PERIOD / REACT_STAGGER; // first check: spread creatures over the period
  if (now >= m.reactAt) {
    m.reactAt = now + REACT_PERIOD;
    for (const e of mobs.hearing.events) { // hear: note the newest loud sound in range; it lands after this creature's own delay
      if (e.t <= m.heardT) continue;
      const dx = e.x - b.x, dy = e.y - b.y, dz = e.z - b.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); // not Math.hypot: it allocates in V8
      if (d > e.radius) continue;
      m.heardT = e.t; m.heard = {x: e.x, z: e.z, d, name: e.name, at: e.t + hearDelay(m.id, d)};
    }
    for (const r of rows) {
      if (r.seen === "loud" || now < (m.cool[rowKey(r)] ?? 0)) continue;
      const o = mobs.grid.nearest(b.x, b.z, r.within, testOf(r.seen), m);
      if (o && Math.random() < r.chance) { act(mobs, m, r, r.seen === "fleeing" ? o.fleeFrom : o.body); m.cool[rowKey(r)] = now + r.cooldown; }
    }
  }
  const h = m.heard;
  if (h && now >= h.at) { // the sound arrives: the loud rows, nearest first in the table order
    m.heard = null;
    for (const r of rows) if (r.seen === "loud" && h.d <= r.within && now >= (m.cool[rowKey(r)] ?? 0) && Math.random() < r.chance) { act(mobs, m, r, h); m.cool[rowKey(r)] = now + r.cooldown; break; }
  }
  if (m.look && (now >= m.look.until || m.fleeTimer > 0)) m.look = null;
  return !!m.look;
}

/** Query. The cooldown key of a row (its index in the table). */
const rowKey = r => r.key;
REACTIONS.forEach((r, i) => { r.key = i; });

/** Query. Whether a soldier gnome is at war (it has a foe or is angry at the player, alive/soldiers.js): it keeps to its fight and does not stop to look at a gunshot. */
const atWar = m => m.soldier && (m.angry > 0 || !!m.guardFoe);

/** Command. Does a row's act toward a point {x, z}. */
function act(mobs, m, r, at) {
  const b = m.body;
  if (r.act === "flee") { if (m.soldier) return; m.fleeTimer = Math.max(m.fleeTimer, FLEE_SECONDS); m.fleeFrom = {x: at.x, z: at.z}; m.look = null; }
  else if (r.act === "look") { if (m.fleeTimer <= 0 && !atWar(m)) m.look = {x: at.x, z: at.z, until: mobs.time + r.hold}; }
  else if (r.act === "scatter") m.scatter = FLEE_SECONDS;
  else if (r.act === "bark") {
    m.look = {x: at.x, z: at.z, until: mobs.time + r.hold}; m.bark = 0.25;
    mobs.hooks.sound("mob_dog_bark", b.x, b.y + 0.5, b.z, {volume: 0.8});
  } else throw new Error(`reactions: unknown act ${r.act}`);
}
