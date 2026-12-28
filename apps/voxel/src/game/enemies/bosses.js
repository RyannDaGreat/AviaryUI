/**
 * Three bosses, each with three phases (by health share) and a seal block under its spawn point (biomes2 `seal_*` blocks):
 * the boss exists only while the seal is there; its death swaps the seal for a spent one (a saved world edit), so it stays dead.
 *
 * - Vesper, the Lampless Regent (Vesper Keep, boss hall): sweeps, summons wickimps; blinks and fans shade bolts; then a ring storm.
 * - Brood Mother Mycora (mushroom cavern): spore volleys and drifters; stomp with a bolt ring and mycelids; then a spore rain.
 * - Geode Heart (crystal cave): prism volleys; a facet shield with shardhoppers; then a spiral prism storm.
 *
 * Every phase change is a 1.3 s transformation during which the boss takes no damage (a clear beat to read and to heal off).
 */
import {PRISM_COLOURS} from "./looks.js";
import {blk, limb, stalk, inRange, hurtPlayer, shootAtPlayer, puff, say, go, warn, steer, drive, hover, sees, eye, heading, progress, bump} from "./kit.js";
import {ID} from "../blocks.js";

/** Phase thresholds as shares of full health: phase 2 below the first, phase 3 below the second. */
export const PHASE_AT = [0.6, 0.25];
const TRANSFORM = 1.3, ARENA = 26, ARENA_RISE = 14, IDLE_REGEN = 0.04;

/** Pure function. Phase number (1-3) for a health share. @example phaseFor(0.5) // 2 */
export const phaseFor = frac => frac > PHASE_AT[0] ? 1 : frac > PHASE_AT[1] ? 2 : 3;

/**
 * Command. Common boss prelude. Regenerates while nobody is in the arena, and runs the phase change.
 * @returns {boolean} true when the boss is busy (idle in its arena or transforming), so the phase AI should stop
 */
export function prelude(a, {puffRgb}) {
  const {m, dt} = a, b = m.body, def = m.def;
  if (!m.stage) { m.stage = 1; m.home0 = [b.x, b.y, b.z]; go(m, "dormant", 0); }
  const awake = inRange(a, ARENA) && Math.abs(a.ctx.player.y - b.y) < ARENA_RISE;
  if (m.state === "dormant") {
    if (!awake) { m.health = Math.min(def.health, m.health + def.health * IDLE_REGEN * dt); steer(a, 0, 0, {face: false}); drive(a, {jump: 0, gravity: def.fly ? 0 : undefined}); return true; }
    go(m, "idle", 0.6); say(a, "foe_roar"); return false;
  }
  if (!awake && m.state !== "transform") { go(m, "dormant", 0); return true; }
  const ph = phaseFor(m.health / (m.maxHp ?? def.health)); // maxHp: a dungeon boss scaled by tier (dungeons/encounters.js)
  if (ph > m.stage) { m.stage = ph; go(m, "transform", TRANSFORM); warn(m, TRANSFORM); say(a, "foe_roar"); puff(a, puffRgb, 40, 5, 0.18, 1.2, 0, 0.5); }
  if (m.state === "transform") {
    steer(a, 0, 0, {face: false, fly: !!def.fly}); drive(a, {jump: 0, gravity: def.fly ? 0 : undefined});
    if (m.timer <= 0) go(m, "idle", 0.4); // the change is over: without this the boss stayed unhurtable forever (found by a browser fight, msg 290)
    return true;
  }
  return false;
}

/**
 * Command. Spawns `n` creatures of a kind in a ring around the boss, at the boss's height (cells that are not air are skipped).
 * No cap on how many minions live: creature cost is held by the time budget in mobs.js (MOB_BUDGET_MS), not by a count.
 */
export function summon(a, kind, n, radius = 3) {
  const b = a.m.body;
  for (let i = 0; i < n; i++) {
    const t = Math.random() * Math.PI * 2, x = b.x + Math.cos(t) * radius, z = b.z + Math.sin(t) * radius;
    if (a.mobs.world.getBlock(Math.floor(x), Math.floor(b.y), Math.floor(z)) !== 0) continue;
    a.mobs.spawn(kind, x, b.y, z, {home: [x, z]});
    a.mobs.hooks.particles.burst([x, b.y + 0.5, z], [0.8, 0.6, 1], 8, 1.5, 0.1, 0.6, -0.5);
  }
}

/** Command. A ring of `n` flat bolts leaving the boss at the given speed (gravity 0), starting at angle `a0`. */
export function ring(a, n, speed, damage, look, a0 = 0, rise = 0) {
  const b = a.m.body, y = b.y + b.h * 0.4;
  for (let i = 0; i < n; i++) {
    const t = a0 + i / n * Math.PI * 2;
    a.mobs.hooks.shoot({x: b.x, y, z: b.z, vx: Math.cos(t) * speed, vy: rise, vz: Math.sin(t) * speed, damage, kind: look, gravity: 0, by: a.m.kind});
  }
}

/** Command. A fan of `n` bolts around the aim at the player, spread `spread` radians between neighbours. */
export function fan(a, n, spread, speed, damage, look, from, gravity = 0) {
  const toP = a.toP;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * spread, k = speed * Math.sin(off);
    shootAtPlayer(a, {from, speed, damage, look, gravity, spread: [Math.cos(toP) * k, 0, -Math.sin(toP) * k]});
  }
}

/** Command. Blink: moves the boss to a point `d` blocks from the player on the side facing away from the boss's current spot; puffs at both ends. */
function blinkBehind(a, d, rgb) {
  const {m} = a, b = m.body, p = a.ctx.player;
  puff(a, rgb, 20, 3, 0.15, 0.8, 0, 0.5);
  const yaw = a.toP + Math.PI + (Math.random() - 0.5) * 1.2;
  for (const dist of [d, d * 0.7, d * 0.4]) {
    const x = p.x - Math.sin(yaw) * dist, z = p.z - Math.cos(yaw) * dist, w = a.mobs.world;
    if (w.getBlock(Math.floor(x), Math.floor(b.y), Math.floor(z)) === 0 && w.getBlock(Math.floor(x), Math.floor(b.y + 1), Math.floor(z)) === 0 && w.getBlock(Math.floor(x), Math.floor(b.y - 1), Math.floor(z)) > 0) { b.x = x; b.z = z; break; }
  }
  b.vx = b.vz = 0; puff(a, rgb, 20, 3, 0.15, 0.8, 0, 0.5);
}

/** Command. Replaces the seal under a boss's spawn point with the spent seal and shows the end. */
export function breakSeal(mobs, m, spentKey) {
  const s = mobs.spawnPoints.get(m.spawnKey);
  if (!s) return;
  mobs.world.setBlock(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z), ID[spentKey]);
  mobs.hooks.sound("foe_seal", s.x, s.y, s.z);
}

/* ============================== Vesper, the Lampless Regent ============================== */
const VESPER = {speed: 2.6, sweepRange: 3.4, sweepWindup: [0.9, 0.8, 0.55], sweepDamage: 8, sweepKnock: 10, sweepArc: 1.2, rest: [1.4, 1.1, 0.8],
  blinkWarn: 0.6, fanBolts: 5, fanSpread: 0.22, fanSpeed: 13, fanDamage: 4, ringBolts: 12, ringSpeed: 8, ringDamage: 4, ringEvery: 4.2, summonEvery: 9, enrage: 1.4};
const VESPER_RGB = [0.55, 0.4, 0.9];
const vesper = {
  def: {name: "Vesper, the Lampless Regent", boss: true, phaseMarks: PHASE_AT, icon: "mdi:candle", seal: "seal_keep", spent: "seal_spent", size: [1.0, 2.6], health: 320, speed: VESPER.speed, hostile: true, light: 5, blood: VESPER_RGB, cap: 1, weight: 0.03, step: 1.05, tag: "vesper",
    drops: [["regent_crown", 1, 1, 1], ["regent_ring", 1, 1, 1], ["iron_link", 3, 6, 1], ["gnome_coin", 12, 20, 1], ["glow_dust", 2, 4, 1]],
    snd: {idle: "foe_wail", hurt: "foe_clank", die: "foe_roar"}},
  model: () => [
    blk("skirt", "root", [1.15, 1.0, 0.75], [0, 0.55, 0], "#1e1828"), blk("hem", "skirt", [1.25, 0.12, 0.85], [0, -0.45, 0], "#5a1a3a"),
    blk("body", "root", [0.9, 1.1, 0.55], [0, 1.6, 0], "#2a2238"), blk("sash", "body", [0.94, 0.12, 0.6], [0, -0.3, 0], "#8a2a50"),
    blk("cape", "body", [1.0, 1.5, 0.08], [0, -0.1, 0.34], "#5a1a3a"),
    blk("head", "body", [0.56, 0.56, 0.56], [0, 0.85, 0], "#d8d0e0"), blk("eyeL", "head", [0.14, 0.08, 0.04], [-0.14, 0.04, -0.29], "#9ad8ff", {glow: true}), blk("eyeR", "head", [0.14, 0.08, 0.04], [0.14, 0.04, -0.29], "#9ad8ff", {glow: true}),
    ...[-0.2, -0.1, 0, 0.1, 0.2].map((x, i) => stalk(`crown${i}`, "head", [0.07, 0.22 - Math.abs(x) * 0.4, 0.07], [x * 1.4, 0.28, 0], "#ffd060", {glow: true})),
    limb("armR", "body", [0.28, 1.05, 0.28], [0.6, 0.45, 0], "#2a2238"), blk("staff", "armR", [0.1, 2.0, 0.1], [0, -0.9, -0.3], "#6a5a48"),
    blk("lampDark", "staff", [0.32, 0.42, 0.32], [0, 1.1, 0], "#3a3a48"), blk("lampLit", "staff", [0.36, 0.46, 0.36], [0, 1.1, 0], "#ffd890", {glow: true, hidden: true}),
    limb("armL", "body", [0.28, 1.05, 0.28], [-0.6, 0.45, 0], "#2a2238"),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = VESPER, b = m.body, ph = m.stage ?? 1;
    if (prelude(a, {puffRgb: VESPER_RGB})) return true;
    const rage = ph === 3 ? T.enrage : 1;
    m.summonT = (m.summonT ?? T.summonEvery) - a.dt; m.ringT = (m.ringT ?? T.ringEvery) - a.dt;
    if (m.state === "sweep") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) {
        say(a, "foe_clank"); puff(a, [1, 0.85, 0.5], 10, 3, 0.1, 0.4, 0, 0.5);
        const p = a.ctx.player, dx = p.x - b.x, dz = p.z - b.z, ang = Math.abs(((Math.atan2(-dx, -dz) - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (dist < T.sweepRange + 0.6 && ang < T.sweepArc * 1.2 && Math.abs(p.y - b.y) < 2) hurtPlayer(a, T.sweepDamage, T.sweepKnock, "vesper");
        go(m, "recover", T.rest[ph - 1]);
      }
    } else if (m.state === "recover") { steer(a, toP, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 0.2); }
    else if (m.state === "blink") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { blinkBehind(a, 5, VESPER_RGB); a.face(heading(a.ctx.player.x - b.x, a.ctx.player.z - b.z)); say(a, "foe_cast"); fan(a, T.fanBolts, T.fanSpread, T.fanSpeed, T.fanDamage, "shade", eye(a, 0.7), 0); go(m, "recover", T.rest[ph - 1] * 0.8); }
    } else if (m.state === "storm") {
      steer(a, 0, 0, {face: false});
      if (m.timer <= 0) { say(a, "foe_cast"); ring(a, T.ringBolts, T.ringSpeed, T.ringDamage, "shade", Math.random() * 6); go(m, "recover", T.rest[2]); }
    } else {
      steer(a, toP, T.speed * rage);
      if (m.summonT <= 0) { m.summonT = T.summonEvery; summon(a, "wickimp", ph === 1 ? 2 : 3); say(a, "foe_cast"); }
      if (m.timer <= 0) {
        if (dist < T.sweepRange) { go(m, "sweep", T.sweepWindup[ph - 1]); warn(m, T.sweepWindup[ph - 1]); say(a, "foe_hiss"); }
        else if (ph === 3 && m.ringT <= 0) { m.ringT = T.ringEvery; go(m, "storm", 0.9); warn(m, 0.9); say(a, "foe_wail"); }
        else if (ph >= 2 && dist > 6 && sees(a, eye(a, 0.7))) { go(m, "blink", T.blinkWarn); warn(m, T.blinkWarn); say(a, "foe_wail"); }
      }
    }
    return drive(a, {jump: 0});
  },
  hurt: (m, amount) => m.state === "transform" ? 0 : amount,
  anim(m, {P, set, swing, g}) {
    set("armR", m.state === "sweep" ? -2.4 + progress(m.timer, VESPER.sweepWindup[(m.stage ?? 1) - 1]) * 3.2 : m.state === "storm" ? -2.6 : swing * 0.3);
    set("armL", m.state === "storm" || m.state === "blink" ? -2.2 : swing * -0.3);
    const lit = (m.stage ?? 1) >= 3;
    if (P.lampDark) P.lampDark.visible = !lit; if (P.lampLit) P.lampLit.visible = lit;
    for (let i = 0; i < 5; i++) if (P[`crown${i}`]) P[`crown${i}`].scale.y = 1 + Math.sin(m.age * 4 + i) * 0.15 + (m.state === "transform" ? 0.6 : 0);
    g.position.y += Math.sin(m.age * 1.5) * 0.05;
    g.rotation.z = m.state === "transform" ? Math.sin(m.age * 40) * 0.05 : 0;
  },
  death: (mobs, m) => breakSeal(mobs, m, "seal_spent"),
};

/* ============================== Brood Mother Mycora ============================== */
const MYCORA = {speed: 1.6, volley: 1.0, volleyBolts: 5, volleySpread: 0.18, volleySpeed: 11, volleyDamage: 3, volleyEvery: [3.2, 2.6, 2.2], summonEvery: 11,
  stompCrouch: 0.8, stompUp: 8, stompSpeed: 6, stompShock: 4.5, stompDamage: 8, stompKnock: 10, ringBolts: 10, ringSpeed: 7, rain: 0.45, rainRadius: 4, rainSpeed: 9, rest: 1.2};
const MYCORA_RGB = [0.5, 0.45, 1];
const mycora = {
  def: {name: "Brood Mother Mycora", boss: true, phaseMarks: PHASE_AT, icon: "mdi:mushroom", seal: "seal_spore", spent: "seal_spent", size: [2.0, 2.4], health: 260, speed: MYCORA.speed, hostile: true, light: 10, blood: MYCORA_RGB, cap: 1, weight: 0.02, step: 1.05, tag: "mycora",
    drops: [["spore_heart", 1, 1, 1], ["sporecap_hat", 1, 1, 1], ["moon_spore", 6, 10, 1], ["toadcap", 2, 4, 1]],
    snd: {idle: "foe_hiss", hurt: "foe_squelch", die: "foe_roar"}},
  model: () => [
    blk("body", "root", [1.3, 1.5, 1.1], [0, 0.95, 0], "#d4cae6"), blk("face", "body", [0.9, 0.5, 0.06], [0, 0.1, -0.58], "#b8a8d8"),
    blk("eyeL", "face", [0.2, 0.14, 0.04], [-0.24, 0.06, -0.04], "#aaffff", {glow: true}), blk("eyeR", "face", [0.2, 0.14, 0.04], [0.24, 0.06, -0.04], "#aaffff", {glow: true}),
    blk("mouth", "face", [0.5, 0.12, 0.04], [0, -0.16, -0.04], "#2a1040"),
    blk("cap", "body", [2.5, 0.7, 2.4], [0, 1.05, 0], "#5a3ab8"), blk("rim", "cap", [2.6, 0.12, 2.5], [0, -0.3, 0], "#8a6ae8"),
    blk("spotA", "cap", [0.5, 0.06, 0.5], [-0.6, 0.38, 0.3], "#9ad8ff", {glow: true}), blk("spotB", "cap", [0.4, 0.06, 0.4], [0.7, 0.38, -0.3], "#e0a8ff", {glow: true}), blk("spotC", "cap", [0.3, 0.06, 0.3], [0.1, 0.38, 0.7], "#9ad8ff", {glow: true}),
    blk("budA", "cap", [0.5, 0.4, 0.5], [-0.8, 0.5, -0.5], "#7a5ae0"), blk("budB", "cap", [0.4, 0.3, 0.4], [0.9, 0.46, 0.6], "#7a5ae0"),
    limb("armL", "body", [0.36, 1.3, 0.36], [-0.85, 0.4, 0], "#a898d0"), limb("armR", "body", [0.36, 1.3, 0.36], [0.85, 0.4, 0], "#a898d0"),
    limb("legL", "root", [0.5, 0.5, 0.5], [-0.4, 0.5, 0], "#a898d0"), limb("legR", "root", [0.5, 0.5, 0.5], [0.4, 0.5, 0], "#a898d0"),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = MYCORA, b = m.body, ph = m.stage ?? 1, p = a.ctx.player;
    if (prelude(a, {puffRgb: MYCORA_RGB})) return true;
    m.summonT = (m.summonT ?? T.summonEvery) - a.dt; m.volleyT = (m.volleyT ?? T.volleyEvery[0]) - a.dt; m.rainT = (m.rainT ?? T.rain) - a.dt;
    if (m.state === "volley") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { say(a, "foe_cast"); fan(a, T.volleyBolts, T.volleySpread, T.volleySpeed, T.volleyDamage, "spore_blue", eye(a, 0.8), 6); go(m, "recover", T.rest); }
    } else if (m.state === "crouch") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { go(m, "leap", 3); b.vy = T.stompUp; b.vx = -Math.sin(toP) * T.stompSpeed; b.vz = -Math.cos(toP) * T.stompSpeed; b.onGround = false; say(a, "foe_lunge"); }
    } else if (m.state === "leap") {
      if (b.onGround && m.timer < 2.7) {
        say(a, "foe_seal"); puff(a, MYCORA_RGB, 40, 5, 0.15, 1, 3, 0.05); ring(a, T.ringBolts, T.ringSpeed, 3, "spore_blue", Math.random() * 6);
        if (dist < T.stompShock && Math.abs(p.y - b.y) < 1.6) hurtPlayer(a, T.stompDamage, T.stompKnock, "mycora");
        summon(a, "mycelid", 2); go(m, "recover", T.rest * 1.5); m.stunned = T.rest * 1.5;
      }
    } else if (m.state === "recover") { steer(a, toP, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 0.2); }
    else {
      steer(a, toP, ph === 3 ? T.speed * 0.5 : T.speed);
      if (ph === 3 && m.rainT <= 0) { // spore rain: bolts fall from the cavern roof around the player
        m.rainT = T.rain; const x = p.x + (Math.random() - 0.5) * 2 * T.rainRadius, z = p.z + (Math.random() - 0.5) * 2 * T.rainRadius;
        a.mobs.hooks.shoot({x, y: p.y + 7, z, vx: 0, vy: -T.rainSpeed, vz: 0, damage: 3, kind: "spore_blue", gravity: 0, by: a.m.kind});
      }
      if (m.summonT <= 0) { m.summonT = T.summonEvery; summon(a, "sporedrifter", 2, 2.5); say(a, "foe_cast"); }
      if (m.timer <= 0) {
        if (ph >= 2 && dist < 10 && dist > 3 && b.onGround) { go(m, "crouch", T.stompCrouch); warn(m, T.stompCrouch); say(a, "foe_hiss"); }
        else if (m.volleyT <= 0 && sees(a, eye(a, 0.8))) { m.volleyT = T.volleyEvery[ph - 1]; go(m, "volley", T.volley); warn(m, T.volley); say(a, "foe_hiss"); }
      }
    }
    if (b.onGround && m.state !== "leap") { b.vx *= 0.8; b.vz *= 0.8; }
    return drive(a, {jump: 0});
  },
  hurt: (m, amount) => m.state === "transform" ? 0 : amount,
  anim(m, {P, set, swing, g}) {
    set("legL", swing * 0.5); set("legR", -swing * 0.5);
    const open = (m.stage ?? 1) === 3 ? 0.35 : m.state === "volley" ? bump(progress(m.timer, MYCORA.volley)) * 0.3 : 0;
    if (P.cap) P.cap.rotation.x = -open;
    set("armL", m.state === "volley" ? -2.2 : swing * 0.3); set("armR", m.state === "volley" ? -2.2 : -swing * 0.3);
    g.scale.y = m.state === "crouch" ? 0.75 : 1;
    if (P.cap) P.cap.scale.set(1 + Math.sin(m.age * 2) * 0.02, 1, 1 + Math.sin(m.age * 2) * 0.02);
  },
  death: (mobs, m) => breakSeal(mobs, m, "seal_spent"),
};

/* ============================== Geode Heart ============================== */
const HUE_KEYS = Object.keys(PRISM_COLOURS);
const HEART = {speed: 1.2, height: 2.4, volley: 0.9, bolts: 3, spread: 0.2, speed_bolt: 14, damage: 4, volleyEvery: [3.4, 2.8], shield: 4.5, shieldGap: 7, shieldTake: 0.15, hoppers: 3,
  stormEvery: 0.14, stormTurn: 0.5, stormLen: 3.2, stormDamage: 3, stormSpeed: 9, rest: 1.0};
const HEART_RGB = [0.8, 0.6, 1];
const geodeheart = {
  def: {name: "Geode Heart", boss: true, phaseMarks: PHASE_AT, icon: "mdi:heart-flash", seal: "seal_geode", spent: "seal_spent", size: [1.6, 1.8], health: 220, speed: HEART.speed, hostile: true, fly: true, light: 12, blood: HEART_RGB, cap: 1, weight: 0.02, tag: "geodeheart",
    drops: [["heart_prism", 1, 1, 1], ["agate_chip", 6, 10, 1], ["prism_eye", 1, 2, 1]],
    snd: {idle: "foe_chime", hurt: "foe_crack", die: "foe_crack"}},
  model: () => [
    blk("core", "root", [0.9, 1.1, 0.9], [0, 0.95, 0], "#e0d0ff", {glow: true, rot: [0, 0.78, 0]}), blk("coreB", "core", [0.7, 0.7, 0.7], [0, 0, 0], "#ffffff", {glow: true, rot: [0.78, 0, 0.78]}),
    blk("eye", "core", [0.44, 0.3, 0.06], [0, 0.04, -0.5], "#101018"), blk("iris", "eye", [0.2, 0.2, 0.04], [0, 0, -0.04], "#ffffff", {glow: true}),
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y], i) => stalk(`claw${i}`, "root", [0.3, 1.2, 0.3], [x * 0.7, 0.95 + (y < 0 ? -0.2 : 0.3), 0], "#5a4a78", {rot: [0, 0, -x * 0.9]})),
    ...HUE_KEYS.map((h, i) => blk(`orbit${i}`, "root", [0.22, 0.5, 0.22], [0, 0.95, 0], PRISM_COLOURS[h], {glow: true, rot: [0.3, 0, 0.3]})),
    blk("shell", "root", [1.7, 1.9, 1.7], [0, 0.95, 0], "#ffffff", {glow: true, hidden: true}),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = HEART, b = m.body, ph = m.stage ?? 1, p = a.ctx.player;
    m.hueT = (m.hueT ?? 0) + a.dt; m.hue = HUE_KEYS[Math.floor(m.hueT / 2.2) % HUE_KEYS.length];
    if (prelude(a, {puffRgb: HEART_RGB})) return true;
    m.shieldT = (m.shieldT ?? T.shieldGap) - a.dt; m.volleyT = (m.volleyT ?? T.volleyEvery[0]) - a.dt;
    steer(a, toP + (dist < 7 ? Math.PI : dist > 12 ? 0 : Math.PI / 2), T.speed * (ph === 3 ? 1.5 : 1), {fly: true, face: false}); a.face(toP);
    hover(a, p.y + T.height + Math.sin(m.age * 0.6) * 0.8);
    if (m.shield > 0) { m.shield -= a.dt; if (m.shield <= 0) { m.shield = 0; say(a, "foe_crack"); } }
    if (m.state === "volley") {
      steer(a, toP, 0, {fly: true, face: false});
      if (m.timer <= 0) { say(a, "foe_cast"); fan(a, T.bolts, T.spread, T.speed_bolt, T.damage, `prism_${m.hue}`, eye(a, 0.55)); go(m, "idle", T.rest); }
    } else if (m.state === "storm") {
      m.stormA = (m.stormA ?? 0) + a.dt * T.stormTurn * Math.PI * 2;
      m.stormT = (m.stormT ?? 0) - a.dt;
      if (m.stormT <= 0) { m.stormT = T.stormEvery; ring(a, 3, T.stormSpeed, T.stormDamage, `prism_${HUE_KEYS[Math.floor(m.stormA * 3) % 6]}`, m.stormA); }
      if (m.timer <= 0) go(m, "idle", T.rest);
    } else if (m.timer <= 0) {
      if (ph >= 2 && m.shieldT <= 0 && !m.shield) { m.shieldT = T.shieldGap; m.shield = T.shield; say(a, "foe_chime"); puff(a, HEART_RGB, 20, 3, 0.12, 0.8, 0, 0.5); summon(a, "shardhopper", T.hoppers, 3.5); }
      else if (ph === 3 && Math.random() < a.dt * 0.4) { go(m, "storm", T.stormLen); warn(m, 0.5); say(a, "foe_wail"); }
      else if (m.volleyT <= 0 && sees(a, eye(a, 0.55))) { m.volleyT = T.volleyEvery[Math.min(1, ph - 1)]; go(m, "volley", T.volley); warn(m, T.volley); say(a, "foe_chime"); }
    }
    return drive(a, {gravity: 0, drag: 0.8, jump: 0});
  },
  hurt: (m, amount) => m.state === "transform" ? 0 : m.shield > 0 ? amount * HEART.shieldTake : amount,
  anim(m, {P, g}) {
    HUE_KEYS.forEach((h, i) => {
      const o = P[`orbit${i}`]; if (!o) return;
      const t = m.age * (m.stage === 3 ? 2.2 : 1.3) + i / HUE_KEYS.length * Math.PI * 2, r = 1.25;
      o.position.set(Math.cos(t) * r, 0.95 + Math.sin(t * 1.7 + i) * 0.35, Math.sin(t) * r);
      o.scale.setScalar(m.hue === h ? 1.5 : 1);
    });
    if (P.shell) { P.shell.visible = m.shield > 0; P.shell.rotation.y = m.age; }
    if (P.core) P.core.rotation.y = 0.78 + m.age * 0.4;
    g.position.y += Math.sin(m.age * 1.6) * 0.1;
  },
  death: (mobs, m) => {
    const b = m.body;
    for (const h of HUE_KEYS) mobs.hooks.drop(`shard_${h}`, 2 + Math.floor(Math.random() * 2), b.x, b.y + 0.6, b.z);
    breakSeal(mobs, m, "seal_spent");
  },
};

export const BOSSES = {vesper, mycora, geodeheart};
