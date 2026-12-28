/**
 * Creatures of the open country and the plain caves that the first spawn audit found missing (enemies/audit.js): four spiders, the hornet and the spore balloon.
 *
 *  - jumping spider: small, alone. It stalks you and pounces from a few blocks away (the tell: its front legs rise). Plains and forest edges at night.
 *  - spitting spider: stays off at range and spits balls of silk that slow you for a few seconds (the same ball as the Silk Matron's, `web_spit`). Weak bite. Forests at night, and dark caves.
 *  - wolf spider: one big fast hunter that runs you down and bites hard. No leap, no web. Open plains, needle ridges and taiga at night (rating 2 and up).
 *  - cave spider: a small pale swarm of three to five in the dark caves. Each bites for 1.
 *  - hornet: a night swarm of small stinging flyers over the flats and the weald (the fight plan of every small flyer, kit.js `pester`). Stings for 1.
 *  - spore balloon: a soft gas bag that drifts after you in the mushroom areas. It is not hostile and never hurts: when it comes close, or when you hit it, it pops into spores that slow you for a few seconds.
 *
 * The four spiders walk on the ground (they use `spiderParts` and the legs of bestiary/underground/spiders.js, not its wall crawl); the Silk Warren's spiders stay the wall climbers.
 * Where each lives and how often: enemies/signatures.js and enemies/audit.js.
 */
import {blk, deco, pair, entry, power, part, stalk, go, warn, steer, drive, wander, hover, touching, hurtPlayer, say, puff, shootAtPlayer} from "../bestiary/kit.js";
import {spiderParts, animSpider} from "../bestiary/underground/spiders.js";
import {inRange, sees, eye, pester} from "./kit.js";

/* ---------- numbers ---------- */

/**
 * The walking spiders' numbers. Distances in blocks, speeds in blocks per second, times in seconds.
 *  - `sight`, `speed`: how far it sees you and its run; `bite`: `reach`, `tell`, `damage`, `knock`, `rest` (seconds after);
 *  - `leap` (optional): `min`, `max` (range it is used from), `tell`, `speed`, `up`, `time` (longest), `damage`, `every`;
 *  - `spit` (optional): `keep` [nearest, farthest] it likes to stand, `tell`, `every`, `speed`, `damage`, `gravity`.
 */
export const WALKERS = {
  jumping_spider: {sight: 18, speed: 3, stroll: 1, bite: {reach: 0.3, tell: 0.35, damage: 1, knock: 1.5, rest: 1.2}, leap: {min: 2.5, max: 7, tell: 0.45, speed: 8.5, up: 4.5, time: 1, damage: 2, every: 3}},
  wolf_spider: {sight: 24, speed: 4.4, stroll: 1.2, bite: {reach: 0.5, tell: 0.45, damage: 3, knock: 3, rest: 1.6}},
  cave_spider: {sight: 14, speed: 3.4, stroll: 0.8, bite: {reach: 0.3, tell: 0.35, damage: 1, knock: 1.2, rest: 1.2}},
  spitting_spider: {sight: 20, speed: 2.6, stroll: 0.8, bite: {reach: 0.3, tell: 0.4, damage: 1, knock: 1.5, rest: 1.4}, spit: {keep: [5, 11], tell: 0.7, every: 4.5, speed: 13, damage: 1, gravity: 4}},
};
/** Seconds a spider backs off after a bite or a leap before it comes again. */
const RECOVER = 0.6;
/** How far past the tell a leaping spider counts as landed: the least time (seconds) in the air before a landing ends the leap. */
const LEAP_LANDING = 0.25;
/** Spitting spider: it spits only at a target in plain view, and it backs off at this share of its fastest walk. */
const SPIT_BACKOFF = 0.8;
/** Where on the body (share of its height) the silk ball leaves. */
const SPIT_FROM = 0.6;

const HORNET = {sight: 14, ring: 2.5, height: 1, speed: 3.6, wind: 0.6, strikeSpeed: 7, strike: 0.8, reach: 1, damage: 1, knock: 1, rest: 1.4, giveUp: 8, ignore: 20, leash: 30, cone: 0.9, spread: 0.5,
  tag: "hornet", warnSound: "foe_hiss", hitSound: "foe_hiss", away: false};

/**
 * The spore balloon. `speed` its drift toward you, `near` how close counts as touching, `swell` seconds it swells before it pops of itself, `lift` its height over the ground it likes,
 * `cloud` the spore specks of a pop, `reach` how far a pop still slows you, `shot` the speed of the point-blank spore ball that does the slowing (damage 0: it only slows).
 */
export const BALLOON = {sight: 16, speed: 0.9, near: 1.3, swell: 1.1, lift: 1.6, cloud: 22, reach: 2.6, shot: 12, wander: 8};

/* ---------- the walking spiders' AI ---------- */

/**
 * Command. One step of a walking spider. States: "idle" (strolls), "chase", "btell" then a bite, "ltell" then "leap" (kinds with a leap), and for a spitting kind "stell" then a silk ball
 * (it keeps `spit.keep` blocks off, backing away when you come close, and bites only when cornered). A bite or leap ends in a short backing off ("recover").
 *
 * @param {object} a - an AI step @param {typeof WALKERS.jumping_spider} T - its numbers @param {string} tag - the kind (for the death card)
 * @returns {true}
 */
export function walkerAi(a, T, tag) {
  const {m, dt, toP} = a, b = m.body, S = m.bst, p = a.ctx.player;
  S.leapT = (S.leapT ?? 0) - dt;
  S.spitT = (S.spitT ?? T.spit?.every ?? 0) - dt;
  const away = toP + Math.PI;
  if (m.state === "btell") {
    steer(a, toP, 0); a.face(toP);
    if (m.timer <= 0) { say(a, "foe_lunge"); if (touching(a, b.w / 2 + T.bite.reach + 0.4, 2)) hurtPlayer(a, T.bite.damage * power(m), T.bite.knock, tag); go(m, "recover", RECOVER); }
    return drive(a);
  }
  if (m.state === "ltell") {
    steer(a, toP, 0); a.face(toP);
    if (m.timer <= 0) {
      const L = T.leap, d = [p.x - b.x, p.y + 1 - (b.y + b.h / 2), p.z - b.z], len = Math.hypot(...d) || 1;
      b.vx = d[0] / len * L.speed; b.vz = d[2] / len * L.speed; b.vy = d[1] / len * L.speed + L.up; b.onGround = false; S.hit = false;
      go(m, "leap", L.time); say(a, "foe_lunge"); S.leapT = L.every;
    }
    return drive(a, {jump: 0});
  }
  if (m.state === "leap") {
    if (!S.hit && touching(a, b.w / 2 + 0.8, 2.2)) { S.hit = true; hurtPlayer(a, T.leap.damage * power(m), T.bite.knock, tag); }
    if (m.timer <= 0 || (m.timer < T.leap.time - LEAP_LANDING && (b.onGround || b.hitWall))) go(m, "recover", RECOVER);
    return drive(a, {jump: 0});
  }
  if (m.state === "recover") {
    steer(a, away, T.speed * SPIT_BACKOFF);
    if (m.timer <= 0) go(m, "chase", 0);
    return drive(a);
  }
  if (m.state === "stell") {
    steer(a, toP, 0); a.face(toP);
    if (m.timer <= 0) {
      shootAtPlayer(a, {from: eye(a, SPIT_FROM), speed: T.spit.speed, damage: T.spit.damage * power(m), look: "web_spit", gravity: T.spit.gravity});
      say(a, "foe_lunge"); S.spitT = T.spit.every; go(m, "chase", 0);
    }
    return drive(a);
  }
  const hunting = inRange(a, T.sight) || (m.provoked > 0 && !p.dead);
  if (!hunting) {
    if (m.state === "chase") go(m, "idle", 1);
    wander(a, 8, T.stroll, [1.5, 3]);
    a.idleSound(9);
    return drive(a);
  }
  m.state = "chase";
  const near = touching(a, b.w / 2 + T.bite.reach, 1.6);
  if (near && m.cooldown <= 0) { m.cooldown = T.bite.rest; go(m, "btell", T.bite.tell); warn(m, T.bite.tell); say(a, "foe_hiss"); return drive(a); }
  const L = T.leap;
  if (L && a.dist > L.min && a.dist < L.max && S.leapT <= 0 && m.cooldown <= 0 && Math.abs(p.y - b.y) < 4 && sees(a, eye(a))) { go(m, "ltell", L.tell); warn(m, L.tell); say(a, "foe_hiss"); return drive(a); }
  const Sp = T.spit;
  if (Sp) {
    if (a.dist < Sp.keep[0] && !near) steer(a, away, T.speed * SPIT_BACKOFF);
    else if (a.dist > Sp.keep[1]) steer(a, toP, T.speed);
    else steer(a, toP, 0);
    if (a.dist >= Sp.keep[0] - 1 && S.spitT <= 0 && sees(a, eye(a, SPIT_FROM))) { go(m, "stell", Sp.tell); warn(m, Sp.tell); say(a, "foe_hiss"); }
    return drive(a);
  }
  steer(a, toP, T.speed);
  return drive(a);
}

/* ---------- looks ---------- */

/** Body, mark and leg colours of each spider, and its scale in `spiderParts` (1 is about 0.9 blocks across). */
const LOOKS = {
  jumping_spider: {k: 0.45, look: {body: "#3a3030", mark: "#e8b030", leg: "#2a2420"}},
  wolf_spider: {k: 0.85, look: {body: "#5a4a38", mark: "#c8b8a0", leg: "#6a5a44"}},
  spitting_spider: {k: 0.5, look: {body: "#b0a488", mark: "#6a5a40", leg: "#8a7a5c"}},
  cave_spider: {k: 0.3, look: {body: "#cfc8d8", mark: "#8a84a0", leg: "#a8a2b8"}},
};
const SPIDER_SOUNDS = {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"};

const walker = (kind, def) => entry(kind, {
  def: {hostile: true, snd: SPIDER_SOUNDS, blood: [0.4, 0.5, 0.3], speed: WALKERS[kind].speed, ...def},
  model: () => spiderParts(LOOKS[kind].k, LOOKS[kind].look),
  ai: a => walkerAi(a, WALKERS[kind], kind),
  anim: animSpider,
});

const jumping_spider = walker("jumping_spider", {name: "Jumping Spider", note: "A small spider that pounces. Its front legs rise first: step aside.", size: [0.55, 0.35], health: 8, danger: 1, cap: 4,
  drops: [["string", 0, 1, 0.5]]});
const wolf_spider = walker("wolf_spider", {name: "Wolf Spider", note: "A big, fast hunter of open country. It runs you down.", size: [1.05, 0.65], health: 30, danger: 2, cap: 2, weight: 0.3,
  drops: [["string", 1, 3, 1], ["bone", 0, 1, 0.3]]});
const spitting_spider = walker("spitting_spider", {name: "Spitting Spider", note: "Keeps away and spits slowing silk. Close in: its bite is weak.", size: [0.6, 0.4], health: 10, danger: 1, cap: 3,
  drops: [["string", 1, 2, 0.8]]});
const cave_spider = walker("cave_spider", {name: "Cave Spider", note: "A pale cave swarm. Bites for 1. Keep a wall behind you.", size: [0.45, 0.28], health: 3, danger: 1, cap: 12, herd: [3, 5], weight: 0.2,
  drops: [["string", 0, 1, 0.3]]});

/* ---------- hornet ---------- */

const hornet = entry("hornet", {
  def: {name: "Hornet", note: "A night swarm. It winds up, then stings straight: step aside.", size: [0.3, 0.25], health: 3, speed: HORNET.speed, fly: true, hostile: true, danger: 1, cap: 10, swarm: [3, 5], weight: 0.05,
    blood: [0.8, 0.7, 0.2], drops: [["string", 0, 1, 0.1]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => [
    blk("body", "root", [0.16, 0.14, 0.3], [0, 0.14, 0], "#e8b830"),
    deco("band1", "body", [0.17, 0.15, 0.06], [0, 0, 0.02], "#2a2418"), deco("band2", "body", [0.17, 0.15, 0.06], [0, 0, 0.12], "#2a2418"),
    blk("head", "body", [0.14, 0.12, 0.12], [0, 0.01, -0.2], "#2a2418"), ...pair("eye", "head", [0.04, 0.05, 0.03], [0.05, 0.02, -0.06], "#ff6a3a", {glow: true}),
    blk("sting", "body", [0.04, 0.04, 0.1], [0, -0.01, 0.2], "#2a2418"),
    part("wingL", "body", [0.3, 0.02, 0.14], [-0.08, 0.1, 0], [-0.3, 0, 0.1], "#dfe8f0"), part("wingR", "body", [0.3, 0.02, 0.14], [0.08, 0.1, 0], [0.3, 0, 0.1], "#dfe8f0"),
  ],
  ai(a) {
    a.idleSound(8);
    return pester(a, HORNET);
  },
  anim(m, {set}) {
    const flap = Math.sin(m.age * 40) * 0.8;
    set("wingL", 0, 0, flap); set("wingR", 0, 0, -flap);
  },
});

/* ---------- spore balloon ---------- */

const SPORE_RGB = [0.78, 0.6, 0.92], BALLOON_BODY = "#c9b4e0", BALLOON_SPOT = "#8a6ac0";

/**
 * Command. A pop: a cloud of spores, and when the player is within `BALLOON.reach` a point-blank spore ball that does no damage and slows them (combat.js, the same slow as the Maze Keeper's).
 * Never lethal: the ball carries damage 0.
 * @param {object} a - an AI step, or {mobs, m, ctx} from a death hook
 */
export function pop(a) {
  const {m, ctx} = a, b = m.body, p = ctx.player;
  puff(a, SPORE_RGB, BALLOON.cloud, 1.6, 0.1, 1.6, -0.15);
  say(a, "foe_hiss", 0.6);
  if (!p.dead && Math.hypot(p.x - b.x, p.y + 1 - (b.y + b.h / 2), p.z - b.z) < BALLOON.reach) shootAtPlayer(a, {from: [b.x, b.y + b.h / 2, b.z], speed: BALLOON.shot, damage: 0, look: "spore", gravity: 0});
}

const spore_balloon = entry("spore_balloon", {
  def: {name: "Spore Balloon", note: "A harmless gas bag that follows you. Its spores slow you.", size: [0.8, 0.8], health: 3, speed: BALLOON.speed, fly: true, danger: 0, cap: 5, weight: 0.05, light: 3,
    blood: [0.78, 0.6, 0.92], drops: [["moon_spore", 0, 2, 0.6]], snd: {idle: "foe_chime", hurt: "foe_squelch", die: "foe_hiss"}},
  model: () => [
    blk("body", "root", [0.7, 0.62, 0.7], [0, 0.55, 0], BALLOON_BODY), deco("top", "body", [0.5, 0.2, 0.5], [0, 0.36, 0], "#dccaf0"),
    deco("spotA", "body", [0.16, 0.16, 0.04], [-0.14, 0.08, -0.36], BALLOON_SPOT), deco("spotB", "body", [0.12, 0.12, 0.04], [0.18, -0.1, -0.36], BALLOON_SPOT),
    deco("spotC", "body", [0.14, 0.14, 0.04], [0.2, 0.12, 0.36], BALLOON_SPOT),
    ...pair("eye", "body", [0.08, 0.1, 0.03], [0.14, 0.02, -0.355], "#3a2a4a"),
    stalk("tail", "body", [0.06, 0.5, 0.06], [0, -0.3, 0], "#a890c8"), blk("tuft", "tail", [0.16, 0.12, 0.16], [0, 0.5, 0], "#c0a8e0", {glow: true}),
  ],
  ai(a) {
    const {m, dt} = a, b = m.body, p = a.ctx.player;
    if (m.state === "swell") {
      steer(a, 0, 0, {fly: true, face: false}); hover(a, b.y);
      if (m.timer <= 0) { pop(a); a.mobs.remove(m); return true; }
      return drive(a, {gravity: 0, drag: 2, jump: 0});
    }
    const sees = inRange(a, BALLOON.sight);
    const ground = a.mobs.world.topY(Math.floor(b.x), Math.floor(b.z));
    hover(a, ground + BALLOON.lift + Math.sin(m.age * 0.9 + m.id) * 0.5, {gain: 1, max: 1});
    if (sees) {
      steer(a, a.toP, a.dist > BALLOON.near ? BALLOON.speed : 0, {fly: true});
      if (a.dist <= BALLOON.near && Math.abs(p.y + 1 - (b.y + b.h / 2)) < 1.6) { go(m, "swell", BALLOON.swell); warn(m, BALLOON.swell); }
    } else wander(a, BALLOON.wander, BALLOON.speed * 0.5);
    return drive(a, {gravity: 0, drag: 1, jump: 0});
  },
  anim(m, {set, g}) {
    const swell = m.state === "swell" ? 1 + 0.35 * (1 - m.timer / BALLOON.swell) : 1;
    g.scale.set(swell * (1 + Math.sin(m.age * 2) * 0.03), swell * (1 - Math.sin(m.age * 2) * 0.03), swell);
    set("tail", Math.sin(m.age * 1.5) * 0.25, 0, Math.sin(m.age * 1.1 + 1) * 0.2);
  },
  /** Command. A balloon that is hit and dies pops: spores, and the slow when you stand close. */
  death: (mobs, m) => pop({mobs, m, ctx: mobs.ctx}),
});

export const SURFACE_ENEMIES = {jumping_spider, wolf_spider, spitting_spider, cave_spider, hornet, spore_balloon};
