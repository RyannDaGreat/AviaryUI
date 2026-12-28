/**
 * Creatures of the Halcyon Lattice (biomes2/lattice.js): the sentinel (a hull-plated walker that aims a pulse rifle, then fires a burst)
 * and the wardrone (a hovering saucer that flashes in front of you, then rams; kit.js `pester`). Same rules as every enemy file: own physics through kit.js `drive`.
 */
import {blk, limb, inRange, touching, hurtPlayer, shootAtPlayer, puff, say, go, warn, steer, drive, hover, sees, eye, wander, progress, bump, heading, pester} from "./kit.js";

const SPARK = [0.5, 0.9, 1], OIL = [0.2, 0.2, 0.25];

/* ---------- sentinel: it halts and raises its rifle (the tell: the lens swells), then fires three pulses ---------- */
const SENTINEL = {sight: 22, keep: [7, 12], aim: 0.9, burst: 3, gap: 0.22, every: 3.2, damage: 4, pulseSpeed: 16, speed: 2.0};
const sentinel = {
  def: {name: "Sentinel", size: [0.8, 1.9], health: 26, speed: SENTINEL.speed, hostile: true, light: 6, blood: OIL, cap: 4, weight: 0.5, step: 1.05,
    drops: [["plate_scrap", 1, 3, 1], ["iron_link", 1, 2, 0.4]], snd: {idle: "foe_clank", hurt: "foe_clank", die: "foe_crack"}},
  model: () => [
    blk("body", "root", [0.7, 0.9, 0.42], [0, 1.2, 0], "#4c586a"), blk("stripe", "body", [0.72, 0.1, 0.44], [0, 0.1, 0], "#2c323e"), blk("core", "body", [0.22, 0.22, 0.04], [0, 0.18, -0.22], "#78e0ff", {glow: true}),
    blk("head", "body", [0.46, 0.34, 0.4], [0, 0.64, 0], "#3c4450"), blk("lens", "head", [0.26, 0.12, 0.05], [0, 0.02, -0.22], "#78e0ff", {glow: true}),
    limb("armR", "body", [0.2, 0.62, 0.2], [0.46, 0.34, 0], "#3c4450"), blk("rifle", "armR", [0.12, 0.12, 0.7], [0, -0.55, -0.35], "#2c323e"), blk("muzzle", "rifle", [0.08, 0.08, 0.06], [0, 0, -0.38], "#78e0ff", {glow: true}),
    limb("armL", "body", [0.2, 0.62, 0.2], [-0.46, 0.34, 0], "#3c4450"),
    limb("legL", "root", [0.26, 0.8, 0.28], [-0.2, 0.8, 0], "#2c323e"), limb("legR", "root", [0.26, 0.8, 0.28], [0.2, 0.8, 0], "#2c323e"),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = SENTINEL;
    if (!inRange(a, T.sight)) { wander(a, 8, T.speed * 0.5, [3, 5]); return drive(a, {jump: 0}); }
    a.face(toP);
    if (m.state === "aim") { steer(a, toP, 0, {face: false}); if (m.timer <= 0) { go(m, "burst", T.gap); m.shots = T.burst; } }
    else if (m.state === "burst") {
      steer(a, toP, 0, {face: false});
      if (m.timer <= 0) {
        say(a, "foe_cast"); shootAtPlayer(a, {from: eye(a, 0.65), speed: T.pulseSpeed, damage: T.damage, look: "pulse", gravity: 0});
        if (--m.shots <= 0) { go(m, "idle", T.every); } else m.timer = T.gap;
      }
    } else {
      steer(a, toP + (dist < T.keep[0] ? Math.PI : dist > T.keep[1] ? 0 : Math.PI / 2), T.speed, {face: false});
      if (m.timer <= 0 && sees(a, eye(a, 0.65))) { go(m, "aim", T.aim); warn(m, T.aim); say(a, "foe_chime"); }
    }
    return drive(a, {jump: 0});
  },
  anim(m, {P, set, swing}) {
    set("legL", swing * 0.7); set("legR", -swing * 0.7);
    const raised = m.state === "aim" || m.state === "burst";
    set("armR", raised ? -1.45 : swing * 0.3); set("armL", -swing * 0.3);
    if (P.lens) { const swell = m.state === "aim" ? 1 + bump(progress(m.timer, SENTINEL.aim)) * 0.8 : 1; P.lens.scale.set(swell, swell, 1); }
  },
  death: (mobs, m) => { const b = m.body; mobs.hooks.particles.burst([b.x, b.y + 1, b.z], SPARK, 14, 4, 0.07, 0.5, 3); },
};

/* ---------- wardrone: a hovering saucer that guards the Lattice. It holds in front of you, its ring flashes (the tell), then it rams and backs off; it tires soon ---------- */
const DRONE = {sight: 16, ring: 4.5, height: 1.8, speed: 2.6, wind: 0.9, strikeSpeed: 7, strike: 0.8, reach: 1, damage: 3, knock: 5, rest: 2,
  giveUp: 14, ignore: 20, leash: 16, cone: 0.9, spread: 0.4, tag: "wardrone", warnSound: "foe_chime", hitSound: "foe_crack"};
const wardrone = {
  def: {name: "Wardrone", size: [0.9, 0.5], health: 10, speed: DRONE.speed, hostile: true, fly: true, light: 7, blood: OIL, cap: 6,
    drops: [["plate_scrap", 1, 2, 0.7]], snd: {idle: "foe_skitter", hurt: "foe_crack", die: "foe_crack"}},
  model: () => [
    blk("hull", "root", [0.7, 0.16, 0.7], [0, 0.25, 0], "#4c586a"), blk("dome", "hull", [0.34, 0.18, 0.34], [0, 0.16, 0], "#2c323e"), blk("eye", "dome", [0.16, 0.08, 0.04], [0, 0, -0.18], "#78e0ff", {glow: true}),
    blk("ring", "hull", [0.76, 0.05, 0.76], [0, -0.1, 0], "#78e0ff", {glow: true}),
    blk("finL", "hull", [0.16, 0.04, 0.3], [-0.42, 0, 0], "#3c4450"), blk("finR", "hull", [0.16, 0.04, 0.3], [0.42, 0, 0], "#3c4450"),
  ],
  ai: a => pester(a, DRONE),
  anim(m, {P, set, g}) {
    const f = Math.sin(m.age * 40) * 0.12; set("finL", 0, 0, f); set("finR", 0, 0, -f);
    if (P.ring) { const hot = m.state === "wind" ? 1 + Math.sin(m.age * 40) * 0.25 : 1; P.ring.scale.set(hot, 1, hot); }
    g.rotation.z += Math.sin(m.age * 3 + m.id) * 0.04;
  },
  death: (mobs, m) => { const b = m.body; mobs.hooks.particles.burst([b.x, b.y + 0.3, b.z], SPARK, 12, 4, 0.07, 0.5, 3); },
};

export const LATTICE_ENEMIES = {sentinel, wardrone};
