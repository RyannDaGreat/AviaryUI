/**
 * The creatures of the Moon, as enemy plug-in entries for enemies/index.js ({def, model, ai, anim}). Nothing here is an Earth animal: the Moon has
 * no air, so each one is built for a low-gravity vacuum, and each one is fair (you can see what it will do before it does it). They are hostile
 * and dark-only like every hostile (mobs.js `randomSpawn` asks `spawnDark`, and the Moon adds the permanently shadowed places, see MOON_POOL).
 *
 * - Dust Leaper: a long-legged hopper. It bounds toward you in slow, long arcs, crouches where you can see it (the tell) and pounces. The pounce
 *   is aimed at where you stand when it leaves the ground, so a step to the side makes it land behind you (contact.js keeps the bodies apart).
 * - Dust Wisp: a cloud of dust held up by static charge, with a bright core. It floats low in front of you, hums (the tell) and dives; the whole
 *   fight plan is kit.js `pester`.
 * - Gritback: a flat armoured crawler that skips along in short low hops. It rears up (the tell) and bashes.
 *
 * Sound: there is no air, so nothing carries to your ears. Each voice is a low thump or thrum felt through the ground (space/sounds.js).
 */
import {cheesebot} from "./cheesebot.js";
import {part, blk, limb, touching, inRange, hurtPlayer, say, go, warn, steer, drive, wander, heading, offView, frontSpot, pester, GRAVITY, arrived} from "../enemies/kit.js";

/** Gravity of the creature's world as a share of Earth's (worlds.js `gravity`); creatures fall with it (kit.js `drive` takes absolute blocks per second squared). */
const gravityOf = a => a.mobs.world.terrain?.gravityScale ?? 1;

/** Dust Leaper: sight, how far out it waits in front of you (ring), roam and chase speed, hop and pounce rise speeds, seconds of rest between hops (min, extra), the tell, pounce reach, damage, knock, seconds of rest after a pounce, leash and the cone (radians) in which it must be seen to wind up. */
const LEAPER = {sight: 22, ring: 6, roam: 1.8, speed: 4.4, hopVy: 6, roamVy: 3.4, rest: [0.35, 0.9], wind: 0.9, pounceVy: 7.4, pounceMax: 9, pounceRange: 10, reach: 1.5, damage: 3, knock: 5, after: 2.4, leash: 44, cone: 0.9, step: 1};
/** Gritback: sight, creeping and chasing speed, skip rise speed, the tell, the bash speed and length, reach, damage, knock, seconds before the next bash. */
const GRIT = {sight: 14, roam: 0.9, speed: 1.9, skipVy: 2.6, skipEvery: 0.8, wind: 0.8, bash: 7, bashFor: 0.45, reach: 1.9, damage: 3, knock: 6, every: 2.2};
/** Dust Wisp: the fight plan of kit.js `pester` (flies low, hums, dives). */
const WISP = {sight: 20, ring: 5, height: 1.2, speed: 3.2, wind: 1.1, strikeSpeed: 9, strike: 1.2, reach: 1.2, damage: 2, knock: 3, rest: 2.6,
  giveUp: 12, ignore: 25, leash: 36, cone: 0.8, spread: 0.4, tag: "dustwisp", warnSound: "moon_hum", hitSound: "moon_zap"};

/** Colours: grey dust and its shades, a pale belly, glowing eyes. */
const DUST = "#8e8e8a", DUST_DARK = "#5e5e62", DUST_PALE = "#c9c9c2", VISOR = "#14161c", EYE_COLD = "#a8ecff", EYE_WARM = "#ffb15a";

/** Command. One hop of a creature on the ground: leaves the ground with rise speed `vy` and carries `speed` blocks per second along `yaw`. */
function hop(a, yaw, speed, vy) {
  const b = a.m.body;
  b.vy = vy; b.onGround = false;
  b.vx = -Math.sin(yaw) * speed; b.vz = -Math.cos(yaw) * speed;
  a.face(yaw);
}

/**
 * Command. Moving of a bounder this frame: on the ground it brakes (a hop is its only way to move), in the air it keeps its speed; gravity is the world's.
 * @returns {true} (end an AI with `return fall(a)`)
 */
function fall(a) {
  if (a.m.body.onGround) steer(a, a.m.dir, 0);
  return drive(a, {gravity: GRAVITY * gravityOf(a), jump: 0, step: LEAPER.step});
}

/** Query. Seconds a hop with rise speed `vy` stays in the air in this world's gravity (up and back down to the same height). */
const airTime = (a, vy) => 2 * vy / (GRAVITY * gravityOf(a));

/** Command. A landing: the felt thump, once per hop (`m.air` is whether the last frame was in the air). */
function landing(a) {
  const b = a.m.body, was = a.m.air;
  a.m.air = !b.onGround;
  if (was && b.onGround) say(a, "moon_thump", 0.8);
}

const dustleaper = {
  def: {name: "Dust Leaper", size: [0.8, 1.3], health: 8, speed: LEAPER.speed, hostile: true, cap: 5, blood: [0.55, 0.55, 0.58], jump: 0,
    drops: [["pebble", 1, 2, 0.8], ["glow_dust", 1, 1, 0.35]], snd: {idle: "moon_rattle", hurt: "moon_thump", die: "moon_crack"},
    note: "Long-legged hopper of the Moon's dark places. Crouches, then pounces: step aside."},
  model: () => [
    blk("body", "root", [0.5, 0.52, 0.82], [0, 0.95, 0.05], DUST), blk("belly", "body", [0.44, 0.1, 0.7], [0, -0.25, -0.02], DUST_PALE),
    blk("plate", "body", [0.3, 0.08, 0.5], [0, 0.29, 0.05], DUST_DARK),
    blk("head", "body", [0.46, 0.4, 0.42], [0, 0.26, -0.5], "#9a9a96"), blk("visor", "head", [0.4, 0.16, 0.04], [0, 0.04, -0.22], VISOR),
    blk("eyeL", "visor", [0.1, 0.08, 0.02], [-0.1, 0, -0.02], EYE_COLD, {glow: true}), blk("eyeR", "visor", [0.1, 0.08, 0.02], [0.1, 0, -0.02], EYE_COLD, {glow: true}),
    blk("fin", "head", [0.06, 0.3, 0.2], [0, 0.34, 0.05], DUST_DARK),
    limb("armL", "body", [0.12, 0.4, 0.12], [-0.3, 0.1, -0.3], "#7e7e7a"), limb("armR", "body", [0.12, 0.4, 0.12], [0.3, 0.1, -0.3], "#7e7e7a"),
    limb("legL", "body", [0.2, 0.44, 0.22], [-0.24, -0.1, 0.3], "#7e7e7a"), limb("shinL", "legL", [0.16, 0.44, 0.18], [0, -0.42, 0.02], "#6a6a68"), blk("footL", "shinL", [0.2, 0.08, 0.42], [0, -0.44, -0.1], "#4a4a4e"),
    limb("legR", "body", [0.2, 0.44, 0.22], [0.24, -0.1, 0.3], "#7e7e7a"), limb("shinR", "legR", [0.16, 0.44, 0.18], [0, -0.42, 0.02], "#6a6a68"), blk("footR", "shinR", [0.2, 0.08, 0.42], [0, -0.44, -0.1], "#4a4a4e"),
    part("tail", "body", [0.12, 0.12, 0.72], [0, 0.02, 0.4], [0, 0, 0.36], "#6a6a68"),
  ],
  ai(a) {
    const {m, dt, toP} = a, b = m.body, p = a.ctx.player, T = LEAPER;
    landing(a);
    m.ignore = Math.max(0, (m.ignore ?? 0) - dt);
    m.hopWait = Math.max(0, (m.hopWait ?? 0) - dt);
    m.cooldown = Math.max(0, (m.cooldown ?? 0) - dt);
    const fromHome = Math.hypot(b.x - m.home[0], b.z - m.home[1]), fighting = m.state === "close" || m.state === "wind" || m.state === "pounce" || m.state === "after";
    if (m.state === "pounce") {
      if (touching(a, T.reach, 1.8) && m.cooldown <= 0) { m.cooldown = T.after; hurtPlayer(a, T.damage, T.knock, "dustleaper"); say(a, "moon_thump", 1); }
      if (b.onGround && m.timer < T.pounceMax - 0.25) go(m, "after", T.after); // landed (past you when you stepped aside)
      return fall(a);
    }
    if (m.state === "after") { // stands panting where it landed, turning to face you
      if (m.timer <= 0) go(m, "close", 0);
      a.face(toP);
      return fall(a);
    }
    if (m.state === "wind") { // the tell: it crouches and its eyes flare, facing you; a look away ends it
      a.face(toP);
      if (offView(p, b) > T.cone) go(m, "close", 0);
      else if (m.timer <= 0) {
        const d = Math.hypot(p.x - b.x, p.z - b.z), air = airTime(a, T.pounceVy), speed = Math.min(d / air, T.pounceMax);
        hop(a, toP, speed, T.pounceVy); go(m, "pounce", T.pounceMax);
      }
      return fall(a);
    }
    const hunting = (inRange(a, T.sight) && m.ignore <= 0 && fromHome < T.leash) || (m.provoked > 0 && !p.dead);
    if (hunting) {
      if (!fighting) go(m, "close", 0);
      const front = frontSpot(p, heading(b.x - p.x, b.z - p.z), T.ring, 1, ((m.id % 3) - 1) * 0.4), near = Math.hypot(front.x - b.x, front.z - b.z) < 2;
      if (b.onGround && near && offView(p, b) < T.cone && m.hopWait <= 0 && a.dist < T.pounceRange && !attackerNear(a)) { go(m, "wind", T.wind); warn(m, T.wind); say(a, "moon_hum", 0.7); }
      else if (b.onGround && m.hopWait <= 0 && !near) { hop(a, heading(front.x - b.x, front.z - b.z), Math.min(T.speed, Math.hypot(front.x - b.x, front.z - b.z) / airTime(a, T.hopVy)), T.hopVy); m.hopWait = T.rest[0] + Math.random() * T.rest[1]; }
    } else {
      if (fighting) go(m, "idle", 1);
      if (b.onGround && m.hopWait <= 0) {
        if (m.timer <= 0) { go(m, m.state === "walk" ? "idle" : "walk", 1.5 + Math.random() * 3); m.dir = fromHome > 10 ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2; }
        if (m.state === "walk") { hop(a, m.dir, T.roam, T.roamVy); m.hopWait = T.rest[0] + Math.random() * T.rest[1]; }
      }
      a.idleSound(12);
    }
    return fall(a);
  },
  anim(m, {set, g}) {
    const air = !m.body.onGround, crouch = m.state === "wind", rise = air ? -Math.sign(m.body.vy) : 0;
    set("legL", crouch ? -0.9 : air ? 0.7 : 0.1, 0, 0); set("legR", crouch ? -0.9 : air ? 0.7 : 0.1, 0, 0);
    set("shinL", crouch ? 1.6 : air ? -0.9 : 0, 0, 0); set("shinR", crouch ? 1.6 : air ? -0.9 : 0, 0, 0);
    set("armL", air ? -1.1 : 0.2 + Math.sin(m.age * 1.3) * 0.06, 0, 0); set("armR", air ? -1.1 : 0.2 - Math.sin(m.age * 1.3) * 0.06, 0, 0);
    set("tail", air ? -0.4 * rise : 0.3, 0, 0);
    set("head", crouch ? 0.3 : -0.1, 0, 0);
    g.rotation.x = air ? 0.35 * rise : crouch ? -0.2 : 0;
  },
};

/** Query. Whether another leaper near the player is in its attack turn (the tell, the leap or the rest after it), so this one waits: pounces never stack. */
function attackerNear(a) {
  const {m, mobs} = a, p = a.ctx.player;
  return mobs.list.some(o => o !== m && o.kind === "dustleaper" && (o.state === "wind" || o.state === "pounce") && Math.hypot(o.body.x - p.x, o.body.z - p.z) < 24);
}

const dustwisp = {
  def: {name: "Dust Wisp", size: [0.6, 0.6], health: 4, speed: WISP.speed, fly: true, hostile: true, cap: 4, swarm: [1, 2], light: 5, blood: [0.8, 0.85, 0.9],
    drops: [["glow_dust", 1, 2, 0.9]], snd: {idle: "moon_hum", hurt: "moon_zap", die: "moon_crack"},
    note: "Dust lifted by static charge. Hums, then dives at you."},
  model: () => [
    blk("core", "root", [0.2, 0.2, 0.2], [0, 0.4, 0], "#e8f6ff", {glow: true}),
    part("ring", "root", [0.05, 0.05, 0.05], [0, 0.4, 0], [0, 0, 0], "#8e8e8a"),
    ...[[0.34, 0, 0], [-0.34, 0.06, 0], [0, 0.1, 0.34], [0, -0.06, -0.34], [0.24, 0.16, 0.24], [-0.24, -0.14, -0.24], [0.24, -0.12, -0.24], [-0.24, 0.14, 0.24]]
      .map(([x, y, z], i) => blk(`mote${i}`, "ring", [0.1, 0.1, 0.1], [x, y, z], i % 2 ? "#a4a4a0" : "#c9c9c2")),
  ],
  ai(a) {
    a.idleSound(8);
    return pester(a, WISP);
  },
  anim(m, {set, g}) {
    set("ring", 0, m.age * (m.state === "wind" ? 9 : 2.4), 0);
    g.position.y += Math.sin(m.age * 2 + m.id) * 0.06;
  },
};

const gritback = {
  def: {name: "Gritback", size: [1.1, 0.8], health: 14, speed: GRIT.speed, hostile: true, cap: 3, blood: [0.4, 0.4, 0.45],
    drops: [["pebble", 1, 3, 0.9], ["iron_lump", 1, 1, 0.3]], snd: {idle: "moon_rattle", hurt: "moon_thump", die: "moon_crack"},
    note: "Flat armoured crawler. Rears up, then bashes."},
  model: () => [
    blk("body", "root", [0.9, 0.34, 1.2], [0, 0.42, 0], DUST_DARK), blk("shell", "body", [0.78, 0.18, 1.0], [0, 0.2, 0.02], "#4a4a52"),
    ...[-0.3, 0, 0.3].map((z, i) => blk(`rib${i}`, "shell", [0.82, 0.07, 0.1], [0, 0.11, z], "#6a6a72")),
    blk("head", "body", [0.4, 0.26, 0.3], [0, -0.02, -0.7], "#6a6a72"), blk("eyeL", "head", [0.09, 0.07, 0.02], [-0.1, 0.03, -0.16], EYE_WARM, {glow: true}), blk("eyeR", "head", [0.09, 0.07, 0.02], [0.1, 0.03, -0.16], EYE_WARM, {glow: true}),
    blk("jaw", "head", [0.3, 0.07, 0.1], [0, -0.12, -0.1], "#2e2e34"),
    ...[[-1, -0.4, "FL"], [1, -0.4, "FR"], [-1, 0.4, "BL"], [1, 0.4, "BR"]].map(([s, z, n]) => limb(`leg${n}`, "body", [0.14, 0.4, 0.14], [s * 0.42, -0.1, z], "#3a3a42")),
  ],
  ai(a) {
    const {m, dt, toP} = a, b = m.body, T = GRIT;
    landing(a);
    m.cooldown = Math.max(0, (m.cooldown ?? 0) - dt);
    m.skip = Math.max(0, (m.skip ?? 0) - dt);
    if (m.state === "wind") { // the tell: rears up, facing you
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { go(m, "bash", T.bashFor); m.cooldown = T.every; }
    } else if (m.state === "bash") {
      steer(a, toP, T.bash); // a straight charge: stepping aside lets it go by
      if (touching(a, T.reach, 1.6)) { hurtPlayer(a, T.damage, T.knock, "gritback"); say(a, "moon_thump", 1); go(m, "chase", T.every); }
      else if (m.timer <= 0 || arrived(a)) go(m, "chase", T.every);
    } else if (inRange(a, T.sight) || (m.provoked > 0 && !a.ctx.player.dead)) {
      if (m.state !== "chase") go(m, "chase", 0);
      steer(a, toP, T.speed);
      if (b.onGround && m.skip <= 0) { b.vy = T.skipVy; b.onGround = false; m.skip = T.skipEvery; }
      if (touching(a, T.reach, 1.6) && m.cooldown <= 0) { go(m, "wind", T.wind); warn(m, T.wind); say(a, "moon_rattle", 0.8); }
    } else {
      if (m.state === "chase") go(m, "idle", 1);
      wander(a, 8, T.roam, [2, 4]);
      a.idleSound(14);
    }
    return drive(a, {gravity: GRAVITY * gravityOf(a)});
  },
  anim(m, {set, swing, g}) {
    set("legFL", swing * 0.6); set("legBR", swing * 0.6); set("legFR", -swing * 0.6); set("legBL", -swing * 0.6);
    set("head", m.state === "wind" ? 0.5 : 0, 0, 0);
    g.rotation.x = m.state === "wind" ? 0.5 : m.state === "bash" ? -0.1 : 0;
  },
};

export const MOON_ENEMIES = {dustleaper, dustwisp, gritback, cheesebot};

/** Share (0..1) of the Moon's spawn draws that are a Coin-Op Cheese Robot (cheesebot.js). It is no hostile: it stands powered down in the sun, so it is the one thing that spawns by day. */
export const ROBOT_SHARE = 0.08;

/** What the Moon's random spawns pick from, with weights: the same table by day (in the shadowed places) and by night. mobs.js `randomSpawn` asks `moonKind`. */
export const MOON_POOL = [["dustleaper", 4], ["dustwisp", 3], ["gritback", 2]];

/**
 * Pure function. The kind of one Moon spawn draw: a robot for the first ROBOT_SHARE of the numbers, else a creature of MOON_POOL.
 * @param {number} u - a random number in [0, 1)
 * @returns {string}
 * @example moonSpawnKind(0.01) // "cheesebot"
 * @example moonSpawnKind(0.999) // "gritback"
 */
export const moonSpawnKind = u => u < ROBOT_SHARE ? "cheesebot" : moonKind((u - ROBOT_SHARE) / (1 - ROBOT_SHARE));

/**
 * Pure function. A Moon creature kind for a number in [0, 1): weights of MOON_POOL.
 * @param {number} u - a random number in [0, 1)
 * @returns {string}
 * @example moonKind(0) // "dustleaper"
 * @example moonKind(0.5) // "dustwisp"
 * @example moonKind(0.99) // "gritback"
 */
export function moonKind(u) {
  let r = u * MOON_POOL.reduce((s, [, w]) => s + w, 0);
  for (const [kind, w] of MOON_POOL) { r -= w; if (r < 0) return kind; }
  return MOON_POOL.at(-1)[0];
}
