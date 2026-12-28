/**
 * Mushroom biome creatures (Moonspore Hollows and mushroom caverns): two harmless critters (glowsnail, puffcap) and two hostile
 * kinds (mycelid, sporedrifter). Each entry is read by enemies/index.js: `def` goes to mobs.js KINDS, `model` builds the boxes,
 * `ai` thinks, `anim` poses. Every AI returns true (it moves its own body with `drive`).
 */
import {blk, limb, stalk, inRange, touching, hurtPlayer, shootAtPlayer, puff, say, go, warn, steer, drive, hover, sees, eye, wander, progress, bump, heading, hopTo} from "./kit.js";

const MOON_BLUE = [0.45, 0.6, 1], SPORE_PINK = [0.9, 0.5, 0.95];

/* ---------- glowsnail: a slow glowing grazer; it pulls its head in when you come close ---------- */
const SNAIL = {hideRange: 5, hideTime: 3, speed: 0.5};
const glowsnail = {
  def: {name: "Glowsnail", size: [0.5, 0.45], health: 5, speed: SNAIL.speed, light: 7, blood: SPORE_PINK, cap: 6,
    drops: [["snail_shell", 1, 1, 0.7], ["moon_spore", 1, 2, 0.5]], snd: {idle: "foe_squelch", hurt: "foe_squelch", die: "foe_chime"}},
  model: () => [
    blk("body", "root", [0.28, 0.14, 0.62], [0, 0.1, 0], "#7a98c8"),
    blk("head", "body", [0.22, 0.16, 0.22], [0, 0.03, -0.36], "#8aa8d8"),
    stalk("eyeL", "head", [0.04, 0.22, 0.04], [-0.06, 0.06, -0.05], "#a0c0ea"), blk("tipL", "eyeL", [0.08, 0.08, 0.08], [0, 0.22, 0], "#d0f4ff", {glow: true}),
    stalk("eyeR", "head", [0.04, 0.22, 0.04], [0.06, 0.06, -0.05], "#a0c0ea"), blk("tipR", "eyeR", [0.08, 0.08, 0.08], [0, 0.22, 0], "#d0f4ff", {glow: true}),
    blk("shell", "body", [0.42, 0.38, 0.42], [0, 0.26, 0.1], "#6a4ab8"), blk("swirl", "shell", [0.24, 0.24, 0.06], [0, 0.02, 0.22], "#8ad8ff", {glow: true}),
  ],
  ai(a) {
    const {m} = a;
    if (m.state === "hide") { steer(a, m.dir, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 1); return drive(a, {jump: 0}); }
    if (inRange(a, SNAIL.hideRange) || m.fleeTimer > 0) go(m, "hide", SNAIL.hideTime);
    else wander(a, 8, SNAIL.speed);
    return drive(a, {jump: 0});
  },
  anim(m, {P, set, g}) {
    const hide = m.state === "hide" ? 1 : 0;
    if (P.head) P.head.scale.set(1 - hide * 0.7, 1 - hide * 0.5, 1 - hide * 0.8);
    for (const s of ["L", "R"]) set(`eye${s}`, hide * 1.2 + Math.sin(m.age * 2 + (s === "L" ? 0 : 1)) * 0.2);
    if (P.body) P.body.scale.z = 1 + Math.sin(m.phase * 0.7) * 0.08;
    g.rotation.z = Math.sin(m.age) * 0.02;
  },
};

/* ---------- puffcap: a hopping cap-and-stem critter; hitting it, or its death, throws a cloud of spores ---------- */
const PUFFCAP = {hopEvery: [0.8, 1.6], hopUp: 5.5, hopSpeed: 2.2, fleeBoost: 1.6, fleeRange: 6, sporeCount: 14};
const puffcap = {
  def: {name: "Puffcap", size: [0.5, 0.6], health: 4, speed: PUFFCAP.hopSpeed, blood: SPORE_PINK, cap: 7,
    drops: [["moon_spore", 1, 2, 0.8], ["toadcap", 1, 1, 0.3]], snd: {idle: "foe_squelch", hurt: "foe_hiss", die: "foe_hiss"}},
  model: () => [
    blk("body", "root", [0.28, 0.3, 0.28], [0, 0.3, 0], "#e8dcc8"),
    blk("cap", "body", [0.56, 0.24, 0.56], [0, 0.22, 0], "#d060c8"),
    blk("spotA", "cap", [0.12, 0.05, 0.12], [-0.12, 0.13, -0.1], "#ffd8ff", {glow: true}), blk("spotB", "cap", [0.1, 0.05, 0.1], [0.14, 0.13, 0.08], "#ffd8ff", {glow: true}),
    blk("eyeL", "body", [0.06, 0.08, 0.04], [-0.07, 0.04, -0.15], "#2a1a3a"), blk("eyeR", "body", [0.06, 0.08, 0.04], [0.07, 0.04, -0.15], "#2a1a3a"),
    limb("legL", "root", [0.1, 0.16, 0.1], [-0.08, 0.16, 0], "#e8dcc8"), limb("legR", "root", [0.1, 0.16, 0.1], [0.08, 0.16, 0], "#e8dcc8"),
  ],
  ai(a) {
    const {m} = a, b = m.body;
    if (m.timer <= 0 && b.onGround) {
      const scared = m.fleeTimer > 0 || inRange(a, PUFFCAP.fleeRange);
      go(m, "idle", PUFFCAP.hopEvery[0] + Math.random() * PUFFCAP.hopEvery[1]);
      m.dir = scared ? heading(b.x - a.ctx.player.x, b.z - a.ctx.player.z) + (Math.random() - 0.5) : Math.random() < 0.4 ? Math.random() * Math.PI * 2 : m.dir;
      const s = PUFFCAP.hopSpeed * (scared ? PUFFCAP.fleeBoost : 1);
      hopTo(m, m.dir, s, PUFFCAP.hopUp);
    }
    if (b.onGround) { b.vx *= 0.6; b.vz *= 0.6; }
    if (m.flash > 0 && !m.burst) { m.burst = true; puff(a, SPORE_PINK, PUFFCAP.sporeCount, 1.2, 0.09, 1.4, -0.3); }
    if (m.flash <= 0) m.burst = false;
    return drive(a, {jump: 0});
  },
  anim(m, {b, P}) {
    const air = b.onGround ? 0 : 1;
    if (P.legL) { P.legL.rotation.x = -0.7 * air; P.legR.rotation.x = -0.7 * air; }
    if (P.body) P.body.scale.set(1 + (b.onGround ? Math.sin(m.age * 5) * 0.04 : -0.08), b.onGround ? 1 : 1.18, 1);
  },
};

/* ---------- mycelid: a spindly night walker. It crouches (a clear tell), leaps, and is stunned when it lands ---------- */
const MYCELID = {sight: 16, leapRange: 7, crouch: 0.6, leapSpeed: 9, leapUp: 6.5, leapTime: 0.9, recover: 1.0, damage: 4, knock: 6, reach: 1.1, speed: 2.4};
const mycelid = {
  def: {name: "Mycelid", size: [0.7, 1.0], health: 16, speed: MYCELID.speed, hostile: true, light: 4, blood: MOON_BLUE, cap: 5,
    drops: [["moon_spore", 1, 3, 1], ["toadcap", 1, 1, 0.3]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => [
    blk("body", "root", [0.4, 0.5, 0.34], [0, 0.62, 0], "#d4cae6"),
    blk("cap", "body", [0.84, 0.28, 0.84], [0, 0.36, 0], "#5a4ac8"),
    blk("rim", "cap", [0.9, 0.06, 0.9], [0, -0.12, 0], "#8a7ae8"),
    blk("spotA", "cap", [0.16, 0.05, 0.16], [-0.2, 0.15, 0.1], "#9ad8ff", {glow: true}), blk("spotB", "cap", [0.12, 0.05, 0.12], [0.22, 0.15, -0.14], "#c8a0ff", {glow: true}),
    blk("eyeL", "body", [0.09, 0.11, 0.04], [-0.1, 0.06, -0.18], "#aaffff", {glow: true}), blk("eyeR", "body", [0.09, 0.11, 0.04], [0.1, 0.06, -0.18], "#aaffff", {glow: true}),
    limb("legFL", "root", [0.1, 0.4, 0.1], [-0.2, 0.42, -0.14], "#a898d0"), limb("legFR", "root", [0.1, 0.4, 0.1], [0.2, 0.42, -0.14], "#a898d0"),
    limb("legBL", "root", [0.1, 0.4, 0.1], [-0.2, 0.42, 0.14], "#a898d0"), limb("legBR", "root", [0.1, 0.4, 0.1], [0.2, 0.42, 0.14], "#a898d0"),
  ],
  ai(a) {
    const {m, dist, toP} = a, b = m.body, T = MYCELID;
    if (m.state === "crouch") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { go(m, "leap", T.leapTime); hopTo(m, toP, T.leapSpeed, T.leapUp); m.struck = false; say(a, "foe_lunge"); }
    } else if (m.state === "leap") {
      if (!m.struck && touching(a, T.reach)) { m.struck = true; hurtPlayer(a, T.damage, T.knock, "mycelid"); }
      if (b.onGround && m.timer < T.leapTime - 0.2) { go(m, "stagger", T.recover); m.stunned = T.recover; puff(a, MOON_BLUE, 8, 1.2, 0.08, 0.8, -0.3, 0.2); }
    } else if (m.state === "stagger") {
      steer(a, toP, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 0.3);
    } else if (inRange(a, T.sight)) {
      steer(a, toP + Math.sin(m.age * 3 + m.id) * 0.3, T.speed);
      if (dist < T.leapRange && b.onGround && m.timer <= 0) { go(m, "crouch", T.crouch); warn(m, T.crouch); say(a, "foe_hiss"); }
    } else wander(a, 10, T.speed * 0.5, [2, 4]);
    return drive(a);
  },
  anim(m, {P, set, g, swing}) {
    set("legFL", swing); set("legBR", swing); set("legFR", -swing); set("legBL", -swing);
    const crouch = m.state === "crouch" ? Math.sin(progress(m.timer, MYCELID.crouch) * Math.PI / 2) : 0;
    g.scale.y = 1 - crouch * 0.3;
    if (P.cap) P.cap.rotation.x = m.state === "leap" ? -0.25 : m.state === "stagger" ? 0.3 : 0;
    g.rotation.x = m.state === "leap" ? -0.3 : 0;
  },
};

/* ---------- sporedrifter: a floating cap that opens its gills (a visible wind-up) and fans out three spore bolts ---------- */
const DRIFTER = {sight: 22, keepAway: [6, 10], height: 2.6, charge: 0.9, every: 3.4, fan: 0.26, bolts: 3, speed: 1.5, damage: 3, boltSpeed: 11};
const sporedrifter = {
  def: {name: "Sporedrifter", size: [0.7, 0.8], health: 10, speed: DRIFTER.speed, hostile: true, fly: true, light: 8, blood: SPORE_PINK, cap: 4,
    drops: [["moon_spore", 1, 2, 1], ["glow_dust", 1, 1, 0.3]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_chime"}},
  model: () => [
    blk("cap", "root", [0.72, 0.3, 0.72], [0, 0.6, 0], "#5a6ad8"),
    blk("crown", "cap", [0.4, 0.14, 0.4], [0, 0.2, 0], "#7a8af0"),
    blk("spotA", "cap", [0.14, 0.05, 0.14], [-0.2, 0.16, -0.12], "#c8f0ff", {glow: true}), blk("spotB", "cap", [0.12, 0.05, 0.12], [0.2, 0.16, 0.14], "#c8f0ff", {glow: true}),
    blk("gills", "root", [0.62, 0.08, 0.62], [0, 0.42, 0], "#d0a8ff", {glow: true}),
    blk("stem", "root", [0.2, 0.26, 0.2], [0, 0.28, 0], "#e0dcf0"),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => limb(`t${i}`, "root", [0.05, 0.34, 0.05], [x * 0.12, 0.34, z * 0.12], "#c8d8ff", {glow: true})),
  ],
  ai(a) {
    const {m, dist, toP} = a, b = m.body, T = DRIFTER, p = a.ctx.player;
    if (!inRange(a, T.sight)) { steer(a, m.dir, T.speed * 0.5, {fly: true}); if (m.timer <= 0) { go(m, "idle", 2 + Math.random() * 2); m.dir = Math.random() * Math.PI * 2; } hover(a, b.y + Math.sin(m.age) * 0.5); return drive(a, {gravity: 0, drag: 1}); }
    const orbit = toP + (dist < T.keepAway[0] ? Math.PI : dist > T.keepAway[1] ? 0 : Math.PI / 2);
    steer(a, orbit, T.speed, {fly: true, face: false}); a.face(toP);
    hover(a, p.y + T.height + Math.sin(m.age * 0.7 + m.id));
    if (m.state === "charge") {
      steer(a, toP, 0, {fly: true, face: false});
      if (m.timer <= 0) {
        say(a, "foe_cast");
        const from = eye(a, 0.6);
        for (let i = 0; i < T.bolts; i++) shootAtPlayer(a, {from, speed: T.boltSpeed, damage: T.damage, look: "spore_blue", gravity: 0, spread: [Math.cos(toP) * (i - 1) * T.fan * T.boltSpeed, 0, -Math.sin(toP) * (i - 1) * T.fan * T.boltSpeed]});
        go(m, "idle", T.every);
      }
    } else if (m.timer <= 0 && dist < T.sight && sees(a, eye(a, 0.6))) { go(m, "charge", T.charge); warn(m, T.charge); say(a, "foe_hiss"); }
    return drive(a, {gravity: 0, drag: 0.6});
  },
  anim(m, {P, set, g}) {
    const open = m.state === "charge" ? bump(progress(m.timer, DRIFTER.charge) * 0.9) : 0;
    if (P.gills) P.gills.scale.set(1 + open * 0.5, 1 + open * 3, 1 + open * 0.5);
    for (let i = 0; i < 4; i++) set(`t${i}`, Math.sin(m.age * 3 + i) * 0.35, 0, Math.cos(m.age * 2.5 + i * 1.7) * 0.35);
    g.position.y += Math.sin(m.age * 2 + m.id) * 0.08;
    g.rotation.z = Math.sin(m.age * 1.3) * 0.06;
  },
};

export const MUSHROOM_ENEMIES = {glowsnail, puffcap, mycelid, sporedrifter};
