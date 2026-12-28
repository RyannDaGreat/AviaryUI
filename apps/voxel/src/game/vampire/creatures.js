/**
 * The vampires of the castle (owner msg 152): vampire_thrall (a ragged servant), vampire (a lunging biter that heals on what it drains) and vampire_lord
 * (the castle's master, a boss with a blood bolt and a swarm of bats). The castle's structure places them with spawn points (site.js).
 *
 * They all share one rule of light (fear.js): direct daylight burns them, a bright lamp scorches them, a nearby lamp makes them back away. They know it:
 * a vampire never steps from shade into sunlight (it waits at the shadow line and hisses), and none leaves the castle's grounds to chase you (place.js
 * GROUNDS). At night they may roam the grounds; at dawn they go back under a roof. A visitor who carries light and places lamps can shadow them with it.
 */
import {blocks} from "../blocks.js";
import {isWaterId} from "../animals.js";
import {burnsInDaylight, BURN_DAY, OPEN_SKY} from "../enemies/night.js";
import {blk, limb, inRange, touching, hurtPlayer, shootAtPlayer, puff, say, go, warn, steer, drive, wander, heading, hopTo, eye} from "../enemies/kit.js";
import {LIGHT, lightAt, feel, burnRate, escapeHeading} from "./fear.js";
import {onGrounds} from "./place.js";

/* ---------- the shared rule of light ---------- */

/** Seconds between two readings of the light round a vampire (a reading samples nine cells, so it is not done every frame). */
const SENSE_EVERY = 0.25;
/** Blocks out to which the way out of the light is looked for, and the number of headings looked at. */
const ESCAPE_STEP = 3, ESCAPE_HEADINGS = 8;
/** The cost (in light levels) of a sunlit cell when picking a way out: more than any lamp, so shade always beats a dark lit spot. */
const SUN_COST = 100;
/** A vampire backing away from a lamp or running for shade moves this much faster than it walks. */
const FLEE_BOOST = 1.5;
/** How far ahead (blocks) a vampire looks for sunlight before it steps. */
const LOOK_AHEAD = 1.6;
/** Chance per second of a hiss while it burns or waits at the shadow line, and the share of the burn it shows as smoke. */
const HISS_RATE = 1, SMOKE_RATE = 10;
const FLAME = [1, 0.55, 0.15], SMOKE = [0.3, 0.3, 0.3];

/** Query. Whether the cell at a world point is in direct daylight (what burns a vampire standing there): day, open sky. */
function sunlitAt(a, x, y, z) {
  return a.ctx.day >= BURN_DAY && a.mobs.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z)).sky >= OPEN_SKY;
}

/** Query. Whether the cell at a world point stops a body: a solid block that is not a liquid. */
const stopsBody = (a, x, y, z) => { const id = a.mobs.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); return id > 0 && blocks[id].solid && !blocks[id].liquid; };

/** Query. Whether a cell is free for a body to stand in (nothing solid at the knees and at the head). */
const openAt = (a, x, y, z) => !stopsBody(a, x, y + 0.5, z) && !stopsBody(a, x, y + 1.5, z);

/**
 * Query. How bad a place is for a vampire: its lamp light, plus SUN_COST when it is in direct daylight. The player's own lamp counts with its fall-off.
 * @returns {number}
 */
function costAt(a, x, y, z) {
  const p = a.ctx.player, head = y + 1.6, here = a.mobs.world.getLight(Math.floor(x), Math.floor(head), Math.floor(z));
  const held = a.ctx.lamp ? lightAt(a.ctx.lamp, Math.hypot(x - p.x, head - (p.y + 1.6), z - p.z)) : 0;
  return Math.max(here.block, held) + (sunlitAt(a, x, head, z) ? SUN_COST : 0);
}

/**
 * Command. Reads the light round a vampire and stores what it feels in `m.fear`: {feeling, escape, cornered}. `escape` is the heading to the least
 * bad place within ESCAPE_STEP blocks, null when nowhere is better (cornered).
 */
function sense(a) {
  const {m} = a, b = m.body, here = costAt(a, b.x, b.y, b.z), wet = isWaterId(a.mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z)));
  const sun = !wet && burnsInDaylight({day: a.ctx.day, sky: a.mobs.world.getLight(Math.floor(b.x), Math.floor(b.y + b.h - 0.2), Math.floor(b.z)).sky, wet: false, hat: false});
  const lit = here % SUN_COST, feeling = feel({sun, lit});
  if (feeling === "none") { m.fear = {feeling, escape: null, cornered: false}; return; }
  const samples = [];
  for (let i = 0; i < ESCAPE_HEADINGS; i++) {
    const yaw = i * 2 * Math.PI / ESCAPE_HEADINGS, x = b.x - Math.sin(yaw) * ESCAPE_STEP, z = b.z - Math.cos(yaw) * ESCAPE_STEP;
    if (openAt(a, x, b.y, z)) samples.push({heading: yaw, cost: costAt(a, x, b.y, z)});
  }
  const escape = escapeHeading(samples, here);
  m.fear = {feeling, escape, cornered: escape === null};
}

/** Command. Burns the vampire for what it feels (smoke, flame, hiss), and kills it when its health runs out. @returns {boolean} true when it died */
function burn(a, T) {
  const {m, dt} = a, b = m.body, rate = burnRate(m.fear.feeling, m.fear.cornered) * (m.fear.feeling === "sun" ? T.sunScale : T.lampScale);
  m.burning = rate > 0;
  if (!m.burning) return false;
  m.health -= rate * dt;
  if (Math.random() < dt * SMOKE_RATE) a.mobs.hooks.particles.add([b.x + (Math.random() - 0.5) * 0.4, b.y + Math.random() * b.h, b.z + (Math.random() - 0.5) * 0.4], [0, 1.4, 0], Math.random() < 0.6 ? FLAME : SMOKE, 0.09, 0.7, -0.5);
  if (Math.random() < dt * HISS_RATE) say(a, "foe_hiss", 0.5);
  if (m.health <= 0) { a.mobs.kill(m); return true; }
  return false;
}

/** Query. Whether a place frightens a vampire: direct daylight, or lamp light of the "shy" level and above. */
const scaryAt = (a, x, y, z) => costAt(a, x, y, z) >= Math.min(SUN_COST, LIGHT.shy);

/**
 * Command. Walks along a heading, but never from the dark into the light it fears: a vampire that would step into sunlight or a lamp's glow stops at the
 * shadow line and hisses (so a lit circle round a visitor holds it off, and it cannot leap from outside the circle: it does not start a leap it did not walk to).
 * @returns {boolean} whether it walked
 */
function stride(a, yaw, speed) {
  const b = a.m.body, ax = b.x - Math.sin(yaw) * LOOK_AHEAD, az = b.z - Math.cos(yaw) * LOOK_AHEAD;
  if (speed > 0 && scaryAt(a, ax, b.y, az) && !scaryAt(a, b.x, b.y, b.z)) {
    steer(a, yaw, 0, {face: false}); a.m.waiting = true;
    if (Math.random() < a.dt * HISS_RATE * 0.5) say(a, "foe_hiss", 0.5);
    return false;
  }
  a.m.waiting = false;
  steer(a, yaw, speed);
  return true;
}

/** Command. The fear half of every vampire's turn. @returns {boolean} true when the turn is spent (it died, or it is fleeing the light) */
function afraid(a, T) {
  const {m, dt} = a;
  m.senseT = (m.senseT ?? 0) - dt;
  if (m.senseT <= 0) { m.senseT = SENSE_EVERY; sense(a); }
  if (!m.fear) return false;
  if (burn(a, T)) return true;
  if (m.fear.feeling === "none") return false;
  steer(a, m.fear.escape ?? heading(m.body.x - a.ctx.player.x, m.body.z - a.ctx.player.z), T.speed * FLEE_BOOST);
  go(m, "idle", 0.2);
  drive(a, {jump: 0});
  return true;
}

/**
 * Command. Where a vampire goes when it is not hunting: back toward its post when it strayed, else a slow walk round it. It never walks into sunlight.
 */
function roam(a, T) {
  const {m} = a, b = m.body, away = Math.hypot(b.x - m.home[0], b.z - m.home[1]);
  if (m.state === "chase" || m.state === "windup" || m.state === "lunge" || m.state === "recover") go(m, "idle", 1);
  if (away > T.roam) stride(a, heading(m.home[0] - b.x, m.home[1] - b.z), T.speed * 0.6);
  else {
    wander(a, T.roam, 0, [2, 4]);
    stride(a, m.dir, m.state === "walk" ? T.speed * 0.35 : 0);
    if (m.waiting) m.timer = 0; // turn to a new heading at the shadow line
  }
}

/** Query. Whether this vampire may hunt the player: alive, not one of them (a cursed player, vampire/curse.js), on the castle's grounds, close enough or hit. */
const hunts = (a, T) => !a.ctx.player.dead && !a.ctx.player.vampire && onGrounds(a.ctx.player.x, a.ctx.player.z) && (inRange(a, T.sight) || a.m.provoked > 0);

/* ---------- looks ---------- */

/** Pure function. A model's parts grown by a factor (sizes, pivots and offsets), for the taller Lord. @example grow([{size: [1, 2, 1], pivot: [0, 1, 0], offset: [0, 0, 0]}], 2)[0].size // [2, 4, 2] */
const grow = (parts, k) => parts.map(p => ({...p, size: p.size.map(v => v * k), pivot: p.pivot.map(v => v * k), offset: p.offset.map(v => v * k)}));

/** A vampire's parts from its colours: pale skin, coat, a cape with a red lining, glowing eyes and two fangs. */
const model = ({skin, coat, cloak, lining, hair, crown = false}) => [
  limb("legL", "root", [0.24, 0.8, 0.26], [-0.13, 0.82, 0], "#1c1822"), limb("legR", "root", [0.24, 0.8, 0.26], [0.13, 0.82, 0], "#1c1822"),
  blk("body", "root", [0.56, 0.7, 0.32], [0, 1.2, 0], coat), blk("shirt", "body", [0.2, 0.5, 0.02], [0, 0.05, -0.17], "#ddd4d4"), blk("belt", "body", [0.58, 0.08, 0.34], [0, -0.3, 0], "#101014"),
  blk("cape", "body", [0.66, 1.1, 0.06], [0, -0.15, 0.2], cloak), blk("capeIn", "cape", [0.6, 1.0, 0.02], [0, 0, -0.04], lining), blk("collar", "body", [0.68, 0.34, 0.1], [0, 0.4, 0.2], cloak),
  limb("armL", "body", [0.18, 0.7, 0.2], [-0.37, 0.3, 0], coat), blk("handL", "armL", [0.16, 0.14, 0.18], [0, -0.7, 0], skin),
  limb("armR", "body", [0.18, 0.7, 0.2], [0.37, 0.3, 0], coat), blk("handR", "armR", [0.16, 0.14, 0.18], [0, -0.7, 0], skin),
  blk("head", "body", [0.44, 0.46, 0.44], [0, 0.6, 0], skin), blk("hair", "head", [0.46, 0.14, 0.46], [0, 0.22, 0.02], hair), blk("widow", "head", [0.14, 0.1, 0.04], [0, 0.2, -0.22], hair),
  blk("eyeL", "head", [0.1, 0.06, 0.03], [-0.1, 0.04, -0.225], "#ff2a2a", {glow: true}), blk("eyeR", "head", [0.1, 0.06, 0.03], [0.1, 0.04, -0.225], "#ff2a2a", {glow: true}),
  blk("fangL", "head", [0.04, 0.1, 0.03], [-0.06, -0.15, -0.225], "#f6f0ea"), blk("fangR", "head", [0.04, 0.1, 0.03], [0.06, -0.15, -0.225], "#f6f0ea"),
  ...(crown ? [blk("crown", "head", [0.5, 0.12, 0.5], [0, 0.3, 0], "#c8a455"), blk("jewel", "crown", [0.1, 0.1, 0.04], [0, 0.02, -0.26], "#ff2a4a", {glow: true})] : []),
];
const LOOKS = {
  thrall: {skin: "#a8b0a0", coat: "#4a4440", cloak: "#2e2a2c", lining: "#4a2a2c", hair: "#3a3636"},
  vampire: {skin: "#e0d6d6", coat: "#26202c", cloak: "#16121c", lining: "#8a1226", hair: "#0e0c12"},
  lord: {skin: "#eae0e4", coat: "#2a1820", cloak: "#120c14", lining: "#b0142e", hair: "#d8d4dc", crown: true},
};

/** Pure function. The pose shared by all three: legs swing, arms hang or reach, the cape lifts a little when it moves. */
function pose(m, {set, swing, g}, reach) {
  const up = m.state === "windup" ? -2.5 : m.state === "lunge" ? -1.6 : 0;
  set("legL", swing * 0.7); set("legR", -swing * 0.7);
  set("armL", up || (reach ? 1.2 : 0.1) - swing * 0.4, 0, 0.1); set("armR", up || (reach ? 1.2 : 0.1) + swing * 0.4, 0, -0.1);
  set("cape", 0.12 + Math.min(0.5, m.speedNow * 0.12));
  if (m.burning) g.rotation.z = Math.sin(m.age * 30) * 0.08;
}

/* ---------- the thrall: a ragged servant. Slow, weak, three swipes in a row ---------- */
const THRALL = {sight: 15, roam: 10, speed: 1.4, swingRange: 1.5, windup: 0.7, damage: 3, knock: 3, every: 1.4, sunScale: 1.4, lampScale: 1.4};
const thrall = {
  def: {name: "Vampire Thrall", size: [0.6, 1.8], health: 14, speed: THRALL.speed, hostile: true, cap: 8, blood: [0.5, 0.1, 0.12], tag: "vampire_thrall",
    note: "A servant the vampires made. Weak, comes in numbers. Burns in daylight.",
    drops: [["bone", 1, 2, 1], ["hide", 1, 1, 0.4], ["vampire_fang", 1, 1, 0.15]], snd: {idle: "cr_undead_call", hurt: "cr_undead_hurt", die: "cr_undead_die"}},
  model: () => model(LOOKS.thrall),
  ai(a) {
    const {m, toP} = a, T = THRALL;
    if (afraid(a, T)) return true;
    if (m.state === "windup") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { if (touching(a, T.swingRange)) { hurtPlayer(a, T.damage, T.knock, "vampire_thrall"); say(a, "cr_undead_attack"); } go(m, "recover", T.every); }
    } else if (hunts(a, T)) {
      if (m.state !== "chase" && m.state !== "recover") go(m, "chase", 0);
      if (m.state === "recover" && m.timer <= 0) go(m, "chase", 0);
      if (stride(a, toP, m.state === "recover" ? 0 : T.speed) && touching(a, T.swingRange) && m.state === "chase") { go(m, "windup", T.windup); warn(m, T.windup); }
      a.idleSound(5);
    } else { roam(a, T); a.idleSound(9); }
    return drive(a);
  },
  anim: (m, c) => pose(m, c, true),
};

/* ---------- the vampire: a biter. It crouches (the tell), leaps and bites; what it drains heals it. It rests after a bite, and a lamp keeps it off ---------- */
const VAMPIRE = {sight: 20, roam: 14, speed: 2.4, leapRange: 5.5, windup: 0.55, leapSpeed: 8.5, leapUp: 4.5, leapTime: 0.6, biteRange: 1.5, damage: 5, knock: 5, rest: 1.6, drain: 1, sunScale: 1, lampScale: 1};
const vampire = {
  def: {name: "Vampire", size: [0.6, 1.9], health: 28, speed: VAMPIRE.speed, hostile: true, cap: 6, blood: [0.55, 0.05, 0.1], tag: "vampire",
    note: "Fears sun and lamps. Leaps, and heals on every bite.",
    drops: [["vampire_fang", 1, 2, 0.7], ["bone", 1, 3, 1], ["gnome_coin", 2, 6, 0.5]], snd: {idle: "foe_hiss", hurt: "cr_undead_hurt", die: "foe_die"}},
  model: () => model(LOOKS.vampire),
  ai(a) {
    const {m, toP} = a, T = VAMPIRE, b = m.body;
    if (afraid(a, T)) return true;
    if (m.state === "windup") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) { hopTo(m, toP, T.leapSpeed, T.leapUp); go(m, "lunge", T.leapTime); say(a, "foe_lunge"); m.bitten = false; }
    } else if (m.state === "lunge") {
      if (!m.bitten && touching(a, T.biteRange, 1.8)) { m.bitten = true; hurtPlayer(a, T.damage, T.knock, "vampire"); m.health = Math.min(m.def.health, m.health + T.damage * T.drain); puff(a, [0.7, 0.05, 0.1], 8, 1.5, 0.08, 0.6, -0.5); say(a, "cr_undead_attack"); }
      if (m.timer <= 0 || (b.onGround && m.timer < T.leapTime - 0.15)) go(m, "recover", T.rest);
    } else if (hunts(a, T)) {
      if (m.state === "recover") { stride(a, heading(b.x - a.ctx.player.x, b.z - a.ctx.player.z), T.speed * 0.5); if (m.timer <= 0) go(m, "chase", 0); }
      else {
        if (m.state !== "chase") go(m, "chase", 0);
        const moved = stride(a, toP, T.speed);
        if (a.dist < T.leapRange && a.dist > T.biteRange && moved && b.onGround) { go(m, "windup", T.windup); warn(m, T.windup); say(a, "foe_hiss", 0.7); }
      }
      a.idleSound(6);
    } else { roam(a, T); a.idleSound(10); }
    return drive(a, {jump: 0, step: 1.05});
  },
  anim: (m, c) => { pose(m, c, m.state === "chase"); if (m.state === "windup") c.set("body", 0.5); },
};

/* ---------- the Lord: the castle's master. A vampire's bite, a volley of blood bolts at range, and when half dead a swarm of bats ---------- */
const LORD = {...VAMPIRE, sight: 26, roam: 6, speed: 2.6, damage: 8, rest: 1.2, drain: 1.5, sunScale: 1, lampScale: 0.5,
  boltRange: [7, 20], boltWindup: 0.8, boltEvery: 6, boltSpeed: 12, boltDamage: 5, bolts: 3, spread: 2, batsAt: 0.5, bats: 3, batRadius: 3};
const BLOOD_BOLT_LOOK = "ember";
const lord = {
  def: {name: "Vampire Lord", size: [0.75, 2.3], health: 90, speed: LORD.speed, hostile: true, boss: true, phaseMarks: [LORD.batsAt], icon: "mdi:bat", cap: 1, blood: [0.6, 0.02, 0.08], tag: "vampire_lord",
    note: "Master of the castle, asleep in the crypt. Bring much light.",
    drops: [["vampire_fang", 2, 3, 1], ["gnome_coin", 10, 24, 1], ["lumen_pearl", 1, 1, 0.5]], snd: {idle: "foe_wail", hurt: "foe_hurt", die: "foe_roar"}},
  model: () => grow(model(LOOKS.lord), 1.2),
  ai(a) {
    const {m, toP} = a, T = LORD, b = m.body;
    if (afraid(a, T)) return true;
    m.cool = Math.max(0, (m.cool ?? 0) - a.dt);
    if (!m.swarmed && m.health < m.def.health * T.batsAt && hunts(a, T)) { // half dead: a swarm of bats, once
      m.swarmed = true; say(a, "foe_roar");
      for (let i = 0; i < T.bats; i++) { const t = Math.random() * Math.PI * 2; a.mobs.spawn("gloombat", b.x + Math.cos(t) * T.batRadius, b.y + 1.5, b.z + Math.sin(t) * T.batRadius, {home: [b.x, b.z]}); }
    }
    if (m.state === "windup") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) { hopTo(m, toP, T.leapSpeed, T.leapUp); go(m, "lunge", T.leapTime); say(a, "foe_lunge"); m.bitten = false; }
    } else if (m.state === "bolt") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) {
        for (let i = 0; i < T.bolts; i++) shootAtPlayer(a, {from: eye(a, 0.8), speed: T.boltSpeed, damage: T.boltDamage, look: BLOOD_BOLT_LOOK, spread: [(i - 1) * T.spread, 0, (i - 1) * T.spread]});
        say(a, "foe_cast"); m.cool = T.boltEvery; go(m, "recover", T.rest);
      }
    } else if (m.state === "lunge") {
      if (!m.bitten && touching(a, T.biteRange, 1.8)) { m.bitten = true; hurtPlayer(a, T.damage, T.knock, "vampire_lord"); m.health = Math.min(m.def.health, m.health + T.damage * T.drain); puff(a, [0.7, 0.05, 0.1], 10, 1.6, 0.09, 0.6, -0.5); say(a, "cr_undead_attack"); }
      if (m.timer <= 0 || (b.onGround && m.timer < T.leapTime - 0.15)) go(m, "recover", T.rest);
    } else if (hunts(a, T)) {
      if (m.state === "recover") { stride(a, heading(b.x - a.ctx.player.x, b.z - a.ctx.player.z), T.speed * 0.4); if (m.timer <= 0) go(m, "chase", 0); }
      else {
        if (m.state !== "chase") go(m, "chase", 0);
        const moved = stride(a, toP, T.speed);
        if (a.dist < T.leapRange && a.dist > T.biteRange && moved && b.onGround) { go(m, "windup", T.windup); warn(m, T.windup); say(a, "foe_hiss", 0.8); }
        else if (m.cool <= 0 && a.dist > T.boltRange[0] && a.dist < T.boltRange[1]) { go(m, "bolt", T.boltWindup); warn(m, T.boltWindup); say(a, "foe_wail"); }
      }
      a.idleSound(5);
    } else { roam(a, T); a.idleSound(12); }
    return drive(a, {jump: 0, step: 1.05});
  },
  anim: (m, c) => { pose(m, c, m.state === "chase"); if (m.state === "windup") c.set("body", 0.5); if (m.state === "bolt") { c.set("armL", -2.7); c.set("armR", -2.7); } },
};

export const VAMPIRE_ENEMIES = {vampire_thrall: thrall, vampire, vampire_lord: lord};
/** The numbers of the three, for the test (tests/vampire.mjs). */
export const VAMPIRE_STATS = {thrall: THRALL, vampire: VAMPIRE, lord: LORD};
