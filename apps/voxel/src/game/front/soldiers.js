/**
 * The soldiers of the Front: one creature kind `fr_<id>` per loadout row (loadouts.js). They shoot the real guns of military/data.js (the same `gunfight` of the bandit gunmen:
 * a visible aim, a burst, a reload behind cover) and add what a battle needs: a post they hold until they spot you, a squad that wakes together, ducking behind cover between
 * bursts, flankers who run round your side, an officer who radios for reinforcements once, a sniper who never leaves his post, a heavy who walks straight at you.
 *
 * Every attack is fair and telegraphed (owner msgs 169/172): the gun comes up, the body blinks and a red glint shows at the muzzle before each burst.
 */
import {deco, blk, limb, entry, go, steer, drive, say, warn, heading, angleDiff, power} from "../bestiary/kit.js";
import {sees, eye, shootAtPlayer} from "../enemies/kit.js";
import {person, personLook, walkPose, gunPose, gunfight, muzzleOf} from "../bestiary/outlaws.js";
import {GUNS} from "../military/data.js";
import {ENEMY_LOADOUTS, kindOf, pickLoadout} from "./loadouts.js";
import {centreZ, halfAt} from "./route.js";
import {frontEvents} from "./events.js";
import {hardness, level} from "./difficulty.js";
import {tactics, grenadesOf, PEEK_BURST} from "./tactics.js";
import {armorOf, plateOf, armourHurt, PLATE_COLOR} from "./plates.js";
import {MARINE_KIND, clear as lineClear, chestOf} from "../fleet/marines.js";
import {TRUCK_KIND} from "./convoy.js";
import {HOSTAGE_KIND} from "./hostage.js";

/** A squad wakes together: blocks round a soldier who spots you, and seconds a soldier keeps fighting after he last saw you. Within HEARD blocks he notices you from any side. */
const ALARM = 30, ALERT_HOLD = 14, HEARD = 12;
/** An unalerted soldier sees you only inside this half angle (radians) of the way he faces. */
const FOV = Math.PI * 0.6;
/** Flank: seconds it may take, the sideways distance (blocks) of the flanker's goal from you and how far past you it lies, and the least distance from you at which a soldier starts one. */
/** Blocks a flank goal keeps from the cliff. */
const FLANK_MARGIN = 4;
const FLANK = {time: 7, side: 16, past: 6, minDist: 18, chance: 0.35};
/** Reinforcements: how many arrive, how far behind the officer (blocks, tried in order until a loaded spot is found), the radio's seconds, and the spread across the road. */
const RADIO = {count: 2, extraFromMission: 3, behind: [26, 18, 12], seconds: 1.6, spread: 16};
/** Facing of a post: west, toward the sea. A sentry sweeps this much (radians) either side as he watches. */
const POST_YAW = Math.PI / 2, SWEEP = 0.6;
const SNIPER_LEASH = 2, MOVER_LEASH = 60;
const RED_GLINT = [1, 0.25, 0.2];
const SOLDIER_SOUNDS = {hurt: "bst_person_hurt", die: "bst_person_die"};
/** The Vanguard's own units a soldier shoots at (owner msg 291: "soldiers do not target friendly marines"): marines (the squad and the deck crew), the convoy's trucks and the prisoners who are free. Seconds between looks for one. */
const VANGUARD = new Set([MARINE_KIND, TRUCK_KIND, HOSTAGE_KIND]);
const VANGUARD_LOOK = 0.5;
/** Shot knock on a Vanguard unit, as the player's own (bestiary/outlaws.js SHOT_KNOCK). */
const VANGUARD_KNOCK = 1.5;

/** Gun parts by the gun's pose: [width, length, depth] of the body of the gun in the hand. */
const GUN_SIZE = {gun_hand: [0.07, 0.3, 0.12], gun_smg: [0.09, 0.55, 0.14], gun_long: [0.08, 0.95, 0.14], gun_heavy: [0.2, 0.85, 0.24], gun_tube: [0.14, 1.0, 0.14]};
const LONG_POSES = new Set(["gun_long", "gun_heavy", "gun_tube", "gun_smg"]);

/** Pure function. The `gunfight` options of a loadout row. @example fightOptions({gun: "buzz_smg", keep: [8, 20], aim: 0.6, burst: 5, gap: 0.09, speed: 3.2, reloadSlow: 1.2}).burst // 5 (aim is the row's times the level's) */
const fightOptions = r => ({gun: r.gun, keep: r.keep, aim: r.aim * level().aim, burst: r.burst, gap: r.gap, speed: r.speed, reloadSlow: r.reloadSlow});

/** Query. Whether a creature is a live Vanguard unit. Module constant for the grid search (a closure made per call allocates). */
export const isVanguard = o => !o.removed && o.health > 0 && VANGUARD.has(o.kind) && (o.kind !== HOSTAGE_KIND || o.bst?.freed); // a prisoner in a cage is not a target
/** The search's inputs for `isVanguardInSight`, set before each grid search: the shooter's muzzle and his sight. */
const look = {from: [0, 0, 0], reach: 0, world: null};
/** Query. A Vanguard unit in sight: alive, near enough, with a clear line from the shooter's muzzle to its chest. */
const isVanguardInSight = o => isVanguard(o) && Math.abs(o.body.y - look.from[1]) < look.reach && lineClear(look.world, look.from, chestOf(o));

/**
 * Command. The Vanguard unit a soldier shoots at, looked for every VANGUARD_LOOK seconds: the nearest marine or truck in sight, or null.
 * @param {object} a - AI step @param {object} row - the loadout row (its sight)
 */
function pickVanguard(a, row) {
  const {m, mobs} = a, st = m.bst;
  st.vanT = (st.vanT ?? 0) - a.dt;
  if (st.vanT <= 0) {
    st.vanT = VANGUARD_LOOK + Math.random() * 0.1;
    look.from = muzzleOf(m); look.reach = row.sight; look.world = mobs.world;
    st.van = mobs.grid.nearest(m.body.x, m.body.z, row.sight, isVanguardInSight, m);
  }
  if (st.van && !isVanguard(st.van)) st.van = null;
  return st.van;
}

/**
 * Command. The AI step seen as if the soldier's target were a Vanguard unit instead of the player: the same fight code then aims at it, shoots it and walks to cover from it.
 * Its hits hurt the unit (a truck takes more: def.hurtScale), not the player.
 * @param {object} a - AI step @param {object} foe - a marine or a truck
 * @returns {object} an AI step with the foe in the player's place
 */
function aimedAt(a, foe) {
  const b = a.m.body, f = foe.body, hurtScale = foe.def.hurtScale ?? 1;
  const hooks = {...a.mobs.hooks, hurtPlayer: damage => a.mobs.hurt(foe, damage * hurtScale, b.x, b.z, VANGUARD_KNOCK)};
  return Object.assign(Object.create(a), {
    mobs: Object.create(a.mobs, {hooks: {value: hooks}}),
    ctx: {...a.ctx, player: {x: f.x, y: f.y, z: f.z, dead: false}, playerSpeed: 0},
    toP: heading(f.x - b.x, f.z - b.z), dist: Math.hypot(f.x - b.x, f.z - b.z),
  });
}

/** Command. Radios for help: the officer stands, speaks into the radio for RADIO.seconds, then soldiers arrive from behind him (the side away from you). */
function callReinforcements(a) {
  const {m, mobs, ctx} = a, b = m.body, terrain = mobs.world.terrain, mission = terrain.frontMission(b.x, b.z) ?? 0, side = b.x >= ctx.player.x ? 1 : -1;
  const n = RADIO.count + (mission >= RADIO.extraFromMission ? 1 : 0);
  for (let i = 0; i < n; i++) {
    for (const back of RADIO.behind) {
      const x = Math.floor(b.x + side * (back + i * 3)), z = Math.floor(b.z + (Math.random() - 0.5) * RADIO.spread), y = terrain.surfaceY(x, z) + 1;
      if (mobs.world.getBlock(x, y, z) < 0) continue; // not loaded yet: a nearer spot
      const row = pickLoadout(mission, Math.random()), made = mobs.spawn(kindOf(row), x + 0.5, y, z + 0.5, {home: [x, z]});
      (made.bst ??= {}).roused = true;
      break;
    }
  }
  say(a, "bst_captain_whistle");
}

/** Query. Whether the player is inside a soldier's field of view (the way he faces), or close enough to hear. */
const noticed = (a, row, facing) => a.dist < HEARD || Math.abs(angleDiff(a.toP, facing)) < FOV;

/**
 * Command. The watch of a soldier: true while he fights. He starts fighting when he sees you (in view, in sight, with a clear line), when he is hit, or when a mate
 * wakes him; the whole squad within ALARM blocks wakes with him. He keeps fighting ALERT_HOLD seconds after he last saw you.
 */
function watch(a, row) {
  const {m, ctx, mobs} = a, bst = m.bst, was = bst.alertT > 0;
  if (ctx.player.dead) { bst.alertT = 0; return false; }
  const spotted = a.dist < row.sight && noticed(a, row, bst.facing ?? POST_YAW) && sees(a, eye(a, 0.9));
  if (m.provoked > 0 || bst.roused || spotted) bst.alertT = ALERT_HOLD;
  else bst.alertT = Math.max(0, (bst.alertT ?? 0) - a.dt);
  bst.roused = false;
  if (bst.alertT > 0 && !was) {
    const b = m.body;
    for (const o of mobs.list) if (o !== m && o.kind.startsWith("fr_") && Math.hypot(o.body.x - b.x, o.body.z - b.z) < ALARM) (o.bst ??= {}).roused = true;
    if (row.role === "officer" && !bst.called) { bst.called = true; go(m, "radio", RADIO.seconds); warn(m, RADIO.seconds); }
  }
  return bst.alertT > 0;
}

/** Command. On his post: stands, faces his way, sweeps his eyes slowly. */
function post(a) {
  const {m} = a, bst = m.bst;
  if (m.state !== "idle") go(m, "idle", 1);
  bst.facing = POST_YAW + Math.sin(m.age * 0.5 + m.id) * SWEEP;
  steer(a, 0, 0, {face: false}); a.face(bst.facing);
  return drive(a);
}

/** Command. Starts a flank: a goal beside the player and a little past him, inside the road. */
function startFlank(a, row) {
  const {m, ctx, toP} = a, p = ctx.player, side = m.id % 2 ? 1 : -1, fx = -Math.sin(toP), fz = -Math.cos(toP);
  const gx = p.x - fz * FLANK.side * side + fx * FLANK.past, gz = p.z + fx * FLANK.side * side + fz * FLANK.past, cz = centreZ(gx), half = halfAt(gx) - FLANK_MARGIN; // inside a bend the cliffs are closer than HALF
  m.bst.flankTo = [gx, Math.max(cz - half, Math.min(cz + half, gz))];
  m.bst.flanked = true;
  go(m, "flank", FLANK.time);
}

/** Command. Running to the flank goal; stops to fight when he has a clear shot inside his range or the time is up. */
function flanking(a, row) {
  const {m} = a, b = m.body, [gx, gz] = m.bst.flankTo, d = Math.hypot(gx - b.x, gz - b.z);
  steer(a, heading(gx - b.x, gz - b.z), row.speed * 1.3);
  if (m.timer <= 0 || d < 3 || (a.dist < row.keep[1] && sees(a, muzzleOf(m)))) go(m, "chase", 0);
  return drive(a);
}

/** Command. The red glint of an aim, drawn where the tell happens (gunfight draws its own at the muzzle: the sniper's is a line of them toward you). */
function laser(a) {
  const {m, mobs, ctx} = a, f = muzzleOf(m), p = ctx.player;
  for (let i = 1; i <= 6; i++) { const t = i / 7; mobs.hooks.particles.add([f[0] + (p.x - f[0]) * t, f[1] + (p.y + 1.1 - f[1]) * t, f[2] + (p.z - f[2]) * t], [0, 0, 0], RED_GLINT, 0.05, 0.08, 0); }
}

/** The red glow of a lobber's aim, and the ring a mortar shell shows where it will land. */
const RING = [1, 0.25, 0.2];

/**
 * Command. A lobber (loadouts.js role "lobber"): moves like a rifleman, but its shot is one slow shell at a time (`row.lob`: speed, gravity, damage, look, rest, marker): a visible aim, the shell,
 * then a rest. A mortar (marker) shows a ring of red sparks on the ground where its shell will land, for as long as the shell is in the air.
 * @param {object} a - AI step @param {object} row - the loadout row
 */
function lobFight(a, row) {
  const {m, toP, dist, ctx} = a, bst = m.bst, L = row.lob, p = ctx.player;
  bst.restT = Math.max(0, (bst.restT ?? 0) - a.dt);
  if (m.state === "aim") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (Math.random() < a.dt * 20) a.mobs.hooks.particles.add(muzzleOf(m), [0, 0, 0], RED_GLINT, 0.08, 0.12, 0);
    if (m.timer <= 0) {
      const flight = dist / L.speed;
      shootAtPlayer(a, {from: muzzleOf(m), speed: L.speed, damage: L.damage * power(m), look: L.look, gravity: L.gravity});
      say(a, "foe_cast", 1.2);
      if (L.marker) a.mobs.hooks.particles.burst([p.x, p.y + 0.2, p.z], RING, 18, 0.4, 0.2, flight, 0);
      bst.restT = L.rest; go(m, "fire", 0.4);
    }
    return drive(a);
  }
  if (m.state === "fire") { a.face(toP); steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "chase", 0); return drive(a); }
  m.state = "chase";
  const seen = sees(a, muzzleOf(m));
  if (seen && dist < row.sight && bst.restT <= 0) { const t = row.aim * level().aim; go(m, "aim", t); warn(m, t); return drive(a); }
  const side = m.id % 2 ? 1 : -1, want = !seen ? toP : dist < row.keep[0] ? toP + Math.PI : dist > row.keep[1] ? toP : toP + side * Math.PI / 2;
  steer(a, want, !seen || dist > row.keep[1] ? row.speed : row.speed * 0.5, {face: false}); a.face(seen ? toP : want);
  return drive(a);
}

/**
 * Command. One step of an alerted soldier by his role.
 * @param {object} a - AI step @param {object} row - the loadout row
 */
function fight(a, row) {
  const {m} = a, opts = fightOptions(row), bst = m.bst, gun = GUNS[row.gun];
  if (bst.peeking) opts.burst = Math.min(opts.burst, PEEK_BURST); // a peek is a short burst, then back behind the wall
  if (m.state === "radio") { steer(a, 0, 0, {face: false}); a.face(a.toP); if (m.timer <= 0) { callReinforcements(a); go(m, "chase", 0); } return drive(a); }
  if (tactics(a, row)) return true; // cover, peeks, advances, retreat, grenades, flash blindness (tactics.js)
  if (m.state === "flank") return flanking(a, row);
  if (row.role === "lobber") return lobFight(a, row);
  if (row.role === "sniper") {
    if ((m.state === "chase" || m.state === "idle") && (a.dist > gun.range || !sees(a, muzzleOf(m)))) { m.state = "chase"; steer(a, 0, 0, {face: false}); a.face(a.toP); return drive(a); }
    if (m.state === "aim") laser(a);
    return gunfight(a, opts);
  }
  if (m.state === "chase" || m.state === "idle") {
    const mover = row.role === "scout" || (row.role === "line" && m.id % 3 === 0);
    if (mover && !bst.flanked && a.dist > FLANK.minDist && Math.random() < FLANK.chance * a.dt) { startFlank(a, row); return flanking(a, row); }
  }
  return gunfight(a, opts);
}

/** Pure function. The parts of a soldier's gun in his hand, sized by the gun's pose and coloured by the gun's colours. @example gunParts({gun: "buzz_smg"}).length // 2 */
const gunParts = row => {
  const g = GUNS[row.gun], [w, len, d] = GUN_SIZE[g.pose] ?? GUN_SIZE.gun_long;
  return [limb("gun", "handR", [w, len, d], [0, len * 0.1, -0.03], g.c1), deco("gunBarrel", "gun", [w * 0.6, len * 0.35, w * 0.6], [0, -len * 0.55, 0], g.c2)];
};

/** Pure function. The parts of a soldier (the shared person: 1.8 tall, `big` wider): helmet, armband, vest, pack and the gun. */
const soldierModel = (row, skin) => [
  ...person({skin, shirt: row.look.shirt, pants: row.look.pants, boots: row.look.boots, big: !!row.look.big}),
  deco("helmet", "head", [0.5, 0.22, 0.5], [0, 0.25, 0], row.look.helmet), deco("helmetRim", "head", [0.54, 0.05, 0.54], [0, 0.15, 0], row.look.helmet),
  deco("band", "armL", [0.2, 0.1, 0.22], [0, -0.14, 0], row.look.band),
  deco("vest", "body", [0.6, 0.46, 0.36], [0, 0.06, 0], row.look.helmet), deco("pack", "body", [0.44, 0.5, 0.18], [0, 0.04, 0.26], row.look.pants),
  ...gunParts(row),
  ...platePart(row),
];

/** Pure function. The plate of an armoured soldier: a steel slab on his chest (a vest plate small, a plated suit's broad), a part of its own so it can fall off when broken (plates.js). */
const platePart = row => {
  const kind = armorOf(row);
  return kind === "none" ? [] : [blk("plate", "body", kind === "plated" ? [0.66, 0.62, 0.1] : [0.46, 0.34, 0.08], [0, 0.1, -0.2], PLATE_COLOR[kind])];
};

/** Command. The pose of a soldier: walk, gun up while aiming, crouch at cover, hand to the ear on the radio. */
function soldierPose(m, pose, long) {
  const s = m.state, {set, swing} = pose;
  walkPose(set, swing, s === "aim" || s === "fire" || s === "reload" || s === "radio");
  gunPose(m, pose, long);
  if (s === "duck" || s === "patch") { pose.P.body.position.y = 0.92; set("legL", -0.9); set("legR", 0.4); set("armR", 0.9, 0, 0.4); set("armL", 1.1, 0, -0.4); }
  if (s === "radio") { set("armL", 2.4, 0, -0.5); set("armR", 0.3); }
  if (s === "throw") { set("armR", 2.7, 0, -0.2); set("armL", 0.4); }
  if (s === "fumble") { set("armR", 2.6, 0, 0.5); set("armL", 2.6, 0, -0.5); }
}

/** Query. The creature entry of one loadout row. */
function soldierEntry(row) {
  const kind = kindOf(row), armor = armorOf(row), leash = row.role === "sniper" ? SNIPER_LEASH : MOVER_LEASH, long = LONG_POSES.has(GUNS[row.gun].pose);
  return entry(kind, {
    def: {name: row.name, note: row.note, size: row.look.big ? [0.75, 1.9] : [0.6, 1.8], health: row.health, speed: row.speed, cap: 40, danger: 4, hostile: true, leash, weight: row.look.big ? 0.4 : 0.8,
      blood: [0.75, 0.2, 0.2], drops: row.drops, snd: SOLDIER_SOUNDS},
    variant: key => personLook(key ?? `0${Math.floor(Math.random() * 4)}`),
    model: ({skin}) => soldierModel(row, skin),
    ai(a) {
      const {m} = a, bst = m.bst;
      if (!bst.front) { const hard = hardness(a.mobs.world.terrain.frontMission(m.body.x, m.body.z) ?? 0, level()); bst.front = true; bst.power = hard.power; bst.grenades = grenadesOf(row); m.health = bst.maxHealth = row.health * hard.health; bst.plate = plateOf(armor, m.health); m.home ??= [m.body.x, m.body.z]; }
      const aware = watch(a, row), van = row.role === "lobber" ? null : pickVanguard(a, row);
      if (van && (!aware || Math.hypot(van.body.x - m.body.x, van.body.z - m.body.z) < a.dist)) { bst.alertT = ALERT_HOLD; return fight(aimedAt(a, van), row); } // a marine or a truck in sight, nearer than you: shoot at it
      return aware ? fight(a, row) : post(a);
    },
    hurt: (m, amount, fromX, fromZ, mobs) => armourHurt(m, amount, armor, mobs),
    anim: (m, pose) => { soldierPose(m, pose, long); if (pose.P.plate) pose.P.plate.visible = (m.bst?.plate ?? 1) > 0; },
    death: (mobs, m) => frontEvents.emit({type: "kill", kind: m.kind, x: m.body.x, z: m.body.z, key: m.spawnKey}),
  });
}

/** The soldier kinds, for enemies/index.js: one per loadout row. */
export const FRONT_ENEMIES = Object.fromEntries(ENEMY_LOADOUTS.map(row => [kindOf(row), soldierEntry(row)]));
