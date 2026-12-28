/**
 * The creatures of the Cinderlands, as enemy plug-in entries for enemies/index.js ({def, model, ai, anim, hurt}). Each shows what it will do before it does it.
 *
 * - Ash Crawler (hostile): a low beetle the colour of cold slag. It runs at you, rears up (the tell, its body lifts and its seams glow), then bites.
 * - Ember Wisp (hostile, flies): a drifting knot of fire. It keeps its distance, pulses brighter, then throws one ember.
 * - Cinder Wretch (hostile): a tall husk of bone and soot from the Bone Fields and the Keep. Slow; it lifts both arms before it swings.
 * - Mossback Grazer (neutral): a broad grazer with a glowing fungus garden on its back. It leaves you alone; hit it and it charges.
 * Spawn points come from the generator (features.js, keep.js); keeping them alive is spawns.js.
 */
import {blk, limb, touching, inRange, hurtPlayer, puff, say, go, warn, steer, drive, wander, heading, hover, shootAtPlayer, eye} from "../../enemies/kit.js";

/** Ash Crawler: sight, run speed, reach, rear-up seconds, damage, knock, seconds between bites. */
const CRAWLER = {sight: 16, speed: 3.6, reach: 1.5, rear: 0.55, damage: 3, knock: 4, every: 1.3, stroll: 0.9};
/** Ember Wisp: sight, the distance it likes to keep, the height over the player's feet it hovers at, charge seconds, ember speed and damage, seconds between throws. */
const WISP = {sight: 22, keep: 9, height: 3.2, charge: 0.8, speed: 13, damage: 3, every: 2.8, drift: 1.4};
/** Cinder Wretch: sight, speed, reach of a swing, wind-up seconds, damage, knock, seconds between swings. */
const WRETCH = {sight: 14, speed: 1.9, reach: 1.7, wind: 0.8, damage: 4, knock: 6, every: 1.8, stroll: 0.6};
/** Mossback Grazer: home radius, walking speed, charge speed, how long it charges after a hit, damage, knock. */
const GRAZER = {radius: 30, speed: 0.9, charge: 4.2, chargeFor: 6, reach: 1.9, damage: 4, knock: 6, every: 1.5};

const crawler = {
  def: {name: "Ash Crawler", size: [0.9, 0.55], health: 12, speed: CRAWLER.speed, hostile: true, cap: 14, blood: [0.35, 0.3, 0.28],
    drops: [["coal", 0, 2, 0.6], ["cn_ember_shard", 1, 1, 0.12]], snd: {idle: "foe_hiss", hurt: "cr_undead_hurt", die: "foe_die"}},
  model: () => {
    const legs = [];
    for (const [i, side] of [[0, -1], [1, -1], [2, -1], [0, 1], [1, 1], [2, 1]]) legs.push(limb(`leg${side < 0 ? "L" : "R"}${i}`, "root", [0.08, 0.3, 0.08], [side * 0.3, 0.28, -0.3 + i * 0.3], "#2a2422"));
    return [
      blk("body", "root", [0.62, 0.3, 0.86], [0, 0.34, 0], "#4a4440"), blk("shell", "body", [0.5, 0.12, 0.7], [0, 0.18, 0.02], "#2e2826"),
      blk("seamA", "shell", [0.06, 0.02, 0.5], [-0.12, 0.07, 0], "#ff7a1a", {glow: true}), blk("seamB", "shell", [0.06, 0.02, 0.5], [0.12, 0.07, 0], "#ff7a1a", {glow: true}),
      blk("head", "body", [0.34, 0.22, 0.26], [0, -0.02, -0.5], "#3a3430"), blk("jawL", "head", [0.06, 0.06, 0.2], [-0.1, -0.1, -0.2], "#c8bca8"), blk("jawR", "head", [0.06, 0.06, 0.2], [0.1, -0.1, -0.2], "#c8bca8"),
      blk("eyeL", "head", [0.06, 0.05, 0.02], [-0.09, 0.03, -0.135], "#ffb04a", {glow: true}), blk("eyeR", "head", [0.06, 0.05, 0.02], [0.09, 0.03, -0.135], "#ffb04a", {glow: true}),
      ...legs,
    ];
  },
  ai(a) {
    const {m, toP} = a, T = CRAWLER;
    if (m.state === "rear") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { if (touching(a, T.reach + 0.4)) { hurtPlayer(a, T.damage, T.knock, "crawler"); say(a, "cr_undead_attack"); } go(m, "chase", T.every); }
    } else if (inRange(a, T.sight) || (m.provoked > 0 && !a.ctx.player.dead)) {
      if (m.state !== "chase") { go(m, "chase", 0); say(a, "foe_hiss"); }
      steer(a, toP, T.speed);
      if (touching(a, T.reach) && m.timer <= 0) { go(m, "rear", T.rear); warn(m, T.rear); puff(a, [1, 0.5, 0.15], 4, 1, 0.07, 0.4); }
    } else {
      if (m.state === "chase") go(m, "idle", 1);
      wander(a, 14, T.stroll, [1.5, 3]);
      a.idleSound(18);
    }
    return drive(a);
  },
  anim(m, {set, swing}) {
    const rear = m.state === "rear";
    for (let i = 0; i < 3; i++) for (const side of ["L", "R"]) set(`leg${side}${i}`, Math.sin(m.phase * 2 + i * 2.1 + (side === "L" ? 0 : Math.PI)) * 0.6 * Math.min(1, Math.abs(swing) + 0.2));
    set("body", rear ? -0.7 : 0); set("jawL", 0, 0, rear ? 0.5 : 0); set("jawR", 0, 0, rear ? -0.5 : 0);
  },
};

const wisp = {
  def: {name: "Ember Wisp", size: [0.7, 0.9], health: 8, speed: WISP.drift, hostile: true, cap: 8, fly: true, blood: [1, 0.55, 0.15], light: 11,
    drops: [["cn_ember_shard", 0, 2, 0.5]], snd: {idle: "foe_wail", hurt: "foe_hurt", die: "foe_die"}},
  model: () => [
    blk("core", "root", [0.38, 0.38, 0.38], [0, 0.5, 0], "#ffd27a", {glow: true}), blk("halo", "core", [0.56, 0.56, 0.56], [0, 0, 0], "#ff7a1a", {glow: true}),
    blk("tailA", "core", [0.24, 0.24, 0.3], [0, -0.1, 0.34], "#ff6a1a", {glow: true}), blk("tailB", "tailA", [0.14, 0.14, 0.3], [0, -0.04, 0.3], "#c8401a", {glow: true}),
    blk("eyeL", "core", [0.07, 0.07, 0.02], [-0.09, 0.03, -0.2], "#2a0a04"), blk("eyeR", "core", [0.07, 0.07, 0.02], [0.09, 0.03, -0.2], "#2a0a04"),
  ],
  ai(a) {
    const {m, toP, dist, ctx} = a, T = WISP, b = m.body;
    const seen = inRange(a, T.sight) || m.provoked > 0;
    if (!seen) { wander(a, 20, T.drift, [1, 3]); hover(a, m.home3 ??= b.y); a.idleSound(16); return drive(a, {gravity: 0, drag: 2}); }
    hover(a, ctx.player.y + T.height);
    steer(a, dist < T.keep - 2 ? toP + Math.PI : dist > T.keep + 3 ? toP : toP + Math.PI / 2, T.drift * 2, {fly: true});
    if (m.state === "charge") { if (m.timer <= 0) { say(a, "foe_cast"); shootAtPlayer(a, {from: eye(a, 0.55), speed: T.speed, damage: T.damage, look: "ember", gravity: 0}); go(m, "idle", T.every); } }
    else if (m.timer <= 0) { go(m, "charge", T.charge); warn(m, T.charge); }
    return drive(a, {gravity: 0, drag: 2.5});
  },
  anim(m, {set}) {
    const charge = m.state === "charge";
    set("halo", 0, 0, 0); set("tailA", Math.sin(m.age * 5) * 0.25, Math.sin(m.age * 3) * 0.3); set("tailB", Math.sin(m.age * 5 + 1) * 0.35);
    set("core", charge ? Math.sin(m.age * 30) * 0.05 : 0);
  },
};

const wretch = {
  def: {name: "Cinder Wretch", size: [0.6, 1.95], health: 20, speed: WRETCH.speed, hostile: true, cap: 10, blood: [0.3, 0.25, 0.22],
    drops: [["bone", 1, 3, 1], ["coal", 0, 2, 0.6], ["cn_cinder_chunk", 1, 1, 0.12]], snd: {idle: "cr_undead_call", hurt: "cr_undead_hurt", die: "cr_undead_die"}},
  model: () => [
    limb("legL", "root", [0.2, 0.84, 0.22], [-0.14, 0.86, 0], "#2a2522"), limb("legR", "root", [0.2, 0.84, 0.22], [0.14, 0.86, 0], "#2a2522"),
    blk("body", "root", [0.56, 0.74, 0.3], [0, 1.26, 0], "#3a312c"), blk("ribs", "body", [0.5, 0.4, 0.04], [0, 0.04, -0.17], "#d8ceb4"), blk("coal", "body", [0.18, 0.16, 0.04], [0, 0.04, -0.2], "#ff7a1a", {glow: true}),
    limb("armL", "body", [0.15, 0.74, 0.16], [-0.38, 0.3, 0], "#d8ceb4"), blk("handL", "armL", [0.14, 0.16, 0.16], [0, -0.78, 0], "#2a2522"),
    limb("armR", "body", [0.15, 0.74, 0.16], [0.38, 0.3, 0], "#d8ceb4"), blk("handR", "armR", [0.14, 0.16, 0.16], [0, -0.78, 0], "#2a2522"),
    blk("head", "body", [0.4, 0.42, 0.4], [0, 0.6, 0], "#d8ceb4"), blk("brow", "head", [0.42, 0.08, 0.42], [0, 0.1, 0], "#2a2522"),
    blk("eyeL", "head", [0.09, 0.07, 0.03], [-0.1, -0.02, -0.205], "#ff9a3a", {glow: true}), blk("eyeR", "head", [0.09, 0.07, 0.03], [0.1, -0.02, -0.205], "#ff9a3a", {glow: true}),
  ],
  ai(a) {
    const {m, toP} = a, T = WRETCH;
    if (m.state === "wind") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { if (touching(a, T.reach + 0.4)) { hurtPlayer(a, T.damage, T.knock, "wretch"); say(a, "cr_undead_attack"); } go(m, "chase", T.every); }
    } else if (inRange(a, T.sight) || (m.provoked > 0 && !a.ctx.player.dead)) {
      if (m.state !== "chase") { go(m, "chase", 0); say(a, "cr_undead_call"); }
      steer(a, toP, T.speed);
      if (touching(a, T.reach) && m.timer <= 0) { go(m, "wind", T.wind); warn(m, T.wind); }
    } else {
      if (m.state === "chase") go(m, "idle", 1);
      wander(a, 16, T.stroll, [2, 4]);
      a.idleSound(16);
    }
    return drive(a);
  },
  anim(m, {set, swing}) {
    const up = m.state === "wind" ? 2.7 : 0;
    set("armL", up || 0.9 + Math.sin(m.age * 1.3) * 0.1); set("armR", up || 0.8 - swing * 0.4);
    set("legL", swing * 0.6); set("legR", -swing * 0.6); set("body", -0.1);
  },
};

const grazer = {
  def: {name: "Mossback Grazer", size: [1.5, 1.2], health: 30, speed: GRAZER.speed, hostile: false, cap: 6, blood: [0.5, 0.3, 0.2],
    drops: [["cn_glowcap", 1, 3, 1], ["hide", 0, 2, 0.6]], snd: {idle: "mob_fluffback_idle", hurt: "mob_fluffback_hurt", die: "mob_fluffback_die"}},
  model: () => {
    const legs = [];
    for (const [i, side] of [[0, -1], [1, -1], [0, 1], [1, 1]]) legs.push(limb(`leg${side < 0 ? "L" : "R"}${i}`, "root", [0.24, 0.5, 0.24], [side * 0.5, 0.5, -0.45 + i * 0.9], "#3a2a22"));
    return [
      blk("body", "root", [1.3, 0.8, 1.9], [0, 0.9, 0], "#5a3a2a"),
      blk("cap1", "body", [0.7, 0.3, 0.7], [-0.2, 0.5, 0.3], "#e0742a", {glow: true}), blk("cap2", "body", [0.5, 0.22, 0.5], [0.3, 0.46, -0.3], "#ff9a3a", {glow: true}), blk("stalk1", "body", [0.14, 0.3, 0.14], [-0.2, 0.4, 0.3], "#c8b08a"), blk("stalk2", "body", [0.12, 0.24, 0.12], [0.3, 0.38, -0.3], "#c8b08a"),
      blk("head", "body", [0.62, 0.56, 0.6], [0, 0.04, -1.1], "#4a3024"), blk("snout", "head", [0.4, 0.28, 0.24], [0, -0.1, -0.4], "#6a4a38"),
      blk("eyeL", "head", [0.08, 0.08, 0.03], [-0.2, 0.08, -0.31], "#ffb04a", {glow: true}), blk("eyeR", "head", [0.08, 0.08, 0.03], [0.2, 0.08, -0.31], "#ffb04a", {glow: true}),
      ...legs,
    ];
  },
  ai(a) {
    const {m, toP} = a, T = GRAZER;
    m.bite ??= 0;
    if (m.age < (m.chargeUntil ?? 0) && !a.ctx.player.dead) { // not m.timer: mobs.js resets it when a hit makes it want to flee
      if (m.state !== "charge") m.state = "charge";
      steer(a, toP, T.charge);
      if (touching(a, T.reach) && m.bite <= 0) { hurtPlayer(a, T.damage, T.knock, "grazer"); say(a, "mob_fluffback_hurt"); m.bite = T.every; }
    } else { if (m.state === "charge") go(m, "idle", 2); wander(a, T.radius, T.speed, [3, 5]); a.idleSound(20); }
    m.bite = Math.max(0, m.bite - a.dt);
    return drive(a, {step: 0.8});
  },
  /** A hit: it lowers its head and charges for a while. */
  hurt: (m, amount) => { m.chargeUntil = m.age + GRAZER.chargeFor; return amount; },
  anim(m, {set, swing}) {
    for (let i = 0; i < 2; i++) for (const side of ["L", "R"]) set(`leg${side}${i}`, Math.sin(m.phase + i * Math.PI + (side === "L" ? 0 : Math.PI)) * 0.5 * Math.min(1, Math.abs(swing) + 0.1));
    set("head", m.state === "charge" ? 0.5 : Math.sin(m.age * 0.8) * 0.05);
  },
};

export const CINDER_ENEMIES = {cn_crawler: crawler, cn_wisp: wisp, cn_wretch: wretch, cn_grazer: grazer};
