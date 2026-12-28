/**
 * The smart brain of armed enemies (shooters and melee fighters of bestiary/outlaws.js). It is NOT a second brain: the camp watch of outlaws.js still decides
 * whether the crew is alert, and alive/drives.js still owns flee, shelter and bed (a crew member is a camp resident: it fights or stands its post). This file decides
 * HOW an alert enemy fights, from fair senses (senses.js), a fair aim (aim.js), the squad (squad.js) and its tier (tiers.js).
 *
 * A shooter's modes (`m.mind.mode`): "post" (not alerted), "search" (no sight: walk to the last known spot, look round, sweep outward, give up), "hide" (crouched behind
 * cover), "peek" (steps out to the peek spot and fires a burst), "open" (no cover: keeps its distance and strafes unpredictably), "dodge" (a sidestep when the player aims
 * at it and fires), "heal" (falls back to its camp chest or patches an ally), "regroup". The model states stay the ones the poses know: "aim", "fire", "reload", plus "hide" and "peek".
 * Every attack keeps its telegraph and its rate from the old brain, so damage per second is never higher.
 */
import {intelOf, threatOf} from "./tiers.js";
import {sense, mindOf, stillSearching, angleDelta, hash01, clearLine} from "./senses.js";
import {spreadDegrees, aimPoint} from "./aim.js";
import {squadOf, squadTick, bark, needsMedic, MEDIC_HEAL_SHARE} from "./squad.js";
import {findCover, standAt} from "../bestiary/cover.js";
import {go, warn, say, steer, drive, heading} from "../bestiary/kit.js";

/** The "Smart enemies" setting (settings.js `smartEnemies`): off, the old brains run. Set by game.js. */
let enabled = true;
/** Command. Switches the smart brain on or off. */
export const setSmartEnemies = on => { enabled = !!on; };
/** Query. Whether the smart brain is on. */
export const smartEnabled = () => enabled;

/** Blocks: arrive at a spot within this; look-round seconds at the last known spot and at a sweep point; seconds before a sweep point is dropped; sweep ring step and largest radius. */
const ARRIVE = 1.5, SCAN_SECONDS = 2.5, SWEEP_SCAN_SECONDS = 1.2, SWEEP_POINT_SECONDS = 5, SWEEP_STEP = 4, SWEEP_MAX = 16;
/** Golden angle (radians): successive sweep points spread round the last known spot without repeating. */
const GOLDEN = 2.399963;
/** Radians per second an enemy turns while it looks round. */
const SCAN_TURN = 1.6;
/** Seconds a shooter holds (crouched behind cover, or in place) after losing sight before it walks to the last known spot. */
const GRACE = 1.0;
/** Seconds behind cover before a peek ([least, extra]), seconds a peek may wait for a target in view before the cover is chosen again, and the share of speed used to step out and back. */
const HIDE_TIME = [1.0, 1.5], HIDE_PIN = [0.5, 0.8], PEEK_WAIT = 1.2, STEP_PACE = 1.15;
/** Seconds between two cover searches of one enemy; the largest number of cover searches per frame across all enemies (a search is about 150 rays); blocks the believed position must move to make a cover cell stale. */
/** Seconds after last seeing the player that an enemy behind cover keeps peeking before it goes to search the last known spot. */
const COVER_MEMORY = 8;
const COVER_PERIOD = 1.2, COVER_BUDGET = 2, COVER_STALE = 3;
/** Open ground: a strafe lasts this long ([least, extra] seconds, drawn from a hash so it cannot be read) and runs at this share of speed. */
const STRAFE_TIME = [0.6, 1.4], STRAFE_PACE = 0.55;
/** Dodge: the player must face the enemy within DODGE_CONE radians and have fired within DODGE_WINDOW seconds; the sidestep lasts DODGE_TIME seconds at DODGE_PACE of speed; a cooldown follows. */
const DODGE_CONE = 0.3, DODGE_WINDOW = 0.35, DODGE_TIME = 0.4, DODGE_PACE = 1.6, DODGE_COOLDOWN = 3;
/** Healing: below this share of health an enemy with a medkit falls back to its camp chest; it patches for HEAL_SECONDS and gains HEAL_SHARE of its health; one use per HEAL_COOLDOWN seconds. */
const HEAL_BELOW = 0.45, HEAL_SECONDS = 3, HEAL_SHARE = 0.4, HEAL_COOLDOWN = 30, HEAL_AT = 2.5;
/** A medic heals an ally this long; and walks up to this close (blocks). */
const PATCH_SECONDS = 2.5, PATCH_AT = 1.6;
/** Gun and sling users never flee: a hurt enemy with no medkit still takes cover (cover is chosen from `mode`). */
/** Melee: a fighter backs off until this share of its recovery time is left. */
const RUN_BACK_UNTIL = 0.4;
/** Melee: seconds a fighter stays out of reach after a blow (circling), and the share of its reach it circles at. */
const HIT_AND_RUN_PAUSE = 1.0, CIRCLE_AT = 1.6;
const GREEN = [0.4, 1, 0.5];

/** Query. Per-frame environment of the senses, kept on the manager so it is made once. */
function envOf(a) {
  const env = (a.mobs.smartEnv ??= {world: null, bus: null, now: 0, playerSpeed: 0, mobs: a.mobs});
  env.world = a.mobs.world; env.bus = a.mobs.hearing ?? null; env.now = a.mobs.time; env.playerSpeed = a.ctx.playerSpeed ?? 0;
  return env;
}

/** Query. The mind of a creature that the smart brain runs, or null (off, or a kind without a brain). */
export function smartMind(a) {
  if (!enabled || !intelOf(a.m.kind)) return null;
  return sense(envOf(a), a.m, a.ctx.player, intelOf(a.m.kind));
}

/** Pure function. A number in [lo, lo + extra) from a hash of an enemy id and a counter (the strafe and hide times: unpredictable to the player, repeatable in a test). @example hashed(1, 2, [0.6, 1.4]) >= 0.6 // true */
const hashed = (id, n, [lo, extra]) => lo + extra * hash01(id, n);

/** Blocks ahead and height (over the feet) of the probe rays that find a wall in the way: head height, so a one-block step is climbed (kit `drive` jumps) and a wall is walked round. */
const PROBE_AHEAD = 2, PROBE_Y = 1.4;
/** Heading offsets (radians) tried in turn when the way ahead is blocked, nearest first; the side tried first is `mind.slide`. */
const SLIDE_OFFSETS = [0.6, 1.2, 1.9];
const PROBE_DIR = [0, 0, 0], PROBE_AT = [0, 0, 0];

/** Query. Whether no block stands within PROBE_AHEAD blocks along a heading, at head height. Reuses scratch arrays. */
function openAhead(world, b, yaw) {
  PROBE_AT[0] = b.x; PROBE_AT[1] = b.y + PROBE_Y; PROBE_AT[2] = b.z; PROBE_DIR[0] = -Math.sin(yaw); PROBE_DIR[2] = -Math.cos(yaw);
  return !world.raycast(PROBE_AT, PROBE_DIR, PROBE_AHEAD);
}

/** Query. The heading to walk when you want `yaw`: itself when the way is open, else the nearest open heading on the side the enemy last slid to (no pathfinding: it walks round what is in front of it). */
function clearYaw(a, mind, yaw) {
  const world = a.mobs.world, b = a.m.body;
  if (openAhead(world, b, yaw)) return yaw;
  for (const off of SLIDE_OFFSETS) for (const side of [mind.slide, -mind.slide]) if (openAhead(world, b, yaw + side * off)) { mind.slide = side; return yaw + side * off; }
  mind.slide = -mind.slide;
  return yaw;
}

/** Command. Walks toward (x, z) at a share of the creature's speed, round walls, facing the way (or not). */
function moveTo(a, x, z, pace, face = true) { const b = a.m.body; steer(a, clearYaw(a, a.m.mind, heading(x - b.x, z - b.z)), a.m.def.speed * pace, {face}); }

/** Query. The most health the creature has (as outlaws.js gunfight). */
const maxHealth = m => m.bst?.maxHealth ?? m.def.health * (m.bst?.power ?? 1);

/** Command. Searches for cover from the believed position, at most COVER_BUDGET searches per frame. Sets `mind.cover` ({spot, peek, y} or null) and `mind.coverAt`. */
function pickCover(a, mind, mode) {
  const {m, mobs} = a, now = mobs.time;
  if (mobs.coverFrame !== now) { mobs.coverFrame = now; mobs.coverUsed = 0; }
  if (mobs.coverUsed >= COVER_BUDGET) return;
  mobs.coverUsed++;
  mind.coverAt = now; mind.coverFor[0] = mind.lkp[0]; mind.coverFor[1] = mind.lkp[2];
  mind.cover = findCover(mobs.world, m.body, {x: mind.lkp[0], y: mind.lkp[1], z: mind.lkp[2]}, mode, {home: m.home, leash: m.def.leash});
}

/** Query. Whether the cover choice is stale: none yet, too old, or the believed position moved COVER_STALE blocks since. */
const coverStale = (mind, now) => now - mind.coverAt > COVER_PERIOD && (!mind.cover || Math.hypot(mind.lkp[0] - mind.coverFor[0], mind.lkp[2] - mind.coverFor[1]) > COVER_STALE || now - mind.coverAt > COVER_PERIOD * 4);

/** Query. Whether the player faces this enemy and fired just now (the muzzle flash and the crack): time to sidestep. */
function underFire(a, mind, now) {
  if (!mind.noticed || now < mind.dodgeAt || !a.mobs.hearing) return false;
  const p = a.ctx.player, b = a.m.body;
  if (Math.abs(angleDelta(heading(b.x - p.x, b.z - p.z), p.yaw)) > DODGE_CONE) return false;
  for (const e of a.mobs.hearing.events) if (now - e.t < DODGE_WINDOW && Math.abs(e.x - p.x) < 4 && Math.abs(e.z - p.z) < 4) return true;
  return false;
}

/** Command. The healing step: a hurt enemy falls back to its camp chest and patches itself with a medkit of the camp's stock; true while it does. */
function healStep(a, mind, tier) {
  const {m, mobs} = a, now = mobs.time, b = m.body;
  const max = maxHealth(m), squad = squadOf(mobs, m);
  if (mind.mode !== "heal") {
    if (!tier.heals || squad.medkits <= 0 || m.health >= max * HEAL_BELOW || now - mind.healed < HEAL_COOLDOWN) return false;
    mind.mode = "heal"; mind.healT = 0;
    bark(mobs, m, "medic", a.dist);
  }
  const hx = m.home[0], hz = m.home[1], far = Math.hypot(hx - b.x, hz - b.z) > HEAL_AT;
  if (far) { m.state = "chase"; moveTo(a, hx, hz, STEP_PACE); drive(a); return true; }
  steer(a, 0, 0, {face: false});
  if (mind.healT <= 0) { mind.healT = HEAL_SECONDS; go(m, "hide", HEAL_SECONDS); }
  mind.healT -= a.dt;
  if (mind.healT <= 0) { m.health = Math.min(max, m.health + max * HEAL_SHARE); squad.medkits--; mind.healed = now; mind.mode = "hide"; mind.hiding = false; mobs.hooks.particles.burst([b.x, b.y + 1, b.z], GREEN, 8, 0.8, 0.08, 0.8, -0.2); }
  drive(a);
  return true;
}

/** Command. The medic's step: walks to the hurt ally of its squad and patches it. True while it does. */
function medicStep(a, mind) {
  const {m, mobs} = a, now = mobs.time, b = m.body, squad = squadOf(mobs, m);
  if (mind.role !== "medic" || squad.medkits <= 0 || mind.seeing) return false;
  let patient = null, best = Infinity;
  for (const o of squad.members) {
    if (o === m || !needsMedic(o, maxHealth(o))) continue;
    const d = Math.hypot(o.body.x - b.x, o.body.z - b.z);
    if (d < best) { best = d; patient = o; }
  }
  if (!patient) { mind.patientT = 0; return false; }
  if (best > PATCH_AT) { m.state = "chase"; moveTo(a, patient.body.x, patient.body.z, STEP_PACE); drive(a); return true; }
  steer(a, 0, 0, {face: false});
  if (!mind.patientT) { mind.patientT = PATCH_SECONDS; go(m, "hide", PATCH_SECONDS); bark(mobs, m, "patching", a.dist); }
  mind.patientT -= a.dt;
  if (mind.patientT <= 0) { mind.patientT = 0; patient.health = Math.min(maxHealth(patient), patient.health + maxHealth(patient) * MEDIC_HEAL_SHARE); squad.medkits--; mobs.hooks.particles.burst([patient.body.x, patient.body.y + 1, patient.body.z], GREEN, 8, 0.8, 0.08, 0.8, -0.2); }
  drive(a);
  return true;
}

/** Command. Stands and looks round (no sign of the player to act on): never walks toward a player it has no sign of. */
function idleScan(a) {
  steer(a, 0, 0, {face: false}); a.m.state = "idle"; a.face(a.m.dir + a.dt * SCAN_TURN);
  return drive(a);
}

/**
 * Command. The search: walks to the last known position, looks round there, then sweeps outward on a spiral of points; when the patience is out it gives up
 * (returns false: the caller's camp watch takes the enemy back to its post). Never reads the player's true position.
 */
function searchStep(a, mind, tier) {
  const {m, mobs} = a, now = mobs.time, b = m.body;
  if (!stillSearching(mind, tier, now)) { mind.mode = "post"; mind.searchN = 0; return idleScan(a); }
  if (mind.mode !== "search") { mind.mode = "search"; mind.searchN = 0; mind.searchT = 0; mind.searchPt[0] = mind.lkp[0]; mind.searchPt[1] = mind.lkp[2]; mind.pointAt = now; if (tier.talks) bark(mobs, m, "searching", a.dist); }
  const px = mind.searchPt[0], pz = mind.searchPt[1], d = Math.hypot(px - b.x, pz - b.z);
  if (d > ARRIVE && now - mind.pointAt < SWEEP_POINT_SECONDS * (mind.searchN ? 1 : 3)) { m.state = "chase"; moveTo(a, px, pz, 0.85); return drive(a); }
  steer(a, 0, 0, {face: false});
  m.state = "idle";
  if (mind.searchT <= 0) mind.searchT = mind.searchN ? SWEEP_SCAN_SECONDS : SCAN_SECONDS;
  mind.searchT -= a.dt;
  a.face(m.dir + a.dt * SCAN_TURN); // turns on the spot, looking round
  if (mind.searchT <= 0) { // next sweep point: a ring step round the last known spot, on a standable cell
    for (let tries = 0; tries < 6; tries++) {
      mind.searchN++;
      const ang = mind.searchN * GOLDEN + m.id, r = Math.min(SWEEP_MAX, SWEEP_STEP * (1 + mind.searchN * 0.5)), x = Math.floor(mind.lkp[0] + Math.cos(ang) * r), z = Math.floor(mind.lkp[2] + Math.sin(ang) * r);
      if (standAt(mobs.world, x, Math.floor(b.y), z) === null) continue;
      mind.searchPt[0] = x + 0.5; mind.searchPt[1] = z + 0.5; mind.pointAt = now; break;
    }
  }
  return drive(a);
}

/**
 * Command. One step of an armed enemy that fights from range. Returns null when the old brain should run (smart off, or a kind without a mind), true when it acted.
 * `io` describes the weapon: {range, loaded() / spend(), aim: seconds of the telegraph, burst, gap, fireOnce(a, aimAt, spreadDeg), baseSpread(a), muzzle(m), reload(): seconds, keep: [near, far], speed}.
 *
 * @param {object} a - AI step of mobs.js
 * @param {object} io - the weapon (see above)
 * @returns {true|null}
 */
export function smartShooter(a, io) {
  const mind = smartMind(a);
  if (!mind) return null;
  const {m, mobs} = a, tier = intelOf(m.kind), now = mobs.time, b = m.body, dt = a.dt, p = a.ctx.player;
  mind.dodgeT = Math.max(0, mind.dodgeT - dt); mind.hideT = Math.max(0, mind.hideT - dt); mind.strafeT -= dt; mind.peekT = Math.max(0, mind.peekT - dt);
  m.bst.loaded ??= io.mag; m.bst.restT = Math.max(0, (m.bst.restT ?? 0) - dt);
  mind.stillFor = Math.hypot(b.vx, b.vz) < 0.3 ? (mind.stillFor ?? 0) + dt : 0;
  if (tier.squad) squadTick(envOf(a), m);
  if (m.state === "reload") return reloadStep(a, io, mind);
  if (healStep(a, mind, tier) || medicStep(a, mind)) return true;
  const lx = mind.lkp[0], lz = mind.lkp[2], dist = Math.hypot(lx - b.x, lz - b.z), toL = heading(lx - b.x, lz - b.z);
  if (!mind.noticed) {
    if (m.state === "aim" || m.state === "fire") { go(m, "chase", 0); mind.lostAt = now; }
    if (!mind.hasLkp) return idleScan(a);
    if (tier.cover && mind.cover && mind.role !== "flank" && now - mind.seenT < COVER_MEMORY) return coverStep(a, io, mind, tier, false, dist, toL); // it knows he is there: peeks, does not walk out into the open
    if (now - mind.seenT < GRACE) { // just lost sight: a beat behind what it has
      steer(a, 0, 0, {face: false}); m.state = mind.cover ? "hide" : "chase";
      if (tier.talks && now - mind.seenT > GRACE * 0.5) bark(mobs, m, "behindWall", a.dist);
      return drive(a);
    }
    return searchStep(a, mind, tier);
  }
  mind.mode = mind.mode === "search" || mind.mode === "post" ? "hide" : mind.mode;
  if (m.state === "aim") return aimStep(a, io, mind, tier);
  if (m.state === "fire") return fireStep(a, io, mind, tier);
  if (mind.role === "regroup") { moveTo(a, m.home[0], m.home[1], STEP_PACE); m.state = "chase"; return drive(a); }
  if (tier.dodge && mind.dodgeT <= 0 && mind.mode !== "hide" && mind.mode !== "peek" && underFire(a, mind, now)) { mind.dodgeT = DODGE_TIME; mind.dodgeAt = now + DODGE_COOLDOWN; mind.dodgeDir = hash01(m.id, Math.floor(now * 7)) < 0.5 ? 1 : -1; }
  if (mind.dodgeT > 0) { mind.mode = "dodge"; steer(a, toL + mind.dodgeDir * Math.PI / 2, m.def.speed * DODGE_PACE, {face: false}); a.face(toL); return drive(a); }
  if (mind.mode === "dodge") mind.mode = "hide";
  const ready = mind.seeing && dist < io.range && m.bst.restT <= 0;
  if (mind.role === "flank" && mind.flankSpot && Math.hypot(mind.flankSpot.spot[0] - b.x, mind.flankSpot.spot[1] - b.z) > ARRIVE) { // goes round: moves, does not fire until it is there
    m.state = "chase"; moveTo(a, mind.flankSpot.spot[0], mind.flankSpot.spot[1], STEP_PACE, false); a.face(toL); if (tier.talks) bark(mobs, m, mind.plan === "pincer" ? "pincer" : "flank", a.dist); return drive(a);
  }
  if (tier.cover && mind.role !== "flank") return coverStep(a, io, mind, tier, ready, dist, toL);
  return openStep(a, io, mind, ready, dist, toL);
}

/** Command. Reload: to cover if it knows one, crouched while the hands work (the old reload, with the cover chosen from the believed position). */
function reloadStep(a, io, mind) {
  const {m} = a, b = m.body, c = m.bst.cover, far = c && Math.hypot(c[0] - b.x, c[1] - b.z) > 0.6;
  if (far) steer(a, heading(c[0] - b.x, c[1] - b.z), m.def.speed * 1.2); else { steer(a, 0, 0, {face: false}); if (mind.hasLkp) a.face(heading(mind.lkp[0] - b.x, mind.lkp[2] - b.z)); }
  if (m.timer <= 0) { m.bst.loaded = io.mag; go(m, "chase", 0); }
  return drive(a);
}

/** Command. Starts a reload: heads for the cover it knows (from the believed position) while the hands work. */
function startReload(a, io, mind, tier) {
  const {m, mobs} = a;
  if (tier.cover && mind.hasLkp) { pickCover(a, mind, "hide"); }
  m.bst.cover = mind.cover?.spot ?? null;
  go(m, "reload", io.reload()); say(a, "bst_gun_reload", 0.7);
  if (tier.talks) bark(mobs, m, "reload", a.dist);
}

/** Pure function. Seconds a shot takes to arrive: 0 for a hitscan gun (`io.projSpeed` unset), else the distance to the believed position over the projectile's speed. */
const flightOf = (a, mind, io) => (io.projSpeed ? Math.hypot(mind.lkp[0] - a.m.body.x, mind.lkp[2] - a.m.body.z) / io.projSpeed : 0);

/** Command. The aim telegraph (the tell the old brain has): faces the believed position, glints, then fires when the player is still in view. */
function aimStep(a, io, mind, tier) {
  const {m} = a, b = m.body;
  steer(a, 0, 0, {face: false});
  aimPoint(mind.lkp, mind.vel, a.mobs.time - mind.seenT, tier.skill, flightOf(a, mind, io), mind.aim);
  a.face(heading(mind.aim[0] - b.x, mind.aim[2] - b.z));
  if (Math.random() < a.dt * 20) a.mobs.hooks.particles.add(io.muzzle(m), [0, 0, 0], [1, 0.25, 0.2], 0.08, 0.12, 0);
  if (io.windup) m.bst.winding = Math.max(0, m.timer); // the sling whirls (the model reads `winding`)
  if (!mind.seeing && m.timer > 0.15) { go(m, "chase", 0); m.bst.winding = 0; return drive(a); } // the player slipped out of view: no firing through a wall
  if (m.timer <= 0) { go(m, "fire", 0); m.bst.burstLeft = io.burst; m.bst.winding = 0; }
  return drive(a);
}

/** Command. A burst: each shot aimed at the believed position led by skill, wider while the shooter has just moved. A shot needs sight of the player now. */
function fireStep(a, io, mind, tier) {
  const {m, mobs} = a;
  steer(a, 0, 0, {face: false});
  if (m.timer <= 0 && m.bst.burstLeft > 0 && m.bst.loaded > 0) {
    if (mind.seeing) {
      aimPoint(mind.lkp, mind.vel, mobs.time - mind.seenT, tier.skill, flightOf(a, mind, io), mind.aim);
      a.aimAt = mind.aim; io.fireOnce(a, mind.aim, spreadDegrees(io.baseSpread(a), Math.hypot(m.body.vx, m.body.vz), mind.stillFor ?? 0, tier.skill));
      m.bst.loaded--;
    } else m.bst.burstLeft = 1;
    m.bst.burstLeft--; m.timer = Math.max(io.gap, io.cooldown);
  }
  if (m.timer <= 0 || m.bst.loaded <= 0) {
    if (m.bst.loaded <= 0) startReload(a, io, mind, tier);
    else { go(m, "chase", 0); m.bst.restT = io.rest[0] + Math.random() * io.rest[1]; mind.mode = "hide"; mind.hiding = false; }
  }
  return drive(a);
}

/** Command. Fighting with cover: hide, peek, fire, hide again. With no cover near it falls back to the open fight. */
function coverStep(a, io, mind, tier, ready, dist, toL) {
  const {m, mobs} = a, now = mobs.time, b = m.body, hurt = now - mind.hurtT < 1;
  if (coverStale(mind, now) || (hurt && now - mind.coverAt > 0.3)) pickCover(a, mind, m.health < maxHealth(m) * HEAL_BELOW ? "retreat" : mind.role === "advance" ? "advance" : "hide");
  const c = mind.cover;
  if (!c) return openStep(a, io, mind, ready, dist, toL);
  const atSpot = Math.hypot(c.spot[0] - b.x, c.spot[1] - b.z) < 0.6;
  if (mind.mode !== "peek") { // heading to cover, or behind it
    if (!atSpot) { mind.mode = "hide"; mind.hiding = false; m.state = "chase"; moveTo(a, c.spot[0], c.spot[1], STEP_PACE, false); a.face(toL); return drive(a); }
    m.state = "hide"; steer(a, 0, 0, {face: false}); a.face(toL);
    if (!mind.hiding) { mind.hiding = true; mind.hideT = hashed(m.id, Math.floor(now * 3), mind.role === "pin" ? HIDE_PIN : HIDE_TIME); }
    if (mind.hideT <= 0) { mind.hiding = false; mind.mode = "peek"; mind.peekT = PEEK_WAIT; m.state = "peek"; }
    if (now - mind.seenT < 0.5 && tier.talks) bark(a.mobs, m, "behindWall", a.dist);
    return drive(a);
  }
  const pk = c.peek ?? c.spot, atPeek = Math.hypot(pk[0] - b.x, pk[1] - b.z) < 0.5;
  m.state = "peek";
  if (!atPeek) { moveTo(a, pk[0], pk[1], STEP_PACE, false); a.face(toL); return drive(a); }
  steer(a, 0, 0, {face: false}); a.face(toL);
  if (ready) { go(m, "aim", io.aim); warn(m, io.aim); say(a, io.aimSound ?? "bst_gun_cock", 0.8); mind.mode = "hide"; mind.hiding = false; return drive(a); }
  if (!mind.seeing && mind.peekT <= 0) { mind.coverAt = -1e9; mind.mode = "hide"; mind.hiding = false; } // from the peek spot it still cannot see him: choose cover again
  return drive(a);
}

/** Command. Fighting in the open: keeps its distance from the believed position, strafes at times drawn from a hash, fires when ready. */
function openStep(a, io, mind, ready, dist, toL) {
  const {m, mobs} = a, now = mobs.time;
  mind.mode = "open";
  if (ready) { go(m, "aim", io.aim); warn(m, io.aim); say(a, io.aimSound ?? "bst_gun_cock", 0.8); return drive(a); }
  m.state = "chase";
  if (mind.strafeT <= 0) { mind.strafeT = hashed(m.id, Math.floor(now * 5), STRAFE_TIME); mind.strafeDir = hash01(m.id, Math.floor(now * 11)) < 0.5 ? 1 : -1; }
  const want = !mind.seeing || dist > io.keep[1] ? toL : dist < io.keep[0] ? toL + Math.PI : toL + mind.strafeDir * Math.PI / 2;
  steer(a, clearYaw(a, mind, want), !mind.seeing || dist > io.keep[1] ? io.speed : io.speed * STRAFE_PACE, {face: false}); a.face(mind.seeing ? toL : want);
  return drive(a);
}

/**
 * Command. One step of a melee fighter (clubs, cutlasses, mauls). It goes where it saw or heard the player (not where the player is), approaches along a slight
 * curve so a group closes from different sides, and after a blow breaks contact for a moment (hit and run) instead of standing in reach. Returns null when the old
 * brain should run, true when it acted. `io`: {reach, wind, damage, knock, every, speed, sound, strike()}.
 */
export function smartMelee(a, io) {
  const mind = smartMind(a);
  if (!mind) return null;
  const {m, mobs} = a, tier = intelOf(m.kind), now = mobs.time, b = m.body;
  if (m.state === "wind") return null; // the blow itself is the old one, telegraph and all
  if (m.state === "recover") mind.wasRecover = true;
  else if (mind.wasRecover) { mind.wasRecover = false; mind.pauseUntil = now + HIT_AND_RUN_PAUSE; } // the blow is over: it stays out of reach for a moment before the next
  if (!mind.noticed) {
    if (!mind.hasLkp) return idleScan(a);
    m.state = "chase"; return searchStep(a, mind, tier);
  }
  const lx = mind.lkp[0], lz = mind.lkp[2], dist = Math.hypot(lx - b.x, lz - b.z), toL = heading(lx - b.x, lz - b.z);
  if (m.state === "recover") { // hit and run: backs off while the blow recovers, then comes back (the recovery time is the old one)
    steer(a, m.timer > io.every * RUN_BACK_UNTIL ? toL + Math.PI + (m.id % 2 ? 0.6 : -0.6) : toL, io.speed * (tier.strafe ? 0.8 : 0.3), {face: false}); a.face(toL);
    return drive(a);
  }
  const curve = dist > io.reach * 3 ? (m.id % 2 ? 0.5 : -0.5) * Math.min(1, dist / 10) : 0; // the crowd comes from both sides
  if (now < (mind.pauseUntil ?? 0)) { // hit and run: circles just outside reach until the pause is over (fewer blows per second than the old brain, never more)
    steer(a, toL + (a.dist < io.reach * CIRCLE_AT ? Math.PI * 0.75 : Math.PI / 2) * (m.id % 2 ? 1 : -1), io.speed * 0.8, {face: false}); a.face(toL);
    return drive(a);
  }
  if (a.dist < io.reach * 0.8 + 0.5 || dist < io.reach * 0.8) return null; // in reach: the old blow starts
  m.state = "chase";
  if (tier.cover && dist > 8 && Math.abs(angleDelta(heading(b.x - a.ctx.player.x, b.z - a.ctx.player.z), a.ctx.player.yaw)) < 0.5) { // under the player's eye at range: close in from cover instead
    if (coverStale(mind, now)) pickCover(a, mind, "advance");
    const c = mind.cover;
    if (c && Math.hypot(c.spot[0] - b.x, c.spot[1] - b.z) > 0.6) { moveTo(a, c.spot[0], c.spot[1], 1); return drive(a); }
  }
  steer(a, clearYaw(a, mind, toL + curve), io.speed);
  return drive(a);
}

export {mindOf, clearLine, threatOf};
