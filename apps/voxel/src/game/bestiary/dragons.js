/**
 * The dragons of the crags (agents/plans/bestiary.md, kinds 26-28). They live only at a dragon crag (its spawn points, leashed to the
 * roost), the one Deadly zone. Drakeling: perched on the ledges, hisses with its wings spread (the tell), then a short puff of flame.
 * Ashwing: circles high over the crag, screeches and drops its legs (the tell), then dives along a straight line it cannot turn from.
 * Cinder Dragon (boss): on its roost; three phases. Ground: a tail sweep after the tail rises, a bite after the head draws back, flame
 * breath after a long inhale while its throat glows (hits on the glowing throat do double damage: the weak point). Air (below 2/3
 * health): takes off and strafes along a line after a roar, dropping embers. Enraged (below 1/3): lands, faster, shorter tells.
 */
import {limb, deco, blk, stalk, entry, go, steer, drive, say, hover, warn, touching, hurtPlayer, power, puff, shootAtPlayer, groundY, heading, wander, angleDiff, pair, legBoxes, trot, stride, tail, part, glowLevel, offView} from "./kit.js";
import {move} from "./schema.js";

const FIRE = [1, 0.5, 0.12];

/* ---------- 26. Drakeling ---------- */
const DRAKE = "#b8402a", DRAKE_BELLY = "#e8a860", DRAKE_DARK = "#5a1a14", HORN = "#e8dcc0";
/** Drakeling: within `near` (or hit) it hisses with its wings spread for `tell` s, then a puff of flame that burns within `reach`. */
const DRAKE_RULE = {near: 6, tell: 0.9, reach: 3.2, damage: 4, rest: 3, roam: 5};
const drakeling = entry("drakeling", {
  def: {name: "Drakeling", note: "Small dragon of the crags. Hisses with wings spread, then flames.", size: [0.9, 0.9], health: 26, speed: 1.6, cap: 6, danger: 5, leash: 18, fireproof: true, blood: [0.8, 0.3, 0.15],
    drops: [["chop", 1, 2, 1], ["bone", 1, 1, 0.5]], snd: {idle: "bst_drake_chirr", hurt: "bst_hurt_small", die: "bst_die_big"},
    buddy: {element: "fire", rarity: 3, catch: 0.3, size: "small", moves: [move("flame_puff", "Flame Puff", "fire", 4, "area"), move("wing_buffet", "Wing Buffet", "air", 3, "melee")]}},
  model: () => [
    blk("body", "root", [0.5, 0.42, 0.8], [0, 0.55, 0], DRAKE), deco("bellyD", "body", [0.4, 0.08, 0.7], [0, -0.22, 0], DRAKE_BELLY),
    ...[-0.2, 0.05, 0.3].map((z, i) => deco(`spine${i}`, "body", [0.06, 0.12, 0.12], [0, 0.26, z], DRAKE_DARK)),
    stalk("neck", "body", [0.22, 0.4, 0.22], [0, 0.12, -0.34], DRAKE, {rot: [-0.6, 0, 0]}),
    blk("head", "neck", [0.3, 0.26, 0.4], [0, 0.42, -0.08], DRAKE, {rot: [0.6, 0, 0]}),
    deco("snoutD", "head", [0.22, 0.14, 0.2], [0, -0.04, -0.28], DRAKE), ...pair("nostril", "head", [0.04, 0.03, 0.02], [0.06, 0.02, -0.385], DRAKE_DARK),
    ...pair("hornD", "head", [0.05, 0.05, 0.26], [0.1, 0.16, 0.14], HORN, {rot: [0.4, 0, 0]}),
    ...pair("eyeDr", "head", [0.05, 0.05, 0.05], [0.13, 0.06, -0.08], "#ffe040", {glow: true}),
    limb("wingL", "body", [0.06, 0.5, 0.5], [-0.26, 0.18, -0.05], DRAKE_DARK, {rot: [0, 0, -2.6]}), limb("wingR", "body", [0.06, 0.5, 0.5], [0.26, 0.18, -0.05], DRAKE_DARK, {rot: [0, 0, 2.6]}),
    ...legBoxes("body", 0.18, 0.28, -0.16, [0.12, 0.34, 0.12], DRAKE_DARK),
    tail("tail", "body", [0.16, 0.16, 0.7], [0, 0, 0.38], DRAKE, {rot: [0.25, 0, 0]}),
    deco("tailTip", "tail", [0.22, 0.04, 0.2], [0, 0, 0.72], DRAKE_DARK),
  ],
  ai(a) {
    const {m, toP} = a;
    if (m.state === "hiss") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) {
        puff(a, FIRE, 26, 4, 0.12, 0.55, -1, 0.75); say(a, "bst_drake_flame");
        if (touching(a, DRAKE_RULE.reach, 1.8) && Math.abs(angleDiff(toP, m.yaw)) < 0.9) hurtPlayer(a, DRAKE_RULE.damage * power(m), 3, "drakeling");
        go(m, "recover", DRAKE_RULE.rest);
      }
      return drive(a);
    }
    if (m.state === "recover") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 1); return drive(a); }
    if ((a.dist < DRAKE_RULE.near && !a.ctx.player.dead && Math.abs(a.ctx.player.y - m.body.y) < 4) || m.provoked > 0) { go(m, "hiss", DRAKE_RULE.tell); warn(m, DRAKE_RULE.tell); say(a, "bst_drake_hiss"); return drive(a); }
    wander(a, DRAKE_RULE.roam, 1, [3, 5]); a.idleSound(16);
    return drive(a);
  },
  anim(m, {set}) {
    trot(set, stride(m, 1.5, 0.6));
    const spread = m.state === "hiss";
    set("wingL", 0, 0, spread ? -1.2 : -2.6); set("wingR", 0, 0, spread ? 1.2 : 2.6);
    set("neck", spread ? -0.2 : -0.6); set("tail", 0.25 + Math.sin(m.age * 2 + m.id) * 0.1, Math.sin(m.age * 1.4 + m.id) * 0.3);
  },
});

/* ---------- 27. Ashwing ---------- */
const ASH = "#4a4450", ASH_DARK = "#26222c", ASH_MEMB = "#7a3a3a";
/** Ashwing: circles `height` above its home at `ring` blocks; sees you within `spot`: screeches for `tell` s (legs drop), then dives along
 *  the line to where you stood at `dive` blocks/s; a hit lands once; then it climbs back for `rest` s. It starts a dive only from in front
 *  of you, within `view` radians of where you look, so no dive comes from behind (owner: no fast fliers you cannot see). */
const ASH_RULE = {height: 14, ring: 12, circle: 4, spot: 26, tell: 1.0, dive: 13, damage: 5, knock: 6, rest: 4, time: 2.2, view: 0.8};
const ashwing = entry("ashwing", {
  def: {name: "Ashwing", note: "Circles the crags, screeches and dives along a straight line.", size: [0.9, 0.7], health: 30, speed: 4, cap: 4, danger: 5, hostile: true, fly: true, leash: 40, fireproof: true, blood: [0.5, 0.25, 0.25],
    drops: [["hide", 1, 2, 1], ["feather", 1, 2, 0.5]], snd: {idle: "bst_ash_cry", hurt: "bst_hurt_small", die: "bst_die_big"},
    buddy: {element: "air", rarity: 3, catch: 0.3, size: "medium", moves: [move("dive", "Dive", "air", 5, "melee"), move("screech", "Screech", "air", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.36, 0.3, 0.9], [0, 0.35, 0], ASH),
    blk("head", "body", [0.24, 0.2, 0.36], [0, 0.06, -0.58], ASH), deco("beakA", "head", [0.1, 0.08, 0.2], [0, -0.03, -0.26], ASH_DARK),
    ...pair("hornA", "head", [0.04, 0.04, 0.2], [0.08, 0.1, 0.16], ASH_DARK), ...pair("eyeA", "head", [0.04, 0.04, 0.04], [0.11, 0.03, -0.1], "#ff6030", {glow: true}),
    limb("wingL", "body", [0.04, 1.3, 0.7], [-0.18, 0.1, -0.05], ASH_MEMB, {rot: [0, 0, -1.57]}), limb("wingR", "body", [0.04, 1.3, 0.7], [0.18, 0.1, -0.05], ASH_MEMB, {rot: [0, 0, 1.57]}),
    deco("boneL", "wingL", [0.06, 1.3, 0.06], [0, -0.65, -0.34], ASH_DARK), deco("boneR", "wingR", [0.06, 1.3, 0.06], [0, -0.65, -0.34], ASH_DARK),
    limb("legs", "body", [0.24, 0.3, 0.08], [0, -0.14, 0.15], ASH_DARK, {rot: [1.4, 0, 0]}),
    tail("tail", "body", [0.08, 0.08, 1.1], [0, 0, 0.45], ASH), deco("tailBlade", "tail", [0.26, 0.04, 0.18], [0, 0, 1.12], ASH_DARK),
  ],
  ai(a) {
    const {m, ctx, toP} = a, b = m.body, p = ctx.player;
    if (m.state === "screech") {
      steer(a, toP, 0.5, {fly: true}); a.face(toP); hover(a, b.y, {gain: 2, max: 1});
      if (m.timer <= 0) { go(m, "dive", ASH_RULE.time); m.bst.target = [p.x, p.y + 0.8, p.z]; m.bst.landed = false; say(a, "bst_ash_dive"); }
      return drive(a, {gravity: 0, jump: 0});
    }
    if (m.state === "dive") { // along the line to where you stood: it cannot turn
      const [tx, ty, tz] = m.bst.target, d = Math.hypot(tx - b.x, ty - b.y, tz - b.z) || 1;
      b.vx = (tx - b.x) / d * ASH_RULE.dive; b.vy = (ty - b.y) / d * ASH_RULE.dive; b.vz = (tz - b.z) / d * ASH_RULE.dive;
      m.dir = heading(tx - b.x, tz - b.z); a.face(m.dir);
      if (!m.bst.landed && touching(a, 1.3, 1.6)) { m.bst.landed = true; hurtPlayer(a, ASH_RULE.damage * power(m), ASH_RULE.knock, "ashwing"); }
      if (m.timer <= 0 || d < 0.8 || b.hitWall || b.onGround) go(m, "climb", ASH_RULE.rest);
      return drive(a, {gravity: 0, jump: 0});
    }
    if (m.state === "climb") { steer(a, m.dir, 3, {fly: true}); hover(a, groundY(a) + ASH_RULE.height, {gain: 1, max: 4}); if (m.timer <= 0) go(m, "walk", 1); return drive(a, {gravity: 0, jump: 0}); }
    m.bst.orbit = (m.bst.orbit ?? Math.random() * 6.28) + a.dt * ASH_RULE.circle / ASH_RULE.ring;
    const cx = m.home[0] + Math.cos(m.bst.orbit) * ASH_RULE.ring, cz = m.home[1] + Math.sin(m.bst.orbit) * ASH_RULE.ring;
    steer(a, heading(cx - b.x, cz - b.z), ASH_RULE.circle, {fly: true});
    hover(a, groundY(a) + ASH_RULE.height, {gain: 0.8, max: 3});
    if (!p.dead && Math.hypot(p.x - b.x, p.z - b.z) < ASH_RULE.spot && b.y > p.y + 3 && offView(p, b) < ASH_RULE.view) { go(m, "screech", ASH_RULE.tell); warn(m, ASH_RULE.tell); say(a, "bst_ash_cry"); }
    a.idleSound(18);
    return drive(a, {gravity: 0, jump: 0});
  },
  anim(m, {set}) {
    const dive = m.state === "dive", flap = dive ? 0 : Math.sin(m.age * 6 + m.id) * 0.6;
    set("wingL", 0, 0, dive ? -0.5 : -1.57 - flap); set("wingR", 0, 0, dive ? 0.5 : 1.57 + flap);
    set("legs", m.state === "screech" || dive ? 0 : 1.4); // the legs drop: the tell
    set("tail", Math.sin(m.age * 3) * 0.15, Math.sin(m.age * 2) * 0.2);
  },
});

/* ---------- 28. Cinder Dragon (boss) ---------- */
const CD = "#7a1e18", CD_BELLY = "#d8803a", CD_DARK = "#2a0c0a", CD_PLATE = "#4a1410", THROAT = "#ffa030";
/** Cinder Dragon tuning: phase thresholds (share of health), tells (s), reaches (blocks), damage, speeds; enraged multiplies speed and tells.
 *  `wake`: it fights while you are this close; `regen`: share of health a second it heals while nobody fights it. */
const CDR = {
  air: 2 / 3, rage: 1 / 3, speed: 1.6, rageSpeed: 1.4, rageTell: 0.8, leastTell: 0.6, wake: 40, regen: 0.02,
  sweep: {tell: 1.1, reach: 6.5, damage: 7, knock: 10}, bite: {tell: 0.8, reach: 4.5, damage: 9, knock: 5},
  breath: {tell: 1.4, from: 7, to: 18, shots: 7, damage: 4, speed: 14, jitter: 1.2},
  strafe: {height: 12, tell: 1.2, speed: 11, time: 2.4, every: 0.18, damage: 4, passes: 2, ring: 16},
  rest: 1.4, throat: 2,
};
const AIR_STATES = new Set(["takeoff", "circle", "strafeTell", "strafe", "land"]);
const FLY = {gravity: 0, jump: 0};

/** Pure function. The fight phase from the share of health left and whether the air phase is done. @example cinderPhase(0.5, false) // "air" */
export const cinderPhase = (share, flown) => share < CDR.rage ? "rage" : share < CDR.air && !flown ? "air" : "ground";

/** Command. One step of the air phase (takeoff, circle round the player, roar and strafe along a line dropping embers, land). */
function cinderAir(a, tell) {
  const {m, ctx, toP} = a, b = m.body, p = ctx.player, high = h => hover(a, groundY(a) + h, {gain: 1, max: 4});
  switch (m.state) {
    case "takeoff": high(CDR.strafe.height); steer(a, toP, 0, {fly: true}); if (m.timer <= 0) go(m, "circle", 3); return drive(a, FLY);
    case "circle":
      m.bst.orbit = (m.bst.orbit ?? 0) + a.dt * 0.5;
      steer(a, heading(p.x + Math.cos(m.bst.orbit) * CDR.strafe.ring - b.x, p.z + Math.sin(m.bst.orbit) * CDR.strafe.ring - b.z), 6, {fly: true}); high(CDR.strafe.height);
      if (m.timer <= 0) { go(m, "strafeTell", tell(CDR.strafe.tell)); warn(m, m.timer); say(a, "bst_dragon_roar"); m.dir = heading(p.x - b.x, p.z - b.z); }
      return drive(a, FLY);
    case "strafeTell": a.face(m.dir); steer(a, m.dir, 0.5, {fly: true}); high(CDR.strafe.height * 0.7); if (m.timer <= 0) { go(m, "strafe", CDR.strafe.time); m.bst.dropT = 0; } return drive(a, FLY);
    case "strafe":
      steer(a, m.dir, CDR.strafe.speed, {fly: true}); high(CDR.strafe.height * 0.6);
      if ((m.bst.dropT -= a.dt) <= 0) { m.bst.dropT = CDR.strafe.every; a.mobs.hooks.shoot({x: b.x, y: b.y + 1, z: b.z, vx: 0, vy: -10, vz: 0, damage: CDR.strafe.damage * power(m), kind: "ember", gravity: 9, by: m.kind}); }
      if (m.timer <= 0) { m.bst.passes = (m.bst.passes ?? 0) + 1; if (m.bst.passes >= CDR.strafe.passes) { m.bst.flown = true; go(m, "land", 3); } else go(m, "circle", 2.5); }
      return drive(a, FLY);
    default: // land
      steer(a, toP, 0, {fly: true});
      if (m.timer <= 0 || b.onGround) go(m, "idle", CDR.rest);
      return drive(a, {gravity: 9, jump: 0});
  }
}

/** Command. One step on the ground: a bite up close, a tail sweep a little farther, flame breath from range; each after its tell. */
function cinderGround(a, tell, speed) {
  const {m, ctx, toP} = a, b = m.body, p = ctx.player, level = Math.abs(p.y - b.y) < 4;
  const strike = (damage, knock) => hurtPlayer(a, damage * power(m), knock, "cinder_dragon");
  switch (m.state) {
    case "sweepTell":
      steer(a, 0, 0, {face: false});
      if (m.timer <= 0) { say(a, "bst_dragon_sweep"); if (a.dist < CDR.sweep.reach && level) strike(CDR.sweep.damage, CDR.sweep.knock); go(m, "recover", CDR.rest); }
      return drive(a);
    case "biteTell":
      steer(a, 0, 0, {face: false});
      if (m.timer <= 0) { say(a, "bst_dragon_bite"); if (a.dist < CDR.bite.reach && level && Math.abs(angleDiff(toP, m.yaw)) < 0.7) strike(CDR.bite.damage, CDR.bite.knock); go(m, "recover", CDR.rest); }
      return drive(a);
    case "inhale":
      a.face(toP); steer(a, 0, 0, {face: false});
      if (m.timer <= 0) {
        say(a, "bst_dragon_breath");
        const mouth = [b.x - Math.sin(m.yaw) * 2.5, b.y + 3.2, b.z - Math.cos(m.yaw) * 2.5], j = CDR.breath.jitter;
        for (let i = 0; i < CDR.breath.shots; i++) shootAtPlayer(a, {from: mouth, speed: CDR.breath.speed, damage: CDR.breath.damage * power(m), look: "ember", gravity: 2, spread: [(Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j]});
        go(m, "recover", CDR.rest);
      }
      return drive(a);
    case "recover": steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 0.3); return drive(a);
  }
  a.face(toP);
  if (m.timer <= 0) {
    if (a.dist < CDR.bite.reach) { go(m, "biteTell", tell(CDR.bite.tell)); warn(m, m.timer); say(a, "bst_dragon_rumble"); }
    else if (a.dist < CDR.sweep.reach) { go(m, "sweepTell", tell(CDR.sweep.tell)); warn(m, m.timer); say(a, "bst_dragon_rumble"); }
    else if (a.dist > CDR.breath.from && a.dist < CDR.breath.to) { go(m, "inhale", tell(CDR.breath.tell)); warn(m, m.timer); say(a, "bst_dragon_inhale"); }
    else go(m, "walk", 1);
  }
  steer(a, toP, a.dist > CDR.bite.reach ? speed : 0);
  return drive(a, {step: 1.05});
}

const cinderDragon = entry("cinder_dragon", {
  def: {name: "Cinder Dragon", note: "Sleeps on its hoard atop the crag. Its throat glows before fire.", boss: true, phaseMarks: [CDR.air, CDR.rage], icon: "mdi:fire", engage: CDR.wake, size: [3, 3.4], health: 420, speed: CDR.speed, cap: 1, danger: 5, hostile: true, leash: 30, fireproof: true, weight: 0.02, step: 1.05, light: 8, blood: [0.9, 0.4, 0.15], tag: "cinder_dragon",
    drops: [["sunstone", 3, 5, 1], ["bone", 4, 6, 1], ["hide", 4, 6, 1]], snd: {idle: "bst_dragon_rumble", hurt: "bst_dragon_hurt", die: "bst_dragon_die"},
    buddy: {element: "fire", rarity: 5, catch: 0.05, size: "huge", moves: [move("flame_breath", "Flame Breath", "fire", 9, "shot"), move("tail_sweep", "Tail Sweep", "beast", 7, "area"), move("strafe", "Strafe", "air", 6, "area")]}},
  model: () => [
    blk("body", "root", [2.2, 1.8, 3.6], [0, 2.4, 0], CD), deco("bellyC", "body", [1.8, 0.3, 3.2], [0, -0.85, 0], CD_BELLY),
    ...[-1.2, -0.4, 0.4, 1.2].map((z, i) => deco(`plate${i}`, "body", [0.5, 0.4, 0.5], [0, 1.05, z], CD_PLATE, {rot: [0, Math.PI / 4, 0]})),
    stalk("neck1", "body", [0.8, 1.4, 0.8], [0, 0.5, -1.6], CD, {rot: [-0.7, 0, 0]}),
    stalk("neck2", "neck1", [0.7, 1.2, 0.7], [0, 1.3, 0], CD, {rot: [0.3, 0, 0]}),
    blk("throat", "neck1", [0.5, 1.0, 0.3], [0, 0.8, -0.42], THROAT, {glow: true}),
    blk("head", "neck2", [1.0, 0.8, 1.3], [0, 1.25, -0.25], CD, {rot: [0.4, 0, 0]}),
    deco("snoutC", "head", [0.8, 0.5, 0.8], [0, -0.1, -0.95], CD), ...pair("nostrilC", "head", [0.12, 0.08, 0.04], [0.2, 0.06, -1.36], CD_DARK),
    ...pair("hornC", "head", [0.14, 0.14, 0.9], [0.32, 0.45, 0.5], HORN, {rot: [0.5, 0, 0]}), ...pair("hornC2", "head", [0.1, 0.1, 0.5], [0.45, 0.2, 0.55], HORN, {rot: [0.2, 0.3, 0]}),
    ...pair("eyeC", "head", [0.12, 0.1, 0.12], [0.42, 0.18, -0.3], "#ffe040", {glow: true}),
    part("jawC", "head", [0.75, 0.2, 1.3], [0, -0.38, 0.1], [0, -0.1, -0.65], CD_DARK),
    deco("teethC", "jawC", [0.7, 0.08, 0.08], [0, 0.02, -1.2], "#f4ecd8"),
    limb("wingL", "body", [0.1, 3.2, 2.2], [-1.1, 0.7, -0.4], CD_PLATE, {rot: [0, 0, -2.4]}), limb("wingR", "body", [0.1, 3.2, 2.2], [1.1, 0.7, -0.4], CD_PLATE, {rot: [0, 0, 2.4]}),
    deco("wingBoneL", "wingL", [0.16, 3.2, 0.16], [0, -1.6, -1.05], CD_DARK), deco("wingBoneR", "wingR", [0.16, 3.2, 0.16], [0, -1.6, -1.05], CD_DARK),
    ...legBoxes("body", 0.85, 1.2, -0.7, [0.5, 1.2, 0.5], CD_DARK),
    tail("tail1", "body", [0.8, 0.7, 2.2], [0, 0.1, 1.75], CD),
    tail("tail2", "tail1", [0.5, 0.45, 2.0], [0, 0, 2.15], CD),
    ...[0.2, 0.9].map((z, i) => deco(`spike${i}`, "tail2", [0.12, 0.5, 0.3], [0, 0.4, z + 0.4], HORN)),
  ],
  hurt(m, amount, fromX, fromZ, mobs) {
    if (m.state !== "inhale") return amount;
    mobs.hooks.particles.burst([m.body.x, m.body.y + 3, m.body.z], FIRE, 12, 2, 0.12, 0.5, -1); // the glowing throat is open: the weak point
    return amount * CDR.throat;
  },
  death(mobs, m) { mobs.hooks.particles.burst([m.body.x, m.body.y + 2, m.body.z], FIRE, 80, 5, 0.2, 1.2, 2); },
  ai(a) {
    const {m, ctx} = a, p = ctx.player, max = m.def.health * power(m);
    if (p.dead || a.dist > CDR.wake) { // nobody fights it: back on its roost, healing
      m.health = Math.min(max, m.health + max * CDR.regen * a.dt);
      if (m.health === max) m.bst.flown = m.bst.raged = false;
      if (AIR_STATES.has(m.state) && m.state !== "land") go(m, "land", 3);
      if (m.state === "land") return cinderAir(a, t => t);
      if (m.state !== "idle" && m.state !== "walk") go(m, "idle", 1);
      wander(a, 6, 1, [3, 5]); a.idleSound(20);
      return drive(a);
    }
    const phase = cinderPhase(m.health / max, m.bst.flown);
    if (phase === "rage" && !m.bst.raged) { m.bst.raged = m.bst.flown = true; say(a, "bst_dragon_roar"); puff(a, FIRE, 40, 4, 0.16, 0.9, -1, 0.6); if (AIR_STATES.has(m.state)) go(m, "land", 3); }
    if (phase === "air" && !AIR_STATES.has(m.state)) { go(m, "takeoff", 1.6); say(a, "bst_dragon_roar"); m.bst.passes = 0; }
    const tell = t => Math.max(CDR.leastTell, phase === "rage" ? t * CDR.rageTell : t);
    if (AIR_STATES.has(m.state)) return cinderAir(a, tell);
    return cinderGround(a, tell, CDR.speed * (phase === "rage" ? CDR.rageSpeed : 1));
  },
  anim(m, {set, P}) {
    const s = m.state, fly = AIR_STATES.has(s) && s !== "land" || s === "land" && !m.body.onGround;
    if (fly) for (const n of ["legFL", "legFR", "legBL", "legBR"]) set(n, 0.9);
    else trot(set, stride(m, 0.7, 0.5, 0.5));
    const flap = fly ? Math.sin(m.age * 4) * 0.6 : 0;
    set("wingL", 0, 0, fly ? -1.4 - flap : -2.4); set("wingR", 0, 0, fly ? 1.4 + flap : 2.4);
    set("neck1", s === "inhale" ? -0.4 : s === "biteTell" ? -1.1 : -0.7); set("neck2", s === "biteTell" ? 0.8 : 0.3);
    set("jawC", s === "inhale" || s === "biteTell" ? -0.15 : s === "recover" ? -0.6 : -0.05);
    set("tail1", 0, s === "sweepTell" ? 0.9 : Math.sin(m.age * 0.8) * 0.15, 0); set("tail2", 0, s === "sweepTell" ? 0.5 : Math.sin(m.age * 1.1) * 0.2, 0);
    P.throat.scale.set(1, 1, s === "inhale" ? 1.6 : 1);
    glowLevel(m, s === "inhale" ? 1.2 + Math.sin(m.age * 20) * 0.4 : 0.6);
  },
});

/** The kinds of this file, for bestiary/index.js. */
export const DRAGON_KINDS = {drakeling, ashwing, cinder_dragon: cinderDragon};
