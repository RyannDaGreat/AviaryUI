/**
 * K9, the robot dog of the Tardis crew (kind `k9`). A boxy metal dog on little wheels: a steel body with side vents and a top hatch, a square head with two flat ear antennae that swivel, a
 * red scanning eyeband whose bright slit sweeps from side to side, a nose gun that flashes when he fires, and a thin tail aerial that wags. He is a robot, so he is repaired, not healed:
 * an Iron Ingot or a Copper Ingot (animals.js `isRepairKit`) repairs him in the pet menu, and when he runs out of power he goes down like any pet (pets/down.js) and needs repair or a vet.
 *
 * Behaviour: a K9 that is not yet yours stands about, scans (ears turn, the slit sweeps) and joins you on a right click. A K9 that follows is a pet (`m.friend`, pets/rules.js): he keeps near
 * you, catches up, sits when told (pet menu), and shoots hostile creatures near you with the nose gun (a real but small attack: a short beam of sparks, SHOT_DAMAGE every FIRE_PERIOD seconds,
 * only at hostile creatures within GUARD_RADIUS of the player, never at friends). He makes his own synthesized sounds (crewsfx.js) and reports in short flat lines.
 *
 * K9 first appeared in 1977; the owner wanted him with the 1960s crew anyway. The model, the sounds and every line are original.
 */
import {part, hdist, yawOf, teleportNear, isLoadedAt} from "../animals.js";
import {isPresent} from "../targeting.js";
import {K9_LINES, lineOf} from "./crewtalk.js";
import {followPlayer} from "./crew.js";

/** Colours: bright steel, darker steel, gunmetal, a panel grey, the eyeband's dark red and its bright scanning slit, the muzzle flash, a pilot lamp. */
const STEEL = "#a9b0b8", STEEL_DARK = "#7b828b", GUNMETAL = "#3b3f45", PANEL = "#8e969f", BAND_RED = "#6a1612", SLIT_RED = "#ff3a28", MUZZLE = "#ff6a3a", PILOT = "#5aff7a", SLAT = "#c8ced4", RUBBER = "#2a2c31";
/** Following: he keeps this many blocks from the player, runs beyond RUN_DISTANCE, is brought to the player beyond TELEPORT_DISTANCE, and when stuck far away for STUCK_SECONDS. */
const FOLLOW_DISTANCE = 2.5, RUN_DISTANCE = 7, TELEPORT_DISTANCE = 40, STUCK_DISTANCE = 14, STUCK_SECONDS = 5, STUCK_SPEED = 0.5;
/** Gait: speed multipliers of the kind speed for a roll and a run. */
const ROLL = 1.1, RUN = 1.7;
/** The nose gun: hostile creatures within GUARD_RADIUS of the player and within FIRE_RANGE of him are shot, SHOT_DAMAGE a shot (a hit knocks back SHOT_KNOCK), one shot per FIRE_PERIOD seconds; the muzzle shows FLASH seconds. */
const GUARD_RADIUS = 10, FIRE_RANGE = 12, SHOT_DAMAGE = 3, SHOT_KNOCK = 2, FIRE_PERIOD = 1.6, FLASH = 0.2;
/** The beam of sparks: this many puffs along the line, each of this many sparks. The muzzle is this far in front of the head (blocks) and this high over the feet. */
const BEAM_PUFFS = 6, BEAM_SPARKS = 3, MUZZLE_FRONT = 1, MUZZLE_UP = 0.5, TARGET_UP = 0.5;
/** A report line while he stands by you: seconds between (least, extra), and the range of the player. A warning about a new hostile creature is repeated no sooner than ALERT_EVERY seconds. */
const REPORT_EVERY = [45, 60], REPORT_RANGE = 12, ALERT_EVERY = 20;
/** An unowned K9 potters within this many blocks of home, resting for REST seconds (least, extra), and turns to a player within NOTICE_RANGE. */
const HOME_RADIUS = 2, REST = [4, 8], NOTICE_RANGE = 5;
/** Ears: swivel (radians) and rate (radians per second); eyeband slit: sweep (blocks) and rate; tail wag (radians) and rate when happy and when idle; wheel spin per phase. */
const EAR_SWIVEL = 0.6, EAR_RATE = 1.3, SLIT_SWEEP = 0.17, SLIT_RATE = 2.6, WAG = 0.55, WAG_RATE = 14, IDLE_WAG = 0.12, IDLE_WAG_RATE = 3, WHEEL_SPIN = 1.4;

/**
 * Pure function. K9's parts (y = 0 is the floor, the front is -z). Wheels, chassis, body with vents and hatch, tail aerial, neck, head with eyeband, slit, grille, nose gun and ears.
 *
 * @returns {object[]} part rows (animals.js `part`), parent first
 * @example k9Parts().map(p => p.name).includes("glowMuzzle") // true
 * @example k9Parts().filter(p => p.glow).map(p => p.name) // ["pilot", "glowScan", "glowMuzzle"]
 */
export function k9Parts() {
  const wheels = [["FL", -1, -1], ["FR", 1, -1], ["BL", -1, 1], ["BR", 1, 1]].map(([n, sx, sz]) => part(`wheel${n}`, "root", [0.1, 0.18, 0.18], [sx * 0.27, 0.09, sz * 0.3], [0, 0, 0], RUBBER));
  const flanks = [["L", -1], ["R", 1]].flatMap(([n, s]) => [
    part(`vent${n}`, "body", [0.03, 0.2, 0.46], [s * 0.28, 0, 0.06], [0, 0, 0], STEEL_DARK),
    ...[-0.05, 0.01, 0.07].map((y, i) => part(`slat${n}${i}`, "body", [0.04, 0.03, 0.4], [s * 0.285, y, 0.06], [0, 0, 0], SLAT)),
  ]);
  const ears = [["L", -1], ["R", 1]].flatMap(([n, s]) => [
    part(`ear${n}`, "head", [0.03, 0.22, 0.2], [s * 0.235, 0.17, 0.02], [0, 0.11, 0], STEEL_DARK),
    part(`earPad${n}`, `ear${n}`, [0.04, 0.12, 0.1], [0, 0.12, 0], [0, 0, 0], GUNMETAL),
  ]);
  return [
    ...wheels,
    part("chassis", "root", [0.46, 0.1, 0.9], [0, 0.2, 0], [0, 0, 0], GUNMETAL),
    part("body", "root", [0.54, 0.34, 0.84], [0, 0.42, 0.02], [0, 0, 0], STEEL),
    ...flanks,
    part("topPlate", "body", [0.42, 0.04, 0.62], [0, 0.19, 0.06], [0, 0, 0], PANEL),
    part("hatch", "body", [0.18, 0.03, 0.18], [0, 0.215, 0.16], [0, 0, 0], GUNMETAL),
    part("pilot", "body", [0.05, 0.04, 0.05], [0.13, 0.215, 0.32], [0, 0, 0], PILOT, {glow: true}),
    part("tail", "body", [0.03, 0.5, 0.03], [0, 0.12, 0.4], [0, 0.25, 0], GUNMETAL),
    part("tailTip", "tail", [0.07, 0.07, 0.07], [0, 0.52, 0], [0, 0, 0], SLAT),
    part("neck", "body", [0.2, 0.14, 0.14], [0, 0.1, -0.42], [0, 0, 0], GUNMETAL),
    part("head", "body", [0.42, 0.28, 0.44], [0, 0.12, -0.5], [0, 0.02, -0.1], STEEL),
    ...ears,
    part("lensBand", "head", [0.44, 0.1, 0.03], [0, 0.04, -0.325], [0, 0, 0], BAND_RED),
    part("glowScan", "head", [0.09, 0.07, 0.04], [0, 0.04, -0.335], [0, 0, 0], SLIT_RED, {glow: true}),
    part("grille", "head", [0.28, 0.07, 0.02], [0, -0.08, -0.325], [0, 0, 0], GUNMETAL),
    part("barrel", "head", [0.09, 0.09, 0.28], [0, -0.035, -0.32], [0, 0, -0.13], GUNMETAL),
    part("barrelRing", "head", [0.12, 0.12, 0.04], [0, -0.035, -0.55], [0, 0, 0], PANEL),
    part("glowMuzzle", "head", [0.07, 0.07, 0.03], [0, -0.035, -0.605], [0, 0, 0], MUZZLE, {glow: true, hidden: true}),
  ];
}

/** The skin of K9 (skins/index.js): brushed metal everywhere, with rubber wheels and a few marks that say panels and vents. */
const K9_SKIN = {
  coat: "metal",
  parts: {
    "wheel*": {coat: "leather", marks: [{band: "bottom", rows: 1, c: -0.05}]},
    "body": {marks: [{band: "top", rows: 1, c: 0.05}, {stripes: -0.05, period: 5, width: 1, axis: "z"}, {band: "bottom", rows: 1, c: -0.07}]},
    "head": {marks: [{band: "top", rows: 1, c: 0.05}, {inset: "front", c: -0.04, border: 1}]},
    "ear*": {marks: [{inset: "front", c: -0.06, border: 1}]},
    "vent*": {marks: [{stripes: -0.09, period: 3, width: 1, axis: "z"}]},
    "grille": {marks: [{stripes: -0.12, period: 2, width: 1, axis: "y", faces: ["front"]}]},
    "tail*": {coat: "metal"},
  },
};

/**
 * Query. The hostile creature nearest to K9 that the player is threatened by: hostile, not a friend, within GUARD_RADIUS of the player and FIRE_RANGE of K9. Null when none.
 *
 * @param {object} mobs @param {object} m - K9 @param {{x: number, z: number}} player
 * @returns {object|null}
 */
export function nearestFoe(mobs, m, player) {
  let best = null, bestD = Infinity;
  for (const o of mobs.list) {
    if (!o.def.hostile || o.friend || o.removed || o.health <= 0 || hdist(o.body, player) > GUARD_RADIUS) continue;
    const d = hdist(o.body, m.body);
    if (d < FIRE_RANGE && Math.abs(o.body.y - m.body.y) < 4 && d < bestD) { best = o; bestD = d; }
  }
  return best;
}

/** Command. K9 says a report line (shown as "K9: line") with a beep. @param {object} mobs @param {object} m @param {string[]} lines @param {string} [sound] */
function report(mobs, m, lines, sound = "k9_beep") {
  const b = m.body;
  m.reports = (m.reports ?? Math.floor(Math.random() * 1000)) + 1;
  mobs.hooks.sound(sound, b.x, b.y + 0.5, b.z, {volume: 0.7});
  mobs.hooks.say(`K9: ${lineOf(lines, m.reports)}`);
}

/**
 * Command. Fires the nose gun at a creature: a beam of sparks from the muzzle to it, a flash, a sound, and SHOT_DAMAGE with knockback. A block in the way stops the shot (the sparks end at it).
 *
 * @param {object} mobs @param {object} m - K9 @param {object} foe - the target
 * @returns {boolean} whether the foe was hit
 */
function fire(mobs, m, foe) {
  const b = m.body, from = [b.x - Math.sin(m.yaw) * MUZZLE_FRONT, b.y + MUZZLE_UP, b.z - Math.cos(m.yaw) * MUZZLE_FRONT];
  const to = [foe.body.x, foe.body.y + TARGET_UP, foe.body.z], d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], len = Math.hypot(...d) || 1, dir = d.map(v => v / len);
  const block = mobs.hooks.rayShot(from, dir, len), reach = block ? Math.min(block.t, len) : len, clear = !block || block.t >= len - 0.5;
  for (let i = 1; i <= BEAM_PUFFS; i++) {
    const t = reach * i / BEAM_PUFFS;
    mobs.hooks.particles.burst([from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t], [1, 0.35, 0.2], BEAM_SPARKS, 0.3, 0.12, 0.25, 0);
  }
  m.cooldown = FIRE_PERIOD; m.bst.fireT = FLASH;
  mobs.hooks.sound("k9_fire", b.x, b.y + 0.5, b.z, {volume: 0.8});
  if (clear) { mobs.hurt(foe, SHOT_DAMAGE, b.x, b.z, SHOT_KNOCK); foe.provoked = 0; } // the shot does not make the creature turn on the player
  return clear;
}

/**
 * Command. The player's right click on a K9 that is not yet his or hers: K9 joins. A K9 that follows lets the click go to the pet menu (pets/down.js).
 *
 * @param {object} mobs @param {object} m
 * @returns {true|undefined} true when K9 joined, undefined to leave the click to the pet menu
 */
function join(mobs, m) {
  if (m.friend) return undefined;
  followPlayer(m);
  report(mobs, m, K9_LINES.joined, "k9_happy");
  return true;
}

/** Command. One step of a K9 that follows: sits, brings himself to the player when far, shoots a foe, else rolls after the player and reports now and then. */
function followStep(a) {
  const {mobs, m, dt, ctx, dist, toP, walk, face} = a, p = ctx.player, b = m.body;
  m.sitting = !!m.sit;
  if (!isLoadedAt(mobs.world, b)) return;
  if (m.sit) { if (dist < RUN_DISTANCE) face(toP); return; }
  if (dist > TELEPORT_DISTANCE && isPresent(p) && teleportNear(mobs, m, p)) return;
  const foe = isPresent(p) ? nearestFoe(mobs, m, p) : null;
  if (foe) {
    m.state = "guard"; face(yawOf(foe.body.x - b.x, foe.body.z - b.z));
    if (m.cooldown <= 0) { if (!m.bst.alerted || mobs.time - m.bst.alerted > ALERT_EVERY) { report(mobs, m, K9_LINES.alert); m.bst.alerted = mobs.time; } fire(mobs, m, foe); }
    return;
  }
  if (dist > FOLLOW_DISTANCE) {
    m.state = "walk"; walk(toP, m.def.speed * (dist > RUN_DISTANCE ? RUN : ROLL));
    m.stuck = dist > STUCK_DISTANCE && m.speedNow < STUCK_SPEED ? (m.stuck ?? 0) + dt : 0;
    if (m.stuck > STUCK_SECONDS && isPresent(p)) teleportNear(mobs, m, p);
  } else { m.state = "idle"; m.stuck = 0; face(toP); }
  if (m.talkCooldown <= 0 && dist < REPORT_RANGE && isPresent(p)) { m.talkCooldown = REPORT_EVERY[0] + Math.random() * REPORT_EVERY[1]; report(mobs, m, K9_LINES.idle); }
}

/** Command. One step of a K9 that is not anyone's yet: scans, faces a player who is near, potters around home. */
function idleStep(a) {
  const {m, dist, toP, face, wanderHome, ctx} = a;
  if (dist < NOTICE_RANGE && isPresent(ctx.player)) { m.state = "idle"; face(toP); return; }
  wanderHome(HOME_RADIUS, REST);
}

/** Command. K9's pose: wheels turn with his speed, ears swivel (forward at the target while he fires), the slit sweeps across the eyeband, the tail wags, the muzzle flashes. */
function pose(m, {P, set}) {
  const t = m.age, firing = (m.bst?.fireT ?? 0) > 0, happy = m.friend || m.sit;
  for (const w of ["FL", "FR", "BL", "BR"]) set(`wheel${w}`, m.phase * WHEEL_SPIN);
  set("earL", 0, firing ? 0 : Math.sin(t * EAR_RATE) * EAR_SWIVEL); set("earR", 0, firing ? 0 : Math.sin(t * EAR_RATE + 2) * EAR_SWIVEL);
  if (P.glowScan) P.glowScan.position.x = Math.sin(t * SLIT_RATE) * SLIT_SWEEP;
  set("tail", 0, 0, Math.sin(t * (happy ? WAG_RATE : IDLE_WAG_RATE)) * (happy ? WAG : IDLE_WAG));
  if (P.glowMuzzle) P.glowMuzzle.visible = firing;
}

export const K9_ENTRY = {
  def: {name: "K9", note: "A robot dog on wheels. Repair him with iron or copper.", size: [0.6, 0.7], health: 24, speed: 3.4, cap: 4, danger: 0, hostile: false, robot: true, skin: K9_SKIN, drops: [], snd: {idle: "k9_beep", hurt: "k9_hurt", die: "k9_down"}, interact: (mobs, m) => join(mobs, m)},
  model: () => k9Parts(),
  variant: () => ({}),
  ai(a) {
    const {m} = a;
    m.bst ??= {};
    m.bst.fireT = Math.max(0, (m.bst.fireT ?? 0) - a.dt);
    if (m.fleeTimer > 0) a.flee();
    else if (m.friend) followStep(a);
    else idleStep(a);
    return false; // the generic steering of mobs.js moves the body
  },
  anim: pose,
};

