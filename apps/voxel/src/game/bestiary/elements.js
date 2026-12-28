/**
 * The Buddies of the ten elements (agents/plans/bestiary.md, kinds 16-25): original small creatures, one per element, each in its own
 * biome, each with one habit you notice. Rillfin (water) blows bubble rings; Sprigling (grass) curls into a ball of leaves and its sprout
 * blooms in the morning; Cinderkit (fire) flares its tail before it singes; Cragling (stone) rumbles, curls into a boulder and rolls at you;
 * Gustling (air) loops on the updrafts; Rimeling (ice) belly-slides and leaves frost; Sparkhop (electric) crackles its antennae before a
 * zap; Duskmote (shadow) follows you at night at a distance and fades in light; Glintfawn (light) walks with glowing antlers; Bogbelly
 * (poison) swells its throat sac and lobs a slow gas glob. The neutral ones warn first and fight only when you crowd or hit them.
 */
import {clamp} from "../noise.js";
import {limb, deco, blk, stalk, entry, grazer, guardian, swimmer, flier, go, steer, drive, say, hover, warn, touching, hurtPlayer, power, puff, volley, heading, wander, pair, eyes, legBoxes, trot, stride} from "./kit.js";
import {move} from "./schema.js";
import {BIOME} from "../biomes.js";

const SND = {hurt: "bst_hurt_small", die: "bst_die_small"};

/* ---------- 16. Rillfin (water) ---------- */
const RILL = "#f2a0b8", RILL_GILL = "#d0407a";
const rillfin = entry("rillfin", {
  def: {name: "Rillfin", note: "Pink water Buddy of shallow pools in the dells.", habitat: [[BIOME.DELL, "shallow", 3], [BIOME.GLADE, "shallow", 3], [BIOME.BAY, "shallow", 1], [BIOME.WEALD, "shallow", 1]], herd: [1, 3], size: [0.5, 0.5], health: 7, speed: 1.2, cap: 6, swim: true, blood: [0.9, 0.5, 0.6],
    drops: [["jelly", 1, 1, 0.5]], snd: {idle: "bst_rillfin_bubble", ...SND},
    buddy: {element: "water", rarity: 1, catch: 0.6, size: "small", moves: [move("bubble_ring", "Bubble Ring", "water", 3, "shot"), move("splash", "Splash", "water", 2, "area")]}},
  model: () => [
    blk("body", "root", [0.3, 0.2, 0.46], [0, 0.18, 0.05], RILL), deco("bellyR", "body", [0.26, 0.04, 0.4], [0, -0.1, 0], "#fcd4de"),
    blk("head", "body", [0.38, 0.2, 0.26], [0, 0.02, -0.33], RILL), deco("smile", "head", [0.2, 0.02, 0.02], [0, -0.05, -0.135], "#a04060"),
    ...eyes("head", 0.12, 0.05, -0.12, 0.045),
    ...[0.08, 0, -0.08].flatMap((y, i) => pair(`gill${i}`, "head", [0.16, 0.04, 0.05], [0.25, y + 0.02, 0.06 - i * 0.02], RILL_GILL)),
    ...legBoxes("body", 0.12, 0.16, -0.06, [0.06, 0.1, 0.06], RILL),
    blk("tail", "body", [0.04, 0.18, 0.42], [0, 0.02, 0.42], "#f6c0d0"),
  ],
  ai(a) {
    const {m} = a;
    if (Math.random() < a.dt / 9 && a.dist < 20) { puff(a, [0.7, 0.9, 1], 10, 0.8, 0.07, 1.2, -1.5, 0.6); say(a, "bst_rillfin_bubble", 0.5); } // a bubble ring
    if (a.water) return swimmer(a, {speed: 1.2, roam: 8, depth: [0.2, 1.2], turn: 3});
    return grazer(a, {shy: 4, roam: 5, stroll: 0.6, run: 2, rest: [2, 4], zigzag: 0.2, call: 30});
  },
  anim(m, {set}) { const s = stride(m, 1.4, 0.8); trot(set, s); set("tail", 0, Math.sin(m.age * 4 + m.id) * 0.4); },
});

/* ---------- 17. Sprigling (grass) ---------- */
const SPRIG = "#6aa03a", SPRIG_DARK = "#3e6a24", SPRIG_FACE = "#c8a878";
const sprigling = entry("sprigling", {
  def: {name: "Sprigling", note: "Leafy grass Buddy. Curls up when scared, blooms at dawn.", habitat: [[BIOME.BLOOM, "land", 3], [BIOME.GLADE, "land", 3], [BIOME.DELL, "land", 1]], herd: [1, 3], size: [0.5, 0.6], health: 8, speed: 1.4, cap: 6, blood: [0.4, 0.7, 0.3],
    drops: [["seedling", 1, 1, 0.6]], snd: {idle: "bst_sprig_rustle", ...SND},
    buddy: {element: "grass", rarity: 1, catch: 0.6, size: "small", moves: [move("leaf_toss", "Leaf Toss", "grass", 3, "shot"), move("curl", "Curl Up", "grass", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.46, 0.32, 0.5], [0, 0.24, 0], SPRIG_DARK),
    ...[[-0.14, 0.2, -0.1], [0.14, 0.2, -0.1], [0, 0.22, 0.08], [-0.16, 0.12, 0.18], [0.16, 0.12, 0.18], [0, 0.18, -0.2]].map(([x, y, z], i) => deco(`leaf${i}`, "body", [0.16, 0.08, 0.2], [x, y, z], i % 2 ? SPRIG : "#8ac04a", {rot: [0.5, i, 0.3]})),
    blk("head", "body", [0.26, 0.22, 0.2], [0, -0.02, -0.3], SPRIG_FACE), deco("nose", "head", [0.07, 0.06, 0.06], [0, -0.02, -0.12], "#3a2a20"),
    ...eyes("head", 0.07, 0.04, -0.1, 0.04),
    stalk("sprout", "body", [0.04, 0.2, 0.04], [0, 0.2, 0], SPRIG),
    blk("bud", "sprout", [0.1, 0.1, 0.1], [0, 0.24, 0], "#a0d060"), // a blk, not a deco: anim hides it (deco parts are merged into the parent)
    blk("bloom", "sprout", [0.22, 0.06, 0.22], [0, 0.26, 0], "#f6d040", {glow: true, hidden: true}),
    ...legBoxes("body", 0.15, 0.16, -0.12, [0.07, 0.1, 0.07], SPRIG_FACE),
  ],
  ai(a) {
    const {m, ctx} = a;
    m.bst.blooming = ctx.timeOfDay > 0.98 || ctx.timeOfDay < 0.12; // the morning
    if (m.state === "curl") { steer(a, 0, 0, {face: false}); if (m.timer <= 0 && a.dist > 4) go(m, "idle", 1); return drive(a); }
    if ((a.dist < 2.5 && ctx.playerSpeed > 1.2) || m.provoked > 0) { if (m.state !== "curl") say(a, "bst_sprig_rustle"); go(m, "curl", 3 + Math.random() * 2); return drive(a); }
    return grazer(a, {shy: 0, roam: 6, stroll: 0.6, run: 1.5, rest: [2, 4], call: 18});
  },
  anim(m, {set, P, g}) {
    const curl = m.state === "curl";
    trot(set, curl ? 0 : stride(m, 1.6, 0.8));
    P.head.visible = !curl; for (const n of ["legFL", "legFR", "legBL", "legBR"]) P[n].visible = !curl;
    g.scale.y *= curl ? 0.8 : 1; g.position.y -= curl ? 0.1 : 0;
    P.bloom.visible = !!m.bst.blooming && !curl; P.bud.visible = !m.bst.blooming;
  },
});

/* ---------- 18. Cinderkit (fire) ---------- */
const FOX = "#d8642a", FOX_LIGHT = "#f4e0c8", FOX_DARK = "#3a2218";
/** Cinderkit: you too close (`near`) or a hit: the tail flares (`tell` s), then a puff of sparks that singes within `reach`; then it scampers off. */
const KIT_RULE = {near: 3, tell: 0.8, reach: 2.6, damage: 2, rest: 4};
const cinderkit = entry("cinderkit", {
  def: {name: "Cinderkit", note: "Fire fox Buddy of the mesa. Its tail flares before a singe.", habitat: [[BIOME.MESA, "land", 3], [BIOME.DUNES, "land", 1]], herd: [1, 2], size: [0.5, 0.6], health: 9, speed: 2.4, cap: 5, danger: 2, fireproof: true, blood: [0.9, 0.4, 0.2],
    drops: [["hide", 1, 1, 0.5]], snd: {idle: "bst_cinder_yip", ...SND},
    buddy: {element: "fire", rarity: 2, catch: 0.5, size: "small", moves: [move("singe", "Singe", "fire", 3, "area"), move("ember_dash", "Ember Dash", "fire", 3, "melee")]}},
  model: () => [
    blk("body", "root", [0.24, 0.22, 0.46], [0, 0.32, 0], FOX), deco("chest", "body", [0.18, 0.14, 0.06], [0, -0.04, -0.23], FOX_LIGHT),
    blk("head", "body", [0.26, 0.22, 0.22], [0, 0.12, -0.3], FOX),
    deco("snoutK", "head", [0.12, 0.1, 0.12], [0, -0.04, -0.15], FOX_LIGHT), deco("noseK", "head", [0.05, 0.04, 0.04], [0, -0.01, -0.22], FOX_DARK),
    ...pair("ear", "head", [0.07, 0.12, 0.04], [0.08, 0.16, 0.02], FOX), ...pair("earIn", "head", [0.04, 0.08, 0.02], [0.08, 0.15, -0.005], FOX_DARK),
    ...eyes("head", 0.07, 0.04, -0.11, 0.04, "#2a1a0a"),
    ...legBoxes("body", 0.08, 0.16, -0.08, [0.06, 0.22, 0.06], FOX_DARK),
    limb("tail", "body", [0.12, 0.34, 0.12], [0, 0.04, 0.22], FOX, {rot: [-1.0, 0, 0]}),
    blk("tailFire", "tail", [0.14, 0.14, 0.14], [0, -0.38, 0], "#ffb040", {glow: true}),
  ],
  ai(a) {
    const {m, toP} = a;
    if (m.state === "flare") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) {
        puff(a, [1, 0.55, 0.15], 22, 3, 0.1, 0.5, -0.5, 0.5); say(a, "bst_cinder_puff");
        if (touching(a, KIT_RULE.reach, 1.4)) hurtPlayer(a, KIT_RULE.damage * power(m), 2, "cinderkit");
        go(m, "flee", 2); m.bst.fleeT = 2; m.bst.restT = KIT_RULE.rest;
      }
      return drive(a);
    }
    m.bst.restT = Math.max(0, (m.bst.restT ?? 0) - a.dt);
    if (!(m.bst.restT > 0) && ((a.dist < KIT_RULE.near && !a.ctx.player.dead) || m.provoked > 0)) { go(m, "flare", KIT_RULE.tell); warn(m, KIT_RULE.tell); say(a, "bst_cinder_yip"); m.provoked = 0; return drive(a); }
    return grazer(a, {shy: 0, roam: 8, stroll: 1.2, run: 3.5, rest: [1, 3], call: 16});
  },
  anim(m, {set, P}) {
    trot(set, stride(m, 1.8, 0.6));
    const flare = m.state === "flare";
    set("tail", flare ? -2.4 : -1.0 + Math.sin(m.age * 3) * 0.15);
    const k = flare ? 1.6 + Math.sin(m.age * 30) * 0.3 : 1;
    P.tailFire.scale.setScalar(k);
  },
});

/* ---------- 19. Cragling (stone) ---------- */
const ROCK = "#8a8478", ROCK_DARK = "#5e5a52", MOSS = "#5a8a3a";
const CRAG_FIGHT = {warn: 4, strike: 6, warnTime: 1, charge: {speed: 6, time: 1.4}, damage: 3, knock: 5, rest: 2, roam: 6, stroll: 0.8, warnSound: "bst_crag_rumble", hitSound: "bst_crag_roll"};
const cragling = entry("cragling", {
  def: {name: "Cragling", neutral: true, note: "Stone Buddy of the peaks. Rumbles, then rolls at you.", habitat: [[BIOME.NEEDLE, "land", 3], [BIOME.PEAKS, "land", 3], [BIOME.MESA, "land", 1]], herd: [1, 2], size: [0.6, 0.8], health: 16, speed: 1, cap: 4, danger: 2, weight: 0.4, blood: [0.6, 0.6, 0.55],
    drops: [["pebble", 1, 3, 1]], snd: {idle: "bst_crag_rumble", ...SND},
    buddy: {element: "stone", rarity: 2, catch: 0.45, size: "small", moves: [move("roll", "Roll", "stone", 4, "melee"), move("harden", "Harden", "stone", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.56, 0.36, 0.5], [0, 0.34, 0], ROCK),
    deco("rock2", "body", [0.42, 0.24, 0.4], [0.02, 0.28, 0.02], ROCK_DARK), deco("rock3", "body", [0.28, 0.16, 0.26], [-0.03, 0.46, 0], ROCK),
    ...pair("moss", "body", [0.14, 0.08, 0.3], [0.22, 0.2, 0], MOSS), deco("mossTop", "body", [0.18, 0.06, 0.18], [-0.03, 0.56, 0], MOSS),
    ...eyes("body", 0.12, 0.06, -0.255, 0.06, "#f0d070"),
    ...legBoxes("body", 0.18, 0.15, -0.16, [0.12, 0.18, 0.12], ROCK_DARK),
  ],
  ai(a) { return guardian(a, CRAG_FIGHT); },
  anim(m, {set, P, g}) {
    const ball = m.state === "charge" || m.state === "alert";
    trot(set, ball ? 0 : stride(m, 1.2, 0.8, 0.5));
    for (const n of ["legFL", "legFR", "legBL", "legBR"]) P[n].visible = !ball;
    if (m.state === "charge") { P.body.rotation.x = -m.age * 12; g.position.y -= 0.1; }
    else P.body.rotation.x = m.state === "alert" ? Math.sin(m.age * 40) * 0.05 : 0; // the rumble shakes it
  },
});

/* ---------- 20. Gustling (air) ---------- */
const CLOUD = "#f4f6fa", CLOUD_SHADE = "#d4dce8", RIBBON = "#7ac0f0";
const gustling = entry("gustling", {
  def: {name: "Gustling", note: "Little cloud Buddy that loops on the wind over the heights.", habitat: [[BIOME.CRATER, "land", 3], [BIOME.PEAKS, "land", 1], [BIOME.BLOOM, "land", 1]], herd: [1, 3], size: [0.4, 0.4], health: 5, speed: 2, cap: 6, fly: true, blood: [0.8, 0.85, 0.95],
    drops: [["feather", 1, 1, 0.5]], snd: {idle: "bst_gust_whoosh", ...SND},
    buddy: {element: "air", rarity: 2, catch: 0.5, size: "tiny", moves: [move("gust", "Gust", "air", 3, "shot"), move("updraft", "Updraft", "air", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.36, 0.26, 0.32], [0, 0.2, 0], CLOUD),
    deco("puffL", "body", [0.2, 0.2, 0.22], [-0.18, 0.02, 0.02], CLOUD), deco("puffR", "body", [0.2, 0.18, 0.22], [0.18, 0, 0.02], CLOUD_SHADE),
    deco("puffTop", "body", [0.22, 0.12, 0.2], [0.02, 0.16, 0], CLOUD), deco("puffUnder", "body", [0.3, 0.06, 0.26], [0, -0.14, 0], CLOUD_SHADE),
    ...eyes("body", 0.07, 0.03, -0.165, 0.04, "#2a3a5a"),
    limb("ribbon1", "body", [0.06, 0.02, 0.3], [0, 0, 0.16], RIBBON, {rot: [0, 0, 0]}),
    blk("ribbon2", "ribbon1", [0.05, 0.02, 0.3], [0, 0, 0.3], "#a0d8ff"),
  ],
  ai(a) {
    const {m} = a;
    if (m.state === "loop") { // a loop on the updraft
      steer(a, m.dir, 3, {fly: true}); a.m.body.vy = Math.cos((2 - m.timer) * Math.PI) * 3;
      if (m.timer <= 0) go(m, "walk", 2);
      return drive(a, {gravity: 0, jump: 0});
    }
    if (Math.random() < a.dt / 7) { go(m, "loop", 2); say(a, "bst_gust_whoosh", 0.5); }
    return flier(a, {height: [3, 5], roam: 12, speed: 1.6, turn: 2.5});
  },
  anim(m, {set, g}) {
    set("ribbon1", Math.sin(m.age * 5 + m.id) * 0.4, Math.sin(m.age * 3) * 0.3);
    set("ribbon2", Math.sin(m.age * 5 + m.id + 1) * 0.5);
    g.rotation.x = m.state === "loop" ? -(2 - m.timer) * Math.PI : 0;
    g.position.y += Math.sin(m.age * 2 + m.id) * 0.05;
  },
});

/* ---------- 21. Rimeling (ice) ---------- */
const SEAL = "#dfe6ee", SEAL_SPOT = "#aab6c4", HORN = "#9ae4ff";
const rimeling = entry("rimeling", {
  def: {name: "Rimeling", note: "Ice seal Buddy of the frost shelf. Slides on its belly.", habitat: [[BIOME.FROST, "land", 2], [BIOME.FROST, "water", 1]], herd: [1, 3], size: [0.5, 0.5], health: 9, speed: 1.2, cap: 6, swim: true, blood: [0.8, 0.4, 0.4],
    drops: [["hide", 1, 1, 0.5]], snd: {idle: "bst_rime_chirp", ...SND},
    buddy: {element: "ice", rarity: 2, catch: 0.5, size: "small", moves: [move("frost_slide", "Frost Slide", "ice", 3, "melee"), move("icicle", "Icicle", "ice", 3, "shot")]}},
  model: () => [
    blk("body", "root", [0.4, 0.3, 0.6], [0, 0.18, 0.05], SEAL), deco("spot1", "body", [0.12, 0.02, 0.12], [0.1, 0.16, 0.1], SEAL_SPOT), deco("spot2", "body", [0.1, 0.02, 0.1], [-0.08, 0.16, -0.08], SEAL_SPOT),
    blk("head", "body", [0.32, 0.28, 0.28], [0, 0.12, -0.38], SEAL), deco("muzzle", "head", [0.16, 0.1, 0.08], [0, -0.06, -0.16], "#f6f8fa"), deco("noseR", "head", [0.06, 0.04, 0.03], [0, -0.03, -0.205], "#30343a"),
    ...eyes("head", 0.08, 0.04, -0.14, 0.06),
    stalk("horn", "head", [0.06, 0.2, 0.06], [0, 0.14, -0.06], HORN, {glow: true, rot: [-0.3, 0, 0]}),
    ...pair("flip", "body", [0.16, 0.04, 0.12], [0.24, -0.12, -0.16], SEAL_SPOT),
    blk("tailR", "body", [0.3, 0.06, 0.18], [0, -0.08, 0.38], SEAL_SPOT),
  ],
  ai(a) {
    const {m} = a;
    if (a.water) return swimmer(a, {speed: 2.6, roam: 12, depth: [0.4, 2], turn: 2});
    if (m.state === "flee" && Math.random() < a.dt * 6) puff(a, [0.9, 0.96, 1], 2, 0.4, 0.08, 1.4, 0.2, 0.05); // frost on the snow behind it
    return grazer(a, {shy: 5, roam: 6, stroll: 0.5, run: 3.4, rest: [2, 4], zigzag: 0.1, call: 18});
  },
  anim(m, {set, g}) {
    const slide = m.state === "flee";
    g.position.y += slide ? 0 : Math.abs(Math.sin(m.phase * 1.2)) * 0.05 * clamp(m.speedNow, 0, 1); // the hump-along
    set("tailR", Math.sin(m.age * 3 + m.id) * 0.3);
    set("head", slide ? 0.2 : Math.sin(m.age * 0.7 + m.id) * 0.1);
  },
});

/* ---------- 22. Sparkhop (electric) ---------- */
const JERB = "#e8c878", JERB_LIGHT = "#f8ecd0", SPARK = "#fff060";
/** Sparkhop: crowded within `near` or hit: the antennae crackle (`tell` s), then a short zap within `reach`; hops when it moves. */
const SPARK_RULE = {near: 3, tell: 0.7, reach: 3, damage: 2, rest: 4, hop: 4.5};
const sparkhop = entry("sparkhop", {
  def: {name: "Sparkhop", note: "Electric jerboa Buddy. Its antennae crackle before a zap.", habitat: [[BIOME.SAVANNA, "land", 1], [BIOME.DUNES, "land", 3]], herd: [1, 3], size: [0.4, 0.5], health: 6, speed: 2.6, cap: 6, danger: 2, blood: [0.9, 0.7, 0.4],
    drops: [["glow_dust", 1, 1, 0.4]], snd: {idle: "bst_spark_crackle", ...SND},
    buddy: {element: "electric", rarity: 2, catch: 0.5, size: "tiny", moves: [move("zap", "Zap", "electric", 3, "shot"), move("static_hop", "Static Hop", "electric", 2, "melee")]}},
  model: () => [
    blk("body", "root", [0.22, 0.24, 0.3], [0, 0.26, 0], JERB), deco("bellyJ", "body", [0.18, 0.16, 0.04], [0, -0.03, -0.15], JERB_LIGHT),
    blk("head", "body", [0.2, 0.18, 0.18], [0, 0.14, -0.16], JERB), ...eyes("head", 0.07, 0.03, -0.09, 0.05),
    ...[-0.05, 0.05].map((x, i) => stalk(`ant${i}`, "head", [0.025, 0.3, 0.025], [x, 0.08, 0], "#5a4a30", {rot: [0.2, 0, x * 3]})),
    blk("tipL", "ant0", [0.06, 0.06, 0.06], [0, 0.32, 0], SPARK, {glow: true}), blk("tipR", "ant1", [0.06, 0.06, 0.06], [0, 0.32, 0], SPARK, {glow: true}),
    limb("legL", "body", [0.06, 0.2, 0.14], [-0.09, -0.06, 0.06], JERB), limb("legR", "body", [0.06, 0.2, 0.14], [0.09, -0.06, 0.06], JERB),
    limb("tail", "body", [0.03, 0.42, 0.03], [0, -0.02, 0.15], "#5a4a30", {rot: [-1.2, 0, 0]}), blk("tuft", "tail", [0.07, 0.07, 0.07], [0, -0.44, 0], JERB_LIGHT),
  ],
  ai(a) {
    const {m, toP} = a, b = m.body;
    if (m.state === "crackle") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) { say(a, "bst_spark_zap"); puff(a, [1, 0.95, 0.4], 14, 3.5, 0.06, 0.25, 0, 0.9); if (touching(a, SPARK_RULE.reach, 1.6)) hurtPlayer(a, SPARK_RULE.damage * power(m), 2, "sparkhop"); go(m, "flee", 2); m.bst.fleeT = 2; m.bst.restT = SPARK_RULE.rest; }
      return drive(a);
    }
    m.bst.restT = Math.max(0, (m.bst.restT ?? 0) - a.dt);
    if (!(m.bst.restT > 0) && ((a.dist < SPARK_RULE.near && !a.ctx.player.dead) || m.provoked > 0)) { go(m, "crackle", SPARK_RULE.tell); warn(m, SPARK_RULE.tell); say(a, "bst_spark_crackle"); m.provoked = 0; return drive(a); }
    const r = grazer(a, {shy: 0, roam: 7, stroll: 1.6, run: 3.6, rest: [1, 2], call: 14});
    if (b.onGround && m.speedNow > 0.5) { b.vy = SPARK_RULE.hop; b.onGround = false; } // hops instead of walking
    return r;
  },
  anim(m, {set, P}) {
    const air = !m.body.onGround;
    set("legL", air ? 0.8 : -0.3); set("legR", air ? 0.8 : -0.3);
    set("tail", -1.2 + (air ? 0.4 : 0));
    const k = m.state === "crackle" ? 1.4 + Math.sin(m.age * 40) * 0.5 : 1;
    P.tipL.scale.setScalar(k); P.tipR.scale.setScalar(k);
  },
});

/* ---------- 23. Duskmote (shadow) ---------- */
const SHADE = "#1a1424", SHADE_EDGE = "#3a2a50";
/** Duskmote: keeps between `keep` blocks of the player (it follows, it never comes close); in light above `bright` it fades and slips away. */
const DUSK = {keep: [6, 11], bright: 9, float: 0.6};
const duskmote = entry("duskmote", {
  def: {name: "Duskmote", note: "Shadow cat Buddy. Follows at night and fades in light.", habitat: [[BIOME.HOLLOW, "land", 3], [BIOME.MOONSPORE, "land", 3]], when: "night", herd: [1, 1], size: [0.5, 0.6], health: 8, speed: 1.8, cap: 3, fly: true, blood: [0.3, 0.2, 0.4],
    drops: [["glow_dust", 1, 1, 0.5]], snd: {idle: "bst_dusk_purr", ...SND},
    buddy: {element: "shadow", rarity: 3, catch: 0.35, size: "small", moves: [move("shade_swipe", "Shade Swipe", "shadow", 3, "melee"), move("fade", "Fade", "shadow", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.3, 0.3, 0.5], [0, 0.4, 0.05], SHADE),
    blk("head", "body", [0.32, 0.28, 0.28], [0, 0.12, -0.34], SHADE),
    ...pair("earD", "head", [0.08, 0.14, 0.04], [0.1, 0.2, 0.02], SHADE),
    ...pair("eyeD", "head", [0.08, 0.06, 0.03], [0.08, 0.02, -0.14], "#c8f060", {glow: true}),
    limb("tailD", "body", [0.06, 0.5, 0.06], [0, 0.08, 0.24], SHADE_EDGE, {rot: [-1.9, 0, 0]}),
    limb("wisp", "body", [0.24, 0.3, 0.36], [0, -0.14, 0.02], SHADE_EDGE),
  ],
  ai(a) {
    const {m, toP, mobs} = a, b = m.body;
    const light = mobs.world.getLight(Math.floor(b.x), Math.floor(b.y + 0.4), Math.floor(b.z)), lit = Math.max(light.block ?? 0, a.ctx.lamp ?? 0);
    m.bst.fade = clamp((lit - DUSK.bright + 4) / 4, 0, 1);
    let speed = 0, yaw = toP;
    if (m.bst.fade > 0.8 || m.provoked > 0) { yaw = toP + Math.PI; speed = 3; if (m.provoked > 0 && m.state !== "away") { say(a, "bst_dusk_hiss"); go(m, "away", 6); } }
    else if (a.dist > DUSK.keep[1]) speed = 1.8;
    else if (a.dist < DUSK.keep[0]) { yaw = toP + Math.PI; speed = 1.2; }
    if (m.state === "away") { yaw = toP + Math.PI; speed = 3; if (m.timer <= 0) go(m, "idle", 1); }
    steer(a, yaw, speed, {fly: true, face: false}); a.face(toP); // always watching you
    hover(a, (mobs.world.topY(Math.floor(b.x), Math.floor(b.z)) + 1) + DUSK.float + Math.sin(m.age * 1.5) * 0.15, {gain: 1.5, max: 2});
    a.idleSound(24);
    return drive(a, {gravity: 0, jump: 0, drag: 1});
  },
  anim(m, {set, g}) {
    set("tailD", -1.9 + Math.sin(m.age * 2 + m.id) * 0.3, Math.sin(m.age * 1.3) * 0.4);
    set("wisp", Math.sin(m.age * 3) * 0.15);
    g.scale.setScalar(1 - (m.bst.fade ?? 0) * 0.85); // fades in light
  },
});

/* ---------- 24. Glintfawn (light) ---------- */
const FAWN = "#c89060", FAWN_SPOT = "#f4e8d8", ANTLER = "#fff4b0";
const glintfawn = entry("glintfawn", {
  def: {name: "Glintfawn", note: "Light Buddy of the dells, with softly glowing antlers.", habitat: [[BIOME.DELL, "land", 3], [BIOME.GLADE, "land", 1]], herd: [1, 2], size: [0.6, 1.0], health: 10, speed: 2.6, cap: 4, blood: [0.8, 0.5, 0.4],
    drops: [["glow_dust", 1, 2, 0.8]], snd: {idle: "bst_glint_chime", ...SND},
    buddy: {element: "light", rarity: 3, catch: 0.4, size: "small", moves: [move("glint", "Glint", "light", 3, "shot"), move("glow", "Glow", "light", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.3, 0.3, 0.6], [0, 0.6, 0], FAWN),
    ...[[-0.08, 0.12, -0.12], [0.1, 0.13, 0.05], [-0.06, 0.12, 0.18], [0.07, 0.11, -0.2]].map(([x, y, z], i) => deco(`spot${i}`, "body", [0.06, 0.04, 0.06], [x, y + 0.04, z], FAWN_SPOT)),
    stalk("neck", "body", [0.12, 0.3, 0.12], [0, 0.08, -0.24], FAWN, {rot: [0.3, 0, 0]}),
    blk("head", "neck", [0.2, 0.18, 0.26], [0, 0.32, -0.06], FAWN), deco("noseF", "head", [0.08, 0.06, 0.04], [0, -0.04, -0.14], "#2a1a12"),
    ...pair("earF", "head", [0.12, 0.06, 0.04], [0.14, 0.06, 0.06], FAWN), ...eyes("head", 0.085, 0.03, -0.06, 0.04),
    blk("antlers", "head", [0.36, 0.04, 0.04], [0, 0.14, 0.04], ANTLER, {glow: true}),
    ...pair("tine", "antlers", [0.04, 0.16, 0.04], [0.14, 0.08, 0], ANTLER, {glow: true}), deco("tineMid", "antlers", [0.04, 0.12, 0.04], [0, 0.06, 0], ANTLER, {glow: true}),
    ...legBoxes("body", 0.1, 0.22, -0.12, [0.07, 0.48, 0.07], FAWN),
    limb("tailF", "body", [0.08, 0.1, 0.04], [0, 0.1, 0.3], FAWN_SPOT, {rot: [-0.5, 0, 0]}),
  ],
  ai(a) { return grazer(a, {shy: 9, roam: 8, stroll: 0.8, run: 4, rest: [2, 5], zigzag: 0.4, call: 20}); },
  anim(m, {set, P}) {
    trot(set, stride(m, 1.3, 0.4));
    set("neck", m.state === "graze" ? 1.2 : 0.3);
    set("tailF", -0.5 + (m.state === "flee" ? -0.8 : 0));
    P.antlers.scale.setScalar(1 + Math.sin(m.age * 2 + m.id) * 0.05);
  },
});

/* ---------- 25. Bogbelly (poison) ---------- */
const TOAD = "#6a7a3a", TOAD_BELLY = "#c8c070", SAC = "#c060c0";
/** Bogbelly: crowded within `near` or hit: the throat sac swells (`wind` s), then a slow glob of gas (a lob you can step aside from). */
const BOG = {near: 7, wind: 1.1, every: 3, speed: 7, damage: 3};
const bogbelly = entry("bogbelly", {
  def: {name: "Bogbelly", note: "Poison toad Buddy of the bog. Its sac swells before it spits.", habitat: [[BIOME.BOG, "land", 3], [BIOME.BOG, "shallow", 2]], herd: [1, 2], size: [0.7, 0.6], health: 14, speed: 0.8, cap: 5, danger: 2, swim: true, blood: [0.5, 0.7, 0.3],
    drops: [["jelly", 1, 2, 0.8]], snd: {idle: "bst_bog_croak", ...SND},
    buddy: {element: "poison", rarity: 2, catch: 0.45, size: "small", moves: [move("gas_glob", "Gas Glob", "poison", 4, "shot"), move("croak", "Croak", "poison", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.6, 0.4, 0.56], [0, 0.26, 0.04], TOAD),
    deco("bellyB", "body", [0.52, 0.1, 0.5], [0, -0.17, 0], TOAD_BELLY),
    ...[[0.18, 0.21, 0.1], [-0.16, 0.21, -0.06], [0.04, 0.21, 0.2]].map(([x, y, z], i) => deco(`wart${i}`, "body", [0.08, 0.04, 0.08], [x, y, z], "#4a5a28")),
    blk("head", "body", [0.5, 0.24, 0.3], [0, 0.06, -0.36], TOAD),
    ...pair("eyeBump", "head", [0.14, 0.12, 0.14], [0.17, 0.14, 0], TOAD), ...pair("eyeB", "head", [0.08, 0.06, 0.05], [0.17, 0.16, -0.06], "#e8c020"),
    deco("mouth", "head", [0.42, 0.02, 0.02], [0, -0.05, -0.15], "#2a3418"),
    blk("sac", "head", [0.26, 0.16, 0.14], [0, -0.14, -0.08], SAC),
    ...pair("footF", "body", [0.12, 0.06, 0.16], [0.24, -0.2, -0.22], TOAD), ...pair("footB", "body", [0.18, 0.08, 0.26], [0.3, -0.18, 0.18], TOAD),
  ],
  ai(a) {
    const {m, toP} = a;
    const near = (a.dist < BOG.near && !a.ctx.player.dead) || m.provoked > 0;
    if (near) {
      a.face(toP); steer(a, 0, 0, {face: false});
      volley(a, {wind: BOG.wind, every: BOG.every, look: "spore", speed: BOG.speed, damage: BOG.damage, gravity: 9, sound: "bst_bog_spit", windSound: "bst_bog_croak", from: 0.5});
      return drive(a);
    }
    m.bst.winding = 0;
    if (a.water) return swimmer(a, {speed: 0.8, roam: 6, depth: [0.2, 0.8], turn: 3, surface: true});
    return grazer(a, {shy: 0, roam: 5, stroll: 0.5, run: 1.5, rest: [3, 6], call: 12});
  },
  anim(m, {P, g}) {
    const swell = m.bst.winding > 0 ? 1 + (1 - m.bst.winding / BOG.wind) * 1.2 : 1 + Math.max(0, Math.sin(m.age * 1.2 + m.id)) * 0.15;
    P.sac.scale.set(swell, swell, swell);
    g.scale.y *= 1 + Math.sin(m.age * 2 + m.id) * 0.03; // breathing
  },
});

/** The kinds of this file, for bestiary/index.js. */
export const ELEMENT_KINDS = {rillfin, sprigling, cinderkit, cragling, gustling, rimeling, sparkhop, duskmote, glintfawn, bogbelly};
