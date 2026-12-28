/**
 * Bandits and pirates (agents/plans/bestiary.md, kinds 29-35): the people of the Perilous sites. They live only at their camp or cove
 * (its spawn points, leashed to it) and keep to it: step inside and one spots you, shouts (the tell everyone hears) and the camp fights;
 * walk away and they go back to their posts. Every attack has its own tell: the club and the cutlass go up before they come down, the
 * sling whirls overhead, the chief lifts the maul high and the slam runs along a line you can step out of, the flintlock fizzes at the pan
 * before the one shot and then needs a long reload, the captain parries blows from the front (go round him), and the parrot's squawk is
 * the cove's alarm (stay out of its sight and you can sneak past). The gunmen (owner msg 214) shoot the real guns of the combat arsenal
 * (military/data.js): bandit gunmen a pocket pistol, the rifleman on the lookout a ranger rifle, pirate gunners a scatter gun, the captain
 * a revolver; each burst starts with an aim you can see, and they reload behind cover. The chief and the captain carry the Armoury Key
 * to the camp's armoury crate.
 */
import {blk, limb, deco, part, entry, go, steer, drive, say, warn, touching, hurtPlayer, power, puff, wander, heading, angleDiff, volley, pair, hover, shootAtPlayer, DECAL} from "./kit.js";
import {sees, eye} from "../enemies/kit.js";
import {move} from "./schema.js";
import {blocks} from "../blocks.js";
import {GUNS, AMMO, falloffShare} from "../military/data.js";
import {findCover, standAt, unit} from "./cover.js";
import {smartShooter, smartMelee, smartMind} from "../smart/brain.js"; // fair senses, cover, squads (smart/; off with the Smart enemies setting)
import {shareLkp} from "../smart/senses.js";
import {intelOf} from "../smart/tiers.js";

export {standAt, unit};

/* ---------- people ---------- */

const SKIN = ["#e0b48c", "#c08a60", "#8a5a3a", "#f0cca8"];
/** Pure function. A person's look from its key "<shirt><skin><presentation>" (three digits; presentation 1 = feminine, anything else masculine). @example personLook("121").skin // "#8a5a3a"  @example personLook("121").presentation // "feminine" */
export const personLook = key => ({hue: key, shirt: +key[0], skin: SKIN[+key[1] % SKIN.length], presentation: key[2] === "1" ? "feminine" : "masculine"});
/** Near-pure function (uses Math.random). A random look key with `shirts` shirt colours; the presentation digit is a fair coin (people/ owns the 50/50 rule). */
export const randomPerson = shirts => `${Math.floor(Math.random() * shirts)}${Math.floor(Math.random() * SKIN.length)}${Math.random() < 0.5 ? 1 : 0}`;
const HAIR_COLOURS = ["#2a1a10", "#5a3a1a", "#8a3a1a", "#c8a050", "#1a1a1a"], LASH = "#1a1612", LIP = "#a8484a";
/** Pure function. A hair colour from the look key (so one outlaw always has the same hair). */
const hairOf = hue => HAIR_COLOURS[(+hue[0] + 2 * +hue[1]) % HAIR_COLOURS.length];

/**
 * Pure function. The parts of a person (the zombie's proportions: 1.8 tall), head toward -z; the right hand is `handR`, the left `handL`.
 * @param {object} o - {skin, shirt, pants, boots, belt?, big?: true for the bosses (wider), presentation?: "feminine"|"masculine", hair?: hex}
 * @returns {object[]}
 * @example person({skin: "#fff", shirt: "#f00", pants: "#00f", boots: "#000"}).length // 16 (a feminine person has 17: lashes)
 */
export function person({skin, shirt, pants, boots, belt = "#3a2a1a", big = false, presentation = "masculine", hair = "#3a2a1a"}) {
  const w = big ? 1.25 : 1, fem = presentation === "feminine";
  return [
    limb("legL", "root", [0.24 * w, 0.72, 0.26], [-0.13 * w, 0.74, 0], pants), deco("bootL", "legL", [0.26 * w, 0.16, 0.32], [0, -0.64, -0.03], boots),
    limb("legR", "root", [0.24 * w, 0.72, 0.26], [0.13 * w, 0.74, 0], pants), deco("bootR", "legR", [0.26 * w, 0.16, 0.32], [0, -0.64, -0.03], boots),
    blk("body", "root", [0.56 * w, 0.66, 0.32 * w], [0, 1.07, 0], shirt), deco("belt", "body", [0.58 * w, 0.08, 0.34 * w], [0, -0.27, 0], belt, DECAL),
    limb("armL", "body", [0.18, 0.6, 0.2], [-0.37 * w, 0.28, 0], shirt), blk("handL", "armL", [0.16, 0.14, 0.18], [0, -0.66, 0], skin),
    limb("armR", "body", [0.18, 0.6, 0.2], [0.37 * w, 0.28, 0], shirt), blk("handR", "armR", [0.16, 0.14, 0.18], [0, -0.66, 0], skin),
    blk("head", "body", [0.44, 0.42, 0.42], [0, 0.54, 0], skin),
    ...pair("eye", "head", [0.08, 0.08, 0.03], [0.1, 0.02, -0.215], "#1a1612", DECAL), deco("mouth", "head", [0.16, 0.04, 0.03], [0, -0.12, -0.215], fem ? LIP : "#5a3a2a", DECAL),
    deco("hairBack", "head", [0.46, fem ? 0.62 : 0.3, 0.1], [0, fem ? -0.1 : 0.06, 0.2], hair), // long hair down the back, or a short crop
    ...(fem ? [deco("lashes", "head", [0.36, 0.03, 0.03], [0, 0.07, -0.215], LASH, DECAL)] : []),
  ];
}

/** Command. A person's walk: legs and the free arm swing. `armR` is left to the attack pose when `busy`. */
export function walkPose(set, swing, busy) {
  set("legL", swing * 0.7); set("legR", -swing * 0.7); set("armL", -swing * 0.5);
  if (!busy) set("armR", swing * 0.5);
}

/* ---------- the watch of a camp ---------- */

/** A resident spots the player within `sight` blocks (in its line of sight) while the player is inside the camp (its leash plus `chase`);
 *  `shout` s of shouting first (the tell), then the whole crew within `alarm` blocks (a camp or a cove) joins; it keeps fighting `calm` s
 *  after it last saw the player. Shooters look further: SIGHT. */
const CAMP = {sight: 14, chase: 8, shout: 0.7, calm: 6, alarm: 30};
const SIGHT = {gunman: 20, rifleman: 30};

/**
 * Command. The watch of a camp resident: true while it fights. Starting a fight it shouts for CAMP.shout s (state "shout").
 * Others rouse it (`m.bst.roused`), and so does a hit.
 */
export function watch(a, shout, sight = CAMP.sight) {
  const {m, ctx} = a, p = ctx.player;
  const inCamp = !p.dead && Math.hypot(p.x - m.home[0], p.z - m.home[1]) < m.def.leash + CAMP.chase;
  const was = m.bst.alertT > 0, mind = smartMind(a); // a smart enemy is alerted by what it saw, heard or felt (smart/senses.js), not by the player's true distance
  if (!inCamp) m.bst.alertT = 0;
  else if (mind) { if (mind.noticed || a.mobs.time - mind.evidenceT < CAMP.calm || m.bst.roused) m.bst.alertT = intelOf(m.kind).forget; else m.bst.alertT = Math.max(0, (m.bst.alertT ?? 0) - a.dt); }
  else if (m.provoked > 0 || m.bst.roused || (a.dist < sight && sees(a, eye(a, 0.9)))) m.bst.alertT = CAMP.calm;
  else m.bst.alertT = Math.max(0, (m.bst.alertT ?? 0) - a.dt);
  m.bst.roused = false;
  if (m.bst.alertT > 0 && !was) { go(m, "shout", CAMP.shout); warn(m, CAMP.shout); say(a, shout); }
  return m.bst.alertT > 0;
}

/** Command. Wakes the residents of some kinds within `radius` blocks (a shout, a whistle, the parrot's squawk). */
function rouse(a, kinds, radius) {
  const b = a.m.body;
  for (const o of a.mobs.list) if (o !== a.m && kinds.has(o.kind) && Math.hypot(o.body.x - b.x, o.body.z - b.z) < radius) { (o.bst ??= {}).roused = true; if (a.m.mind) shareLkp(a.m.mind, o); } // the shout tells the crew where, not just that
}

/** Command. Off duty: back to its post, then strolls round it. */
export function offDuty(a) {
  const {m} = a, b = m.body;
  if (m.state !== "idle" && m.state !== "walk") go(m, "idle", 1);
  if (Math.hypot(b.x - m.home[0], b.z - m.home[1]) > 6) { m.state = "walk"; m.dir = heading(m.home[0] - b.x, m.home[1] - b.z); steer(a, m.dir, 1.4); }
  else wander(a, 5, 0.8, [3, 5]);
  a.idleSound(24);
  return drive(a);
}

/** The orcs of an Orc Camp (bestiary/races.js): one crew, so a shout rouses them all. */
export const ORC_CREW = new Set(["orc"]);
/** Pure function. The crew a camp resident belongs to. @example crewOf("pirate_gunner").has("pirate_captain") // true */
const crewOf = kind => (ORC_CREW.has(kind) ? ORC_CREW : BANDITS.has(kind) ? BANDITS : CULTISTS.has(kind) ? CULTISTS : PIRATES);

/** Command. The shout: stands and faces the player while its tell runs, then raises the alarm for its crew. True while shouting. */
export function shouting(a) {
  const {m} = a;
  if (m.state !== "shout") return false;
  a.face(a.toP); steer(a, 0, 0, {face: false});
  if (m.timer <= 0) { go(m, "chase", 0); rouse(a, crewOf(m.kind), CAMP.alarm); }
  return true;
}

/**
 * Command. Close fighting: runs in, raises its weapon for `wind` s (state "wind", the tell), strikes, recovers `every` s.
 * @param {object} o - {reach, wind, damage, knock, every, speed, sound}
 */
export function melee(a, o) {
  const smart = smartMelee(a, o);
  if (smart) return smart;
  const {m, toP} = a;
  if (m.state === "wind") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { say(a, o.sound); if (touching(a, o.reach + 0.4)) hurtPlayer(a, o.damage * power(m), o.knock, m.kind); go(m, "recover", o.every); }
    return drive(a);
  }
  if (m.state === "recover") { steer(a, toP, o.speed * 0.3); if (m.timer <= 0) go(m, "chase", 0); return drive(a); }
  m.state = "chase";
  steer(a, toP, a.dist > o.reach * 0.8 ? o.speed : 0);
  if (touching(a, o.reach)) { go(m, "wind", o.wind); warn(m, o.wind); }
  return drive(a);
}

/**
 * Command. Fighting from range: keeps between keep[0] and keep[1] blocks, circling, and shoots (kit `volley`: the wind-up is the tell).
 * @param {object} o - {keep: [near, far], speed, shot: volley options}
 */
export function skirmish(a, o) {
  const smart = smartShooter(a, o.io ??= slingIO(o));
  if (smart) return smart;
  const {m, toP} = a;
  if ((m.bst.winding > 0 || a.dist < o.keep[1] + 4) && volley(a, o.shot)) { m.state = "aim"; a.face(toP); steer(a, 0, 0, {face: false}); return drive(a); }
  m.state = "chase";
  const side = m.id % 2 ? 1 : -1, want = a.dist < o.keep[0] ? toP + Math.PI : a.dist > o.keep[1] ? toP : toP + side * Math.PI / 2;
  steer(a, want, a.dist > o.keep[1] ? o.speed : o.speed * 0.6, {face: false}); a.face(toP);
  return drive(a);
}

/* ---------- gunfights (owner msg 214: armed people to fight, with the real guns) ---------- */

/**
 * Camp people shoot the guns of military/data.js (the combat arsenal's numbers: damage per pellet, pellets, spread, magazine, reload, sound,
 * tracer colour, falloff). People are made fairer than the player's own gun: they deal ENEMY_DAMAGE of the gun's damage, aim ENEMY_SPREAD
 * degrees wider, and a moving player is harder to hit (MOVE_SPREAD degrees per block per second). Owner msgs 169/172: every attack is fair
 * and telegraphed, so each burst starts with an aim of `aim` s: the gun comes up, the body blinks (warn) and a red glint shows at the muzzle.
 */
const ENEMY_DAMAGE = 0.35, ENEMY_SPREAD = 2.5, MOVE_SPREAD = 1.5;
/** A bullet hits the player when it passes within PLAYER_RADIUS blocks of the chest (CHEST blocks over the feet). */
const PLAYER_RADIUS = 0.45, CHEST = 1.1;
/** Muzzle: blocks in front of the body and over the feet. Knockback of a hit. */
const MUZZLE = {front: 0.55, up: 1.35}, SHOT_KNOCK = 1.5;
/** Cover search: rings (blocks) round the shooter, headings per ring; a spot is cover when a block lies between its crouched chest (0.7 over the feet: the reload pose crouches, so a one-block crate hides it) and your eyes. */
/** Shooters rest this long (s, least and extra) between bursts; a hurt one below HURT_SHARE of its health dives for cover. */
const BURST_REST = [0.8, 1.2], HURT_SHARE = 0.5;
const GLINT = [1, 0.25, 0.2], MUZZLE_FLASH = [1, 0.85, 0.5];
const DEG = Math.PI / 180;


/**
 * Pure function. How far (blocks) a ray from `from` along unit `dir` passes from a point.
 * @example missBy([0, 0, 0], [1, 0, 0], [5, 2, 0]) // 2
 * @example missBy([0, 0, 0], [1, 0, 0], [5, 0, 0]) // 0
 */
export function missBy(from, dir, point) {
  const d = [point[0] - from[0], point[1] - from[1], point[2] - from[2]], t = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2];
  return Math.hypot(d[0] - dir[0] * t, d[1] - dir[1] * t, d[2] - dir[2] * t);
}

/** Near-pure function (uses Math.random). A unit direction within about `degrees` of `dir` (a square cone). */
export function jitter(dir, degrees) {
  const s = Math.tan(degrees * DEG);
  return unit([dir[0] + (Math.random() * 2 - 1) * s, dir[1] + (Math.random() * 2 - 1) * s, dir[2] + (Math.random() * 2 - 1) * s]);
}

/** Query. The muzzle of a person facing its yaw. */
export const muzzleOf = m => [m.body.x - Math.sin(m.yaw) * MUZZLE.front, m.body.y + MUZZLE.up, m.body.z - Math.cos(m.yaw) * MUZZLE.front];

/**
 * Command. One shot of a gun at the player: each pellet flies within the spread; a block in the way stops it (a puff of dust where it
 * lands), a pellet that passes the chest hurts. Draws the tracers (mobs.hooks.tracer, bestiary/runtime.js) and plays the gun's sound.
 * @param {object} a - AI step
 * @param {object} gun - a military/data.js GUNS entry
 */
export function fireGun(a, gun, aimAt = null, spreadDeg = null) {
  const {m, mobs, ctx} = a, p = ctx.player, w = mobs.world, from = muzzleOf(m), chest = [p.x, p.y + CHEST, p.z];
  const toChest = [chest[0] - from[0], chest[1] - from[1], chest[2] - from[2]], dist = Math.hypot(...toChest); // the bullet's real path is checked against the real chest below
  const aim = aimAt ? unit([aimAt[0] - from[0], aimAt[1] - from[1], aimAt[2] - from[2]]) : unit(toChest); // a smart enemy aims where it believes the player is (smart/brain.js)
  const spread = spreadDeg ?? gun.spread + ENEMY_SPREAD + MOVE_SPREAD * (ctx.playerSpeed ?? 0), tracer = AMMO[gun.ammo[0]].tracer;
  let damage = 0;
  for (let i = 0; i < gun.pellets; i++) {
    const dir = jitter(aim, spread), block = mobs.hooks.rayShot(from, dir, gun.range); // the world and the assemblies: a tank's hull or a car's glass stops a bullet
    const reach = block ? block.t : gun.range, passes = reach > dist - PLAYER_RADIUS && !p.dead && missBy(from, dir, chest) < PLAYER_RADIUS;
    const end = passes ? dist : reach, at = [from[0] + dir[0] * end, from[1] + dir[1] * end, from[2] + dir[2] * end];
    if (passes) damage += gun.dmg * falloffShare(gun, dist) * ENEMY_DAMAGE * power(m);
    else {
      if (block?.asm) mobs.hooks.hitAssembly(block, gun.dmg * falloffShare(gun, reach) * ENEMY_DAMAGE * power(m), at); // a vehicle takes the hit after its armour (vehicles/armor.js)
      else if (block) mobs.hooks.bulletLanded(block, at, dir); // the hole, dust or sparks and sounds of the material (military/impacts.js)
      mobs.hooks.bulletPassed(from, dir, end); // a miss near your head whistles
    }
    mobs.hooks.tracer(from, at, tracer);
  }
  mobs.hooks.particles.burst(from, MUZZLE_FLASH, 6, 1.5, 0.07, 0.12, 0);
  mobs.hooks.sound(gun.sfx, from[0], from[1], from[2]);
  if (damage > 0) hurtPlayer(a, damage, SHOT_KNOCK, m.kind);
}

/**
 * Query. The nearest cover spot within the shooter's leash (bestiary/cover.js `findCover`: a block between its chest and the player's eyes, a walk that reaches it), or null.
 * @returns {number[]|null} [x, z] (cell centre)
 */
export function coverSpot(a) {
  const {m, mobs, ctx} = a;
  return findCover(mobs.world, m.body, ctx.player, "hide", {home: m.home, leash: m.def.leash})?.spot ?? null;
}

/** Command. Starts a reload: heads for cover (if there is any) while the hands work. */
function startReload(a, o, gun) {
  const {m} = a;
  m.bst.cover = coverSpot(a);
  go(m, "reload", gun.reload * o.reloadSlow);
  say(a, "bst_gun_reload", 0.7);
}

/** Sling and bolt throwers: the spread of the old brain was none (perfect aim at the true spot); a smart one aims at the believed spot, so it gets this much spread (degrees) plus the moving-target term. */
const SHOT_SPREAD = 2.5;

/** Pure function. The weapon description of a gun profile for the smart brain (made once per profile, see `gunfight`). */
function gunIO(o) {
  const gun = GUNS[o.gun];
  return {
    mag: gun.mag, cooldown: gun.cooldown, rest: BURST_REST, range: gun.range, keep: o.keep, speed: o.speed, aim: o.aim, burst: o.burst, gap: o.gap, aimSound: o.aimSound,
    reload: () => gun.reload * o.reloadSlow, muzzle: muzzleOf,
    baseSpread: a => gun.spread + ENEMY_SPREAD + MOVE_SPREAD * Math.max(ctxSpeed(a), Math.hypot(a.m.mind.vel[0], a.m.mind.vel[1])), // never tighter than the old brain's
    fireOnce: (a, at, deg) => fireGun(a, gun, at, deg),
  };
}

/** Pure function. The weapon description of a sling or bolt profile (kit `volley`) for the smart brain. */
function slingIO(o) {
  const S = o.shot;
  return {
    mag: Infinity, cooldown: S.every, rest: [S.every, 0], range: o.keep[1] + 4, keep: o.keep, speed: o.speed, aim: S.wind, burst: 1, gap: S.every, aimSound: S.windSound, windup: true, projSpeed: S.speed,
    reload: () => 0, muzzle: m => [m.body.x, m.body.y + m.body.h * (S.from ?? 0.7), m.body.z],
    baseSpread: a => SHOT_SPREAD + MOVE_SPREAD * Math.max(ctxSpeed(a), Math.hypot(a.m.mind.vel[0], a.m.mind.vel[1])),
    fireOnce(a, at, deg) {
      const b = a.m.body, k = S.speed * Math.tan(deg * DEG);
      shootAtPlayer(a, {from: [b.x, b.y + b.h * (S.from ?? 0.7), b.z], speed: S.speed, damage: S.damage * power(a.m), look: S.look, gravity: S.gravity ?? 9, spread: [(Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k]});
      say(a, S.sound);
    },
  };
}
/** Query. The player's real speed as the old brain read it. */
const ctxSpeed = a => a.ctx.playerSpeed ?? 0;

/**
 * Command. A gunfight: keeps between keep[0] and keep[1] blocks (circling), aims `aim` s (the tell), fires a burst of `burst` shots
 * `gap` s apart (never faster than the gun's own cooldown), and when the magazine is empty reloads behind cover. A hurt shooter takes
 * cover once. Moves toward you when it cannot see you.
 * @param {object} o - {gun: military/data.js GUNS key, keep: [near, far], aim, burst, gap, speed, reloadSlow: reload time x, aimSound?}
 */
export function gunfight(a, o) {
  const smart = smartShooter(a, o.io ??= gunIO(o));
  if (smart) return smart;
  const {m, toP} = a, b = m.body, gun = GUNS[o.gun];
  m.bst.loaded ??= gun.mag;
  m.bst.restT = Math.max(0, (m.bst.restT ?? 0) - a.dt);
  if (m.state === "reload") {
    const c = m.bst.cover, far = c && Math.hypot(c[0] - b.x, c[1] - b.z) > 0.6;
    if (far) steer(a, heading(c[0] - b.x, c[1] - b.z), o.speed * 1.2); else { steer(a, 0, 0, {face: false}); a.face(toP); }
    if (m.timer <= 0) { m.bst.loaded = gun.mag; go(m, "chase", 0); }
    return drive(a);
  }
  if (m.state === "aim") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (Math.random() < a.dt * 20) { const f = muzzleOf(m); a.mobs.hooks.particles.add(f, [0, 0, 0], GLINT, 0.08, 0.12, 0); } // the red glint at the muzzle
    if (m.timer <= 0) { go(m, "fire", 0); m.bst.burstLeft = o.burst; }
    return drive(a);
  }
  if (m.state === "fire") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0 && m.bst.burstLeft > 0 && m.bst.loaded > 0) { fireGun(a, gun); m.bst.burstLeft--; m.bst.loaded--; m.timer = Math.max(o.gap, gun.cooldown); }
    if (m.timer <= 0 || m.bst.loaded <= 0) {
      if (m.bst.loaded <= 0) startReload(a, o, gun);
      else { go(m, "chase", 0); m.bst.restT = BURST_REST[0] + Math.random() * BURST_REST[1]; }
    }
    return drive(a);
  }
  if (!m.bst.tookCover && m.health < (m.bst.maxHealth ?? m.def.health * power(m)) * HURT_SHARE) { m.bst.tookCover = true; startReload(a, o, gun); return drive(a); }
  m.state = "chase";
  const seen = sees(a, muzzleOf(m));
  if (seen && a.dist < gun.range && m.bst.restT <= 0) { go(m, "aim", o.aim); warn(m, o.aim); say(a, o.aimSound ?? "bst_gun_cock", 0.8); return drive(a); }
  const side = m.id % 2 ? 1 : -1, want = !seen ? toP : a.dist < o.keep[0] ? toP + Math.PI : a.dist > o.keep[1] ? toP : toP + side * Math.PI / 2;
  steer(a, want, !seen || a.dist > o.keep[1] ? o.speed : o.speed * 0.5, {face: false}); a.face(seen ? toP : want);
  return drive(a);
}

/** Command. The pose of a shooter: the gun arm (and the other hand on a long gun) raised while it aims and fires, crouched while it reloads. */
export function gunPose(m, {P, set}, long) {
  const s = m.state, up = s === "aim" || s === "fire" || s === "peek";
  if (up) { set("armR", Math.PI / 2, 0, 0); if (long) set("armL", Math.PI / 2, 0, 0.5); }
  else if (s === "reload" || s === "hide") { set("armR", 0.9, 0, 0.4); set("armL", 1.1, 0, -0.4); P.body.position.y = 0.92; set("legL", -0.9); set("legR", 0.4); }
  if (s !== "reload" && s !== "hide") P.body.position.y = 1.07;
}

/* ---------- 29. Bandit ---------- */
const PONCHO = ["#a8442a", "#8a6a2a", "#5a6a3a", "#6a3a4a"], BANDIT_SND = {hurt: "bst_person_hurt", die: "bst_person_die"};
const BANDIT_HIT = {reach: 1.8, wind: 0.55, damage: 3, knock: 4, every: 1.2, speed: 3.2, sound: "bst_club_swing"};
const bandit = entry("bandit", {
  def: {name: "Bandit", note: "Lives in camps in the badlands. Shouts when it spots you.", size: [0.6, 1.8], health: 14, speed: 3.2, cap: 8, danger: 4, hostile: true, leash: 22, blood: [0.75, 0.2, 0.2],
    drops: [["gnome_coin", 1, 2, 0.6], ["rope", 1, 1, 0.3], ["trail_loaf", 1, 1, 0.2]], snd: {idle: "bst_bandit_hum", ...BANDIT_SND},
    buddy: {element: "beast", rarity: 2, catch: 0.35, size: "medium", moves: [move("club", "Club", "beast", 4, "melee"), move("holler", "Holler", "beast", 0, "buff")]}},
  variant: key => personLook(key ?? randomPerson(PONCHO.length)),
  model: ({shirt, skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: "#6a5a48", pants: "#4a3e32", boots: "#2a221a"}),
    deco("poncho", "body", [0.66, 0.4, 0.42], [0, 0.12, 0], PONCHO[shirt]), deco("ponchoStripe", "body", [0.67, 0.06, 0.43], [0, 0.02, 0], "#e8d8a8"),
    deco("mask", "head", [0.46, 0.16, 0.08], [0, -0.1, -0.2], "#3a2a22"), deco("hat", "head", [0.5, 0.1, 0.5], [0, 0.24, 0], "#5a4630"), deco("hatTop", "head", [0.3, 0.14, 0.3], [0, 0.34, 0], "#5a4630"),
    limb("club", "handR", [0.12, 0.6, 0.12], [0, -0.02, 0], "#6a4a2a"), deco("clubKnot", "club", [0.18, 0.18, 0.18], [0, -0.52, 0], "#4a3220"),
  ],
  ai(a) {
    if (!watch(a, "bst_bandit_shout")) return offDuty(a);
    if (shouting(a)) return drive(a);
    return melee(a, BANDIT_HIT);
  },
  anim(m, {set, swing}) {
    const s = m.state;
    walkPose(set, swing, s === "wind" || s === "recover" || s === "shout");
    if (s === "wind") set("armR", 2.7, 0, -0.2); else if (s === "recover") set("armR", 0.6); else if (s === "shout") { set("armR", 2.9, 0, 0.3); set("armL", 2.9, 0, -0.3); }
  },
});

/* ---------- 30. Bandit slinger ---------- */
const SLING = {keep: [7, 12], speed: 2.6, shot: {wind: 1.0, every: 2.6, look: "pebble", speed: 15, damage: 3, gravity: 9, from: 0.95, sound: "bst_sling_loose", windSound: "bst_sling_whirl"}};
const slinger = entry("bandit_slinger", {
  def: {name: "Bandit Slinger", note: "Keeps its distance and whirls a sling before each stone.", size: [0.6, 1.8], health: 10, speed: 2.6, cap: 6, danger: 4, hostile: true, leash: 22, blood: [0.75, 0.2, 0.2],
    drops: [["pebble", 2, 4, 1], ["gnome_coin", 1, 1, 0.5]], snd: {idle: "bst_bandit_hum", ...BANDIT_SND},
    buddy: {element: "beast", rarity: 2, catch: 0.35, size: "medium", moves: [move("sling", "Sling", "stone", 3, "shot"), move("duck", "Duck", "beast", 0, "buff")]}},
  variant: key => personLook(key ?? randomPerson(PONCHO.length)),
  model: ({shirt, skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: PONCHO[shirt], pants: "#4a3e32", boots: "#2a221a"}),
    deco("hood", "head", [0.5, 0.36, 0.48], [0, 0.08, 0.04], "#4a4038"), deco("hoodPeak", "head", [0.3, 0.12, 0.16], [0, 0.26, 0.2], "#4a4038"),
    deco("scarf", "head", [0.46, 0.14, 0.06], [0, -0.13, -0.2], "#a83a2a"), deco("pouch", "body", [0.16, 0.14, 0.1], [0.2, -0.3, -0.18], "#7a5a3a"),
    limb("sling", "handR", [0.03, 0.5, 0.03], [0, -0.06, 0], "#c8b088"), deco("stone", "sling", [0.1, 0.1, 0.1], [0, -0.5, 0], "#9a9a92"),
  ],
  ai(a) {
    if (!watch(a, "bst_bandit_shout")) return offDuty(a);
    if (shouting(a)) return drive(a);
    return skirmish(a, SLING);
  },
  anim(m, {set, swing}) {
    const whirl = m.bst.winding > 0;
    walkPose(set, swing, whirl);
    if (whirl) { set("armR", Math.PI, 0, 0.15); set("handR", 0, m.age * 16, 0); set("sling", 0, 0, 1.3); } // the sling whirls overhead: the tell
    else { set("handR", 0, 0, 0); set("sling", 0, 0, 0); }
  },
});

/* ---------- 31. Bandit chief ---------- */
/** Bandit chief: lifts the maul for `wind` s facing one way (it does not turn), then slams: `damage` within `reach`, and a shockwave
 *  along that way for `line` blocks, `width` to each side, `lineDamage`. */
const CHIEF = {wind: 1.3, reach: 2.6, line: 7, width: 1.1, damage: 6, lineDamage: 4, knock: 8, every: 2.2, speed: 2.6};
const DUST = [0.6, 0.5, 0.38];
const chief = entry("bandit_chief", {
  def: {name: "Bandit Chief", note: "Maul slam runs along the ground; step aside. Carries the armoury key.", size: [0.8, 2.0], health: 60, speed: CHIEF.speed, cap: 1, danger: 4, hostile: true, leash: 20, weight: 0.3, blood: [0.75, 0.2, 0.2],
    drops: [["armoury_key", 1, 1, 1], ["gnome_coin", 6, 10, 1], ["marshal_revolver", 1, 1, 0.35], ["rnd_heavy", 6, 12, 1], ["iron_ingot", 1, 2, 1]], snd: {idle: "bst_bandit_hum", hurt: "bst_person_hurt", die: "bst_chief_die"},
    buddy: {element: "stone", rarity: 4, catch: 0.15, size: "medium", moves: [move("slam", "Maul Slam", "stone", 7, "area"), move("bellow", "Bellow", "beast", 0, "buff")]}},
  variant: key => personLook(key ?? randomPerson(1)),
  model: ({skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: "#3a3430", pants: "#2e2620", boots: "#1e1812", big: true}),
    deco("coat", "body", [0.74, 0.5, 0.44], [0, -0.32, 0.02], "#5a2a22"), deco("coatTrim", "body", [0.75, 0.06, 0.45], [0, -0.56, 0.02], "#c8a050"),
    deco("beard", "head", [0.4, 0.18, 0.1], [0, -0.16, -0.2], "#3a2418"), deco("brim", "head", [0.8, 0.06, 0.8], [0, 0.24, 0], "#2a1e16"), deco("crown", "head", [0.44, 0.22, 0.44], [0, 0.36, 0], "#2a1e16"),
    deco("band", "head", [0.46, 0.06, 0.46], [0, 0.28, 0], "#a83a2a"),
    limb("maul", "handR", [0.09, 0.9, 0.09], [0, 0, 0], "#6a4a2a"), deco("maulHead", "maul", [0.34, 0.3, 0.5], [0, -0.85, 0], "#5a5a5e"), deco("maulBand", "maul", [0.36, 0.08, 0.52], [0, -0.85, 0], "#8a7a5a"),
  ],
  ai(a) {
    const {m, ctx, toP} = a, b = m.body, p = ctx.player;
    if (!watch(a, "bst_chief_roar")) return offDuty(a);
    if (shouting(a)) { if (m.timer <= 0) rouse(a, BANDITS, 30); return drive(a); }
    if (m.state === "slamWind") {
      a.face(m.dir); steer(a, 0, 0, {face: false});
      if (m.timer <= 0) {
        say(a, "bst_maul_slam");
        const fx = -Math.sin(m.dir), fz = -Math.cos(m.dir), dx = p.x - b.x, dz = p.z - b.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        const low = Math.abs(p.y - b.y) < 1.5;
        if (touching(a, CHIEF.reach, 1.8)) hurtPlayer(a, CHIEF.damage * power(m), CHIEF.knock, "bandit_chief");
        else if (low && along > 0 && along < CHIEF.line && side < CHIEF.width) hurtPlayer(a, CHIEF.lineDamage * power(m), CHIEF.knock * 0.6, "bandit_chief");
        for (let d = 1; d <= CHIEF.line; d++) a.mobs.hooks.particles.burst([b.x + fx * d, b.y + 0.2, b.z + fz * d], DUST, 6, 2.2, 0.14, 0.6, 4);
        go(m, "recover", CHIEF.every);
      }
      return drive(a);
    }
    if (m.state === "recover") { steer(a, toP, CHIEF.speed * 0.3); if (m.timer <= 0) go(m, "chase", 0); return drive(a); }
    m.state = "chase";
    steer(a, toP, a.dist > CHIEF.reach ? CHIEF.speed : 0);
    if (a.dist < CHIEF.reach + 1.5 && Math.abs(p.y - b.y) < 2) { go(m, "slamWind", CHIEF.wind); warn(m, CHIEF.wind); m.dir = toP; say(a, "bst_chief_roar"); }
    return drive(a);
  },
  anim(m, {set, swing}) {
    const s = m.state, up = s === "slamWind", down = s === "recover";
    walkPose(set, swing, true);
    if (up) { set("armR", 3.1, 0, -0.1); set("armL", 3.1, 0, 0.1); set("body", 0.15); }
    else if (down) { set("armR", 0.9); set("armL", 0.9); set("body", -0.3); }
    else if (s === "shout") { set("armR", 2.8, 0, 0.3); set("body", 0.1); }
    else { set("armR", 0.35); set("body", 0); }
  },
});
/** The cult of the underground (bestiary/underground/cultists.js): one crew, woken together. */
const CULTISTS = new Set(["hollow_cultist"]);
const BANDITS = new Set(["bandit", "bandit_slinger", "bandit_chief", "bandit_gunman", "bandit_rifleman"]);

/* ---------- bandit gunman and rifleman ---------- */
/** Bandit gunman: a pocket pistol, bursts of three from mid range. Rifleman: the ranger rifle from the lookout, one slow aimed shot. */
const PISTOL = {gun: "pocket_pistol", keep: [6, 13], aim: 0.8, burst: 3, gap: 0.3, speed: 2.8, reloadSlow: 1.4};
const RIFLE = {gun: "ranger_rifle", keep: [12, 26], aim: 1.3, burst: 1, gap: 0.5, speed: 2.2, reloadSlow: 1.4};
const gunman = entry("bandit_gunman", {
  def: {name: "Bandit Gunman", note: "Raises a pistol before each burst, reloads behind cover.", size: [0.6, 1.8], health: 14, speed: PISTOL.speed, cap: 6, danger: 4, hostile: true, leash: 24, blood: [0.75, 0.2, 0.2],
    drops: [["rnd_light", 6, 14, 1], ["gnome_coin", 1, 3, 0.6], ["pocket_pistol", 1, 1, 0.12]], snd: {idle: "bst_bandit_hum", ...BANDIT_SND},
    buddy: {element: "metal", rarity: 2, catch: 0.3, size: "medium", moves: [move("burst", "Pistol Burst", "metal", 4, "shot"), move("cover", "Take Cover", "stone", 0, "buff")]}},
  variant: key => personLook(key ?? randomPerson(PONCHO.length)),
  model: ({shirt, skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: "#5a4a3a", pants: "#3a3028", boots: "#2a221a"}),
    deco("vest", "body", [0.6, 0.5, 0.36], [0, 0.04, 0], PONCHO[shirt]), deco("bandolier", "body", [0.08, 0.7, 0.36], [0.1, 0.0, 0], "#7a5a2a", {rot: [0, 0, 0.6]}),
    deco("scarfG", "head", [0.46, 0.14, 0.08], [0, -0.12, -0.2], "#2a2a30"), deco("brimG", "head", [0.66, 0.06, 0.66], [0, 0.24, 0], "#3a2e22"), deco("crownG", "head", [0.36, 0.16, 0.36], [0, 0.34, 0], "#3a2e22"),
    limb("pistol", "handR", [0.08, 0.3, 0.12], [0, -0.02, -0.03], "#3a3d46"), deco("grip", "pistol", [0.07, 0.1, 0.08], [0, -0.04, 0.07], "#6a4a2a"),
  ],
  ai(a) {
    if (!watch(a, "bst_bandit_shout", SIGHT.gunman)) return offDuty(a);
    if (shouting(a)) return drive(a);
    return gunfight(a, PISTOL);
  },
  anim(m, pose) {
    const s = m.state;
    walkPose(pose.set, pose.swing, s === "aim" || s === "fire" || s === "reload" || s === "shout");
    if (s === "shout") { pose.set("armR", 2.9, 0, 0.3); pose.set("armL", 2.9, 0, -0.3); }
    gunPose(m, pose, false);
  },
});
const rifleman = entry("bandit_rifleman", {
  def: {name: "Bandit Rifleman", note: "Watches from the lookout. Aims long before one rifle shot.", size: [0.6, 1.8], health: 12, speed: RIFLE.speed, cap: 4, danger: 4, hostile: true, leash: 26, blood: [0.75, 0.2, 0.2],
    drops: [["rnd_rifle", 6, 12, 1], ["gnome_coin", 1, 3, 0.6], ["ranger_rifle", 1, 1, 0.1]], snd: {idle: "bst_bandit_hum", ...BANDIT_SND},
    buddy: {element: "metal", rarity: 3, catch: 0.25, size: "medium", moves: [move("aimed_shot", "Aimed Shot", "metal", 6, "shot"), move("lookout", "Lookout", "air", 0, "buff")]}},
  variant: key => personLook(key ?? randomPerson(PONCHO.length)),
  model: ({shirt, skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: PONCHO[shirt], pants: "#4a3e32", boots: "#2a221a"}),
    deco("duster", "body", [0.62, 0.5, 0.4], [0, -0.32, 0.02], "#6a5a42"),
    deco("hoodR", "head", [0.5, 0.36, 0.48], [0, 0.08, 0.04], "#5a4a38"), deco("goggles", "head", [0.42, 0.08, 0.04], [0, 0.06, -0.22], "#2a3a40"),
    limb("rifle", "handR", [0.08, 0.9, 0.14], [0, 0.1, -0.03], "#6a5a3a"), deco("barrelR", "rifle", [0.05, 0.4, 0.05], [0, -0.95, 0], "#5a5e68"), deco("scopeR", "rifle", [0.06, 0.26, 0.06], [0, -0.4, -0.11], "#2a2a2e"),
  ],
  ai(a) {
    if (!watch(a, "bst_bandit_shout", SIGHT.rifleman)) return offDuty(a);
    if (shouting(a)) return drive(a);
    return gunfight(a, RIFLE);
  },
  anim(m, pose) {
    const s = m.state;
    walkPose(pose.set, pose.swing, s === "aim" || s === "fire" || s === "reload" || s === "shout");
    if (s === "shout") { pose.set("armR", 2.9, 0, 0.3); pose.set("armL", 2.9, 0, -0.3); }
    gunPose(m, pose, true);
  },
});

/* ---------- 32. Pirate deckhand ---------- */
const STRIPE = ["#e8e4dc", "#c8d4e8"], PIRATE_SND = {hurt: "bst_person_hurt", die: "bst_person_die"};
const DECK_HIT = {reach: 1.9, wind: 0.5, damage: 3, knock: 4, every: 1.1, speed: 3.3, sound: "bst_cutlass_swing"};
/** Pure function. A cutlass in the right hand (blade along the arm: up when the arm is raised). */
const cutlass = () => [limb("blade", "handR", [0.04, 0.75, 0.12], [0, -0.04, -0.02], "#d8dce0"), deco("guard", "blade", [0.08, 0.05, 0.22], [0, -0.02, 0], "#c8a040")];
const pirate = entry("pirate", {
  def: {name: "Pirate Deckhand", note: "Patrols the cove. Raises the cutlass before a slash.", size: [0.6, 1.8], health: 14, speed: 3.3, cap: 8, danger: 4, hostile: true, leash: 24, blood: [0.75, 0.2, 0.2],
    drops: [["gnome_coin", 1, 2, 0.6], ["rope", 1, 2, 0.4]], snd: {idle: "bst_pirate_hum", ...PIRATE_SND},
    buddy: {element: "water", rarity: 2, catch: 0.35, size: "medium", moves: [move("slash", "Cutlass Slash", "metal", 4, "melee"), move("swab", "Swab", "water", 2, "area")]}},
  variant: key => personLook(key ?? randomPerson(STRIPE.length)),
  model: ({shirt, skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: STRIPE[shirt], pants: "#2a3448", boots: "#2a1e16", belt: "#6a4a2a"}),
    ...[-0.18, 0.02, 0.22].map((y, i) => deco(`stripe${i}`, "body", [0.57, 0.07, 0.33], [0, y, 0], "#2a3a6a")),
    deco("bandana", "head", [0.46, 0.14, 0.46], [0, 0.18, 0], "#c03028"), deco("knot", "head", [0.1, 0.12, 0.12], [0, 0.12, 0.26], "#c03028"),
    deco("earring", "head", [0.04, 0.06, 0.04], [0.23, -0.06, 0], "#e8c040"), deco("stubble", "head", [0.3, 0.08, 0.02], [0, -0.17, -0.215], "#5a4a3a"),
    ...cutlass(),
  ],
  ai(a) {
    if (!watch(a, "bst_pirate_shout")) return offDuty(a);
    if (shouting(a)) return drive(a);
    return melee(a, DECK_HIT);
  },
  anim(m, {set, swing}) {
    const s = m.state;
    walkPose(set, swing, s === "wind" || s === "recover");
    if (s === "wind") set("armR", 2.5, 0, -0.3); else if (s === "recover") set("armR", 0.4, 0.6, 0);
  },
});

/* ---------- 33. Pirate gunner ---------- */
/** Pirate gunner: a blunderbuss (the arsenal's scatter gun): raises it and the pan fizzes for `aim` s (the tell), one spray of pellets, best
 *  up close; six shells, then it reloads behind cover. */
const GUN = {gun: "scatter_gun", keep: [4, 10], aim: 1.1, burst: 1, gap: 1, speed: 2.4, reloadSlow: 1.2, aimSound: "bst_flintlock_fizz"};
const SPARK = [1, 0.8, 0.3];
const gunner = entry("pirate_gunner", {
  def: {name: "Pirate Gunner", note: "The pan fizzes before the blunderbuss fires a spray of shot.", size: [0.6, 1.8], health: 10, speed: GUN.speed, cap: 6, danger: 4, hostile: true, leash: 24, blood: [0.75, 0.2, 0.2],
    drops: [["rnd_shell", 3, 8, 1], ["gnome_coin", 1, 3, 0.7], ["scatter_gun", 1, 1, 0.1]], snd: {idle: "bst_pirate_hum", ...PIRATE_SND},
    buddy: {element: "fire", rarity: 3, catch: 0.3, size: "medium", moves: [move("blunderbuss", "Blunderbuss", "fire", 5, "shot"), move("powder_smoke", "Powder Smoke", "fire", 0, "buff")]}},
  variant: key => personLook(key ?? randomPerson(1)),
  model: ({skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: "#2a2a34", pants: "#3a2e22", boots: "#1e1812", belt: "#6a4a2a"}),
    deco("coat", "body", [0.62, 0.5, 0.4], [0, -0.3, 0.02], "#3a4a6a"), deco("lapel", "body", [0.2, 0.4, 0.02], [0, 0.06, -0.17], "#e8e0d0"),
    deco("tricorn", "head", [0.62, 0.12, 0.5], [0, 0.26, 0], "#1e1a1a"), deco("tricornUp", "head", [0.5, 0.14, 0.08], [0, 0.34, -0.22], "#1e1a1a"),
    deco("trim", "head", [0.63, 0.03, 0.51], [0, 0.21, 0], "#c8a040"), deco("moustache", "head", [0.24, 0.05, 0.03], [0, -0.08, -0.225], "#2a1e16"),
    limb("pistol", "handR", [0.1, 0.6, 0.14], [0, 0.1, -0.03], "#4a3a2a"), deco("barrel", "pistol", [0.08, 0.4, 0.08], [0, -0.75, 0], "#7a6a4a"),
    deco("bell", "pistol", [0.15, 0.08, 0.15], [0, -0.98, 0], "#8a7a4a"), deco("pan", "pistol", [0.1, 0.08, 0.06], [0, -0.12, 0.09], "#8a7a5a"),
  ],
  ai(a) {
    const {m} = a, b = m.body;
    if (!watch(a, "bst_pirate_shout", SIGHT.gunman)) return offDuty(a);
    if (shouting(a)) return drive(a);
    if (m.state === "aim" && Math.random() < a.dt * 30) a.mobs.hooks.particles.add([b.x + Math.cos(m.yaw) * 0.4 - Math.sin(m.yaw) * 0.5, b.y + 1.35, b.z - Math.sin(m.yaw) * 0.4 - Math.cos(m.yaw) * 0.5], [0, 1, 0], SPARK, 0.05, 0.3, -1); // the fizz at the pan
    return gunfight(a, GUN);
  },
  anim(m, pose) {
    const s = m.state;
    walkPose(pose.set, pose.swing, s === "aim" || s === "fire" || s === "reload");
    gunPose(m, pose, true);
  },
});

/* ---------- 34. Pirate captain ---------- */
/** Pirate captain: stands guard (blocks hits from within `parry` rad of the way it faces) and closes in; at `reach` it raises the cutlass
 *  for `wind` s and slashes; it whistles its crew over when the fight starts. */
const CAPTAIN = {parry: 1.0, wind: 0.6, reach: 2.0, damage: 5, knock: 5, every: 0.9, speed: 2.8, crew: 32, shootFrom: 7, sound: "bst_cutlass_swing"};
/** The captain's revolver, used while you stay beyond CAPTAIN.shootFrom blocks. */
const REVOLVER = {gun: "marshal_revolver", keep: [4, 12], aim: 1.0, burst: 2, gap: 0.6, speed: 2.8, reloadSlow: 1.3};
const captain = entry("pirate_captain", {
  def: {name: "Pirate Captain", note: "Parries blows from the front, shoots from afar, whistles for the crew.", size: [0.8, 2.0], health: 50, speed: CAPTAIN.speed, cap: 1, danger: 4, hostile: true, leash: 22, weight: 0.4, blood: [0.75, 0.2, 0.2],
    drops: [["armoury_key", 1, 1, 1], ["gnome_coin", 8, 12, 1], ["marshal_revolver", 1, 1, 0.35], ["rnd_heavy", 6, 12, 1], ["sunstone", 1, 1, 0.5]], snd: {idle: "bst_pirate_hum", hurt: "bst_person_hurt", die: "bst_captain_die"},
    buddy: {element: "metal", rarity: 4, catch: 0.15, size: "medium", moves: [move("parry", "Parry", "metal", 0, "buff"), move("hook", "Hook", "metal", 6, "melee")]}},
  variant: key => personLook(key ?? randomPerson(1)),
  model: ({skin, presentation, hue}) => [
    ...person({skin, presentation, hair: hairOf(hue), shirt: "#e8e0d0", pants: "#2a2020", boots: "#1e1410", big: true}),
    deco("coat", "body", [0.76, 0.6, 0.46], [0, -0.22, 0.02], "#a8241e"), deco("coatTrim", "body", [0.77, 0.06, 0.47], [0, -0.5, 0.02], "#e8c040"),
    deco("buttons", "body", [0.06, 0.4, 0.02], [0, 0, -0.245], "#e8c040"),
    deco("brim", "head", [0.84, 0.08, 0.6], [0, 0.26, 0], "#1a1414"), deco("crown", "head", [0.48, 0.24, 0.44], [0, 0.38, 0], "#1a1414"),
    deco("skull", "head", [0.12, 0.1, 0.02], [0, 0.38, -0.23], "#f0ece0"), deco("plume", "head", [0.08, 0.36, 0.3], [0.2, 0.5, 0.1], "#e8e4f0"),
    deco("patch", "head", [0.12, 0.1, 0.03], [-0.1, 0.02, -0.225], "#141010"), deco("strap", "head", [0.46, 0.03, 0.44], [0, 0.07, 0], "#141010"),
    deco("beardC", "head", [0.36, 0.14, 0.08], [0, -0.17, -0.2], "#4a2a18"),
    blk("revolver", "handL", [0.07, 0.32, 0.12], [0, -0.16, -0.02], "#b8bcc4"), deco("revGrip", "revolver", [0.06, 0.1, 0.08], [0, 0.1, 0.07], "#8a6a3e"),
    ...cutlass(),
  ],
  hurt(m, amount, fromX, fromZ, mobs) {
    if (m.state !== "guard" || Math.abs(angleDiff(heading(fromX - m.body.x, fromZ - m.body.z), m.yaw)) > CAPTAIN.parry) return amount;
    mobs.hooks.sound("bst_parry_clang", m.body.x, m.body.y + 1.2, m.body.z);
    mobs.hooks.particles.burst([m.body.x - Math.sin(m.yaw) * 0.6, m.body.y + 1.2, m.body.z - Math.cos(m.yaw) * 0.6], SPARK, 10, 2.5, 0.06, 0.3, 4);
    return 0; // parried: go round him, or strike while he swings
  },
  ai(a) {
    const {m, toP} = a;
    if (!watch(a, "bst_captain_whistle")) return offDuty(a);
    if (shouting(a)) { if (m.timer <= 0) { rouse(a, PIRATES, CAPTAIN.crew); go(m, "guard", 0); } return drive(a); }
    if (m.state === "wind" || m.state === "recover") { const r = melee(a, CAPTAIN); if (m.state === "chase") m.state = "guard"; return r; }
    const shooting = m.state === "aim" || m.state === "fire" || m.state === "reload";
    if (shooting || (a.dist > CAPTAIN.shootFrom && sees(a, eye(a, 0.75)))) { const r = gunfight(a, REVOLVER); if (m.state === "chase") m.state = "guard"; return r; }
    m.state = "guard";
    a.face(toP); steer(a, toP, a.dist > CAPTAIN.reach * 0.8 ? CAPTAIN.speed : 0, {face: false});
    if (touching(a, CAPTAIN.reach)) { go(m, "wind", CAPTAIN.wind); warn(m, CAPTAIN.wind); }
    return drive(a);
  },
  anim(m, {set, swing}) {
    const s = m.state;
    walkPose(set, swing, true);
    set("armL", 0.5 - swing * 0.3, 0, 0);
    if (s === "aim" || s === "fire") set("armL", Math.PI / 2, 0, 0); // the revolver is in the left hand
    else if (s === "reload") set("armL", 1.0, 0, -0.3);
    if (s === "guard") set("armR", 1.3, 0, -0.5); // the blade across the front: the parry stance
    else if (s === "wind") set("armR", 2.6, 0, -0.3);
    else if (s === "recover") set("armR", 0.4, 0.6, 0);
    else if (s === "shout") { set("armL", 2.2, 0, 0); set("armR", 0.2); } // the whistle: hand to the mouth
    else set("armR", -swing * 0.4);
  },
});
const PIRATES = new Set(["pirate", "pirate_gunner", "pirate_captain"]);

/* ---------- 35. Parrot ---------- */
/** Parrot: on its perch it watches `sight` blocks; seeing you it squawks (waking the pirates within `crew`), flaps round for `flap` s and
 *  squawks again every `every` s while it still sees you. */
const PARROT = {sight: 12, crew: 32, flap: 5, every: 6, loop: 2.5, speed: 3};
const parrot = entry("parrot", {
  def: {name: "Parrot", note: "Watches the cove from its perch. Its squawk wakes the pirates.", size: [0.3, 0.4], health: 3, speed: PARROT.speed, cap: 4, danger: 4, fly: true, leash: 10, blood: [0.9, 0.3, 0.2],
    drops: [["feather", 1, 2, 1]], snd: {idle: "bst_parrot_chatter", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "air", rarity: 2, catch: 0.5, size: "tiny", moves: [move("squawk", "Squawk", "air", 0, "buff"), move("peck", "Peck", "air", 2, "melee")]}},
  model: () => [
    blk("body", "root", [0.18, 0.26, 0.2], [0, 0.2, 0], "#d82a20", {rot: [0.3, 0, 0]}),
    blk("head", "body", [0.16, 0.16, 0.16], [0, 0.18, -0.04], "#d82a20"), deco("face", "head", [0.12, 0.08, 0.02], [0, 0, -0.085], "#f0ece0"),
    deco("beak", "head", [0.06, 0.08, 0.08], [0, -0.03, -0.11], "#2a2420"), ...pair("eyeP", "head", [0.03, 0.03, 0.03], [0.07, 0.02, -0.04], "#141010"),
    limb("wingL", "body", [0.04, 0.24, 0.16], [-0.1, 0.1, 0.02], "#2a6ad8"), deco("wingTipL", "wingL", [0.045, 0.08, 0.16], [0, -0.2, 0], "#f0c020"),
    limb("wingR", "body", [0.04, 0.24, 0.16], [0.1, 0.1, 0.02], "#2a6ad8"), deco("wingTipR", "wingR", [0.045, 0.08, 0.16], [0, -0.2, 0], "#f0c020"),
    part("tail", "body", [0.08, 0.04, 0.28], [0, -0.1, 0.08], [0, 0, 0.14], "#2a6ad8", {rot: [0.6, 0, 0]}),
  ],
  ai(a) {
    const {m, ctx} = a, b = m.body;
    m.bst.homeY ??= b.y;
    m.bst.squawkT = Math.max(0, (m.bst.squawkT ?? 0) - a.dt);
    if (!ctx.player.dead && a.dist < PARROT.sight && m.bst.squawkT <= 0 && sees(a, eye(a, 0.6))) {
      m.bst.squawkT = PARROT.every; say(a, "bst_parrot_squawk"); rouse(a, PIRATES, PARROT.crew); go(m, "flap", PARROT.flap);
    }
    if (m.state === "flap") {
      m.bst.orbit = (m.bst.orbit ?? 0) + a.dt * PARROT.speed / PARROT.loop;
      const tx = m.home[0] + Math.cos(m.bst.orbit) * PARROT.loop, tz = m.home[1] + Math.sin(m.bst.orbit) * PARROT.loop;
      steer(a, heading(tx - b.x, tz - b.z), PARROT.speed, {fly: true}); hover(a, m.bst.homeY + 2, {gain: 2, max: 2});
      if (m.timer <= 0) go(m, "home", 4);
      return drive(a, {gravity: 0, jump: 0});
    }
    const d = Math.hypot(m.home[0] - b.x, m.home[1] - b.z);
    m.state = d > 0.3 ? "home" : "perch";
    steer(a, heading(m.home[0] - b.x, m.home[1] - b.z), Math.min(PARROT.speed, d * 2), {fly: true}); hover(a, m.bst.homeY, {gain: 3, max: 2});
    a.idleSound(14);
    return drive(a, {gravity: 0, jump: 0});
  },
  anim(m, {set}) {
    const air = m.state !== "perch", flap = air ? Math.sin(m.age * 22) * 0.9 : 0;
    set("wingL", 0, 0, -0.1 - (air ? 1.2 + flap : 0)); set("wingR", 0, 0, 0.1 + (air ? 1.2 + flap : 0));
    set("head", 0, air ? 0 : Math.sin(m.age * 0.9 + m.id) * 0.6, air ? 0 : Math.sin(m.age * 1.3) * 0.2); // the head tilts as it watches
  },
});

/** The kinds of this file, for bestiary/index.js. */
export const OUTLAW_KINDS = {bandit, bandit_slinger: slinger, bandit_chief: chief, bandit_gunman: gunman, bandit_rifleman: rifleman, pirate, pirate_gunner: gunner, pirate_captain: captain, parrot};
