/**
 * The crater guards (owner R81: "there's no little moon men running around it. In Terraria there are enemies specifically for meteors"). Fresh meteor craters that left hot rock
 * are guarded by little Moon Men who come out of the rock and stand guard over it. Three kinds, all wearing the Moon Man's body (creatures.js `moonParts`):
 *  - Moon Guard: one or two small guards with a glowing baton. Weak, quick, the common guard.
 *  - Rock Miner: a small group of two or three in rust suits with a hard hat lamp and a pickaxe. Hits harder, slower.
 *  - Crater Warden: rare. One big Moon Man (1.7 times the size) with a rock club and a glowing slab on his back. He brings two Moon Guards.
 *
 * The rule (one place: this file):
 *  - They exist only at fresh impact sites: a crater that left hot rock (runtime.js `land`) rolls `guardPlan` once. Nothing else spawns them (no spawn row), nothing is saved.
 *  - A guard stays while hot rock is within HOT_REACH blocks of its post. When the last hot rock there cools (5 minutes, or at once beside water) or is mined, it walks off and
 *    is gone RETIRE_S seconds later. So the crater is guarded exactly as long as it burns.
 *  - They guard, they do not hunt: a guard warns (raised arm, no attack) when you come near, attacks only when you step within `claim` blocks of its post or after you hit it, and
 *    gives up the chase beyond `leash` blocks from the post. Creative and spectator players are ignored (`ctx.player.dead`, like every mob).
 *  - Fair: every blow has a 0.5 to 0.9 s tell (the body flashes), a rest after it, and the biggest hit (Warden, 4 points) is a fifth of 20 health, so nothing is a one-shot.
 *    A crater's guards strike one at a time (GROUP_BREATH_S), so a group is readable and a trespasser can step back.
 *  - Heat does not hurt them (`fireproof`: hot rock, fires from the impact).
 */
import {blk, say, go, steer, drive, wander, hopTo, warn, touching, hurtPlayer, puff} from "../enemies/kit.js";
import {entry, power, deco} from "../bestiary/kit.js";
import {hash3, rand01} from "../noise.js";
import {blocks} from "../blocks.js";
import {moonParts} from "./creatures.js";
import {hotBlocks} from "./heat.js";

/**
 * Numbers of each guard, distances in blocks, times in seconds, speeds in blocks per second.
 * `sight` it sees you; `claim` the radius round its post inside which you are trespassing; `leash` the farthest from the post it chases; `roam` its stroll round the post;
 * `reach`, `tell`, `damage`, `knock`, `rest` of its blow (reach added to the body width, seconds of warning, points, push, seconds before the next blow).
 */
export const GUARDS = {
  moon_guard: {sight: 13, claim: 9, leash: 26, roam: 6, walk: 1.2, run: 3.8, reach: 0.4, tell: 0.5, damage: 2, knock: 2, rest: 1.6},
  rock_miner: {sight: 12, claim: 8, leash: 24, roam: 5, walk: 1.1, run: 3.4, reach: 0.5, tell: 0.7, damage: 3, knock: 2.5, rest: 2},
  crater_warden: {sight: 16, claim: 12, leash: 30, roam: 7, walk: 1, run: 3, reach: 1.2, tell: 0.9, damage: 4, knock: 4, rest: 2.4},
};
/** Blocks from a guard's post within which hot rock keeps it there, seconds between the checks, seconds before the first (the rock was just placed), and seconds it walks off before it is gone. */
const NEXT_BLOW = new WeakMap(); // post (the shared home array of one crater's guards) -> the time (mobs.time) the next guard of that crater may start a blow
export const HOT_REACH = 8, CHECK_S = 1, FIRST_CHECK_S = 3, RETIRE_S = 6;
/** Seconds a guard stands crouched in the rock before it climbs out (the "emerge" state), and its jump out of the rock. */
const EMERGE_S = 1.2, EMERGE_HOP = 5;
/** One blow at a time per crater: after one guard starts a blow, no other guard of the same post starts one until this many seconds after that blow lands (a group is readable and a trespasser can run). */
export const GROUP_BREATH_S = 1;
/** Seconds a struck guard backs off before it comes again, and the share of its walk it backs off at. */
const RECOVER_S = 0.6, BACKOFF = 0.8;
/** The hop of a walking guard (up speed, seconds between hops): the Moon Man's light-footed gait. */
const HOP = 3.4, HOP_EVERY = [2.5, 4];
/** Gravity of a guard (less than at home, like the Moon Man's) and the step it climbs (a crater lip). */
const GRAVITY = 14, STEP = 1.1;
/** A guard farther than this from the player is kept (mobs.js `keepNear`: a kind may stay longer than the usual 72): the crater is guarded while you are in the loaded world, as the giants are. */
const KEEP_NEAR = 110;
/** Scale of the Crater Warden's body. */
const WARDEN_SCALE = 1.7;

const RUST = {suit: "#b4763c", dark: "#7c4f28", belt: "#f0c030"}, SLATE = {suit: "#7d8fa8", dark: "#56657c", belt: "#e8742a"}, WARDEN = {suit: "#8a6a5a", dark: "#5a4234", belt: "#ff7a24"};
const ROCK = "#5a5068", ROCK_HOT = "#ff8a30", WOOD = "#7a5a3a", STEEL = "#a8b0b8";

/* ---------- where and how many ---------- */

/** Chance (per crater that left hot rock) of a Crater Warden, of a group of Rock Miners, and of Moon Guards. Together a quarter of the hot craters are guarded. */
export const PLAN_CHANCE = {warden: 0.02, miners: 0.05, guards: 0.18};
/** Salt that keeps this hash apart from storm.js. */
const PLAN_SALT = 0x6d6f6f6e;

/**
 * Pure function. Who guards an impact that left hot rock: always the same for the same impact.
 *
 * @param {{x: number, z: number, k: number, chunks: number}} impact - storm.js impactOf record (chunks: how much rock it left, 0 for none)
 * @returns {{kind: string, n: number}[]} the guards to place, [] for an unguarded crater
 * @example guardPlan({x: 10, z: 10, k: 3, chunks: 0}) // [] (no rock, nobody to guard)
 * @example guardPlan({x: 10, z: 10, k: 3, chunks: 2}) // [] or [{kind: "moon_guard", n: 1}] ... (the same answer every time)
 */
export function guardPlan(impact) {
  if (!(impact.chunks > 0)) return [];
  const r = rand01(hash3(PLAN_SALT, impact.x, impact.k, impact.z)), q = PLAN_CHANCE;
  const extra = rand01(hash3(PLAN_SALT + 1, impact.x, impact.k, impact.z));
  if (r < q.warden) return [{kind: "crater_warden", n: 1}, {kind: "moon_guard", n: 2}];
  if (r < q.warden + q.miners) return [{kind: "rock_miner", n: 2 + (extra < 0.5 ? 1 : 0)}];
  if (r < q.warden + q.miners + q.guards) return [{kind: "moon_guard", n: 1 + (extra < 0.5 ? 1 : 0)}];
  return [];
}

/**
 * Query (reads the world). Whether hot rock is within `reach` blocks (flat) of a point. A cell that no longer holds a hot block does not count (the Map forgets it only
 * when heat.js next sees it).
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @param {number} x @param {number} z - the point
 * @param {number} [reach]
 * @returns {boolean}
 */
export function hotNear(world, x, z, reach = HOT_REACH) {
  for (const [hx, hy, hz] of hotBlocks.values()) {
    if (Math.hypot(hx + 0.5 - x, hz + 0.5 - z) > reach) continue;
    const id = world.getBlock(hx, hy, hz);
    if (id > 0 && blocks[id].hot === true) return true;
  }
  return false;
}

/**
 * Command. Places the guards of one crater round its rim, out of the rock: each appears crouched ("emerge"), with a puff of embers, and climbs out. Only kinds the world lets live.
 *
 * @param {object} game - needs world (topY, getBlock), mobs (mayLive, spawn), particles
 * @param {{x: number, z: number, k: number, chunks: number, crater: number}} impact
 * @returns {object[]} the guards placed
 */
export function placeGuards(game, impact) {
  const g = game, out = [], post = [impact.x + 0.5, impact.z + 0.5];
  let slot = 0;
  for (const {kind, n} of guardPlan(impact)) {
    if (!g.mobs.mayLive(kind)) continue;
    for (let j = 0; j < n; j++, slot++) {
      const angle = rand01(hash3(PLAN_SALT + 2, impact.x, impact.k, impact.z)) * Math.PI * 2 + slot * 2.4, r = 1.5 + 0.5 * (slot % 3);
      const x = Math.floor(impact.x + 0.5 + Math.cos(angle) * r), z = Math.floor(impact.z + 0.5 + Math.sin(angle) * r), top = g.world.topY(x, z);
      if (top < 0 || !blocks[g.world.getBlock(x, top, z)].solid || blocks[g.world.getBlock(x, top, z)].liquid) continue;
      const m = g.mobs.spawn(kind, x + 0.5, top + 1, z + 0.5, {home: post});
      go(m, "emerge", EMERGE_S);
      for (let k = 0; k < 6; k++) g.particles.add([x + 0.5 + (Math.random() - 0.5) * 0.6, top + 1.1, z + 0.5 + (Math.random() - 0.5) * 0.6], [(Math.random() - 0.5) * 0.8, 1.2 + Math.random(), (Math.random() - 0.5) * 0.8], [1, 0.55, 0.15], 0.1, 0.9, -0.6);
      out.push(m);
    }
  }
  return out;
}

/* ---------- the AI ---------- */

/**
 * Command. One step of a crater guard. States: "emerge" (climbs out of the rock), "idle"/"walk" (strolls round its post), "warn" (you are near but not trespassing: it faces you with
 * a raised arm and does not attack), "chase" (you trespassed or hit it), "btell" then a blow, "recover" (backs off), "retire" (the rock is cold: it walks off and is removed).
 *
 * @param {object} a - an AI step (mobs.js think) @param {typeof GUARDS.moon_guard} T - its numbers @param {string} tag - the kind, for the death card
 * @returns {true}
 */
export function guardAi(a, T, tag) {
  const {m, dt, toP, dist} = a, b = m.body, S = m.bst, p = a.ctx.player, home = m.home;
  S.checkT = (S.checkT ?? FIRST_CHECK_S) - dt;
  S.hopT = (S.hopT ?? HOP_EVERY[0]) - dt;
  if (S.retire === undefined && S.checkT <= 0) {
    S.checkT = CHECK_S;
    if (!hotNear(a.mobs.world, home[0], home[1])) { S.retire = RETIRE_S; say(a, "mob_waddler_squeak", 0.6); }
  }
  if (S.retire !== undefined) { // the rock is cold: walk off, and go
    S.retire -= dt;
    steer(a, toP + Math.PI, T.walk * 2);
    if (S.retire <= 0) { puff(a, [0.62, 0.96, 0.88], 12, 1.4, 0.1, 1, -0.6); a.mobs.remove(m); return true; }
    return drive(a, {gravity: GRAVITY, step: STEP});
  }
  if (m.state === "emerge") {
    steer(a, toP, 0);
    if (m.timer <= 0) { b.vy = EMERGE_HOP; b.onGround = false; go(m, "idle", 1); say(a, "mob_waddler_squeak", 0.7); }
    return drive(a, {gravity: GRAVITY, step: STEP});
  }
  if (m.state === "btell") {
    steer(a, toP, 0); a.face(toP);
    if (m.timer <= 0) { say(a, "foe_lunge"); if (touching(a, b.w / 2 + T.reach + 0.4, 2)) hurtPlayer(a, T.damage * power(m), T.knock, tag); go(m, "recover", RECOVER_S); }
    return drive(a, {gravity: GRAVITY, step: STEP});
  }
  if (m.state === "recover") {
    steer(a, toP + Math.PI, T.walk * BACKOFF);
    if (m.timer <= 0) go(m, "idle", 0);
    return drive(a, {gravity: GRAVITY, step: STEP});
  }
  const fromPost = Math.hypot(b.x - home[0], b.z - home[1]), playerFromPost = Math.hypot(p.x - home[0], p.z - home[1]);
  const trespass = !p.dead && playerFromPost < T.claim, provoked = !p.dead && m.provoked > 0;
  if ((trespass || provoked) && fromPost < T.leash) {
    if (m.state !== "chase") { m.state = "chase"; say(a, "foe_hiss"); }
    if (touching(a, b.w / 2 + T.reach, 1.6) && m.cooldown <= 0 && a.mobs.time >= (NEXT_BLOW.get(home) ?? 0)) {
      m.cooldown = T.rest; NEXT_BLOW.set(home, a.mobs.time + T.tell + GROUP_BREATH_S); go(m, "btell", T.tell); warn(m, T.tell);
      return drive(a, {gravity: GRAVITY, step: STEP});
    }
    steer(a, toP, T.run);
  } else if (!p.dead && dist < T.sight) { // near but not trespassing: stand guard, facing you
    if (m.state !== "warn") { go(m, "warn", 0); say(a, "mob_waddler_squeak", 0.6); }
    steer(a, toP, 0); a.face(toP);
  } else if (fromPost > T.roam * 2) { // strayed (chased you, was pushed): back to the post
    m.state = "walk"; steer(a, Math.atan2(-(home[0] - b.x), -(home[1] - b.z)), T.walk);
  } else {
    if (m.state === "warn" || m.state === "chase") go(m, "idle", 1);
    wander(a, T.roam, T.walk, [2, 4]);
  }
  if (S.hopT <= 0 && b.onGround && (m.state === "walk" || m.state === "chase")) { hopTo(m, m.dir ?? 0, Math.hypot(b.vx, b.vz), HOP); S.hopT = HOP_EVERY[0] + Math.random() * (HOP_EVERY[1] - HOP_EVERY[0]); }
  return drive(a, {gravity: GRAVITY, step: STEP});
}

/**
 * Command. The pose of a guard: legs swing, the raised arm while it warns, the overhead swing of its blow, the bulb turning.
 * @param {object} m @param {{set: Function, swing: number}} pose
 */
function guardAnim(m, {set, swing}) {
  const warning = m.state === "warn" || m.state === "chase", striking = m.state === "btell";
  const lift = striking ? 2.9 + Math.sin(m.age * 30) * 0.1 : warning ? 2.4 + Math.sin(m.age * 7) * 0.25 : -swing * 0.5;
  set("legL", swing * 0.7); set("legR", -swing * 0.7);
  set("armR", m.state === "recover" ? -0.6 : lift); set("armL", warning ? 0.4 : swing * 0.5);
  set("head", 0, warning ? Math.sin(m.age * 3) * 0.2 : 0);
  set("bulb", 0, m.age * 4);
  if (m.state === "emerge") set("body", 0.6 * (m.timer / EMERGE_S));
}

/* ---------- the three kinds ---------- */

/** Pure function. The parts of a model scaled round the feet. @example scaledParts([{name: "a", size: [1, 2, 1], pivot: [0, 1, 0], offset: [0, 0, 0]}], 2)[0].size // [2, 4, 2] */
export const scaledParts = (parts, k) => parts.map(p => ({...p, size: p.size.map(v => v * k), pivot: p.pivot.map(v => v * k), offset: p.offset.map(v => v * k)}));

const SOUNDS = {idle: "mob_waddler_squeak", hurt: "mob_waddler_hurt", die: "mob_waddler_hurt"};
const FOE = {hostile: true, fireproof: true, keepNear: KEEP_NEAR, blood: [0.7, 0.9, 1], light: 5, snd: SOUNDS};

const moon_guard = entry("moon_guard", {
  def: {...FOE, name: "Moon Guard", note: "Guards a fresh crater. Warns you first, leaves when the rock cools.",
    size: [0.55, 1.15], health: 16, speed: GUARDS.moon_guard.walk, cap: 8, leash: GUARDS.moon_guard.leash + GUARDS.moon_guard.roam,
    drops: [["mt_ore", 0, 2, 0.5], ["glow_dust", 0, 2, 0.6]]},
  model: () => [...moonParts(SLATE),
    blk("baton", "mittR", [0.06, 0.34, 0.06], [0, -0.12, -0.14], ROCK_HOT, {glow: true}), blk("batonCap", "baton", [0.1, 0.08, 0.1], [0, 0.2, 0], STEEL)],
  ai: a => guardAi(a, GUARDS.moon_guard, "moon_guard"),
  anim: guardAnim,
});

const rock_miner = entry("rock_miner", {
  def: {...FOE, name: "Rock Miner", note: "A Moon Man with a lamp and pickaxe. Hits hard but slow.",
    size: [0.55, 1.15], health: 20, speed: GUARDS.rock_miner.walk, cap: 6, leash: GUARDS.rock_miner.leash + GUARDS.rock_miner.roam,
    drops: [["mt_ore", 1, 3, 0.8], ["glow_dust", 0, 1, 0.4]]},
  model: () => [...moonParts(RUST),
    deco("hat", "head", [0.54, 0.12, 0.5], [0, 0.28, 0], "#e8b020"), deco("hatBrim", "head", [0.6, 0.04, 0.56], [0, 0.22, 0], "#c89418"), blk("lamp", "head", [0.12, 0.1, 0.06], [0, 0.3, -0.27], "#fff2a0", {glow: true}),
    deco("pickHandle", "mittR", [0.05, 0.5, 0.05], [0, -0.02, -0.18], WOOD), deco("pickHead", "mittR", [0.04, 0.08, 0.5], [0, -0.26, -0.18], STEEL)],
  ai: a => guardAi(a, GUARDS.rock_miner, "rock_miner"),
  anim: guardAnim,
});

const crater_warden = entry("crater_warden", {
  def: {...FOE, name: "Crater Warden", note: "A big Moon Man with two guards. Slow, winds up each swing.",
    size: [0.55 * WARDEN_SCALE, 1.15 * WARDEN_SCALE], health: 48, speed: GUARDS.crater_warden.walk, cap: 2, leash: GUARDS.crater_warden.leash + GUARDS.crater_warden.roam, light: 9,
    drops: [["mt_ore", 2, 4, 1], ["mt_ingot", 0, 1, 0.3], ["glow_dust", 1, 3, 0.8]]},
  model: () => scaledParts([...moonParts(WARDEN),
    blk("slab", "body", [0.36, 0.34, 0.12], [0, 0.04, 0.3], ROCK_HOT, {glow: true}), deco("slabRim", "body", [0.4, 0.38, 0.1], [0, 0.04, 0.27], ROCK),
    deco("clubShaft", "mittR", [0.07, 0.5, 0.07], [0, 0.0, -0.2], WOOD), deco("clubHead", "mittR", [0.22, 0.24, 0.22], [0, -0.3, -0.2], ROCK)], WARDEN_SCALE),
  ai: a => guardAi(a, GUARDS.crater_warden, "crater_warden"),
  anim: guardAnim,
});

/** The three guards' entries in the enemy table (enemies/index.js spreads them last: new kinds go at the end of the registries). */
export const METEOR_GUARDS = {moon_guard, rock_miner, crater_warden};
