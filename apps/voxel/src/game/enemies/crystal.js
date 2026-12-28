/**
 * Crystal cave creatures: glintswarm (a small flock that darts in from the front, see kit.js `pester`), geodebrute (an armoured slow brute with an exposed core on its back),
 * prismeye (a floating eye that fires coloured bolts) and shardhopper (a spiny leaper). The glintswarm, prismeye and shardhopper
 * wear one of the six crystal colours (`variant.hue`, a key of looks.js PRISM_COLOURS), picked when they spawn.
 */
import {PRISM_COLOURS} from "./looks.js";
import {blk, limb, stalk, inRange, touching, hurtPlayer, shootAtPlayer, puff, say, go, warn, steer, drive, hover, sees, eye, wander, progress, bump, heading, pester, hopTo} from "./kit.js";

const HUES = Object.keys(PRISM_COLOURS);

/** Pure function. A random crystal colour key. @example HUES.includes(randomHue()) // true */
export const randomHue = () => HUES[Math.floor(Math.random() * HUES.length)];

/** Pure function. Colour of a hue key as [r, g, b] in 0..1. @example hueRgb("amber") // [1, 0.69, 0.25] */
export const hueRgb = hue => { const n = parseInt(PRISM_COLOURS[hue].slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => Math.round(v * 100) / 100); };

/** Pure function. Mixes a hex colour toward white by `t`. @example lighter("#000000", 1) // "#ffffff" */
export const lighter = (hex, t) => { const n = parseInt(hex.slice(1), 16); return "#" + [16, 8, 0].map(s => Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * t).toString(16).padStart(2, "0")).join(""); };

/** Command. Drops one shard of the creature's colour. */
const dropShard = (mobs, m, n) => { const b = m.body; mobs.hooks.drop(`shard_${m.variant.hue}`, n, b.x, b.y + 0.4, b.z); };

/* ---------- glintswarm: one to three glowing glass flies of the crystal caves. Each in turn hovers in front of you, rears back and blinks with a chime (the tell), and darts in; they tire soon. The hit box (0.8) is bigger than the fly ---------- */
const GLINT = {sight: 14, ring: 3, height: 1.4, speed: 2.4, wind: 0.9, strikeSpeed: 6, strike: 0.7, reach: 0.9, damage: 1, knock: 2, rest: 1.6,
  giveUp: 10, ignore: 20, leash: 14, cone: 0.9, spread: 0.45, tag: "glintswarm", warnSound: "foe_chime", hitSound: "foe_crack", swarm: [1, 3]};
const glintswarm = {
  def: {name: "Glintswarm", size: [0.8, 0.7], health: 2, speed: GLINT.speed, hostile: true, fly: true, light: 5, cap: 6, swarm: GLINT.swarm,
    drops: [["agate_chip", 1, 1, 0.25]], snd: {idle: "foe_chime", hurt: "foe_crack", die: "foe_crack"}},
  variant: hue => ({hue: hue ?? randomHue()}),
  model: ({hue}) => [
    blk("body", "root", [0.18, 0.4, 0.18], [0, 0.25, 0], PRISM_COLOURS[hue], {glow: true, rot: [0.5, 0, 0]}),
    blk("core", "body", [0.09, 0.18, 0.09], [0, 0, 0], lighter(PRISM_COLOURS[hue], 0.7), {glow: true}),
    blk("wingL", "root", [0.34, 0.02, 0.18], [-0.09, 0.32, 0.03], "#e8f4ff"), blk("wingR", "root", [0.34, 0.02, 0.18], [0.09, 0.32, 0.03], "#e8f4ff"),
  ],
  ai: a => pester(a, GLINT),
  anim(m, {set, g}) { // the tell: it rears back with wings raised and still, then dives nose first
    const wind = m.state === "wind", f = wind ? -0.9 : Math.sin(m.age * 50) * 0.9; // negative z turn lifts the left wing (and the right one, mirrored)
    set("wingL", 0, 0, f); set("wingR", 0, 0, -f);
    g.rotation.x = wind ? 0.6 : m.state === "strike" ? -0.5 : 0;
  },
  death: (mobs, m) => { if (Math.random() < 0.5) dropShard(mobs, m, 1); },
};

/* ---------- geodebrute: its stone plates turn blows aside; slam it open, or hit the glowing core on its back ---------- */
const BRUTE = {sight: 16, slamRange: 3.4, windup: 1.0, slamReach: 3.4, slamDamage: 8, slamKnock: 9, recover: 2.2, speed: 1.5, front: 0.25, back: 1, open: 1, behind: -0.3};
const geodebrute = {
  def: {name: "Geode Brute", size: [1.2, 1.4], health: 44, speed: BRUTE.speed, hostile: true, light: 5, blood: [0.7, 0.55, 0.9], cap: 2, weight: 0.2, step: 1.05,
    drops: [["agate_chip", 2, 4, 1], ["rubble", 2, 3, 1]], snd: {idle: "foe_clank", hurt: "foe_clank", die: "foe_crack"}},
  variant: hue => ({hue: hue ?? randomHue()}),
  model: ({hue}) => [
    blk("body", "root", [0.9, 0.8, 0.6], [0, 0.95, 0], "#5a4a78"),
    blk("plate", "body", [0.96, 0.4, 0.2], [0, 0.1, -0.3], "#7a6a98"),
    blk("core", "body", [0.36, 0.36, 0.1], [0, 0.05, 0.3], PRISM_COLOURS[hue], {glow: true}),
    blk("head", "body", [0.5, 0.4, 0.42], [0, 0.55, -0.1], "#6a5a88"), blk("eyeL", "head", [0.1, 0.07, 0.04], [-0.12, 0.03, -0.22], "#ffe8ff", {glow: true}), blk("eyeR", "head", [0.1, 0.07, 0.04], [0.12, 0.03, -0.22], "#ffe8ff", {glow: true}),
    stalk("spikeL", "body", [0.16, 0.5, 0.16], [-0.34, 0.38, 0], PRISM_COLOURS[hue], {glow: true, rot: [0, 0, 0.4]}), stalk("spikeR", "body", [0.16, 0.5, 0.16], [0.34, 0.38, 0], PRISM_COLOURS[hue], {glow: true, rot: [0, 0, -0.4]}),
    limb("armL", "body", [0.3, 0.8, 0.3], [-0.6, 0.3, 0], "#4a3a68"), limb("armR", "body", [0.3, 0.8, 0.3], [0.6, 0.3, 0], "#4a3a68"),
    limb("legL", "root", [0.36, 0.55, 0.36], [-0.28, 0.55, 0], "#4a3a68"), limb("legR", "root", [0.36, 0.55, 0.36], [0.28, 0.55, 0], "#4a3a68"),
  ],
  ai(a) {
    const {m, dist, toP} = a, b = m.body, T = BRUTE;
    if (m.state === "windup") { steer(a, toP, 0); a.face(toP); if (m.timer <= 0) {
      go(m, "stagger", T.recover); m.stunned = T.recover; say(a, "foe_crack"); puff(a, hueRgb(m.variant.hue), 22, 3.5, 0.12, 0.8, 6, 0.1);
      if (dist < T.slamReach && Math.abs(a.ctx.player.y - b.y) < 1.4) hurtPlayer(a, T.slamDamage, T.slamKnock, "geodebrute");
    } }
    else if (m.state === "stagger") { steer(a, toP, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 0.5); }
    else if (inRange(a, T.sight)) {
      steer(a, toP, T.speed);
      if (dist < T.slamRange && m.timer <= 0) { go(m, "windup", T.windup); warn(m, T.windup); say(a, "foe_hiss"); }
    } else wander(a, 8, T.speed * 0.5, [3, 5]);
    return drive(a, {jump: 0});
  },
  /** Plates shrug off frontal blows, the exposed core on its back takes full damage, and a stagger opens it all. */
  hurt(m, amount, fromX, fromZ) {
    if (m.state === "stagger") return amount * BRUTE.open;
    const dx = fromX - m.body.x, dz = fromZ - m.body.z, d = Math.hypot(dx, dz) || 1;
    const facing = [-Math.sin(m.yaw), -Math.cos(m.yaw)], dot = (dx * facing[0] + dz * facing[1]) / d;
    return amount * (dot < BRUTE.behind ? BRUTE.back : BRUTE.front);
  },
  anim(m, {set, swing, g}) {
    set("legL", swing * 0.7); set("legR", -swing * 0.7);
    const up = m.state === "windup" ? -2.6 + Math.sin(m.age * 25) * 0.08 : m.state === "stagger" ? 0.5 : swing * 0.4;
    set("armL", up); set("armR", up);
    g.position.y -= m.state === "stagger" ? 0.1 : 0;
  },
  death: (mobs, m) => dropShard(mobs, m, 1 + Math.floor(Math.random() * 3)),
};

/* ---------- prismeye: a floating glass eye. Its iris swells (the tell), then it fires a burst of coloured bolts ---------- */
const EYE = {sight: 24, keep: [7, 12], height: 2.2, charge: 1.0, burst: 3, gap: 0.16, every: 3.4, damage: 4, boltSpeed: 14, speed: 2.0};
const prismeye = {
  def: {name: "Prism Eye", size: [0.8, 0.8], health: 14, speed: EYE.speed, hostile: true, fly: true, light: 8, cap: 3,
    drops: [["prism_eye", 1, 1, 0.3]], snd: {idle: "foe_chime", hurt: "foe_crack", die: "foe_crack"}},
  variant: hue => ({hue: hue ?? randomHue()}),
  model: ({hue}) => [
    blk("body", "root", [0.62, 0.62, 0.62], [0, 0.45, 0], "#d8e8f4"),
    blk("lid", "body", [0.66, 0.2, 0.66], [0, 0.3, 0], lighter(PRISM_COLOURS[hue], 0.5)),
    blk("iris", "body", [0.34, 0.34, 0.06], [0, 0, -0.32], PRISM_COLOURS[hue], {glow: true}), blk("pupil", "iris", [0.14, 0.14, 0.04], [0, 0, -0.03], "#101018"),
    ...[0, 1, 2].map(i => blk(`orb${i}`, "root", [0.12, 0.2, 0.12], [0, 0.45, 0], PRISM_COLOURS[hue], {glow: true, rot: [0.4, 0, 0.4]})),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = EYE, p = a.ctx.player;
    if (!inRange(a, T.sight)) { steer(a, m.dir, T.speed * 0.4, {fly: true}); if (m.timer <= 0) { go(m, "idle", 2 + Math.random() * 2); m.dir = Math.random() * Math.PI * 2; } hover(a, m.body.y + Math.sin(m.age) * 0.4); return drive(a, {gravity: 0, drag: 1, jump: 0}); }
    steer(a, toP + (dist < T.keep[0] ? Math.PI : dist > T.keep[1] ? 0 : Math.PI / 2), T.speed, {fly: true, face: false}); a.face(toP);
    hover(a, p.y + T.height + Math.sin(m.age * 0.8 + m.id) * 0.8);
    if (m.state === "charge") { steer(a, toP, 0, {fly: true, face: false}); if (m.timer <= 0) { go(m, "burst", T.gap); m.shots = T.burst; } }
    else if (m.state === "burst") {
      if (m.timer <= 0) {
        say(a, "foe_cast"); shootAtPlayer(a, {from: eye(a, 0.6), speed: T.boltSpeed, damage: T.damage, look: `prism_${m.variant.hue}`, gravity: 0});
        if (--m.shots <= 0) go(m, "idle", T.every); else m.timer = T.gap;
      }
    } else if (m.timer <= 0 && sees(a, eye(a, 0.6))) { go(m, "charge", T.charge); warn(m, T.charge); say(a, "foe_chime"); }
    return drive(a, {gravity: 0, drag: 0.6, jump: 0});
  },
  anim(m, {P, set, g}) {
    const swell = m.state === "charge" ? 1 + bump(progress(m.timer, EYE.charge)) * 0.6 : 1;
    if (P.iris) P.iris.scale.set(swell, swell, 1);
    for (let i = 0; i < 3; i++) { const a = m.age * 1.4 + i * 2.1; if (P[`orb${i}`]) P[`orb${i}`].position.set(Math.cos(a) * 0.6, 0.45 + Math.sin(a * 1.3) * 0.2, Math.sin(a) * 0.6); }
    g.position.y += Math.sin(m.age * 2 + m.id) * 0.07;
  },
  death: (mobs, m) => dropShard(mobs, m, 1 + Math.floor(Math.random() * 2)),
};

/* ---------- shardhopper: a spiny leaper. It sinks (the tell), then springs; hit it while it lands ---------- */
const HOPPER = {sight: 14, crouch: 0.4, up: 7, speed: 7, rest: [0.9, 0.9], damage: 3, knock: 5, reach: 0.95};
const shardhopper = {
  def: {name: "Shardhopper", size: [0.8, 0.6], health: 8, speed: 4, hostile: true, light: 4, cap: 5,
    drops: [["agate_chip", 1, 1, 0.3]], snd: {idle: "foe_skitter", hurt: "foe_crack", die: "foe_crack"}},
  variant: hue => ({hue: hue ?? randomHue()}),
  model: ({hue}) => [
    blk("body", "root", [0.4, 0.3, 0.55], [0, 0.3, 0], "#7a7a98"),
    blk("head", "body", [0.28, 0.24, 0.24], [0, 0.03, -0.36], "#8a8aa8"), blk("eyeL", "head", [0.06, 0.06, 0.04], [-0.07, 0.03, -0.13], "#fff0a0", {glow: true}), blk("eyeR", "head", [0.06, 0.06, 0.04], [0.07, 0.03, -0.13], "#fff0a0", {glow: true}),
    ...[-0.18, 0, 0.18].map((z, i) => stalk(`spine${i}`, "body", [0.1, 0.3 - Math.abs(z) * 0.4, 0.1], [0, 0.14, z], PRISM_COLOURS[hue], {glow: true, rot: [0.3, 0, 0]})),
    limb("legL", "root", [0.12, 0.3, 0.18], [-0.18, 0.3, 0.12], "#5a5a78"), limb("legR", "root", [0.12, 0.3, 0.18], [0.18, 0.3, 0.12], "#5a5a78"),
  ],
  ai(a) {
    const {m, toP} = a, b = m.body, T = HOPPER;
    if (m.state === "crouch") { steer(a, toP, 0); if (m.timer <= 0) { go(m, "leap", 1); hopTo(m, toP, T.speed, T.up); m.struck = false; say(a, "foe_skitter"); } }
    else if (m.state === "leap") {
      if (!m.struck && touching(a, T.reach)) { m.struck = true; hurtPlayer(a, T.damage, T.knock, "shardhopper"); }
      if (b.onGround && m.timer < 0.85) go(m, "idle", T.rest[0] + Math.random() * T.rest[1]);
    } else if (inRange(a, T.sight)) { steer(a, toP, 0); if (b.onGround && m.timer <= 0) { go(m, "crouch", T.crouch); warn(m, T.crouch); } }
    else wander(a, 8, 1.2);
    if (b.onGround && m.state !== "leap") { b.vx *= 0.6; b.vz *= 0.6; }
    return drive(a, {jump: 0});
  },
  anim(m, {set, g}) { set("legL", m.state === "leap" ? -0.8 : 0); set("legR", m.state === "leap" ? -0.8 : 0); g.scale.y = m.state === "crouch" ? 0.65 : 1; g.rotation.x = m.state === "leap" ? -0.3 : 0; },
  death: (mobs, m) => dropShard(mobs, m, 1),
};

export const CRYSTAL_ENEMIES = {glintswarm, geodebrute, prismeye, shardhopper};
