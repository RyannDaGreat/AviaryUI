/**
 * The brass men of the Clockwork Ruins (deep/biomes/clockwork_ruins.js, game/clockwork/): wound-up guards that stand like statues till you come near.
 *
 *  - brass sentry: stands still while you are far. Within WAKE blocks (or when hit) it winds up with a ratchet, then walks at you and swings an iron fist after a 0.7 s tell.
 *  - clockwork warden: the same, larger, with a longer spring, and a stamp that shakes the floor (jump it). It is called by the vault (game/clockwork/lock.js) when you open it.
 *
 * THE MECHANIC: their spring runs down. After `spring` seconds awake the key stops, the man kneels for `kneel` seconds (the glow dims, the ticks slow and stop) and takes
 * `kneelMult` times the damage; then it winds itself up again if you are still near, or goes back to being a statue when you are far. So the fight has a rhythm:
 * stay out of reach while the key turns, hit hard when it kneels. The tick of the key slows as the spring runs out, so you can hear it coming.
 */
import {blk, deco, pair, limb, entry, go, warn, say, steer, drive, touching, hurtPlayer, power, puff, glowLevel} from "../kit.js";

/**
 * The numbers of the two. Distances in blocks, speeds in blocks per second, times in seconds.
 *  - `wake`: the distance at which a statue starts; `lose`: past this an awake one gives up and stands still; `speed`: its walk at you;
 *  - `spring`: seconds awake before the spring runs down; `kneel`: seconds it kneels; `kneelMult`: the damage it takes meanwhile;
 *  - swing: `reach` (it starts within this), `tell`, `damage`, `knock`, `rest` (seconds before the next);
 *  - stamp (optional): a ring round it that only hurts a player standing on the ground: `radius`, `tell`, `damage`, `every`.
 */
export const CLOCKWORK = {
  brass_sentry: {health: 34, wake: 9, lose: 22, speed: 4.2, spring: 14, kneel: 5, kneelMult: 2, reach: 2.2, tell: 0.7, damage: 4, knock: 6, rest: 1.2, leash: 40},
  clockwork_warden: {health: 150, wake: 16, lose: 40, speed: 3.2, spring: 24, kneel: 4.5, kneelMult: 2.2, reach: 3.2, tell: 0.9, damage: 7, knock: 9, rest: 1.5, leash: 60,
    stamp: {radius: 4.6, tell: 1, damage: 6, every: 6}},
};

/** The tick of the key comes this many seconds apart at full spring, and this many when the spring is nearly out. */
const TICK_FAST = 0.35, TICK_SLOW = 1.4;
/** Glow of the eyes and the key: awake, at the end of the spring (it fades in between), and kneeling or still. */
const GLOW_AWAKE = 1.5, GLOW_LOW = 0.5, GLOW_OFF = 0.1;
/** The kneel bends the legs by KNEEL_LEG (radians), tips the head by KNEEL_HEAD (radians) and lowers the body by KNEEL_DROP blocks (times KNEEL_BIG for a tall one). */
const KNEEL_LEG = 1.3, KNEEL_HEAD = 0.7, KNEEL_DROP = 0.55, KNEEL_BIG = 1.8;
/** A man with more health than this counts as tall (the warden) for the kneel drop. */
const TALL_HEALTH = 100;
/** Seconds of the wake-up ratchet before it walks. */
const WIND_TIME = 0.9;
/** How far (blocks) above its feet the player may be and still be seen (a man on a gear far above is not hunted). */
const SEE_UP = 5;
/** Particle colour (linear rgb) of steam puffed from a waking man, and of dust from the stamp. */
const STEAM = [0.85, 0.85, 0.88], DUST = [0.6, 0.55, 0.5];

/* ---------- pure rules ---------- */

/**
 * Pure function. Seconds between two ticks of the key: quick with a full spring, slow with an almost empty one.
 *
 * @param {number} share - the spring left, 0 to 1
 * @returns {number}
 * @example tickGap(1) // 0.35
 * @example tickGap(0) // 1.4
 * @example tickGap(0.5) // 0.875
 */
export const tickGap = share => TICK_SLOW + (TICK_FAST - TICK_SLOW) * Math.max(0, Math.min(1, share));

/**
 * Pure function. The damage a brass man takes: more while it kneels.
 *
 * @param {number} amount @param {boolean} kneeling @param {number} mult - `kneelMult`
 * @returns {number}
 * @example kneelDamage(5, false, 2) // 5
 * @example kneelDamage(5, true, 2) // 10
 */
export const kneelDamage = (amount, kneeling, mult) => kneeling ? amount * mult : amount;

/**
 * Pure function. The glow level of a brass man: still or kneeling is dim, awake is bright and fades as the spring runs out.
 *
 * @param {string} state @param {number} share - the spring left, 0 to 1
 * @returns {number}
 * @example glowOf("kneel", 0) // 0.1
 * @example glowOf("chase", 1) // 1.5
 * @example glowOf("chase", 0) // 0.5
 */
export const glowOf = (state, share) => state === "kneel" || state === "still" ? GLOW_OFF : GLOW_LOW + (GLOW_AWAKE - GLOW_LOW) * Math.max(0, Math.min(1, share));

/* ---------- the AI ---------- */

/**
 * Command. One step of a brass man. States: "still" (a statue), "wind" (the ratchet, then it moves), "chase", "tell" then "swing" then "rest", "qtell" then "quake" (stamp, only with `T.stamp`),
 * "kneel" (spring out). Mutates the creature's state, timer, `bst` (spring seconds `S.spring`, tick clock `S.tick`) and may hurt the player.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry) @param {typeof CLOCKWORK.brass_sentry} T - its numbers @param {string} tag - the kind (for the hit's name)
 */
export function clockAi(a, T, tag) {
  const {m, toP, dt} = a, b = m.body, S = m.bst, p = a.ctx.player;
  const see = !p.dead && p.y - b.y < SEE_UP && p.y - b.y > -SEE_UP;
  if (m.state === "idle" || m.state === "walk" || !m.state) m.state = "still";
  if (m.state === "still") {
    steer(a, 0, 0, {face: false});
    if (see && (a.dist < T.wake || m.provoked > 0)) { go(m, "wind", WIND_TIME); S.spring = T.spring; S.tick = 0; say(a, "ug_clock_wake"); puff(a, STEAM, 10, 1.2, 0.12, 0.7, -0.2, 0.6); }
    return drive(a, {});
  }
  if (m.state === "kneel") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) {
      if (see && a.dist < T.lose) { go(m, "wind", WIND_TIME); S.spring = T.spring; say(a, "ug_clock_wake"); puff(a, STEAM, 10, 1.2, 0.12, 0.7, -0.2, 0.6); }
      else go(m, "still", 1);
    }
    return drive(a, {});
  }
  // awake: the spring runs down and the key ticks slower
  S.spring -= dt; S.tick -= dt;
  const share = Math.max(0, S.spring / T.spring);
  if (S.tick <= 0 && m.state !== "wind") { S.tick = tickGap(share); say(a, "ug_clock_tick"); }
  if (S.spring <= 0) { go(m, "kneel", T.kneel); say(a, "ug_clock_down"); puff(a, STEAM, 16, 1.4, 0.14, 0.9, -0.3, 0.6); return drive(a, {}); }
  if (m.state === "wind") { a.face(toP); steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "chase", 1); return drive(a, {}); }
  if (m.state === "tell") {
    a.face(toP); steer(a, toP, 0, {face: false});
    if (m.timer <= 0) {
      go(m, "swing", 0.3); say(a, "ug_clock_clang");
      if (touching(a, b.w / 2 + T.reach, 1.8)) hurtPlayer(a, T.damage * power(m), T.knock, tag);
    }
  } else if (m.state === "swing") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "rest", T.rest); }
  else if (m.state === "qtell") {
    a.face(toP); steer(a, toP, 0, {face: false});
    if (m.timer <= 0) {
      const Q = T.stamp; go(m, "quake", 0.4); say(a, "ug_gear_clunk"); puff(a, DUST, 36, Q.radius, 0.18, 1, 1, 0.05);
      if (!p.dead && a.dist < Q.radius && p.onGround) hurtPlayer(a, Q.damage * power(m), T.knock, tag);
    }
  } else if (m.state === "quake") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "rest", T.rest); }
  else if (m.state === "rest") { steer(a, toP, 0); if (m.timer <= 0) go(m, "chase", 1); }
  else if (see && a.dist < T.lose) { // chase
    m.state = "chase";
    if (T.stamp) S.stampT = (S.stampT ?? 0) - dt;
    if (touching(a, b.w / 2 + T.reach, 1.8)) { go(m, "tell", T.tell); warn(m, T.tell); say(a, "ug_clock_tick"); }
    else if (T.stamp && a.dist < T.stamp.radius && S.stampT <= 0) { S.stampT = T.stamp.every; go(m, "qtell", T.stamp.tell); warn(m, T.stamp.tell); say(a, "ug_clock_wake"); }
    else steer(a, toP, T.speed);
  } else go(m, "kneel", T.kneel * 0.5); // lost you: it stops where it is and the spring is let down
  return drive(a, {});
}

/* ---------- models ---------- */

const BRASS = "#b8893a", BRASS_DARK = "#7a5a28", IRON = "#4a4a52", EYE = "#ffb347", KEY = "#d9b25a";

/**
 * Pure function. The parts of a brass man, every size and place multiplied by `k` (1 for the sentry, bigger for the warden).
 *
 * @param {number} k - scale
 * @returns {object[]} parts, parent first (bestiary/kit.js)
 * @example automaton(1).length > 10 // true
 */
export function automaton(k) {
  const s = v => v.map(x => x * k);
  return [
    blk("pelvis", "root", s([0.6, 0.34, 0.4]), s([0, 1.05, 0]), IRON),
    blk("chest", "pelvis", s([0.86, 0.8, 0.5]), s([0, 0.58, 0]), BRASS),
    deco("plate", "chest", s([0.7, 0.34, 0.06]), s([0, 0.1, -0.27]), BRASS_DARK),
    deco("dial", "chest", s([0.22, 0.22, 0.05]), s([0, 0.08, -0.3]), EYE, {glow: true}),
    deco("bandA", "chest", s([0.9, 0.08, 0.54]), s([0, -0.25, 0]), IRON),
    blk("head", "chest", s([0.48, 0.42, 0.44]), s([0, 0.62, -0.02]), BRASS),
    deco("visor", "head", s([0.42, 0.1, 0.06]), s([0, 0.04, -0.23]), IRON),
    ...pair("eye", "head", s([0.1, 0.06, 0.05]), s([0.1, 0.04, -0.25]), EYE, {glow: true}),
    deco("rivet", "head", s([0.08, 0.08, 0.08]), s([0, 0.25, 0]), IRON),
    deco("stem", "chest", s([0.08, 0.08, 0.3]), s([0, 0.15, 0.4]), IRON),
    deco("key", "chest", s([0.62, 0.3, 0.06]), s([0, 0.15, 0.58]), KEY, {glow: true}),
    limb("armL", "chest", s([0.24, 1.0, 0.26]), s([-0.56, 0.3, 0]), BRASS), limb("armR", "chest", s([0.24, 1.0, 0.26]), s([0.56, 0.3, 0]), BRASS),
    deco("fistL", "armL", s([0.36, 0.34, 0.36]), s([0, -1.05, 0]), IRON), deco("fistR", "armR", s([0.36, 0.34, 0.36]), s([0, -1.05, 0]), IRON),
    limb("legL", "root", s([0.26, 1.05, 0.3]), s([-0.2, 1.05, 0]), BRASS_DARK), limb("legR", "root", s([0.26, 1.05, 0.3]), s([0.2, 1.05, 0]), BRASS_DARK),
  ];
}

/**
 * Command. The pose of a brass man each frame: a statue stands stiff; awake it walks and its key turns; the swing and the stamp raise both arms in the tell; kneeling it bends down.
 * The glow follows the spring (`glowOf`).
 */
function pose(m, {set, g, P}, T) {
  const S = m.bst, share = S.spring === undefined ? 0 : Math.max(0, S.spring / T.spring), kneel = m.state === "kneel", still = m.state === "still";
  const walk = Math.sin(m.phase * 1.2) * Math.min(0.7, m.speedNow * 0.25), tell = m.state === "tell" || m.state === "qtell";
  set("legL", kneel ? -KNEEL_LEG : walk); set("legR", kneel ? -KNEEL_LEG : -walk);
  set("armL", tell ? -2.8 : m.state === "swing" || m.state === "quake" ? 0.6 : kneel ? 0.5 : -walk * 0.6);
  set("armR", tell ? -2.8 : m.state === "swing" || m.state === "quake" ? 0.6 : kneel ? 0.5 : walk * 0.6);
  set("head", kneel ? KNEEL_HEAD : 0);
  if (kneel) g.position.y -= KNEEL_DROP * (T.health > TALL_HEALTH ? KNEEL_BIG : 1);
  g.rotation.x = m.state === "swing" ? 0.2 : 0;
  glowLevel(m, glowOf(m.state, share));
  if (P.key) P.key.rotation.z = still || kneel ? P.key.rotation.z : m.age * 6 * (0.3 + share);
}

const brass_sentry = entry("brass_sentry", {
  def: {name: "Brass Sentry", note: "A wind-up guard. It runs down: hit it when it kneels.", size: [0.9, 2.2], health: CLOCKWORK.brass_sentry.health, speed: CLOCKWORK.brass_sentry.speed, hostile: true, danger: 3, cap: 6,
    weight: 0.3, leash: CLOCKWORK.brass_sentry.leash, blood: [0.8, 0.6, 0.25],
    drops: [["iron_ingot", 1, 2, 0.8], ["gnome_coin", 1, 4, 0.7], ["glow_dust", 1, 2, 0.3]], snd: {idle: "ug_clock_tick", hurt: "ug_clock_clang", die: "bst_die_big"}},
  model: () => automaton(1),
  ai: a => clockAi(a, CLOCKWORK.brass_sentry, "brass_sentry"),
  hurt: (m, amount) => kneelDamage(amount, m.state === "kneel", CLOCKWORK.brass_sentry.kneelMult),
  anim: (m, pose_) => pose(m, pose_, CLOCKWORK.brass_sentry),
});

const clockwork_warden = entry("clockwork_warden", {
  def: {name: "Clockwork Warden", note: "A huge brass vault guard. It runs down. Jump its stamp.", size: [1.6, 3.9], health: CLOCKWORK.clockwork_warden.health, speed: CLOCKWORK.clockwork_warden.speed, hostile: true, danger: 4, cap: 1,
    weight: 0, leash: CLOCKWORK.clockwork_warden.leash, blood: [0.8, 0.6, 0.25],
    drops: [["iron_ingot", 3, 6, 1], ["copper_ingot", 2, 4, 0.8], ["gnome_coin", 10, 20, 1], ["plate_scrap", 2, 4, 0.7], ["iron_link", 2, 4, 0.6]], snd: {idle: "ug_clock_tick", hurt: "ug_clock_clang", die: "bst_die_big"}},
  model: () => automaton(1.75),
  ai: a => clockAi(a, CLOCKWORK.clockwork_warden, "clockwork_warden"),
  hurt: (m, amount) => kneelDamage(amount, m.state === "kneel", CLOCKWORK.clockwork_warden.kneelMult),
  anim: (m, pose_) => pose(m, pose_, CLOCKWORK.clockwork_warden),
});

export const CLOCKWORK_KINDS = {brass_sentry, clockwork_warden};
