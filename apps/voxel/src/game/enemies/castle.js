/**
 * Vesper Keep creatures: hollowarmor (a shield knight), cellghost (a wall-passing ghost), chestmimic (a chest that bites),
 * pagefly (a swarm of living pages from the libraries), jailer (a chain brute that holds the regent key) and wickimp (a torch-headed
 * imp that throws embers). The keep structure places them with spawn points (structures/keep.js).
 */
import {blk, limb, stalk, inRange, touching, hurtPlayer, yankPlayer, shootAtPlayer, puff, say, go, warn, steer, drive, hover, sees, eye, wander, progress, bump, heading, pester, hopTo} from "./kit.js";

const DUST = [0.75, 0.72, 0.8], EMBER = [1, 0.55, 0.2];

/* ---------- hollowarmor: an empty knight. Its shield takes frontal blows; each swing leaves it open for a moment ---------- */
const KNIGHT = {sight: 15, swingRange: 2.6, windup: 0.8, damage: 6, knock: 7, open: 1.0, speed: 1.8, shielded: 0.15, behind: 0.2};
const hollowarmor = {
  def: {name: "Hollow Armor", size: [0.8, 1.9], health: 34, speed: KNIGHT.speed, hostile: true, blood: DUST, cap: 4, weight: 0.4, step: 1.05,
    drops: [["plate_scrap", 1, 3, 1], ["iron_link", 1, 2, 0.5]], snd: {idle: "foe_clank", hurt: "foe_clank", die: "foe_crack"}},
  model: () => [
    blk("body", "root", [0.7, 0.8, 0.4], [0, 1.25, 0], "#5a606c"), blk("belt", "body", [0.74, 0.12, 0.44], [0, -0.3, 0], "#3a3e48"),
    blk("head", "body", [0.5, 0.5, 0.5], [0, 0.65, 0], "#6a707c"), blk("visor", "head", [0.4, 0.08, 0.04], [0, 0.04, -0.26], "#9ad8ff", {glow: true}), blk("plume", "head", [0.08, 0.3, 0.3], [0, 0.34, 0.04], "#7a2030"),
    limb("armR", "body", [0.22, 0.7, 0.22], [0.46, 0.34, 0], "#4a505c"), blk("sword", "armR", [0.08, 0.9, 0.16], [0, -0.7, -0.1], "#aab4c4"),
    limb("armL", "body", [0.22, 0.7, 0.22], [-0.46, 0.34, 0], "#4a505c"), blk("shield", "armL", [0.12, 0.9, 0.7], [-0.14, -0.4, -0.2], "#7a8090"), blk("emblem", "shield", [0.04, 0.3, 0.3], [-0.07, 0, 0], "#c89a3a"),
    limb("legL", "root", [0.28, 0.8, 0.3], [-0.2, 0.8, 0], "#3a3e48"), limb("legR", "root", [0.28, 0.8, 0.3], [0.2, 0.8, 0], "#3a3e48"),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = KNIGHT, p = a.ctx.player;
    if (m.state === "windup") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { say(a, "foe_clank"); if (dist < T.swingRange + 0.4 && Math.abs(p.y - m.body.y) < 1.8) hurtPlayer(a, T.damage, T.knock, "hollowarmor"); go(m, "open", T.open); m.stunned = T.open; }
    } else if (m.state === "open") { steer(a, toP, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 0.4); }
    else if (inRange(a, T.sight)) {
      steer(a, toP, T.speed);
      if (dist < T.swingRange && m.timer <= 0) { go(m, "windup", T.windup); warn(m, T.windup); say(a, "foe_hiss"); }
    } else wander(a, 8, T.speed * 0.5, [3, 5]);
    return drive(a, {jump: 0});
  },
  /** The shield turns blows from the front; the back and an open guard take full damage. */
  hurt(m, amount, fromX, fromZ, mobs) {
    if (m.state === "open" || m.state === "windup") return amount;
    const dx = fromX - m.body.x, dz = fromZ - m.body.z, d = Math.hypot(dx, dz) || 1;
    const dot = (dx * -Math.sin(m.yaw) + dz * -Math.cos(m.yaw)) / d;
    if (dot < KNIGHT.behind) return amount;
    mobs.hooks.sound("foe_clank", m.body.x, m.body.y + 1.2, m.body.z);
    mobs.hooks.particles.burst([m.body.x - Math.sin(m.yaw) * 0.5, m.body.y + 1.2, m.body.z - Math.cos(m.yaw) * 0.5], [1, 0.9, 0.6], 6, 2.5, 0.06, 0.3, 4);
    return amount * KNIGHT.shielded;
  },
  anim(m, {set, swing}) {
    set("legL", swing * 0.8); set("legR", -swing * 0.8);
    const raise = m.state === "windup" ? -2.7 + Math.sin(m.age * 28) * 0.05 : m.state === "open" ? 0.9 : swing * 0.3;
    set("armR", raise); set("armL", m.state === "open" ? 0.3 : -0.6);
  },
};

/* ---------- cellghost: drifts through walls and floors, and only touches you when it reaches you ---------- */
const GHOST = {sight: 16, speed: 2.3, height: 0.2, reach: 1.0, damage: 3, knock: 3, every: 1.6, wail: 7, sunk: 0.7};
const cellghost = {
  def: {name: "Cell Ghost", size: [0.6, 1.5], health: 12, speed: GHOST.speed, hostile: true, fly: true, light: 5, blood: [0.7, 0.85, 1], cap: 4, noclip: true, weight: 0.5,
    drops: [["wisp_dust", 1, 2, 0.9]], snd: {idle: "foe_wail", hurt: "foe_wail", die: "foe_wail"}},
  model: () => [
    blk("body", "root", [0.5, 0.8, 0.36], [0, 0.95, 0], "#a8bce0", {glow: true}),
    blk("hood", "body", [0.56, 0.4, 0.46], [0, 0.55, 0], "#c8d8f4", {glow: true}),
    blk("eyeL", "hood", [0.1, 0.12, 0.04], [-0.1, 0, -0.24], "#101830"), blk("eyeR", "hood", [0.1, 0.12, 0.04], [0.1, 0, -0.24], "#101830"),
    blk("tail", "root", [0.36, 0.5, 0.26], [0, 0.35, 0], "#8aa0d0", {glow: true}), blk("wisp", "root", [0.2, 0.3, 0.16], [0, 0.08, 0], "#6a80b8", {glow: true}),
    limb("armL", "body", [0.14, 0.6, 0.14], [-0.34, 0.3, 0], "#a8bce0", {glow: true}), limb("armR", "body", [0.14, 0.6, 0.14], [0.34, 0.3, 0], "#a8bce0", {glow: true}),
  ],
  ai(a) {
    const {m, dist, dt} = a, b = m.body, T = GHOST, p = a.ctx.player;
    if (!inRange(a, T.sight)) { steer(a, m.dir, T.speed * 0.3, {fly: true}); if (m.timer <= 0) { go(m, "idle", 2 + Math.random() * 3); m.dir = Math.random() * Math.PI * 2; } hover(a, b.y + Math.sin(m.age * 0.7) * 0.4); return drive(a, {gravity: 0, drag: 1.5, noclip: true}); }
    const to = [p.x - b.x, p.y + T.height - b.y, p.z - b.z], len = Math.hypot(...to) || 1, speed = len > 1.5 ? T.speed : 0.6;
    b.vx += (to[0] / len * speed - b.vx) * Math.min(1, dt * 2); b.vy += (to[1] / len * speed - b.vy) * Math.min(1, dt * 2); b.vz += (to[2] / len * speed - b.vz) * Math.min(1, dt * 2);
    a.face(heading(to[0], to[2]));
    if (touching(a, T.reach, 1.8) && m.cooldown <= 0) { m.cooldown = T.every; hurtPlayer(a, T.damage, T.knock, "cellghost"); say(a, "foe_wail"); puff(a, [0.7, 0.85, 1], 10, 1.5, 0.08, 0.8, -0.5); }
    if (m.timer <= 0) { go(m, "idle", T.wail * (0.7 + Math.random() * 0.6)); warn(m, 0.6); say(a, "foe_wail"); }
    const id = a.mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.8), Math.floor(b.z));
    m.inWall = id > 0;
    return drive(a, {gravity: 0, noclip: true});
  },
  anim(m, {P, set, g}) {
    set("armL", -0.8 + Math.sin(m.age * 2) * 0.3, 0, -0.3); set("armR", -0.8 + Math.sin(m.age * 2 + 1) * 0.3, 0, 0.3);
    const sink = m.inWall ? GHOST.sunk : 1;
    g.scale.set(sink, sink, sink);
    g.position.y += Math.sin(m.age * 2 + m.id) * 0.12;
    if (P.tail) P.tail.rotation.x = Math.sin(m.age * 3) * 0.2;
  },
};

/* ---------- chestmimic: looks like a keep chest; it springs open when you come close and bites ---------- */
const MIMIC = {wakeRange: 3.2, wake: 0.55, speed: 4.2, hopEvery: 0.8, hopUp: 5.2, biteRange: 1.4, damage: 6, knock: 6, biteEvery: 1.1};
const chestmimic = {
  def: {name: "Chest Mimic", size: [0.9, 0.8], health: 30, speed: MIMIC.speed, hostile: true, blood: [0.8, 0.55, 0.3], cap: 3, step: 0.6,
    drops: [["gnome_coin", 3, 8, 1], ["iron_link", 1, 2, 0.6], ["brass_key", 1, 1, 0.3], ["plate_scrap", 1, 2, 0.5]], snd: {idle: "foe_clank", hurt: "foe_crack", die: "foe_crack"}},
  model: () => [
    blk("base", "root", [0.9, 0.46, 0.64], [0, 0.23, 0], "#7a4a24"), blk("band", "base", [0.94, 0.1, 0.68], [0, 0.0, 0], "#c89a3a"),
    blk("lid", "base", [0.9, 0.3, 0.64], [0, 0.23, 0.32], "#8a5a2a"), blk("tongue", "base", [0.5, 0.08, 0.4], [0, 0.2, -0.05], "#c0405a", {solid: "the anim shows it only when the mimic is awake (P.tongue.visible)"}),
    blk("lock", "lid", [0.16, 0.18, 0.06], [0, -0.02, -0.34], "#e8c050"),
    blk("teeth", "base", [0.8, 0.12, 0.04], [0, 0.24, -0.32], "#f4f0e0"), blk("teethB", "base", [0.8, 0.12, 0.04], [0, 0.24, 0.32], "#f4f0e0"),
    limb("legL", "root", [0.16, 0.12, 0.16], [-0.3, 0.12, 0], "#4a2a14"), limb("legR", "root", [0.16, 0.12, 0.16], [0.3, 0.12, 0], "#4a2a14"),
  ],
  ai(a) {
    const {m, dist, toP} = a, b = m.body, T = MIMIC;
    if (m.state === "wake") { steer(a, toP, 0); a.face(toP); if (m.timer <= 0) go(m, "hunt", 0); }
    else if (m.state === "hunt") {
      steer(a, toP, 0); a.face(toP);
      if (b.onGround && m.timer <= 0 && !a.ctx.player.dead) { go(m, "hunt", T.hopEvery); hopTo(m, toP, T.speed, T.hopUp); say(a, "foe_clank"); }
      if (dist < T.biteRange && m.cooldown <= 0 && !a.ctx.player.dead && Math.abs(a.ctx.player.y - b.y) < 1.4) { m.cooldown = T.biteEvery; hurtPlayer(a, T.damage, T.knock, "chestmimic"); m.bite = 0.25; say(a, "foe_lunge"); }
      if (dist > 30) go(m, "idle", 0);
    } else {
      steer(a, 0, 0, {face: false});
      if ((dist < T.wakeRange && !a.ctx.player.dead) || m.provoked > 0) { go(m, "wake", T.wake); warn(m, T.wake); say(a, "foe_crack"); }
    }
    if (b.onGround && m.state !== "hunt") { b.vx = 0; b.vz = 0; }
    if (b.onGround && m.state === "hunt") { b.vx *= 0.5; b.vz *= 0.5; }
    m.bite = Math.max(0, (m.bite ?? 0) - a.dt);
    return drive(a, {jump: 0});
  },
  anim(m, {P, g}) {
    const awake = m.state === "wake" || m.state === "hunt";
    const open = m.state === "wake" ? progress(m.timer, MIMIC.wake) : m.state === "hunt" ? 0.5 + (m.bite > 0 ? 0.5 : Math.sin(m.age * 14) * 0.1) : 0;
    if (P.lid) P.lid.rotation.x = open * 1.0;
    if (P.teeth) P.teeth.visible = awake; if (P.teethB) P.teethB.visible = awake; if (P.tongue) P.tongue.visible = awake;
    g.rotation.z = m.state === "wake" ? Math.sin(m.age * 40) * 0.08 : 0;
  },
};

/* ---------- pagefly: loose pages come alive in the library. Two or three flap up in front of you; in turn each spreads flat and rustles (the tell) and cuts; they tire soon. The hit box (0.8) is bigger than the page ---------- */
const PAGE = {sight: 12, ring: 2.6, height: 1.4, speed: 2.2, wind: 0.9, strikeSpeed: 5.5, strike: 0.7, reach: 0.9, damage: 1, knock: 2, rest: 1.8,
  giveUp: 10, ignore: 20, leash: 12, cone: 0.9, spread: 0.5, tag: "pagefly", warnSound: "foe_skitter", hitSound: "foe_skitter", swarm: [2, 3]};
const pagefly = {
  def: {name: "Pagefly", size: [0.8, 0.6], health: 2, speed: PAGE.speed, hostile: true, fly: true, cap: 6, swarm: PAGE.swarm, blood: [0.95, 0.9, 0.78],
    drops: [["loose_page", 1, 1, 0.6]], snd: {idle: "foe_skitter", hurt: "foe_skitter", die: "foe_skitter"}},
  model: () => [
    blk("body", "root", [0.14, 0.14, 0.34], [0, 0.22, 0], "#8a6a40"),
    blk("wingL", "root", [0.38, 0.02, 0.38], [-0.11, 0.29, 0], "#f0e6c8"), blk("wingR", "root", [0.38, 0.02, 0.38], [0.11, 0.29, 0], "#f0e6c8"),
    blk("ink", "root", [0.16, 0.02, 0.16], [0, 0.31, 0], "#ffd870", {glow: true}), // a glowing gold letter: it shows in a dark library
  ],
  ai: a => pester(a, PAGE),
  anim(m, {set, g}) { // the tell: it spreads flat, holds still and rears up, then cuts
    const wind = m.state === "wind", f = wind ? 0 : Math.sin(m.age * 36 + m.id) * 1.0;
    set("wingL", 0, 0, f); set("wingR", 0, 0, -f);
    g.rotation.z = wind ? 0 : Math.sin(m.age * 3) * 0.2; g.rotation.x = wind ? 0.7 : 0;
  },
};

/* ---------- jailer: a slow brute with a chain. It lashes from range and pulls you in, then slams ---------- */
const JAILER = {sight: 18, lashMin: 3, lashMax: 7, lashWindup: 0.9, lashDamage: 3, lashPull: 8, slamRange: 2.4, slamWindup: 0.85, slamDamage: 9, slamKnock: 9, recover: 1.2, every: 2.2, speed: 1.4};
const jailer = {
  def: {name: "Jailer", size: [1.0, 2.1], health: 60, speed: JAILER.speed, hostile: true, blood: DUST, cap: 1, weight: 0.12, step: 1.05,
    drops: [["regent_key", 1, 1, 1], ["iron_link", 2, 4, 1], ["brass_key", 1, 1, 0.4], ["plate_scrap", 1, 3, 0.7]], snd: {idle: "foe_chain", hurt: "foe_clank", die: "foe_roar"}},
  model: () => [
    blk("body", "root", [0.95, 0.95, 0.55], [0, 1.4, 0], "#3c3c46"), blk("apron", "body", [0.8, 0.7, 0.1], [0, -0.35, -0.3], "#6a4a3a"),
    blk("head", "body", [0.5, 0.45, 0.5], [0, 0.72, -0.02], "#2a2a30"), blk("eyeL", "head", [0.1, 0.06, 0.04], [-0.1, 0.02, -0.26], "#ff6a3a", {glow: true}), blk("eyeR", "head", [0.1, 0.06, 0.04], [0.1, 0.02, -0.26], "#ff6a3a", {glow: true}),
    limb("armL", "body", [0.3, 0.9, 0.3], [-0.64, 0.4, 0], "#4a4a54"), limb("armR", "body", [0.3, 0.9, 0.3], [0.64, 0.4, 0], "#4a4a54"),
    blk("chain", "armR", [0.08, 0.08, 1.2], [0, -0.9, -0.6], "#8a8a96"), blk("hook", "chain", [0.2, 0.2, 0.2], [0, 0, -0.62], "#c0c0cc"),
    blk("key", "body", [0.1, 0.24, 0.05], [0.3, -0.5, -0.3], "#e8c050", {glow: true}),
    limb("legL", "root", [0.38, 0.9, 0.4], [-0.25, 0.9, 0], "#2a2a30"), limb("legR", "root", [0.38, 0.9, 0.4], [0.25, 0.9, 0], "#2a2a30"),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = JAILER;
    if (m.state === "lash") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { say(a, "foe_chain"); if (dist < T.lashMax + 1 && sees(a, eye(a, 0.7))) yankPlayer(a, T.lashDamage, T.lashPull, "jailer"); go(m, "reel", T.recover); }
    } else if (m.state === "slam") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { say(a, "foe_crack"); puff(a, DUST, 16, 3, 0.12, 0.6, 5, 0.05); if (dist < T.slamRange + 0.6 && Math.abs(a.ctx.player.y - m.body.y) < 1.8) hurtPlayer(a, T.slamDamage, T.slamKnock, "jailer"); go(m, "reel", T.recover); m.stunned = T.recover * 0.6; }
    } else if (m.state === "reel") { steer(a, toP, 0, {face: false}); if (m.timer <= 0) go(m, "idle", T.every); }
    else if (inRange(a, T.sight)) {
      steer(a, toP, T.speed);
      if (m.timer <= 0) {
        if (dist < T.slamRange) { go(m, "slam", T.slamWindup); warn(m, T.slamWindup); say(a, "foe_hiss"); }
        else if (dist > T.lashMin && dist < T.lashMax && sees(a, eye(a, 0.7))) { go(m, "lash", T.lashWindup); warn(m, T.lashWindup); say(a, "foe_chain"); }
      }
    } else wander(a, 6, T.speed * 0.5, [3, 5]);
    return drive(a, {jump: 0});
  },
  anim(m, {P, set, swing, g}) {
    set("legL", swing * 0.6); set("legR", -swing * 0.6);
    const lash = m.state === "lash" ? -1.2 - Math.sin(progress(m.timer, JAILER.lashWindup) * 9) * 0.3 : m.state === "reel" ? 0.4 : swing * 0.3;
    set("armR", lash);
    set("armL", m.state === "slam" ? -2.6 : swing * -0.3);
    if (P.chain) P.chain.visible = m.state === "lash" || m.state === "reel";
    g.rotation.x = m.state === "slam" ? -0.12 : 0;
  },
};

/* ---------- wickimp: a torch-headed imp. It hops around you and lobs embers after a flare of its head ---------- */
const IMP = {sight: 20, keep: [4.5, 9], hopEvery: [0.7, 0.8], hopUp: 5.5, hopSpeed: 3.8, flare: 0.5, every: 2.6, damage: 3, emberSpeed: 12, meleeRange: 1.2, meleeDamage: 2};
const wickimp = {
  def: {name: "Wickimp", size: [0.5, 0.85], health: 8, speed: IMP.hopSpeed, hostile: true, light: 9, blood: EMBER, cap: 6,
    drops: [["cinder_scale", 1, 1, 0.5], ["glow_dust", 1, 1, 0.3]], snd: {idle: "foe_skitter", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => [
    blk("body", "root", [0.36, 0.4, 0.26], [0, 0.55, 0], "#5a2a50"), blk("belly", "body", [0.3, 0.2, 0.04], [0, -0.04, -0.15], "#8a4a70"),
    blk("head", "body", [0.4, 0.34, 0.34], [0, 0.4, 0], "#7a3a60"), blk("flame", "head", [0.22, 0.3, 0.22], [0, 0.32, 0], "#ffb040", {glow: true}), blk("flameTip", "flame", [0.12, 0.2, 0.12], [0, 0.22, 0], "#fff0a0", {glow: true}),
    blk("eyeL", "head", [0.08, 0.08, 0.04], [-0.1, 0, -0.18], "#ffe070", {glow: true}), blk("eyeR", "head", [0.08, 0.08, 0.04], [0.1, 0, -0.18], "#ffe070", {glow: true}),
    stalk("hornL", "head", [0.07, 0.2, 0.07], [-0.15, 0.16, 0], "#2a1a2a", {rot: [0, 0, 0.5]}), stalk("hornR", "head", [0.07, 0.2, 0.07], [0.15, 0.16, 0], "#2a1a2a", {rot: [0, 0, -0.5]}),
    limb("armL", "body", [0.1, 0.34, 0.1], [-0.24, 0.16, 0], "#5a2a50"), limb("armR", "body", [0.1, 0.34, 0.1], [0.24, 0.16, 0], "#5a2a50"),
    limb("legL", "root", [0.12, 0.35, 0.12], [-0.1, 0.35, 0], "#3a1a38"), limb("legR", "root", [0.12, 0.35, 0.12], [0.1, 0.35, 0], "#3a1a38"),
  ],
  ai(a) {
    const {m, dist, toP} = a, b = m.body, T = IMP;
    if (!inRange(a, T.sight)) { wander(a, 8, 1.4); return drive(a, {jump: 0}); }
    a.face(toP);
    if (m.state === "flare") {
      steer(a, toP, 0, {face: false});
      if (m.timer <= 0) { say(a, "foe_cast"); shootAtPlayer(a, {from: eye(a, 1.0), speed: T.emberSpeed, damage: T.damage, look: "ember"}); go(m, "idle", T.every); m.cool = T.every; }
    } else {
      if (b.onGround) {
        b.vx *= 0.6; b.vz *= 0.6;
        if ((m.hop ?? 0) <= 0) {
          m.hop = T.hopEvery[0] + Math.random() * T.hopEvery[1];
          const side = Math.random() < 0.5 ? 1 : -1, away = dist < T.keep[0] ? Math.PI : dist > T.keep[1] ? 0 : Math.PI / 2 * side;
          const yaw = toP + away + (Math.random() - 0.5) * 0.6;
          hopTo(m, yaw, T.hopSpeed, T.hopUp);
        }
      }
      m.hop = (m.hop ?? 0) - a.dt;
      if (m.timer <= 0 && sees(a, eye(a, 0.9))) { go(m, "flare", T.flare); warn(m, T.flare); say(a, "foe_hiss"); }
      if (dist < T.meleeRange && m.cooldown <= 0 && !a.ctx.player.dead) { m.cooldown = 1; hurtPlayer(a, T.meleeDamage, 4, "wickimp"); }
    }
    return drive(a, {jump: 0});
  },
  anim(m, {P, set, g}) {
    const air = m.body.onGround ? 0 : 1;
    set("legL", -0.6 * air); set("legR", -0.6 * air);
    const flare = m.state === "flare" ? 1 + bump(progress(m.timer, IMP.flare)) * 0.9 : 1 + Math.sin(m.age * 14 + m.id) * 0.12;
    if (P.flame) P.flame.scale.set(flare, flare, flare);
    set("armR", m.state === "flare" ? -2.3 : 0.2 - air * 0.6); set("armL", 0.2 - air * 0.6);
    g.scale.y = m.body.onGround ? 1 + Math.sin(m.age * 6) * 0.02 : 1.08;
  },
};

export const CASTLE_ENEMIES = {hollowarmor, cellghost, chestmimic, pagefly, jailer, wickimp};
