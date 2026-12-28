/**
 * Aliens of the Moon and the cube worlds, as enemy plug-in entries for enemies/index.js ({def, model, ai, anim}). They are visitors from beyond the belt, not
 * Earth animals and not the Moon's own dust creatures (creatures.js), and they are a mix, so a stranger is not always an enemy:
 *
 * - Glimmerling (friendly): a teal jelly-bodied walker with three eyes on stalks and a lamp on its head. It trails a few blocks behind you, keeps a polite distance and bobs
 *   its lamp; it runs when hit. It never hurts anyone.
 * - Plasma Spitter (hostile): a squat violet brute with a glowing sac. It keeps its distance, its sac swells and flares (the tell), then it spits a slow glob you can step out of.
 * - Void Jelly (hostile): a floating bell with trailing tentacles. It drifts in front of you, hums (the tell) and dives (kit.js `pester`, like the Dust Wisp).
 *
 * The friendly one walks by day; the hostile ones come in the dark like every hostile (mobs.js `randomSpawn`). The kit is the Moon Man's (meteors/creatures.js).
 */
import {blk, limb, part, inRange, shootAtPlayer, say, go, warn, steer, drive, wander, hopTo, pester, eye, GRAVITY} from "../enemies/kit.js";

/** Gravity of the creature's world as a share of Earth's (worlds.js `gravity`); creatures fall with it. */
const gravityOf = a => a.mobs.world.terrain?.gravityScale ?? 1;

/** Glimmerling: walking and running speed, sight, the distance it trails you at (nearest, farthest), roam radius, seconds a hit sends it running, the hop (up speed, seconds between hops). */
const GLIM = {walk: 1.5, run: 4.6, sight: 22, trail: [3, 6], radius: 24, flee: 5, hop: 3.6, hopEvery: [1.6, 3]};
/** Plasma Spitter: sight, the range it keeps (nearest, farthest), walk speed, the tell, seconds between spits, the glob (speed, damage, gravity). */
const SPIT = {sight: 24, keep: [8, 14], walk: 1.7, wind: 0.9, every: [2.4, 3.4], speed: 10, damage: 3, gravity: 3};
/** Void Jelly: the fight plan of kit.js `pester` (flies low, hums, dives). */
const JELLY = {sight: 20, ring: 5, height: 1.4, speed: 2.8, wind: 1.1, strikeSpeed: 8, strike: 1.1, reach: 1.3, damage: 3, knock: 3, rest: 2.8,
  giveUp: 12, ignore: 25, leash: 36, cone: 0.8, spread: 0.4, tag: "voidjelly", warnSound: "moon_hum", hitSound: "moon_zap"};

const TEAL = "#4fd1c5", TEAL_DARK = "#2a8f8a", TEAL_PALE = "#a8f0e8", LAMP = "#fff2a8", EYE = "#10202a";
const VIOLET = "#7b4fc4", VIOLET_DARK = "#4b2d80", SAC = "#ff7ad9", TOOTH = "#e8e0f0";
const BELL = "#9fb8ff", BELL_DARK = "#5a6fc4", TENT = "#c7d4ff";

const glimmerling = {
  def: {name: "Glimmerling", size: [0.6, 0.9], health: 8, speed: GLIM.walk, hostile: false, cap: 5, blood: [0.3, 0.85, 0.8], light: 6,
    drops: [["glow_dust", 0, 2, 0.6]], snd: {idle: "mob_waddler_squeak", hurt: "mob_waddler_hurt", die: "mob_waddler_hurt"},
    note: "Friendly teal visitor with three eyes. Trails you politely."},
  model: () => [
    ...[[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]].map(([x, z], i) => limb(`leg${i}`, "root", [0.12, 0.26, 0.12], [x, 0.28, z], TEAL_DARK)),
    blk("body", "root", [0.62, 0.5, 0.56], [0, 0.52, 0], TEAL), blk("belly", "body", [0.46, 0.22, 0.4], [0, -0.12, -0.08], TEAL_PALE),
    blk("head", "body", [0.4, 0.28, 0.38], [0, 0.38, -0.06], TEAL),
    ...[-0.14, 0, 0.14].map((x, i) => blk(`stalk${i}`, "head", [0.04, 0.22, 0.04], [x, 0.22, -0.02], TEAL_DARK)),
    ...[-0.14, 0, 0.14].map((x, i) => blk(`eye${i}`, `stalk${i}`, [0.1, 0.1, 0.1], [0, 0.14, -0.02], LAMP, {glow: true})),
    blk("pupils", "head", [0.3, 0.06, 0.02], [0, 0.0, -0.2], EYE),
    part("antenna", "head", [0.03, 0.26, 0.03], [0, 0.2, 0.1], [0, -0.13, 0], TEAL_DARK), blk("lamp", "antenna", [0.12, 0.12, 0.12], [0, 0.18, 0], LAMP, {glow: true}),
  ],
  ai(a) {
    const {m, toP, dist} = a, T = GLIM, b = m.body;
    m.home ??= [b.x, b.z];
    m.hopTimer = (m.hopTimer ?? T.hopEvery[0]) - a.dt;
    let speed = 0;
    if (m.age < (m.fleeUntil ?? 0)) { steer(a, toP + Math.PI, T.run); speed = T.run; } // hit: runs from you
    else if (inRange(a, T.sight)) {
      if (dist > T.trail[1]) { if (m.state !== "follow") go(m, "follow", 0); steer(a, toP, T.walk * (dist > 2 * T.trail[1] ? 1.8 : 1)); speed = T.walk; }
      else if (dist < T.trail[0]) { go(m, "back", 0); steer(a, toP + Math.PI, T.walk * 0.7); a.face(toP); }
      else { if (m.state !== "look") go(m, "look", 0); steer(a, toP, 0); a.face(toP); }
    } else { if (m.state === "follow" || m.state === "look" || m.state === "back") go(m, "idle", 1); wander(a, T.radius, T.walk, [2, 4]); speed = m.state === "walk" ? T.walk : 0; }
    if (m.hopTimer <= 0 && b.onGround && speed > 0) { hopTo(m, m.dir ?? 0, Math.hypot(b.vx, b.vz), T.hop); m.hopTimer = T.hopEvery[0] + Math.random() * (T.hopEvery[1] - T.hopEvery[0]); }
    return drive(a, {gravity: GRAVITY * gravityOf(a), step: 1.1});
  },
  anim(m, {set, swing}) {
    const look = m.state === "look";
    [0, 3].forEach(i => set(`leg${i}`, swing * 0.7)); [1, 2].forEach(i => set(`leg${i}`, -swing * 0.7));
    set("antenna", look ? Math.sin(m.age * 5) * 0.4 : Math.sin(m.age * 1.6) * 0.12, 0, Math.sin(m.age * 2.2) * 0.2);
    [0, 1, 2].forEach(i => set(`stalk${i}`, Math.sin(m.age * 1.7 + i * 2) * 0.18, 0, 0));
    set("head", look ? Math.sin(m.age * 2) * 0.1 : 0, look ? Math.sin(m.age * 1.3) * 0.3 : 0);
  },
  hurt(m, amount) { m.fleeUntil = m.age + GLIM.flee; return amount; },
};

const plasmaspitter = {
  def: {name: "Plasma Spitter", size: [0.9, 1.1], health: 14, speed: SPIT.walk, hostile: true, cap: 3, blood: [0.6, 0.3, 0.9], light: 3,
    drops: [["glow_dust", 1, 2, 0.8], ["pebble", 0, 2, 0.5]], snd: {idle: "moon_rattle", hurt: "moon_thump", die: "moon_crack"},
    note: "Violet brute with a glowing sac. Spits slow plasma globs."},
  model: () => [
    limb("legL", "root", [0.24, 0.4, 0.26], [-0.26, 0.42, 0], VIOLET_DARK), limb("legR", "root", [0.24, 0.4, 0.26], [0.26, 0.42, 0], VIOLET_DARK),
    blk("body", "root", [0.84, 0.6, 0.6], [0, 0.72, 0], VIOLET), blk("sac", "body", [0.46, 0.4, 0.3], [0, 0.04, 0.38], SAC, {glow: true}),
    blk("head", "body", [0.6, 0.38, 0.5], [0, 0.45, -0.1], VIOLET), blk("jaw", "head", [0.5, 0.12, 0.4], [0, -0.2, -0.08], VIOLET_DARK),
    ...[-0.13, 0.13].map((x, i) => blk(`tooth${i}`, "jaw", [0.07, 0.1, 0.05], [x, 0.09, -0.19], TOOTH)),
    blk("eyeL", "head", [0.12, 0.1, 0.03], [-0.16, 0.06, -0.26], SAC, {glow: true}), blk("eyeR", "head", [0.12, 0.1, 0.03], [0.16, 0.06, -0.26], SAC, {glow: true}),
    limb("armL", "body", [0.16, 0.44, 0.16], [-0.5, 0.18, -0.04], VIOLET_DARK), limb("armR", "body", [0.16, 0.44, 0.16], [0.5, 0.18, -0.04], VIOLET_DARK),
  ],
  ai(a) {
    const {m, dt, toP, dist} = a, T = SPIT, b = m.body;
    m.home ??= [b.x, b.z];
    m.cooldown = Math.max(0, m.cooldown - dt);
    if (m.state === "charge") { // the tell: stands still facing you, the sac swells and flares
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { say(a, "moon_zap", 0.8); shootAtPlayer(a, {from: eye(a, 0.6), speed: T.speed, damage: T.damage, look: "shade", gravity: T.gravity}); m.cooldown = T.every[0] + Math.random() * (T.every[1] - T.every[0]); go(m, "keep", 0); }
    } else if (inRange(a, T.sight) || (m.provoked > 0 && !a.ctx.player.dead)) {
      if (m.state !== "keep") go(m, "keep", 0);
      if (dist < T.keep[0]) steer(a, toP + Math.PI, T.walk); // too close: backs off
      else if (dist > T.keep[1]) steer(a, toP, T.walk); // too far: closes in
      else steer(a, toP + Math.PI / 2 * (m.id % 2 ? 1 : -1), T.walk * 0.6); // in range: circles
      a.face(toP);
      if (m.cooldown <= 0) { go(m, "charge", T.wind); warn(m, T.wind); say(a, "moon_hum", 0.7); }
    } else { if (m.state === "keep") go(m, "idle", 1); wander(a, 8, T.walk * 0.6, [2, 4]); a.idleSound(14); }
    return drive(a, {gravity: GRAVITY * gravityOf(a)});
  },
  anim(m, {set, swing}) {
    const charge = m.state === "charge";
    set("legL", swing * 0.5); set("legR", -swing * 0.5);
    set("armL", charge ? -1.2 : -swing * 0.3); set("armR", charge ? -1.2 : swing * 0.3);
    set("head", charge ? -0.25 : 0, 0, 0); set("jaw", charge ? 0.5 : 0, 0, 0);
  },
};

const voidjelly = {
  def: {name: "Void Jelly", size: [0.7, 0.9], health: 6, speed: JELLY.speed, fly: true, hostile: true, cap: 3, swarm: [1, 2], light: 4, blood: [0.6, 0.7, 1],
    drops: [["glow_dust", 1, 2, 0.8]], snd: {idle: "moon_hum", hurt: "moon_zap", die: "moon_crack"},
    note: "Floating bell with long stings. Hums, then dives."},
  model: () => [
    blk("bell", "root", [0.62, 0.34, 0.62], [0, 0.7, 0], BELL, {glow: true}), blk("cap", "bell", [0.42, 0.16, 0.42], [0, 0.22, 0], BELL_DARK),
    blk("core", "bell", [0.18, 0.18, 0.18], [0, -0.02, 0], "#ffffff", {glow: true}),
    ...[[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22], [0, 0]].map(([x, z], i) => limb(`tent${i}`, "bell", [0.07, 0.5 + (i % 2) * 0.12, 0.07], [x, -0.18, z], TENT)),
  ],
  ai(a) { a.idleSound(9); return pester(a, JELLY); },
  anim(m, {set, g}) {
    const wind = m.state === "wind";
    for (let i = 0; i < 5; i++) set(`tent${i}`, Math.sin(m.age * (wind ? 9 : 2.6) + i * 1.3) * 0.25, 0, Math.cos(m.age * 2.2 + i) * 0.2);
    g.position.y += Math.sin(m.age * 1.8 + m.id) * 0.07;
  },
};

export const ALIEN_ENEMIES = {glimmerling, plasmaspitter, voidjelly};

/** Share (0..1) of the random spawn draws of the Moon and the cube worlds that are an alien. */
export const ALIEN_SHARE = 0.25;
/** What an alien draw picks from, with weights: one friendly kind to two hostile ones. */
export const ALIEN_POOL = [["glimmerling", 4], ["plasmaspitter", 2], ["voidjelly", 2]];

/**
 * Pure function. An alien kind for a number in [0, 1): weights of ALIEN_POOL.
 * @param {number} u - a random number in [0, 1)
 * @returns {string}
 * @example alienKind(0) // "glimmerling"
 * @example alienKind(0.6) // "plasmaspitter"
 * @example alienKind(0.99) // "voidjelly"
 */
export function alienKind(u) {
  let r = u * ALIEN_POOL.reduce((s, [, w]) => s + w, 0);
  for (const [kind, w] of ALIEN_POOL) { r -= w; if (r < 0) return kind; }
  return ALIEN_POOL.at(-1)[0];
}
