/**
 * Mini-bosses of the nook lairs (owner msg 293, batch 2: "a few mini-bosses guarding rare treasure"). A lair is a hoard chest on the floor of a nook with bones round it
 * (deep/biomes/lairs.js); while you are near one, the nook's spawns now and then bring its keeper. Three keepers, one skeleton of an AI (`keeperAi`) with their own numbers:
 *
 *  - bone warden (Ossuary, Fossil Gallery, Buried Halls): a tall frame of fused bone. Slams the ground round it after a tell, and charges in a straight line.
 *  - silk matron (Silk Warren): a big dark spider. Slams, and leaps at you from a distance, landing hard.
 *  - slagheart (Magma Chamber): a hulk of slag with a glowing heart. A wide, slow slam.
 *
 * Each one has two attacks, both with a tell you can read, and one change at half health: it gets faster, rests less and calls its helpers once.
 * They stay near the chest (`leash`) and give up when you leave. Slow to kill by design (a lot of health), each hit on you is a few seconds apart.
 */
import {spiderParts, animSpider, MATRON_LOOK, MATRON_SCALE} from "./spiders.js";
import {blk, deco, pair, limb, entry, shootAtPlayer, go, warn, steer, drive, wander, heading, touching, hurtPlayer, say, power, puff} from "../kit.js";

/* ---------- numbers ---------- */

/**
 * The keepers' numbers. Distances in blocks, speeds in blocks per second, times in seconds.
 *  - `sight`: how far it sees you; `leash`: how far from its home it follows; `speed`: its walk at you;
 *  - slam: `slamReach` (how near you must be for it to start), `slamRadius` (the circle round it that hurts), `tell`, `damage`, `knock`;
 *  - lunge (a charge on the ground, or a leap when `leapUp` > 0): `lungeMin` and `lungeMax` (the range it is used from), `lungeTell`, `lungeSpeed`, `lungeTime`, `leapUp`, `lungeDamage`;
 *  - spit (optional, `spit`): a ball of silk shot at you from `min` to `max` blocks away after a `tell`, `every` seconds apart; it does `damage` and slows you for a few seconds (combat.js look `web_spit`): `speed`, `from` (share of its height it leaves from);
 *  - quake (optional, `quake`): a shock ring round it that only hurts a player standing on the ground (jump it): `radius`, `tell`, `damage`, `every` (seconds between two);
 *  - `rest`: seconds between attacks; `angry`: the health share at which it changes (faster by `rage`, rests `rage` times as long, and calls `adds` once).
 */
export const KEEPER = {
  bone_warden: {sight: 16, leash: 24, speed: 2.2, slamReach: 2.6, slamRadius: 3.2, tell: 0.9, damage: 7, knock: 8, lungeMin: 5, lungeMax: 11, lungeTell: 0.8, lungeSpeed: 9, lungeTime: 0.6, leapUp: 0, lungeDamage: 8,
    rest: 1.8, angry: 0.5, rage: 0.65, adds: ["cave_crawler", 2]},
  silk_matron: {sight: 28, leash: 30, speed: 3.2, slamReach: 4.2, slamRadius: 4.6, tell: 0.8, damage: 6, knock: 7, lungeMin: 6, lungeMax: 16, lungeTell: 0.8, lungeSpeed: 11, lungeTime: 0.8, leapUp: 8, lungeDamage: 8,
    rest: 1.5, angry: 0.5, rage: 0.65, adds: ["spiderling", 6], call: "ug_matron_screech", spit: {min: 8, max: 26, tell: 0.9, every: 4.5, speed: 17, damage: 2, from: 0.6}},
  slagheart: {sight: 16, leash: 20, speed: 1.7, slamReach: 3.2, slamRadius: 4.4, tell: 1.2, damage: 9, knock: 10, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0, lungeDamage: 0,
    rest: 2.2, angry: 0.5, rage: 0.6, adds: ["mite", 3]},
};

const BONE = "#d8cfb4", BONE_DARK = "#a89c80", CLOTH = "#4a3a2a", ICE_EYE = "#7fe0ff";
/** The gravity of a ball of silk in flight (blocks per second squared): low, so it flies nearly straight. */
const SPIT_GRAVITY = 4;
const SLAG = "#3a2a2a", SLAG_PLATE = "#52403a", EMBER = "#ff6a1a";

/* ---------- the shared AI ---------- */

/**
 * Pure function. Whether a keeper is past the health share where it changes. @example angry(40, 100, 0.5) // true @example angry(80, 100, 0.5) // false
 */
export const angry = (health, full, share) => health <= full * share;

/**
 * Command. One step of a keeper. States: "idle" and "walk" (round its home), "chase", "tell" then "slam", "ltell" then "lunge", "rest". It chooses between the attacks by distance:
 * a slam when you are within `slamReach`, a lunge when you are between `lungeMin` and `lungeMax`, a quake (states "qtell", "quake") when it has one and you are inside its radius, else it walks at you. At half health it calls its helpers (once) and speeds up.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry) @param {typeof KEEPER.bone_warden} T - its numbers @param {string} tag - the kind (for the hit's name)
 */
export function keeperAi(a, T, tag) {
  const {m, toP, dt} = a, b = m.body, S = m.bst, p = a.ctx.player;
  const home = m.home ? Math.hypot(b.x - m.home[0], b.z - m.home[1]) : 0, seen = a.dist < T.sight && !p.dead && home < T.leash;
  const rage = angry(m.health, m.def.health, T.angry);
  if (rage && !S.raged) { // the change at half health: a roar, a ring of dust, the helpers come
    S.raged = true; say(a, T.call ?? "foe_roar"); puff(a, [0.6, 0.55, 0.5], 24, 4, 0.16, 1, 0, 0.4);
    const [kind, n] = T.adds;
    for (let i = 0; i < n; i++) { const t = Math.random() * 2 * Math.PI, x = b.x + Math.cos(t) * 2.5, z = b.z + Math.sin(t) * 2.5; a.mobs.spawn(kind, x, b.y, z, {home: [x, z]}); }
  }
  const quick = rage ? 1 / T.rage : 1, wait = rage ? T.rage : 1;
  if (m.state === "tell") {
    a.face(toP); steer(a, toP, 0, {face: false});
    if (m.timer <= 0) {
      go(m, "slam", 0.25); S.hit = false; say(a, "foe_crack");
      puff(a, [0.55, 0.5, 0.45], 18, 3.2, 0.14, 0.7, 2, 0.05);
      if (!S.hit && !p.dead && touching(a, b.w / 2 + T.slamRadius, 1.6)) { S.hit = true; hurtPlayer(a, T.damage * power(m), T.knock, tag); }
    }
  } else if (m.state === "slam") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "rest", T.rest * wait); }
  else if (m.state === "ltell") {
    a.face(toP); steer(a, toP, 0, {face: false}); S.dir = toP;
    if (m.timer <= 0) { go(m, "lunge", T.lungeTime); S.hit = false; say(a, "foe_lunge"); b.vy = T.leapUp; if (T.leapUp) b.onGround = false; }
  } else if (m.state === "lunge") {
    b.vx = -Math.sin(S.dir) * T.lungeSpeed * quick; b.vz = -Math.cos(S.dir) * T.lungeSpeed * quick; // set outright: in the air the walk's acceleration is too slow for a leap
    if (!S.hit && touching(a, b.w / 2 + 1.2, 2)) { S.hit = true; hurtPlayer(a, T.lungeDamage * power(m), T.knock, tag); }
    if (m.timer <= 0) { go(m, "rest", T.rest * wait); if (T.leapUp) puff(a, [0.55, 0.5, 0.45], 14, 3, 0.12, 0.6, 2, 0.05); }
  } else if (m.state === "stell") {
    a.face(toP); steer(a, toP, 0, {face: false});
    if (m.timer <= 0) {
      const Sp = T.spit; go(m, "spit", 0.4); say(a, "foe_lunge");
      shootAtPlayer(a, {from: [b.x, b.y + b.h * Sp.from, b.z], speed: Sp.speed, damage: Sp.damage * power(m), look: Sp.look ?? "web_spit", gravity: SPIT_GRAVITY});
    }
  } else if (m.state === "spit") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "rest", T.rest * wait); }
  else if (m.state === "qtell") {
    a.face(toP); steer(a, toP, 0, {face: false});
    if (m.timer <= 0) {
      const Q = T.quake; go(m, "quake", 0.4); say(a, "foe_crack"); puff(a, [0.6, 0.55, 0.5], 40, Q.radius, 0.18, 1, 1, 0.05);
      if (!p.dead && a.dist < Q.radius && p.onGround) hurtPlayer(a, Q.damage * power(m), T.knock, tag);
    }
  } else if (m.state === "quake") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "rest", T.rest * wait); }
  else if (m.state === "rest") { steer(a, toP, 0); if (m.timer <= 0) go(m, "idle", 0.3); }
  else if (seen || m.provoked > 0) {
    m.state = "chase"; S.lungeT = (S.lungeT ?? 0) - dt;
    if (touching(a, b.w / 2 + T.slamReach, 1.6) && m.cooldown <= 0) { m.cooldown = T.rest * wait; go(m, "tell", T.tell * wait); warn(m, T.tell * wait); say(a, "foe_hiss"); }
    else if (T.quake && a.dist < T.quake.radius && (S.quakeT = (S.quakeT ?? 0) - dt) <= 0 && m.cooldown <= 0) { S.quakeT = T.quake.every * wait; m.cooldown = T.rest * wait; go(m, "qtell", T.quake.tell * wait); warn(m, T.quake.tell * wait); say(a, "foe_roar"); }
    else if (T.spit && a.dist > T.spit.min && a.dist < T.spit.max && (S.spitT = (S.spitT ?? 0) - dt) <= 0 && m.cooldown <= 0) { S.spitT = T.spit.every * wait; m.cooldown = T.rest * wait; go(m, "stell", T.spit.tell * wait); warn(m, T.spit.tell * wait); say(a, "foe_hiss"); }
    else if (T.lungeMax && a.dist > T.lungeMin && a.dist < T.lungeMax && S.lungeT <= 0 && m.cooldown <= 0) { S.lungeT = T.rest * 2 * wait; go(m, "ltell", T.lungeTell * wait); warn(m, T.lungeTell * wait); say(a, "foe_hiss"); }
    else steer(a, toP, T.speed * quick);
  } else {
    if (m.state === "chase") go(m, "idle", 1);
    if (home > T.leash / 4 && m.home) { go(m, "walk", 1); m.dir = heading(m.home[0] - b.x, m.home[1] - b.z); steer(a, m.dir, T.speed * 0.5); }
    else wander(a, T.leash / 4, T.speed * 0.4);
  }
  return drive(a, {});
}

/* ---------- bone warden ---------- */

const bone_warden = entry("bone_warden", {
  def: {name: "Bone Warden", note: "A tall frame of fused bone. It guards a hoard.", size: [1.2, 2.9], health: 110, speed: KEEPER.bone_warden.speed, hostile: true, danger: 4, cap: 1,
    weight: 0.1, leash: KEEPER.bone_warden.leash, blood: [0.8, 0.76, 0.66],
    drops: [["bone", 3, 6, 1], ["gnome_coin", 8, 16, 1], ["vampire_fang", 1, 2, 0.4]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", [0.8, 0.4, 0.5], [0, 1.25, 0], BONE_DARK),
    blk("chest", "pelvis", [1.1, 0.9, 0.6], [0, 0.65, 0], BONE),
    deco("ribs", "chest", [1.16, 0.5, 0.5], [0, 0.0, 0], BONE_DARK),
    deco("cloth", "pelvis", [0.86, 0.36, 0.56], [0, -0.2, 0], CLOTH),
    blk("skull", "chest", [0.56, 0.5, 0.54], [0, 0.72, -0.04], BONE),
    ...pair("eye", "skull", [0.12, 0.1, 0.06], [0.14, 0.04, -0.28], ICE_EYE, {glow: true}),
    ...pair("horn", "skull", [0.1, 0.5, 0.1], [0.3, 0.38, 0], BONE_DARK),
    limb("armL", "chest", [0.28, 1.3, 0.28], [-0.72, 0.35, 0], BONE), limb("armR", "chest", [0.28, 1.3, 0.28], [0.72, 0.35, 0], BONE),
    deco("club", "armR", [0.3, 0.9, 0.3], [0, -1.3, -0.1], BONE_DARK),
    limb("legL", "root", [0.3, 1.25, 0.3], [-0.28, 1.25, 0], BONE), limb("legR", "root", [0.3, 1.25, 0.3], [0.28, 1.25, 0], BONE),
  ],
  ai: a => keeperAi(a, KEEPER.bone_warden, "bone_warden"),
  /** Command. A heavy walk; both arms rise in the slam's tell and drop in the slam; the lunge leans it forward. */
  anim(m, {set, g}) {
    const s = Math.sin(m.phase * 1.0) * Math.min(0.7, m.speedNow * 0.3), tell = m.state === "tell", ltell = m.state === "ltell";
    set("legL", s); set("legR", -s);
    set("armL", tell ? -2.8 : m.state === "slam" ? 0.6 : -s * 0.5); set("armR", tell ? -2.8 : m.state === "slam" ? 0.6 : ltell ? -1.2 : s * 0.5);
    g.rotation.x = m.state === "lunge" ? -0.4 : ltell ? 0.25 : 0;
  },
});

/* ---------- silk matron ---------- */

const silk_matron = entry("silk_matron", {
  def: {name: "Silk Matron", note: "Cart-sized web queen. Spits silk, leaps and calls her young.", size: [3.1, 2.1], health: 160, speed: KEEPER.silk_matron.speed, hostile: true, danger: 4, cap: 1,
    weight: 0.1, leash: KEEPER.silk_matron.leash, blood: [0.4, 0.5, 0.3],
    drops: [["string", 8, 14, 1], ["gnome_coin", 12, 24, 1]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => spiderParts(MATRON_SCALE, MATRON_LOOK),
  ai: a => keeperAi(a, KEEPER.silk_matron, "silk_matron"),
  anim: animSpider,
});

/* ---------- slagheart ---------- */

const slagheart = entry("slagheart", {
  def: {name: "Slagheart", note: "A hulk of slag with a glowing heart. It guards a hoard.", size: [1.5, 2.6], health: 130, speed: KEEPER.slagheart.speed, hostile: true, danger: 4, cap: 1,
    weight: 0.1, leash: KEEPER.slagheart.leash, blood: [1, 0.5, 0.15],
    drops: [["slag_chunk", 4, 8, 1], ["gnome_coin", 8, 16, 1], ["sunstone", 1, 3, 0.6], ["iron_ingot", 2, 4, 0.6]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("belly", "root", [1.1, 0.7, 0.8], [0, 0.95, 0], SLAG),
    blk("chest", "belly", [1.4, 0.95, 0.9], [0, 0.8, 0], SLAG_PLATE),
    blk("heart", "chest", [0.4, 0.4, 0.1], [0, 0.0, -0.46], EMBER, {glow: true}),
    deco("crack", "chest", [0.1, 0.8, 0.94], [0.35, 0.0, 0], EMBER, {glow: true}),
    blk("head", "chest", [0.55, 0.45, 0.5], [0, 0.72, -0.1], SLAG),
    ...pair("eye", "head", [0.12, 0.08, 0.06], [0.14, 0.04, -0.26], EMBER, {glow: true}),
    limb("armL", "chest", [0.5, 1.2, 0.5], [-0.95, 0.3, 0], SLAG_PLATE), limb("armR", "chest", [0.5, 1.2, 0.5], [0.95, 0.3, 0], SLAG_PLATE),
    limb("legL", "root", [0.5, 0.95, 0.5], [-0.38, 0.95, 0], SLAG), limb("legR", "root", [0.5, 0.95, 0.5], [0.38, 0.95, 0], SLAG),
  ],
  ai: a => keeperAi(a, KEEPER.slagheart, "slagheart"),
  /** Command. A slow stomp; both fists up high in the tell, down in the slam. The heart pulses. */
  anim(m, {set, P}) {
    const s = Math.sin(m.phase * 0.9) * Math.min(0.6, m.speedNow * 0.3), tell = m.state === "tell";
    set("legL", s); set("legR", -s);
    set("armL", tell ? -2.9 : m.state === "slam" ? 0.7 : -s * 0.4); set("armR", tell ? -2.9 : m.state === "slam" ? 0.7 : s * 0.4);
    if (P.heart) P.heart.scale.setScalar(1 + Math.sin(m.age * (tell ? 14 : 4)) * 0.15);
  },
});

export const LAIR_KINDS = {bone_warden, silk_matron, slagheart};
