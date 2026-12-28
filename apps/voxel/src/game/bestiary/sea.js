/**
 * Sea life of the bestiary (agents/plans/bestiary.md, kinds 10-15): whale, manta ray, sea turtle, jellyfish, reef shark and crab. Each has
 * one habit you notice: the whale surfaces and blows a spout, the mantas fly through the water as a school and leap at dusk, the turtle
 * paddles slowly and crawls up the beach, the jellyfish glows brighter as you come near (its tell) and stings only on touch, the shark
 * circles with its fin above the water, bumps you once, then lunges on the next pass if you stay in deep water, the crab walks sideways and
 * raises its claws before it snaps; squid swim in pulses and squirt ink when hit; dolphins leap from the waves in pods and swim beside you.
 */
import {clamp} from "../noise.js";
import {limb, deco, blk, stalk, entry, grazer, swimmer, go, steer, drive, say, hover, warn, touching, hurtPlayer, power, wet, heading, puff, pair, glowLevel} from "./kit.js";
import {move} from "./schema.js";
import {BIOME} from "../biomes.js";

const SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"}, SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};

/** Query. Whether the player is in water (their chest cell). */
export const playerWet = a => { const p = a.ctx.player; return wet(a.mobs.world, p.x, p.y + 0.8, p.z); };
/** Query. Blocks of water above a point (0 when it is at the surface or out of the water). */
function depthAt(a, x, y, z) { let d = 0; while (d < 40 && wet(a.mobs.world, x, y + d + 1, z)) d++; return d; }
/** Query. Blocks of water under a point down to the floor (the depth a swimmer has under it). */
function waterBelow(a, x, y, z) { let d = 0; while (d < 40 && wet(a.mobs.world, x, y - d - 1, z)) d++; return d; }

/* ---------- 10. whale ---------- */
const WHALE = "#5a6a7c", WHALE_BELLY = "#c8d0d6", WHALE_DARK = "#3e4a58";
/** Whale: seconds between trips to the surface, seconds it stays up, the spout's particles. */
const BLOW = {every: [18, 14], stay: 4, puffs: 26};
const whale = entry("whale", {
  def: {name: "Whale", note: "Sings in deep water and blows a spout at the surface.", habitat: [[BIOME.BAY, "water", 1]], deep: 8, herd: [1, 2], size: [3, 2.4], health: 140, speed: 1.6, cap: 2, water: true, swim: true, weight: 0.05, blood: [0.6, 0.2, 0.25],
    drops: [["chop", 6, 10, 1], ["bone", 2, 4, 1]], snd: {idle: "bst_whale_song", ...SND_BIG},
    buddy: {element: "water", rarity: 4, catch: 0.15, size: "huge", moves: [move("tail_slap", "Tail Slap", "water", 7, "melee"), move("spout", "Spout", "water", 4, "area")]}},
  model: () => [
    blk("body", "root", [2.6, 2.1, 4.6], [0, 1.2, 0], WHALE),
    deco("belly", "body", [2.2, 0.5, 4.4], [0, -0.85, -0.1], WHALE_BELLY),
    deco("head", "body", [2.4, 1.8, 2.6], [0, -0.05, -3.5], WHALE),
    deco("jaw", "body", [2.2, 0.55, 2.4], [0, -0.85, -3.4], WHALE_BELLY),
    ...[-0.75, -0.25, 0.25, 0.75].map((x, i) => deco(`pleat${i}`, "body", [0.1, 0.12, 3.6], [x, -1.12, -2.6], "#9aa4ae")),
    deco("brow", "body", [1.6, 0.3, 1.2], [0, 0.95, -2.8], WHALE_DARK), deco("blowhole", "body", [0.3, 0.06, 0.2], [0, 1.1, -2.4], "#1a2028"),
    deco("dorsal", "body", [0.2, 0.45, 0.8], [0, 1.25, 1.4], WHALE_DARK),
    ...pair("eye", "body", [0.06, 0.2, 0.2], [1.21, -0.35, -3.9], "#10141a"),
    limb("finL", "body", [0.18, 1.6, 0.6], [-1.3, -0.5, -1.4], WHALE_DARK, {rot: [0, 0, -1.1]}), limb("finR", "body", [0.18, 1.6, 0.6], [1.3, -0.5, -1.4], WHALE_DARK, {rot: [0, 0, 1.1]}),
    blk("tail1", "body", [1.6, 1.3, 2.2], [0, 0.1, 3.4], WHALE),
    blk("tail2", "tail1", [0.9, 0.8, 1.8], [0, 0, 2], WHALE_DARK),
    deco("flukes", "tail2", [3.2, 0.2, 1.1], [0, 0, 1.1], WHALE_DARK), deco("notch", "tail2", [0.3, 0.22, 0.5], [0, 0, 1.45], WHALE),
  ],
  ai(a) {
    const {m, dt} = a, b = m.body;
    if (!a.water) return swimmer(a, {speed: 0, roam: 0, depth: [0, 0], turn: 1});
    m.bst.blowT = (m.bst.blowT ?? BLOW.every[0] * Math.random()) - dt;
    if (m.state === "surface") {
      steer(a, m.dir, 1.2, {fly: true});
      hover(a, b.y + depthAt(a, b.x, b.y + b.h, b.z) - 0.6, {gain: 1, max: 1}); // the back breaks the surface
      if (!m.bst.blown && depthAt(a, b.x, b.y + b.h, b.z) < 1) { m.bst.blown = true; say(a, "bst_whale_spout"); puff(a, [0.92, 0.96, 1], BLOW.puffs, 3.2, 0.16, 1.2, 2, 1.05); }
      if (m.timer <= 0) { go(m, "walk", 2); m.bst.blowT = BLOW.every[0] + Math.random() * BLOW.every[1]; }
      return drive(a, {gravity: 0, jump: 0, drag: 0.5});
    }
    if (m.bst.blowT <= 0) { go(m, "surface", BLOW.stay + 4); m.bst.blown = false; }
    return swimmer(a, {speed: 1.6, roam: 40, depth: [2, 7], turn: 6});
  },
  anim(m, {set}) {
    const beat = Math.sin(m.age * 1.4 + m.id);
    set("tail1", beat * 0.16); set("tail2", beat * 0.3);
    set("finL", 0, 0, -1.1 + Math.sin(m.age * 0.9) * 0.15); set("finR", 0, 0, 1.1 - Math.sin(m.age * 0.9) * 0.15);
  },
});

/* ---------- 11. manta ray ---------- */
const MANTA = "#2c3440", MANTA_BELLY = "#e8ecee";
/** Manta: a leap from the surface at dusk: the share of a second it may start one, the jump speed. */
const LEAP = {chance: 0.04, up: 7};
const manta = entry("manta", {
  def: {name: "Manta Ray", note: "Glides through the bay in schools; leaps at dusk.", habitat: [[BIOME.BAY, "water", 2]], deep: 4, herd: [3, 5], size: [1.6, 0.4], health: 18, speed: 2.4, cap: 8, water: true, swim: true, blood: [0.5, 0.2, 0.3],
    drops: [["chop", 1, 2, 1]], snd: {idle: "bst_manta_splash", ...SND_SMALL},
    buddy: {element: "water", rarity: 2, catch: 0.4, size: "large", moves: [move("wing_glide", "Wing Glide", "air", 3, "melee"), move("splash", "Splash", "water", 2, "area")]}},
  model: () => [
    blk("body", "root", [1.0, 0.3, 1.4], [0, 0.2, 0], MANTA),
    deco("bellyM", "body", [0.9, 0.06, 1.2], [0, -0.17, 0], MANTA_BELLY),
    ...pair("horn", "body", [0.14, 0.12, 0.5], [0.36, 0, -0.85], MANTA),
    ...pair("eyeM", "body", [0.06, 0.08, 0.08], [0.5, 0.08, -0.55], "#0c0e10"),
    limb("wingL", "body", [0.12, 1.4, 1.0], [-0.5, 0, 0.1], MANTA, {rot: [0, 0, -1.57]}), limb("wingR", "body", [0.12, 1.4, 1.0], [0.5, 0, 0.1], MANTA, {rot: [0, 0, 1.57]}),
    deco("wingTipL", "wingL", [0.1, 0.4, 0.5], [0, -0.85, 0.2], MANTA), deco("wingTipR", "wingR", [0.1, 0.4, 0.5], [0, -0.85, 0.2], MANTA),
    blk("tail", "body", [0.06, 0.06, 1.2], [0, 0, 1.2], MANTA),
  ],
  ai(a) {
    const {m, ctx} = a, b = m.body;
    if (m.state === "leap") { if (a.water && b.vy < 0) go(m, "walk", 1); return drive(a, {jump: 0}); }
    const dusk = ctx.timeOfDay > 0.44 && ctx.timeOfDay < 0.52;
    if (a.water && dusk && depthAt(a, b.x, b.y, b.z) < 1 && Math.random() < LEAP.chance * a.dt) { b.vy = LEAP.up; go(m, "leap", 2); say(a, "bst_manta_splash"); return drive(a, {jump: 0}); }
    return swimmer(a, {speed: 2.4, roam: 24, depth: [0.6, 4], turn: 3, surface: dusk});
  },
  anim(m, {set, g}) {
    const flap = Math.sin(m.age * 3 + m.id * 0.7) * 0.45;
    set("wingL", 0, 0, -1.57 - flap); set("wingR", 0, 0, 1.57 + flap);
    set("tail", Math.sin(m.age * 2) * 0.1);
    g.rotation.x = m.state === "leap" ? clamp(m.body.vy * 0.1, -0.6, 0.6) : 0;
  },
});

/* ---------- 12. sea turtle ---------- */
const SHELL = "#6a7a3a", SHELL_DARK = "#4a5628", SHELL_EDGE = "#c8b070", SKIN = "#8aa070";
const turtle = entry("turtle", {
  def: {name: "Sea Turtle", note: "Paddles slowly in the bay and crawls up the beach.", habitat: [[BIOME.BAY, "shallow", 2], [BIOME.BAY, "water", 1]], herd: [1, 2], size: [0.9, 0.5], health: 20, speed: 0.9, cap: 4, swim: true, weight: 0.3, blood: [0.6, 0.4, 0.3],
    drops: [["chop", 1, 2, 1]], snd: {idle: "bst_turtle_huff", ...SND_SMALL},
    buddy: {element: "water", rarity: 2, catch: 0.45, size: "small", moves: [move("shell_bash", "Shell Bash", "stone", 3, "melee"), move("withdraw", "Withdraw", "stone", 0, "buff")]}},
  model: () => [
    blk("shell", "root", [0.9, 0.22, 1.05], [0, 0.26, 0], SHELL_EDGE),
    deco("dome", "shell", [0.72, 0.2, 0.86], [0, 0.18, 0], SHELL), deco("cap", "shell", [0.46, 0.08, 0.56], [0, 0.31, 0], SHELL_DARK),
    ...[[-0.2, -0.22], [0.2, -0.22], [-0.2, 0.18], [0.2, 0.18]].map(([x, z], i) => deco(`plate${i}`, "shell", [0.18, 0.04, 0.2], [x, 0.29, z], SHELL_DARK)),
    deco("belly", "shell", [0.8, 0.06, 0.95], [0, -0.13, 0], "#e0d4a0"),
    blk("head", "shell", [0.26, 0.22, 0.3], [0, 0.02, -0.62], SKIN), ...pair("eyeT", "head", [0.04, 0.05, 0.05], [0.12, 0.04, -0.06], "#141410"),
    deco("beakT", "head", [0.16, 0.08, 0.06], [0, -0.04, -0.16], "#5a6040"),
    limb("finFL", "shell", [0.12, 0.62, 0.24], [-0.44, 0, -0.28], SKIN, {rot: [0, 0, -1.3]}), limb("finFR", "shell", [0.12, 0.62, 0.24], [0.44, 0, -0.28], SKIN, {rot: [0, 0, 1.3]}),
    limb("finBL", "shell", [0.1, 0.32, 0.2], [-0.36, -0.02, 0.4], SKIN, {rot: [0, 0, -1.2]}), limb("finBR", "shell", [0.1, 0.32, 0.2], [0.36, -0.02, 0.4], SKIN, {rot: [0, 0, 1.2]}),
  ],
  ai(a) {
    if (a.water) return swimmer(a, {speed: 1.1, roam: 14, depth: [0.5, 3], turn: 5});
    return grazer(a, {shy: 3, roam: 5, stroll: 0.35, run: 0.7, rest: [3, 6], zigzag: 0, call: 25});
  },
  anim(m, {set}) {
    const swim = Math.sin(m.age * (m.speedNow > 0.2 ? 2.2 : 0.8) + m.id);
    set("finFL", swim * 0.5, 0, -1.3 - swim * 0.3); set("finFR", -swim * 0.5, 0, 1.3 + swim * 0.3);
    set("finBL", 0, 0, -1.2 + swim * 0.15); set("finBR", 0, 0, 1.2 - swim * 0.15);
    set("head", 0, Math.sin(m.age * 0.5 + m.id) * 0.3);
  },
});

/* ---------- 13. jellyfish ---------- */
/** Jellyfish: the glow grows from `far` to full as the player comes within `near`; a touch stings (once per `every` s) after the bell flares. */
const JELLY = {near: 5, far: 0.45, touch: 1.1, damage: 2, every: 1.6, flare: 0.6};
const jellyfish = entry("jellyfish", {
  def: {name: "Jellyfish", note: "Drifts at night and glows brighter as you come near.", habitat: [[BIOME.BAY, "water", 3]], when: "night", herd: [3, 6], size: [0.6, 0.9], health: 4, speed: 0.4, cap: 10, water: true, swim: true, blood: [0.6, 0.5, 0.9],
    drops: [["jelly", 1, 2, 1]], snd: {idle: "bst_jelly_hum", ...SND_SMALL},
    buddy: {element: "electric", rarity: 2, catch: 0.5, size: "small", moves: [move("sting", "Sting", "electric", 3, "melee"), move("glow_pulse", "Glow Pulse", "electric", 2, "area")]}},
  variant: hue => ({hue: hue ?? ["p", "b", "o"][Math.floor(Math.random() * 3)]}),
  model: ({hue}) => {
    const c = {p: ["#f08ad8", "#c058b8"], b: ["#7ad0ff", "#3a8ad8"], o: ["#ffb070", "#d87a30"]}[hue ?? "p"];
    return [
      blk("bell", "root", [0.6, 0.36, 0.6], [0, 0.68, 0], c[0], {glow: true}),
      deco("bellTop", "bell", [0.4, 0.14, 0.4], [0, 0.24, 0], c[0], {glow: true}),
      deco("rim", "bell", [0.66, 0.06, 0.66], [0, -0.18, 0], c[1], {glow: true}),
      ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z], i) => limb(`strand${i}`, "bell", [0.04, 0.6, 0.04], [x, -0.18, z], c[1], {glow: true})),
      limb("arms", "bell", [0.14, 0.4, 0.14], [0, -0.18, 0], c[0], {glow: true}),
    ];
  },
  ai(a) {
    const {m} = a, b = m.body;
    m.bst.glow = clamp(1 - (a.dist - 1) / JELLY.near, JELLY.far, 1); // brighter as you come near: the tell
    if (m.state === "flare") {
      steer(a, m.dir, 0, {fly: true});
      if (m.timer <= 0) { if (touching(a, JELLY.touch, 1.2)) { hurtPlayer(a, JELLY.damage * power(m), 1, "jellyfish"); say(a, "bst_jelly_zap"); } go(m, "walk", JELLY.every); }
      return drive(a, {gravity: 0, jump: 0, drag: 2});
    }
    if (m.state !== "flare" && m.timer <= 0 && touching(a, JELLY.touch, 1.2)) { go(m, "flare", JELLY.flare); warn(m, JELLY.flare); return drive(a, {gravity: 0, jump: 0, drag: 2}); }
    if (!a.water) return swimmer(a, {speed: 0, roam: 0, depth: [0, 0], turn: 1});
    const up = Math.sin(m.age * 1.6 + m.id) > 0.6; // pulses up, sinks between
    if (up) b.vy += a.dt * 2.4;
    steer(a, m.dir + Math.sin(m.age * 0.2 + m.id) * 0.5, JELLY.far, {fly: true});
    hover(a, (m.bst.homeY ??= b.y) + Math.sin(m.age * 0.3 + m.id) * 0.8, {gain: 0.3, max: 0.4});
    a.idleSound(20);
    return drive(a, {gravity: 0.4, jump: 0, drag: 1.5});
  },
  anim(m, {set, P}) {
    const pulse = Math.sin(m.age * 1.6 + m.id);
    P.bell.scale.set(1 + pulse * 0.12, 1 - pulse * 0.15, 1 + pulse * 0.12);
    for (let i = 0; i < 4; i++) set(`strand${i}`, Math.sin(m.age * 1.6 + m.id + i) * 0.25, 0, Math.cos(m.age * 1.3 + i) * 0.2);
    set("arms", Math.sin(m.age * 1.1) * 0.15);
    const k = m.state === "flare" ? 1.6 : (m.bst.glow ?? JELLY.far);
    glowLevel(m, k);
  },
});

/* ---------- 14. reef shark ---------- */
const SHARK = "#6a7684", SHARK_BELLY = "#dde2e6";
/** Shark: it notices a swimmer within `notice` blocks in water at least `deep` deep; circles at `ring` blocks; a pass bumps (no damage),
 *  the next pass is a lunge after a `tell` s wind-up (the jaw opens, the body blinks); then it swims off for `rest` s. */
const SHARK_RULE = {notice: 14, deep: 3, ring: 5, circle: 3.2, pass: 7, tell: 0.8, lunge: 9, damage: 5, knock: 4, rest: 5};
const shark = entry("shark", {
  def: {name: "Reef Shark", note: "Circles swimmers in deep water, bumps once, then bites.", habitat: [[BIOME.BAY, "water", 1]], deep: 5, herd: [1, 2], size: [0.8, 0.8], health: 26, speed: 2.6, cap: 3, danger: 1, water: true, swim: true, blood: [0.7, 0.15, 0.2],
    drops: [["chop", 2, 3, 1], ["bone", 1, 1, 0.5]], snd: {idle: "bst_shark_swish", ...SND_SMALL},
    buddy: {element: "water", rarity: 3, catch: 0.3, size: "medium", moves: [move("bite", "Bite", "beast", 5, "melee"), move("circle", "Circle", "water", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.6, 0.6, 1.4], [0, 0.4, 0], SHARK),
    deco("bellyS", "body", [0.5, 0.2, 1.3], [0, -0.22, -0.05], SHARK_BELLY),
    blk("head", "body", [0.54, 0.5, 0.7], [0, -0.02, -1.0], SHARK), deco("snout", "head", [0.4, 0.3, 0.3], [0, 0.04, -0.45], SHARK),
    ...pair("eyeS", "head", [0.05, 0.08, 0.08], [0.27, 0.06, -0.2], "#0a0c0e"),
    limb("jaw", "head", [0.44, 0.12, 0.6], [0, -0.2, 0.25], SHARK_BELLY, {rot: [0, 0, 0]}),
    deco("teeth", "jaw", [0.4, 0.06, 0.06], [0, 0.02, -0.55], "#ffffff"),
    stalk("dorsal", "body", [0.1, 0.62, 0.42], [0, 0.3, -0.05], SHARK, {rot: [-0.35, 0, 0]}),
    ...pair("pec", "body", [0.5, 0.06, 0.3], [0.45, -0.2, -0.3], SHARK),
    blk("tail", "body", [0.3, 0.36, 0.8], [0, 0.05, 1.05], SHARK),
    deco("fin1", "tail", [0.08, 0.7, 0.3], [0, 0.2, 0.45], SHARK), deco("fin2", "tail", [0.08, 0.36, 0.24], [0, -0.25, 0.4], SHARK),
  ],
  ai(a) {
    const {m, ctx, toP} = a, b = m.body, p = ctx.player;
    if (!a.water) return swimmer(a, {speed: 0, roam: 0, depth: [0, 0], turn: 1});
    const hunt = !p.dead && a.dist < SHARK_RULE.notice && playerWet(a) && waterBelow(a, p.x, p.y, p.z) >= SHARK_RULE.deep - 1 && !(m.bst.restT > 0);
    m.bst.restT = Math.max(0, (m.bst.restT ?? 0) - a.dt);
    if (m.state === "tell") {
      steer(a, toP, 0.6, {fly: true}); hover(a, p.y + 0.2, {gain: 2, max: 2});
      if (m.timer <= 0) { go(m, "lunge", 1); m.dir = toP; say(a, "bst_shark_bite"); }
      return drive(a, {gravity: 0, jump: 0, drag: 1});
    }
    if (m.state === "lunge") {
      steer(a, m.dir, SHARK_RULE.lunge, {fly: true}); hover(a, p.y + 0.2, {gain: 2, max: 3});
      if (!m.bst.landed && touching(a, 1.3, 1.4)) { m.bst.landed = true; hurtPlayer(a, SHARK_RULE.damage * power(m), SHARK_RULE.knock, "shark"); }
      if (m.timer <= 0) { go(m, "walk", 2); m.bst.restT = SHARK_RULE.rest; m.bst.passes = 0; m.dir = toP + Math.PI; }
      return drive(a, {gravity: 0, jump: 0});
    }
    if (hunt) { // circles with the fin up, passes close; the first pass bumps, the next is a lunge
      m.state = "circle";
      m.bst.orbit = (m.bst.orbit ?? Math.random() * Math.PI * 2) + a.dt * SHARK_RULE.circle / SHARK_RULE.ring;
      const r = m.bst.passT > 0 ? 0.8 : SHARK_RULE.ring, tx = p.x + Math.cos(m.bst.orbit) * r, tz = p.z + Math.sin(m.bst.orbit) * r;
      steer(a, heading(tx - b.x, tz - b.z), SHARK_RULE.circle, {fly: true});
      hover(a, b.y + depthAt(a, b.x, b.y + b.h, b.z) - 0.35, {gain: 1, max: 1.5}); // just under the surface: the fin shows
      m.bst.passT = Math.max(0, (m.bst.passT ?? SHARK_RULE.pass) - a.dt);
      if (m.bst.passT <= 0 && !(m.bst.passing)) { m.bst.passing = true; m.bst.passT = 1.2; }
      if (m.bst.passing && touching(a, 1.2, 1.4)) {
        m.bst.passing = false; m.bst.passT = SHARK_RULE.pass; m.bst.passes = (m.bst.passes ?? 0) + 1;
        if (m.bst.passes >= 2) { go(m, "tell", SHARK_RULE.tell); warn(m, SHARK_RULE.tell); say(a, "bst_shark_swish"); }
        else { hurtPlayer(a, 0, 2, "shark"); say(a, "bst_shark_swish"); } // the bump: a shove, no harm
      }
      return drive(a, {gravity: 0, jump: 0, drag: 0.3});
    }
    if (m.state === "circle") go(m, "walk", 1);
    return swimmer(a, {speed: 2.2, roam: 30, depth: [0.4, 4], turn: 4});
  },
  anim(m, {set}) {
    const beat = Math.sin(m.age * (m.state === "lunge" ? 10 : 4) + m.id);
    set("tail", beat * 0.4);
    set("jaw", m.state === "tell" || m.state === "lunge" ? 0.6 : 0.05);
  },
});

/* ---------- 15. crab ---------- */
const CRAB = "#d0502c", CRAB_DARK = "#8a2a18";
/** Crab: it raises its claws when you step within `near` blocks (a `tell` s warning), then snaps once if you are still within reach. */
const CRAB_RULE = {near: 1.6, tell: 0.7, damage: 1, every: 2};
const crab = entry("crab", {
  def: {name: "Crab", note: "Walks sideways on the beach. Raises its claws before a pinch.", habitat: [[BIOME.BAY, "land", 3], [BIOME.BAY, "shallow", 2]], herd: [2, 4], size: [0.6, 0.3], health: 4, speed: 1.4, cap: 10, swim: true, blood: [0.8, 0.4, 0.3],
    drops: [["chop", 1, 1, 0.6]], snd: {idle: "bst_crab_click", ...SND_SMALL},
    buddy: {element: "water", rarity: 1, catch: 0.7, size: "tiny", moves: [move("pinch", "Pinch", "beast", 2, "melee"), move("sidestep", "Sidestep", "beast", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.55, 0.2, 0.4], [0, 0.2, 0], CRAB),
    deco("back", "body", [0.4, 0.06, 0.3], [0, 0.12, 0.02], CRAB_DARK),
    ...[-0.08, 0.08].map((x, i) => stalk(`eyestalk${i}`, "body", [0.04, 0.14, 0.04], [x, 0.1, -0.16], CRAB)),
    deco("eyeL", "eyestalk0", [0.06, 0.06, 0.06], [0, 0.16, 0], "#101010"), deco("eyeR", "eyestalk1", [0.06, 0.06, 0.06], [0, 0.16, 0], "#101010"),
    limb("clawL", "body", [0.08, 0.22, 0.08], [-0.26, 0.02, -0.16], CRAB, {rot: [0.9, 0, 0.4]}), limb("clawR", "body", [0.08, 0.22, 0.08], [0.26, 0.02, -0.16], CRAB, {rot: [0.9, 0, -0.4]}),
    deco("pincerL", "clawL", [0.16, 0.12, 0.14], [0, -0.26, 0], CRAB_DARK), deco("pincerR", "clawR", [0.16, 0.12, 0.14], [0, -0.26, 0], CRAB_DARK),
    limb("legsL", "body", [0.04, 0.22, 0.3], [-0.27, 0, 0.05], CRAB_DARK, {rot: [0, 0, -0.8]}), limb("legsR", "body", [0.04, 0.22, 0.3], [0.27, 0, 0.05], CRAB_DARK, {rot: [0, 0, 0.8]}),
  ],
  ai(a) {
    const {m, toP} = a;
    if (m.state === "claws") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) { if (touching(a, CRAB_RULE.near, 0.9)) { hurtPlayer(a, CRAB_RULE.damage, 1, "crab"); say(a, "bst_crab_click"); } go(m, "walk", CRAB_RULE.every); m.dir = toP + Math.PI / 2; }
      return drive(a);
    }
    if (m.timer <= 0 && touching(a, CRAB_RULE.near, 0.9) && m.state !== "claws") { go(m, "claws", CRAB_RULE.tell); warn(m, CRAB_RULE.tell); say(a, "bst_crab_click", 0.6); return drive(a); }
    const r = grazer(a, {shy: 0, roam: 5, stroll: 1, run: 2.5, rest: [1, 3], zigzag: 0, call: 14});
    m.yaw = m.dir + Math.PI / 2; // walks sideways: the body faces across its way
    return r;
  },
  anim(m, {set}) {
    const up = m.state === "claws";
    set("clawL", up ? -0.6 : 0.9, 0, up ? 0.9 : 0.4); set("clawR", up ? -0.6 : 0.9, 0, up ? -0.9 : -0.4);
    const s = Math.sin(m.phase * 2.4) * clamp(m.speedNow, 0, 1) * 0.35;
    set("legsL", s, 0, -0.8 + s); set("legsR", -s, 0, 0.8 - s);
  },
});

/* ---------- squid ---------- */
const SQUID = "#8a3a4a", SQUID_LIGHT = "#c06a78";
/** Squid: seconds between jet pulses, the pulse speed; a hit leaves a cloud of ink (particles) and a dash away. */
const JET = {every: [1.2, 1], speed: 2.6, ink: 30, dash: 4};
const squid = entry("squid", {
  def: {name: "Squid", note: "Swims in pulses through the bay. Squirts ink when hit.", habitat: [[BIOME.BAY, "water", 2]], deep: 4, herd: [2, 4], size: [0.5, 0.9], health: 8, speed: 1.4, cap: 8, water: true, swim: true, blood: [0.2, 0.2, 0.3],
    drops: [["jelly", 1, 2, 0.8]], snd: {idle: "bst_squid_bubble", ...SND_SMALL}, skin: {coat: "jelly"},
    buddy: {element: "water", rarity: 1, catch: 0.6, size: "small", moves: [move("ink", "Ink Cloud", "shadow", 0, "area"), move("grab", "Tentacle Grab", "water", 3, "melee")]}},
  model: () => [
    blk("mantle", "root", [0.36, 0.56, 0.36], [0, 0.6, 0], SQUID), deco("fin", "mantle", [0.5, 0.12, 0.08], [0, 0.22, 0], SQUID_LIGHT),
    ...pair("eyeS", "mantle", [0.06, 0.08, 0.08], [0.18, -0.2, -0.06], "#f0e8d0"),
    ...[[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1], [0, -0.13], [0, 0.13]].map(([x, z], i) => limb(`arm${i}`, "mantle", [0.06, 0.4, 0.06], [x, -0.28, z], SQUID_LIGHT)),
  ],
  ai(a) {
    const {m} = a;
    m.bst.jetT = (m.bst.jetT ?? 0) - a.dt;
    if (m.bst.jetT <= 0) { m.bst.jetT = JET.every[0] + Math.random() * JET.every[1]; m.bst.pulse = 0.4; }
    m.bst.pulse = Math.max(0, (m.bst.pulse ?? 0) - a.dt);
    if (m.provoked > 0 && !m.bst.inked) { m.bst.inked = true; puff(a, [0.08, 0.08, 0.1], JET.ink, 1.2, 0.25, 2.5, 0, 0.6); go(m, "walk", 2); m.dir = a.toP + Math.PI; m.bst.pulse = 1; }
    if (!(m.provoked > 0)) m.bst.inked = false;
    return swimmer(a, {speed: m.bst.pulse > 0 ? (m.provoked > 0 ? JET.dash : JET.speed) : 0.3, roam: 12, depth: [1, 5], turn: 3});
  },
  anim(m, {set}) {
    const spread = m.bst?.pulse > 0 ? 0.6 : 0.15 + Math.sin(m.age * 2 + m.id) * 0.1; // arms open, then snap shut as it jets
    [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].forEach(([x, z], i) => set(`arm${i}`, -z * spread, 0, x * spread));
  },
});

/* ---------- dolphin ---------- */
const DOLPHIN = "#7a8a9a", DOLPHIN_BELLY = "#d8dee4";
/** Dolphin: the chance a second it leaps when at the surface, the jump and forward speeds; they ride along beside a swimming player. */
const DOLPHIN_LEAP = {chance: 0.15, up: 7, forward: 6, follow: 16};
const dolphin = entry("dolphin", {
  def: {name: "Dolphin", note: "Leaps out of the waves in pods and clicks. Swims beside you.", habitat: [[BIOME.BAY, "water", 2]], deep: 5, herd: [3, 5], size: [0.6, 0.6], health: 20, speed: 3, cap: 8, water: true, swim: true, blood: [0.7, 0.3, 0.3],
    drops: [["chop", 1, 2, 0.6]], snd: {idle: "bst_dolphin_click", ...SND_SMALL}, skin: {coat: "skin", parts: {belly: {coat: "smooth"}}},
    buddy: {element: "water", rarity: 2, catch: 0.45, size: "medium", moves: [move("wave", "Wave Ride", "water", 4, "melee"), move("sonar", "Sonar", "electric", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.4, 0.4, 1.3], [0, 0.3, 0], DOLPHIN), deco("belly", "body", [0.36, 0.08, 1.1], [0, -0.17, -0.05], DOLPHIN_BELLY),
    blk("headD", "body", [0.32, 0.3, 0.3], [0, 0.0, -0.75], DOLPHIN), deco("beakD", "headD", [0.14, 0.1, 0.24], [0, -0.07, -0.26], DOLPHIN_BELLY),
    ...pair("eyeD", "headD", [0.04, 0.04, 0.04], [0.16, 0.02, -0.05], "#101418"),
    deco("dorsal", "body", [0.06, 0.26, 0.24], [0, 0.3, 0.05], DOLPHIN, {rot: [0.4, 0, 0]}),
    limb("flipL", "body", [0.04, 0.26, 0.16], [-0.2, -0.08, -0.3], DOLPHIN, {rot: [0, 0, -0.9]}), limb("flipR", "body", [0.04, 0.26, 0.16], [0.2, -0.08, -0.3], DOLPHIN, {rot: [0, 0, 0.9]}),
    blk("tailD", "body", [0.18, 0.16, 0.5], [0, 0.02, 0.85], DOLPHIN), deco("fluke", "tailD", [0.6, 0.05, 0.2], [0, 0, 0.3], DOLPHIN),
  ],
  ai(a) {
    const {m, ctx} = a, b = m.body;
    if (m.state === "leap") { if (a.water && b.vy < 0) go(m, "walk", 1); return drive(a, {jump: 0}); }
    if (a.water && depthAt(a, b.x, b.y, b.z) < 1 && Math.random() < DOLPHIN_LEAP.chance * a.dt) {
      b.vy = DOLPHIN_LEAP.up; b.vx = -Math.sin(m.dir) * DOLPHIN_LEAP.forward; b.vz = -Math.cos(m.dir) * DOLPHIN_LEAP.forward; go(m, "leap", 2); say(a, "bst_dolphin_click");
      return drive(a, {jump: 0});
    }
    if (a.water && playerWet(a) && a.dist < DOLPHIN_LEAP.follow && a.dist > 3 && m.timer <= 0) { go(m, "walk", 2); m.dir = a.toP; } // swims over to you
    a.idleSound(10);
    return swimmer(a, {speed: 3, roam: 20, depth: [0.3, 3], turn: 2.5, surface: true});
  },
  anim(m, {set, g}) {
    set("tailD", Math.sin(m.age * 4 + m.id) * 0.3);
    if (m.state === "leap") g.rotation.x = clamp(m.body.vy * 0.12, -0.9, 0.9); // nose up out of the water, nose down back in
  },
});

/** The kinds of this file, for bestiary/index.js. */
export const SEA_KINDS = {whale, manta, turtle, jellyfish, shark, crab, squid, dolphin};
