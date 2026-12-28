/**
 * The dead of the Ossuary (owner msg 301: "a real catacomb ... rising skeletons when you take loot, and a necromancer encounter").
 *
 *  - Skeleton: a tall thin bone walker with a rusty blade. Walks the maze, and rises out of the floor (`spawnRising`) when the bones wake (deep/biomes/ossuary_wake.js:
 *    taking loot from a hoard chest) or when the Necromancer calls them. A rising one spends RISE.hold seconds half sunk in the floor, harmless and not hurtable, with dust and a rattle,
 *    then climbs out (RISE.climb) and fights. Its blade comes up for 0.6 s before every blow.
 *  - Necromancer: the keeper of the Bone Throne (deep/biomes/lairs.js picks it). Keeps 7 to 12 blocks off and has three moves, each with a tell:
 *    SUMMON (staff up, teal glow, a chant for 1.2 s, then two skeletons rise round YOU), SOUL BOLT (staff points at you for 1 s, then a slow teal bolt you can step out of),
 *    BONE NOVA (when you crowd him: staff slammed, a ring of dust that only hurts a player standing on the ground, so jump it). At half health he roars, slams a nova at once,
 *    calls three more skeletons and speeds up. When he dies every skeleton near him falls apart.
 *
 * Both live only in the home world's Ossuary (universe/profiles.js). Numbers: distances in blocks, speeds in blocks per second, times in seconds.
 */
import {blk, limb, stalk, deco, pair, entry, go, warn, steer, drive, wander, heading, touching, hurtPlayer, say, power, puff, shootAtPlayer} from "../kit.js";
import {sees, eye} from "../../enemies/kit.js";
import {walkPose} from "../outlaws.js";
import {angry} from "./lairs.js";
import {blocks, ID} from "../../blocks.js";
import {findBlock, THRONE} from "../../deep/biomes/lairs.js";

const BONE = "#d8cfb4", BONE_DARK = "#a89c80", HOLLOW = "#3b342a", RUST = "#8a5a3a", SOCKET = "#14100c", SOUL = "#9fe8d0";
const ROBE = "#1f4a3a", ROBE_DARK = "#14301f", ROBE_TRIM = "#2f8a72", WOOD = "#3a2c20", TEAL = "#5ff0d0";
const DUST = [0.62, 0.56, 0.46], BONE_RGB = [0.85, 0.8, 0.68];

/* ---------- the rise ---------- */

/**
 * How a skeleton comes up, in seconds and blocks. It starts fully under (`deep`), shows its head and shoulders (`sunk` blocks still under the floor) after `emerge`, stays there until `hold`
 * (harmless and not hurtable), then climbs out over `climb` (still harmless). `puffEvery`: seconds between dust puffs.
 */
export const RISE = {deep: 2, sunk: 1.4, emerge: 0.4, hold: 1.4, climb: 0.55, puffEvery: 0.22};
/** Seconds from the start of a rise until the skeleton fights. */
export const RISE_TOTAL = RISE.hold + RISE.climb;

/** Pure function. Smooth 0..1 ease of a 0..1 progress. @example smooth(0.5) // 0.5 @example smooth(0) // 0 */
const smooth = u => u * u * (3 - 2 * u);

/**
 * Pure function. Blocks of a skeleton still under the floor `t` seconds into its rise.
 *
 * @param {number} t - seconds since the rise began
 * @returns {number} 0 (out) to RISE.deep (hidden)
 * @example sinkDepth(0) // 2 (hidden)
 * @example sinkDepth(1) // 1.4 (head and shoulders show)
 * @example sinkDepth(1.4 + RISE.climb / 2) // 0.7 (halfway out)
 * @example sinkDepth(3) // 0
 */
export function sinkDepth(t) {
  if (t >= RISE_TOTAL) return 0;
  if (t < RISE.emerge) return RISE.deep + (RISE.sunk - RISE.deep) * smooth(t / RISE.emerge);
  if (t < RISE.hold) return RISE.sunk;
  return RISE.sunk * (1 - smooth((t - RISE.hold) / RISE.climb));
}

/**
 * Pure function. Whether a rise is still in the part where the skeleton cannot be hurt.
 * @param {number|undefined} t - seconds since the rise began, undefined for a skeleton that never rose
 * @example hurtproof(0.5) // true
 * @example hurtproof(1.6) // false (climbing out: it can be hit, it cannot hit)
 * @example hurtproof(undefined) // false
 */
export const hurtproof = t => t !== undefined && t < RISE.hold;

/* ---------- finding floor ---------- */

/** Pure function. The count of a wave of the bones waking: 3 to 5. @param {() => number} rng - 0..1 @example waveSize(() => 0) // 3 @example waveSize(() => 0.99) // 5 */
export const waveSize = rng => 3 + Math.floor(rng() * 3);

/** Distance range (blocks, from the player) of the spots skeletons rise at, the least gap between two, the tries at random spots, and how far above or below the player's feet a floor is looked for. */
export const SPOTS = {ring: [3, 6], apart: 1.5, tries: 120, reach: [0, 1, -1, 2, -2]};
/** Blocks between two samples when checking that a spot can be seen from the player. */
const SIGHT_STEP = 1;

/**
 * Query (reads the world through `cell`). A function giving what fills a world cell: "solid", "liquid", "none" (not loaded) or "open" (air, plants, torches...).
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @returns {(x: number, y: number, z: number) => string}
 */
export const cellOf = world => (x, y, z) => {
  const id = world.getBlock(x, y, z);
  return id === 0 ? "open" : id < 0 ? "none" : blocks[id].liquid ? "liquid" : blocks[id].solid ? "solid" : "open";
};

/**
 * Near-pure function (consumes the random numbers of `rng`). Floor spots for skeletons to rise at, in a ring round a point: each has a solid floor and two open cells above it (a skeleton is
 * two cells tall), is `ring` blocks away, and is `apart` blocks from every other pick. Spots the point can see (open air along the way) come first, so the dead rise where you can watch them;
 * hidden ones (behind a corner of the maze) only fill up when too few can be seen. May return fewer than `n` when the room is small.
 *
 * @param {(x: number, y: number, z: number) => string} cell - what fills a cell (see `cellOf`)
 * @param {[number, number, number]} at - x, y, z of the player's feet
 * @param {number} n - how many spots
 * @param {() => number} [rng] - 0..1
 * @returns {[number, number, number][]} x, y, z of the middle of the floor cell (y is the floor's top)
 * @example // flat = (x, y) => y < 0 ? "solid" : "open";  riseSpots(flat, [0, 0, 0], 4).length // 4, each 3 to 6 blocks off, all at y 0
 * @example // a corridor one cell wide along x: only the cells at z 0 are open, so every spot is on that line
 */
export function riseSpots(cell, [px, py, pz], n, rng = Math.random) {
  const {ring, apart, tries, reach} = SPOTS, found = [], seen = new Set();
  for (let k = 0; k < tries; k++) {
    const angle = rng() * 2 * Math.PI, r = ring[0] + rng() * (ring[1] - ring[0]), x = Math.floor(px + Math.cos(angle) * r), z = Math.floor(pz + Math.sin(angle) * r);
    if (seen.has(`${x},${z}`)) continue;
    seen.add(`${x},${z}`);
    const y = reach.map(d => Math.floor(py) + d).find(y => cell(x, y - 1, z) === "solid" && cell(x, y, z) === "open" && cell(x, y + 1, z) === "open");
    if (y === undefined) continue;
    const spot = [x + 0.5, y, z + 0.5];
    found.push({spot, visible: visibleFrom(cell, [px, py + 1, pz], [spot[0], y + 1, spot[2]])});
  }
  const picked = [];
  for (const {spot} of [...found.filter(f => f.visible), ...found.filter(f => !f.visible)]) {
    if (picked.length >= n) break;
    if (picked.every(o => Math.hypot(o[0] - spot[0], o[2] - spot[2]) >= apart)) picked.push(spot);
  }
  return picked;
}

/** Pure function (reads `cell`). Whether every cell on the straight line between two points is open. */
function visibleFrom(cell, from, to) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], steps = Math.ceil(Math.hypot(...d) / SIGHT_STEP);
  for (let i = 1; i < steps; i++) if (cell(Math.floor(from[0] + d[0] * i / steps), Math.floor(from[1] + d[1] * i / steps), Math.floor(from[2] + d[2] * i / steps)) !== "open") return false;
  return true;
}

/**
 * Command. Spawns a skeleton that rises out of the floor at a spot (a "rise: true" spawn): it starts under the floor, harmless and not hurtable, and rises by `sinkDepth`.
 * It already knows where you are, so it goes for you the moment it is out.
 *
 * @param {object} mobs - the creature manager @param {number} x @param {number} y @param {number} z - the floor spot (riseSpots)
 * @param {object} [o] - {master: id of the Necromancer that called it}
 * @returns {object} the creature
 */
export function spawnRising(mobs, x, y, z, {master = null} = {}) {
  const m = mobs.spawn("skeleton", x, y, z, {home: [x, z]});
  m.bst = {rise: 0, alertT: SKELETON.calm, master};
  return m;
}

/* ---------- skeleton ---------- */

/**
 * The Skeleton's numbers: `sight` (it sees you), `calm` (seconds it keeps coming after it last saw you), `speed`, `reach`, `wind` (the raised blade, the tell), `every` (seconds between blows),
 * `damage`, `knock`, `wander` (radius it strolls round its spot).
 */
export const SKELETON = {sight: 18, calm: 8, speed: 2.9, reach: 1.7, wind: 0.6, every: 1.3, damage: 3, knock: 4, wander: 8};

/**
 * Command. One step of a rising skeleton: still, facing you, dust puffs; the rattle when it starts and again when it begins to climb. Returns true (drive).
 */
function rising(a) {
  const {m, dt, toP} = a, S = m.bst, b = m.body, before = S.rise;
  S.rise += dt;
  m.state = S.rise < RISE.hold ? "rise" : "climb";
  b.vx = b.vz = 0;
  a.face(toP);
  if (before === 0) say(a, "ug_bone_rattle", 0.7);
  if (before < RISE.hold && S.rise >= RISE.hold) { say(a, "ug_bone_rattle", 0.5); puff(a, DUST, 16, 2, 0.12, 0.8, 2, 0.05); }
  if ((S.puffT = (S.puffT ?? 0) - dt) <= 0) { S.puffT = RISE.puffEvery; puff(a, DUST, 5, 1.2, 0.1, 0.7, 2, 0.05); }
  if (S.rise >= RISE_TOTAL) go(m, "chase", 0);
  return drive(a, {jump: 0});
}

/** Command. One step of a skeleton (see the file head): rises when it has to, else watches, closes in, raises its blade (the tell) and strikes. Returns true (drive). */
function skeletonAi(a) {
  const {m, toP, dt} = a, S = m.bst, T = SKELETON, b = m.body, p = a.ctx.player;
  if (S.rise !== undefined && S.rise < RISE_TOTAL) return rising(a);
  if (m.provoked > 0 || (a.dist < T.sight && !p.dead && sees(a, eye(a, 0.9)))) S.alertT = T.calm;
  else S.alertT = Math.max(0, (S.alertT ?? 0) - dt);
  if (m.state === "wind") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0) {
      say(a, "bst_cutlass_swing");
      if (touching(a, T.reach + 0.4)) hurtPlayer(a, T.damage * power(m), T.knock, m.kind);
      go(m, "recover", T.every);
    }
  } else if (m.state === "recover") {
    steer(a, toP, T.speed * 0.3);
    if (m.timer <= 0) go(m, "chase", 0);
  } else if (S.alertT > 0 && !p.dead) {
    m.state = "chase";
    steer(a, toP, a.dist > T.reach * 0.8 ? T.speed : 0);
    if (touching(a, T.reach) && m.cooldown <= 0) { m.cooldown = T.every; go(m, "wind", T.wind); warn(m, T.wind); }
  } else {
    if (m.state === "chase") go(m, "idle", 1);
    wander(a, T.wander, T.speed * 0.4, [2, 4]);
    a.idleSound(30);
  }
  return drive(a, {});
}

const skeleton = entry("skeleton", {
  def: {name: "Skeleton", note: "A bone walker with a rusty blade. It rises from the floor.", size: [0.55, 1.95], health: 14, speed: SKELETON.speed, hostile: true, danger: 3, cap: 6, blood: BONE_RGB,
    drops: [["bone", 1, 2, 0.5], ["gnome_coin", 1, 1, 0.15]], snd: {idle: "ug_bone_rattle", hurt: "ug_bone_hit", die: "ug_bone_clatter"}},
  model: () => [
    limb("legL", "root", [0.12, 0.92, 0.12], [-0.12, 0.94, 0], BONE), deco("footL", "legL", [0.14, 0.08, 0.24], [0, -0.88, -0.05], BONE_DARK),
    limb("legR", "root", [0.12, 0.92, 0.12], [0.12, 0.94, 0], BONE), deco("footR", "legR", [0.14, 0.08, 0.24], [0, -0.88, -0.05], BONE_DARK),
    blk("pelvis", "root", [0.34, 0.16, 0.2], [0, 1.0, 0], BONE_DARK),
    blk("body", "root", [0.32, 0.52, 0.2], [0, 1.36, 0], HOLLOW),
    deco("spine", "body", [0.07, 0.56, 0.07], [0, 0, 0.07], BONE_DARK), deco("collar", "body", [0.5, 0.07, 0.16], [0, 0.27, 0], BONE),
    deco("rib1", "body", [0.4, 0.06, 0.24], [0, 0.16, 0], BONE), deco("rib2", "body", [0.38, 0.06, 0.24], [0, 0.04, 0], BONE),
    deco("rib3", "body", [0.34, 0.06, 0.24], [0, -0.08, 0], BONE), deco("rib4", "body", [0.28, 0.05, 0.22], [0, -0.19, 0], BONE),
    limb("armL", "body", [0.09, 0.62, 0.09], [-0.27, 0.24, 0], BONE), blk("handL", "armL", [0.1, 0.12, 0.12], [0, -0.67, 0], BONE_DARK),
    limb("armR", "body", [0.09, 0.62, 0.09], [0.27, 0.24, 0], BONE), blk("handR", "armR", [0.1, 0.12, 0.12], [0, -0.67, 0], BONE_DARK),
    limb("blade", "handR", [0.05, 0.82, 0.11], [0, -0.04, -0.04], RUST), deco("guard", "blade", [0.22, 0.05, 0.07], [0, -0.02, 0], BONE_DARK),
    blk("head", "body", [0.28, 0.28, 0.28], [0, 0.43, 0], BONE),
    ...pair("socket", "head", [0.07, 0.08, 0.04], [0.075, 0.02, -0.14], SOCKET), ...pair("soul", "head", [0.03, 0.03, 0.02], [0.075, 0.02, -0.155], SOUL, {glow: true}),
    deco("jaw", "head", [0.2, 0.07, 0.22], [0, -0.17, -0.01], BONE_DARK), deco("teeth", "head", [0.2, 0.03, 0.04], [0, -0.13, -0.13], BONE),
  ],
  ai: skeletonAi,
  /** Not hurtable while it is still sinking in the floor (RISE.hold). */
  hurt: (m, amount) => hurtproof(m.bst?.rise) ? 0 : amount,
  death: (mobs, m) => { const b = m.body; mobs.hooks.particles.burst([b.x, b.y + b.h * 0.5, b.z], BONE_RGB, 22, 3.2, 0.1, 0.9, 6); }, // the bones fly apart
  /** Command. The walk; the blade arm goes up in the tell and drops in the blow. A rising one is pushed down into the floor with both arms reaching up. */
  anim(m, {set, swing, g}) {
    const s = m.state, rise = m.bst.rise;
    if (rise !== undefined) g.position.y -= sinkDepth(rise);
    if (s === "rise" || s === "climb") { set("legL", 0); set("legR", 0); set("armL", 2.5, 0, 0.25 + Math.sin(m.age * 14) * 0.08); set("armR", 2.6, 0, -0.25 - Math.sin(m.age * 14) * 0.08); set("head", 0, 0, Math.sin(m.age * 9) * 0.12); return; }
    walkPose(set, swing, s === "wind" || s === "recover");
    set("head", 0, 0, 0);
    if (s === "wind") set("armR", 2.7, 0, -0.2); else if (s === "recover") set("armR", 0.6);
  },
});

/* ---------- necromancer ---------- */

/**
 * The Necromancer's numbers. `sight`, `leash` (blocks from his throne), `speed`, `keep` (the range he holds from you).
 *  - `summon`: `every` seconds between calls, `tell`, `alive` (he calls only while fewer of his skeletons than this live), `count` per call, `ring` is SPOTS.ring;
 *  - `bolt`: `wind` (the tell), `every`, `speed`, `damage`, `gravity`, `look` (combat.js);
 *  - `nova`: `near` (he slams when you are this close), `radius` of the ring, `tell`, `damage`, `knock`, `every`;
 *  - `rest`: seconds he stands after any move; `angry` the health share at which he changes (everything takes `rage` times as long, he calls `extra` more skeletons, once);
 *  - `collapse`: radius (blocks) in which his skeletons fall apart when he dies.
 */
export const NECROMANCER = {
  sight: 26, leash: 26, speed: 2.4, keep: [7, 12],
  summon: {every: 9, tell: 1.2, alive: 4, count: 2},
  bolt: {wind: 1.0, every: 3.2, speed: 10, damage: 4, gravity: 3, look: "prism_teal"},
  nova: {near: 4.5, radius: 5, tell: 1.1, damage: 5, knock: 8, every: 6},
  rest: 0.6, angry: 0.5, rage: 0.7, extra: 3, collapse: 30,
};

/** Seconds before his first summon and first bolt, after he first sees you. */
const FIRST = {summon: 3, bolt: 2};
/** Seconds the nova's ring stays (the state after the slam). */
const NOVA_HOLD = 0.35;

/** Query. How many skeletons of this Necromancer live. */
const flockOf = (mobs, m) => mobs.list.filter(o => o.kind === "skeleton" && !o.removed && o.bst?.master === m.id).length;

/** Command. Skeletons rise round the player (SPOTS ring); true when at least one did. */
function callSkeletons(a, n) {
  const {m, mobs} = a, p = a.ctx.player, spots = riseSpots(cellOf(mobs.world), [p.x, p.y, p.z], n);
  for (const [x, y, z] of spots) spawnRising(mobs, x, y, z, {master: m.id});
  if (spots.length) say(a, "ug_bone_rattle");
  return spots.length > 0;
}

/** Command. Moves his home to the Bone Throne he stands by (once): he leashes to the throne, not to the spot a spawn attempt landed on. */
function settleOnThrone(a) {
  const {m, mobs} = a, b = m.body, at = findBlock(mobs.world, b.x, b.y, b.z, THRONE.seek + 2, THRONE.rows, ID.bone_throne);
  if (at) m.home = [at[0] + 0.5, at[2] + 0.5];
  m.bst.settled = true;
}

/**
 * Command. One step of the Necromancer. States: "idle" and "walk" (round his throne), "chase" (holds his range; picks the next move), "stell" (summon tell), "bwind" (bolt tell),
 * "ntell" then "nova" (the slam), "rest". The moves are chosen in this order: nova when you are within `nova.near` (and it is not cooling down), summon when it is time and fewer
 * than `summon.alive` of his live, a bolt when it is time and he sees you. At half health: a roar and a nova at once, then three more skeletons.
 */
export function necromancerAi(a) {
  const {m, toP, dt} = a, T = NECROMANCER, b = m.body, S = m.bst, p = a.ctx.player;
  if (!S.settled) settleOnThrone(a);
  const home = Math.hypot(b.x - m.home[0], b.z - m.home[1]), seen = !p.dead && ((a.dist < T.sight && home < T.leash) || m.provoked > 0);
  const rage = angry(m.health, m.def.health, T.angry), quick = rage ? 1 / T.rage : 1, wait = rage ? T.rage : 1;
  const rest = () => go(m, "rest", T.rest * wait);
  if (rage && !S.raged && seen && m.state !== "ntell") { // the change at half health: a roar, a nova at once, more skeletons after it
    S.raged = true; S.calling = true; go(m, "ntell", T.nova.tell * wait); warn(m, T.nova.tell * wait); say(a, "foe_roar"); puff(a, DUST, 24, 4, 0.16, 1, 0, 0.4);
  }
  if (m.state === "stell") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { if (!callSkeletons(a, T.summon.count)) S.summonT = FIRST.summon; rest(); }
  } else if (m.state === "bwind") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { shootAtPlayer(a, {from: eye(a, 0.85), speed: T.bolt.speed, damage: T.bolt.damage * power(m), look: T.bolt.look, gravity: T.bolt.gravity}); say(a, "foe_crack"); rest(); }
  } else if (m.state === "ntell") {
    a.face(toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0) {
      go(m, "nova", NOVA_HOLD); say(a, "foe_crack"); puff(a, DUST, 40, T.nova.radius, 0.18, 1, 1, 0.05);
      if (!p.dead && a.dist < T.nova.radius && p.onGround) hurtPlayer(a, T.nova.damage * power(m), T.nova.knock, m.kind);
      if (S.calling) { S.calling = false; callSkeletons(a, T.extra); }
    }
  } else if (m.state === "nova") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) rest(); }
  else if (m.state === "rest") { steer(a, toP, 0); if (m.timer <= 0) go(m, "idle", 0.3); }
  else if (seen) {
    m.state = "chase";
    S.summonT = (S.summonT ?? FIRST.summon) - dt; S.boltT = (S.boltT ?? FIRST.bolt) - dt; S.novaT = (S.novaT ?? 0) - dt;
    if (a.dist < T.nova.near && S.novaT <= 0) { S.novaT = T.nova.every * wait; go(m, "ntell", T.nova.tell * wait); warn(m, T.nova.tell * wait); say(a, "foe_roar"); }
    else if (S.summonT <= 0 && flockOf(a.mobs, m) < T.summon.alive) { S.summonT = T.summon.every * wait; go(m, "stell", T.summon.tell * wait); warn(m, T.summon.tell * wait); say(a, "ug_necro_chant"); }
    else if (S.boltT <= 0 && a.dist < T.sight && sees(a, eye(a, 0.85))) { S.boltT = T.bolt.every * wait; go(m, "bwind", T.bolt.wind * wait); warn(m, T.bolt.wind * wait); say(a, "foe_hiss"); }
    else { // holds his range: backs off when you are near, closes in when you are far, circles between; comes home when he strays
      const side = m.id % 2 ? 1 : -1, toHome = heading(m.home[0] - b.x, m.home[1] - b.z);
      const want = home > T.leash * 0.85 ? toHome : a.dist < T.keep[0] ? toP + Math.PI : a.dist > T.keep[1] ? toP : toP + side * Math.PI / 2;
      steer(a, want, (a.dist > T.keep[1] || a.dist < T.keep[0] || home > T.leash * 0.85 ? T.speed : T.speed * 0.5) * quick, {face: false}); a.face(toP);
    }
  } else {
    if (m.state === "chase") go(m, "idle", 1);
    if (home > T.leash / 4) { go(m, "walk", 1); m.dir = heading(m.home[0] - b.x, m.home[1] - b.z); steer(a, m.dir, T.speed * 0.5); }
    else wander(a, T.leash / 4, T.speed * 0.4);
  }
  return drive(a, {});
}

const necromancer = entry("necromancer", {
  def: {name: "Necromancer", note: "The king of the Ossuary. He raises the dead round you.", size: [0.8, 2.4], health: 120, speed: NECROMANCER.speed, hostile: true, boss: true, phaseMarks: [NECROMANCER.angry], icon: "mdi:skull", danger: 4, cap: 1, weight: 0.1,
    leash: NECROMANCER.leash, blood: BONE_RGB,
    drops: [["gnome_coin", 12, 24, 1], ["bone", 3, 6, 1], ["vampire_fang", 1, 2, 0.6]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    limb("legL", "root", [0.16, 0.8, 0.16], [-0.17, 0.9, 0], BONE_DARK), limb("legR", "root", [0.16, 0.8, 0.16], [0.17, 0.9, 0], BONE_DARK),
    blk("skirt", "root", [0.8, 1.0, 0.6], [0, 0.62, 0], ROBE), deco("hem", "skirt", [0.86, 0.1, 0.66], [0, -0.45, 0], ROBE_DARK), deco("hemLine", "skirt", [0.88, 0.03, 0.68], [0, -0.38, 0], ROBE_TRIM),
    blk("body", "root", [0.66, 0.7, 0.4], [0, 1.5, 0], ROBE), deco("sash", "body", [0.68, 0.12, 0.42], [0, -0.2, 0], ROBE_TRIM), deco("collar", "body", [0.72, 0.1, 0.46], [0, 0.32, 0], ROBE_DARK),
    ...pair("pauldron", "body", [0.26, 0.14, 0.34], [0.42, 0.34, 0], BONE),
    limb("armL", "body", [0.16, 0.7, 0.16], [-0.46, 0.3, 0], ROBE), blk("handL", "armL", [0.12, 0.14, 0.14], [0, -0.78, 0], BONE),
    limb("armR", "body", [0.16, 0.7, 0.16], [0.46, 0.3, 0], ROBE), blk("handR", "armR", [0.12, 0.14, 0.14], [0, -0.78, 0], BONE),
    stalk("staff", "body", [0.07, 2.0, 0.07], [0.55, -1.5, -0.55], WOOD),
    blk("staffSkull", "staff", [0.2, 0.2, 0.2], [0, 2.08, 0], BONE), ...pair("staffEye", "staffSkull", [0.05, 0.05, 0.03], [0.05, 0.02, -0.105], TEAL, {glow: true}),
    blk("flame", "staff", [0.1, 0.16, 0.1], [0, 2.3, 0], TEAL, {glow: true}),
    blk("head", "body", [0.34, 0.34, 0.34], [0, 0.55, 0], BONE),
    ...pair("socket", "head", [0.08, 0.09, 0.04], [0.09, 0.02, -0.17], SOCKET), ...pair("eye", "head", [0.04, 0.04, 0.02], [0.09, 0.02, -0.185], TEAL, {glow: true}),
    deco("jaw", "head", [0.24, 0.08, 0.26], [0, -0.2, -0.01], BONE_DARK),
    deco("crown", "head", [0.38, 0.07, 0.38], [0, 0.2, 0], BONE_DARK), ...pair("spike", "head", [0.06, 0.14, 0.06], [0.14, 0.3, 0.14], BONE), ...pair("spikeF", "head", [0.06, 0.14, 0.06], [0.14, 0.3, -0.14], BONE), deco("spikeMid", "head", [0.07, 0.2, 0.07], [0, 0.33, -0.15], BONE),
  ],
  ai: necromancerAi,
  /** Command. When he dies every skeleton within NECROMANCER.collapse blocks falls apart (dies, with its bones flying). */
  death: (mobs, m) => {
    const b = m.body;
    for (const o of [...mobs.list]) if (o.kind === "skeleton" && !o.removed && Math.hypot(o.body.x - b.x, o.body.z - b.z) < NECROMANCER.collapse) mobs.kill(o);
  },
  /** Command. A slow walk. Summon: both arms up, the staff lifted, its flame swelling. Bolt: the staff points at you. Nova: the staff up, then slammed down. */
  anim(m, {set, swing, P, g}) {
    const s = m.state, stell = s === "stell", bwind = s === "bwind", ntell = s === "ntell", slam = s === "nova";
    set("legL", swing * 0.4); set("legR", -swing * 0.4); set("armL", stell ? 2.4 : ntell ? 2.7 : -swing * 0.3, 0, stell ? 0.3 : 0);
    set("armR", stell ? 2.6 : ntell ? 2.7 : slam ? 0.5 : bwind ? 1.5 : 0.85, 0, stell ? -0.3 : 0);
    P.staff.position.set(0.55, -1.5 + (stell ? 0.6 : ntell ? 0.9 : 0), -0.55);
    set("staff", bwind ? -1.1 : ntell ? -0.3 : stell ? -0.1 : slam ? 0.2 : 0);
    const pulse = stell || ntell ? 1.5 + Math.sin(m.age * 16) * 0.4 : bwind ? 1.4 : 1 + Math.sin(m.age * 3) * 0.12;
    P.flame.scale.set(pulse, pulse, pulse);
    g.rotation.z = Math.sin(m.phase * 0.5) * 0.03 * Math.min(1, m.speedNow);
  },
});

export const OSSUARY_KINDS = {skeleton, necromancer};
