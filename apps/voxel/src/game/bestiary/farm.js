/**
 * Farm animals of the bestiary, living wild in the meadows until someone keeps them (owner msgs 193, 200: the animals players expect, with
 * their common names): pig, cow, chicken, llama and duck. Each has one habit you notice: the pig roots with its snout, the cow chews and
 * swishes its tail, chickens peck and flutter up when scared, the llama pins its ears back and chews before it spits, ducks paddle on
 * ponds and the drake bobs its green head.
 *
 * `def.uses` names what each one gives a keeper (the animal-uses work hooks these: milk, shear, eggs, ride, carry); `def.farm` marks a
 * farm animal. `def.drives` sends the herds to cover in the rain and to water at dusk (alive/drives.js).
 */
import {clamp} from "../noise.js";
import {limb, deco, blk, stalk, entry, grazer, go, steer, drive, say, hover, mates, warn, volley, heading, wet, pair, eyes, flatEyes, DECAL, legs4, trot, stride} from "./kit.js";
import {move} from "./schema.js";
import {BIOME} from "../biomes.js";
import {sexFromRoll} from "../farm/needs.js";

/** Generic voices (bestiary/sounds.js). */
const SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"}, SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};
/** Herd animals go under trees in the rain and to water at dusk (alive/drives.js). */
const HERD_DRIVES = {shelter: "cover", dusk: "drink"};
/** Size multiplier of a young one (piglet, calf, chick). */
const YOUNG_SCALE = 0.55;
/** Share of a herd born young. */
const YOUNG_SHARE = 0.25;

/** Pure function. A look {hue, young} from a hue key; a key ending in "y" is young. @example look("by").young // true */
const look = hue => ({hue, young: hue.endsWith("y")});
/** Near-pure function (uses Math.random). A random hue key from base keys, young now and then. @example // pickLook(["p", "s"]) -> "p" or "sy" */
const pickLook = bases => bases[Math.floor(Math.random() * bases.length)] + (Math.random() < YOUNG_SHARE ? "y" : "");
/** Command. Scales a young animal's model (the enemies/index.js wrapper resets the scale each frame). */
const grow = (m, g) => { if (m.variant.young) g.scale.multiplyScalar(YOUNG_SCALE); };

/* ---------- pig ---------- */
const PIG = {p: ["#f0aaa8", "#d88486"], s: ["#f0c8b8", "#3a2e2a"], b: ["#7a5240", "#4a3026"]};
const pig = entry("pig", {
  def: {name: "Pig", note: "Roots in the soil with its snout and grunts to the herd.", habitat: [[BIOME.FLATS, "land", 3], [BIOME.WOODS, "land", 2], [BIOME.BLOOM, "land", 1], [BIOME.GLADE, "land", 2]],
    herd: [2, 4], size: [0.7, 0.85], health: 10, speed: 1.6, cap: 8, farm: true, uses: ["carry"], drives: HERD_DRIVES, blood: [0.8, 0.3, 0.3],
    drops: [["chop", 1, 3, 1]], snd: {idle: "bst_pig_grunt", ...SND_SMALL}, skin: {coat: "skin", parts: {snout: {coat: "skin", amount: 0.5}}},
    buddy: {element: "beast", rarity: 1, catch: 0.7, size: "small", moves: [move("root", "Root Up", "stone", 3, "melee"), move("mud_roll", "Mud Roll", "water", 0, "buff")]}},
  variant: hue => look(hue ?? pickLook(["p", "p", "s", "b"])),
  model: ({hue}) => {
    const [c, dark] = PIG[hue[0]] ?? PIG.p, skinC = hue[0] === "s" ? PIG.s[0] : c;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.16, 0.3, 0.16], [sx * 0.17, 0.3, sz * 0.28], skinC)),
      blk("body", "root", [0.56, 0.46, 0.86], [0, 0.53, 0], skinC),
      ...(hue[0] === "s" ? [deco("spot1", "body", [0.58, 0.24, 0.26], [0, 0.06, 0.18], dark, DECAL), deco("spot2", "body", [0.3, 0.48, 0.2], [0.14, 0.0, -0.22], dark, DECAL)] : []),
      blk("head", "body", [0.42, 0.38, 0.34], [0, 0.06, -0.58], skinC),
      deco("snout", "head", [0.22, 0.16, 0.08], [0, -0.05, -0.21], hue[0] === "b" ? "#b07a68" : PIG.p[1]),
      ...pair("nostril", "head", [0.04, 0.05, 0.02], [0.05, -0.05, -0.255], "#5a3434", DECAL),
      ...pair("ear", "head", [0.13, 0.12, 0.05], [0.14, 0.2, -0.05], hue[0] === "s" ? dark : PIG.p[1], {rot: [-0.5, 0, 0]}),
      ...flatEyes("head", 0.1, 0.06, -0.172, 0.05),
      deco("tail", "body", [0.06, 0.06, 0.12], [0, 0.15, 0.48], hue[0] === "b" ? dark : PIG.p[1], {rot: [0.6, 0, 0]}),
    ];
  },
  ai: a => grazer(a, {shy: 6, roam: 8, stroll: 1.1, run: 4.2, rest: [2, 4], zigzag: 0.4, call: 14}),
  anim(m, {g, set}) {
    trot(set, stride(m, 1.2, 0.4, 0.7));
    set("head", m.state === "graze" ? -0.4 + Math.sin(m.age * 6 + m.id) * 0.08 : 0); // rooting: the snout nudges the soil
    grow(m, g);
  },
});

/* ---------- cow ---------- */
const COW = {b: ["#f2efe8", "#7a4a2a"], k: ["#f2efe8", "#22201e"], r: ["#9a5a34", "#f2efe8"]};
/** Coat patterns of a cow: pattern 0 is the first cow's three patches; each other digit of a hue ("b3") lays four to six patches by its own seed, so a herd is not all one cow. A pattern is paint (flat patches), so each costs only the texels of its body. */
const COW_PATTERNS = 6;
/** The body of a cow (blocks): the patch boxes below are laid on it, a hair wider than the flanks, and never past its height or length. */
const COW_BODY = [0.66, 0.6, 1.2];
/**
 * Pure function. The patches of coat pattern `n` as [size, at] boxes on the body (x across, y up, z front to back): a patch is a band over both flanks (as wide as the body) or one flank only.
 * @param {number} n - 0 (the original three patches) to COW_PATTERNS - 1
 * @returns {Array<[number[], number[]]>}
 * @example cowPatches(0).length // 3
 * @example cowPatches(3).every(([size, at]) => Math.abs(at[1]) + size[1] / 2 <= 0.3 + 1e-9) // true (inside the body's height)
 */
export function cowPatches(n) {
  if (n === 0) return [[[0.68, 0.32, 0.34], [0, 0.06, -0.24]], [[0.68, 0.26, 0.28], [0, -0.06, 0.3]], [[0.36, 0.62, 0.24], [-0.16, 0.0, 0.02]]];
  const roll = k => { const t = Math.sin(n * 91.7 + k * 12.9898) * 43758.5453; return t - Math.floor(t); };
  const [w, h, d] = COW_BODY;
  return Array.from({length: 4 + (n % 3)}, (_, i) => {
    const sz = [0.12 + roll(i * 5) * 0.28, 0.12 + roll(i * 5 + 1) * 0.2, 0.12 + roll(i * 5 + 2) * 0.22], both = roll(i * 5 + 3) < 0.5;
    const z = (roll(i * 5 + 4) - 0.5) * (d - sz[2] - 0.1), y = (roll(i * 7 + 1) - 0.5) * (h - sz[1]);
    return [[both ? w + 0.02 : 0.36, sz[1], sz[2]], [both ? 0 : (roll(i * 3 + 2) < 0.5 ? -1 : 1) * 0.16, y, z]];
  });
}
/** Pure function. A cow's pattern number from its hue ("b3" -> 3; the old hues "b", "k", "r" -> 0). @example cowPattern("k2y") // 2 */
const cowPattern = hue => /\d/.test(hue) ? +/\d/.exec(hue)[0] % COW_PATTERNS : 0;
const MUZZLE = "#e8b0a0", HORN = "#e8e0c8";
const cow = entry("cow", {
  def: {name: "Cow", note: "Grazes slowly, chews, swishes flies away with its tail.", habitat: [[BIOME.FLATS, "land", 3], [BIOME.GLADE, "land", 2], [BIOME.BLOOM, "land", 1], [BIOME.WEALD, "land", 1]],
    herd: [3, 5], size: [0.9, 1.4], health: 18, speed: 1.4, cap: 10, farm: true, uses: ["milk"], drives: HERD_DRIVES, blood: [0.8, 0.3, 0.3],
    drops: [["chop", 2, 3, 1], ["hide", 1, 2, 0.8]], snd: {idle: "bst_cow_moo", ...SND_BIG}, skin: {coat: "hide", parts: {"leg*": {marks: [{band: "bottom", rows: 1, c: "#3a3028"}]}}},
    buddy: {element: "beast", rarity: 1, catch: 0.6, size: "medium", moves: [move("headbutt", "Headbutt", "beast", 4, "melee"), move("moo", "Calming Moo", "beast", 0, "buff")]}},
  variant: hue => look(hue ?? pickLook(["b", "k", "k", "r"].map(c => c + Math.floor(Math.random() * COW_PATTERNS)))),
  model: ({hue}) => {
    const [c, patch] = COW[hue[0]] ?? COW.b;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.18, 0.6, 0.18], [sx * 0.2, 0.6, sz * 0.42], c)),
      blk("body", "root", [0.66, 0.6, 1.2], [0, 0.92, 0], c),
      ...cowPatches(cowPattern(hue)).map(([size, at], i) => deco(`patch${i + 1}`, "body", size, at, patch, DECAL)),
      deco("udder", "body", [0.24, 0.1, 0.22], [0, -0.34, 0.32], MUZZLE),
      blk("head", "body", [0.38, 0.38, 0.4], [0, 0.18, -0.74], hue[0] === "r" ? COW.r[0] : c),
      deco("blaze", "head", [0.14, 0.3, 0.02], [0, 0.02, -0.2], hue[0] === "r" ? COW.r[1] : patch, DECAL),
      deco("muzzle", "head", [0.3, 0.18, 0.1], [0, -0.11, -0.24], MUZZLE), ...pair("nostril", "head", [0.05, 0.04, 0.02], [0.07, -0.1, -0.295], "#6a4038", DECAL),
      ...pair("horn", "head", [0.05, 0.12, 0.05], [0.15, 0.24, 0], HORN), ...pair("ear", "head", [0.14, 0.06, 0.08], [0.25, 0.08, 0.02], patch),
      ...flatEyes("head", 0.13, 0.06, -0.2, 0.05),
      limb("tail", "body", [0.06, 0.6, 0.06], [0, 0.2, 0.62], c, {rot: [-0.15, 0, 0]}), deco("tuft", "tail", [0.1, 0.16, 0.1], [0, -0.6, 0], patch),
    ];
  },
  ai: a => grazer(a, {shy: 7, roam: 10, stroll: 0.9, run: 3.6, rest: [3, 5], zigzag: 0.2, call: 18}),
  anim(m, {g, set}) {
    trot(set, stride(m, 0.9, 0.35, 0.6));
    const graze = m.state === "graze";
    set("head", graze ? -0.55 : 0, 0, graze ? 0 : Math.sin(m.age * 4 + m.id) * 0.04); // head down to the grass; chewing when up
    set("tail", -0.15, 0, Math.sin(m.age * 1.7 + m.id) * 0.35 + (Math.sin(m.age * 0.37 + m.id) > 0.9 ? Math.sin(m.age * 16) * 0.5 : 0)); // the slow swish, now and then a flick
    grow(m, g);
  },
});

/* ---------- ox ---------- */
/** Coats of an ox: [body, darker neck and shoulder]. */
const OX = {b: ["#8a5a38", "#5e3c26"], g: ["#6c6a66", "#454340"], w: ["#d8d0c0", "#8a7a64"]};
/**
 * Pure function. The parts of an ox: the cow's four-legged frame, heavier, with a hump over the shoulders and thick horns. Also drawn as a
 * figure by work/figures.js (the plow team), so it takes just the look.
 *
 * @param {{hue?: string}} look
 * @returns {object[]}
 * @example oxModel({hue: "b"}).some(p => p.name === "hump") // true
 */
export function oxModel({hue = "b"} = {}) {
  const [c, dark] = OX[hue[0]] ?? OX.b;
  return [
    ...legs4((n, sx, sz) => limb(n, "root", [0.22, 0.66, 0.22], [sx * 0.24, 0.66, sz * 0.46], c)),
    blk("body", "root", [0.8, 0.7, 1.35], [0, 1.0, 0], c),
    deco("hump", "body", [0.7, 0.28, 0.5], [0, 0.46, -0.3], dark),
    deco("dewlap", "body", [0.5, 0.3, 0.3], [0, -0.22, -0.62], dark),
    blk("head", "body", [0.44, 0.42, 0.44], [0, 0.12, -0.84], dark),
    deco("muzzle", "head", [0.34, 0.2, 0.12], [0, -0.12, -0.27], MUZZLE), ...pair("nostril", "head", [0.05, 0.04, 0.02], [0.08, -0.11, -0.335], "#4a2a22", DECAL),
    ...pair("horn", "head", [0.07, 0.07, 0.3], [0.26, 0.2, -0.04], HORN), ...pair("hornTip", "head", [0.06, 0.2, 0.06], [0.37, 0.3, -0.16], HORN), ...pair("ear", "head", [0.16, 0.06, 0.1], [0.28, 0.08, 0.1], c),
    ...flatEyes("head", 0.15, 0.06, -0.225, 0.055),
    limb("tail", "body", [0.07, 0.7, 0.07], [0, 0.25, 0.7], c, {rot: [-0.15, 0, 0]}), deco("tuft", "tail", [0.12, 0.2, 0.12], [0, -0.7, 0], dark),
  ];
}
const ox = entry("ox", {
  def: {name: "Ox", note: "Strong and slow. Villagers hitch it to a plow.", habitat: [[BIOME.FLATS, "land", 1], [BIOME.GLADE, "land", 1]],
    herd: [1, 2], size: [1.0, 1.3], health: 24, speed: 1.3, cap: 3, farm: true, uses: ["carry"], drives: HERD_DRIVES, blood: [0.8, 0.3, 0.3],
    drops: [["chop", 3, 4, 1], ["hide", 2, 3, 0.9]], snd: {idle: "bst_cow_moo", ...SND_BIG}, skin: {coat: "hide", parts: {"leg*": {marks: [{band: "bottom", rows: 1, c: "#2a2420"}]}}},
    buddy: {element: "beast", rarity: 2, catch: 0.45, size: "medium", moves: [move("headbutt", "Headbutt", "beast", 5, "melee"), move("stomp", "Stomp", "stone", 4, "melee")]}},
  variant: hue => ({hue: hue ?? ["b", "b", "g", "w"][Math.floor(Math.random() * 4)], young: false}),
  model: oxModel,
  ai: a => grazer(a, {shy: 5, roam: 8, stroll: 0.8, run: 3.2, rest: [3, 6], zigzag: 0.15, call: 22}),
  anim(m, {set}) {
    trot(set, stride(m, 0.8, 0.35, 0.5));
    set("head", m.state === "graze" ? -0.5 : 0, 0, m.state === "graze" ? 0 : Math.sin(m.age * 3 + m.id) * 0.03);
    set("tail", -0.15, 0, Math.sin(m.age * 1.5 + m.id) * 0.3);
  },
});

/* ---------- chicken ---------- */
const HEN = {w: "#f4f2ec", b: "#b8703a", k: "#3a3434"};
const CHICK = "#f6e070", COMB = "#d83030", BEAK = "#f0b030";
/** A rooster's neck feathers (hackle) and long tail plumes by hue: the hen's plain colour, the cock's gold or sheen. */
const ROOSTER = {w: {hackle: "#e6c46a", plume: "#f2efe6"}, b: {hackle: "#e8a230", plume: "#2e6a4a"}, k: {hackle: "#9a7a3a", plume: "#2a5a6a"}};
/** A rooster is this many times larger than a hen (model scale; the body is def.sex.rooster.size). */
const ROOSTER_SCALE = 1.15;
/** How much lower (share of height) a hen on her eggs is. */
const SIT_SQUASH = 0.8;
/** Chickens: the chance per second of a flutter hop while scared, and its upward speed. */
const FLUTTER = {rate: 2.5, up: 5};
/** The sexes of a chicken: each has its own name, size, voice and meat (mobs.js takes `def.sex[variant.sex]` over the kind's own fields). Meat counts are in farm/numbers.js CHICKEN.meat. */
const CHICKEN_SEX = {
  hen: {name: "Hen", drops: [["feather", 1, 2, 1], ["raw_chicken", 1, 1, 1]]},
  rooster: {name: "Rooster", size: [0.4, 0.69], drops: [["feather", 1, 2, 1], ["raw_chicken", 2, 2, 1]], snd: {idle: "bst_rooster_crow"}},
};
const chicken = entry("chicken", {
  def: {name: "Chicken", note: "Pecks for seeds; flutters up in a panic when chased. A hen has a small comb; a rooster is bigger, with a tall red comb and long tail plumes.", habitat: [[BIOME.FLATS, "land", 2], [BIOME.DELL, "land", 2], [BIOME.OASIS, "land", 1], [BIOME.BLOOM, "land", 1]],
    herd: [3, 6], size: [0.35, 0.6], health: 4, speed: 1.6, cap: 12, farm: true, uses: ["eggs"], drives: {shelter: "cover"}, blood: [0.9, 0.4, 0.4],
    drops: [["feather", 1, 2, 1], ["raw_chicken", 1, 1, 1]], dropsYoung: [["feather", 1, 1, 1]], sex: CHICKEN_SEX, snd: {idle: "bst_chicken_cluck", ...SND_SMALL}, skin: {coat: "feather", parts: {"leg*": {coat: "skin"}}},
    buddy: {element: "air", rarity: 1, catch: 0.8, size: "tiny", moves: [move("peck", "Peck", "beast", 2, "melee"), move("flutter", "Flutter", "air", 0, "buff")]}},
  variant: (hue, given) => ({...look(hue ?? pickLook(["w", "w", "b", "k"])), sex: given?.sex ?? sexFromRoll(Math.random())}),
  model: ({hue, young, sex}) => {
    const c = young ? CHICK : HEN[hue[0]] ?? HEN.w, cock = sex === "rooster" && !young, dress = ROOSTER[hue[0]] ?? ROOSTER.w;
    return [
      limb("legL", "root", [0.05, 0.2, 0.05], [-0.07, 0.2, 0.02], BEAK), limb("legR", "root", [0.05, 0.2, 0.05], [0.07, 0.2, 0.02], BEAK),
      blk("body", "root", [0.3, 0.3, 0.4], [0, 0.36, 0], c),
      limb("wingL", "body", [0.04, 0.2, 0.28], [-0.17, 0.1, 0.02], c), limb("wingR", "body", [0.04, 0.2, 0.28], [0.17, 0.1, 0.02], c),
      ...(cock ? [
        deco("plumeA", "body", [0.07, 0.34, 0.09], [0, 0.26, 0.27], dress.plume, {rot: [-0.75, 0, 0]}),
        deco("plumeB", "body", [0.06, 0.28, 0.08], [-0.06, 0.2, 0.27], dress.plume, {rot: [-0.55, 0, -0.3]}),
        deco("plumeC", "body", [0.06, 0.28, 0.08], [0.06, 0.2, 0.27], dress.plume, {rot: [-0.55, 0, 0.3]}),
        deco("hackle", "body", [0.32, 0.1, 0.14], [0, 0.17, -0.12], dress.hackle),
      ] : [deco("tailF", "body", [0.2, 0.22, 0.08], [0, 0.16, 0.22], hue[0] === "w" || young ? c : "#2a2626", {rot: [-0.4, 0, 0]})]),
      blk("head", "body", [0.18, 0.22, 0.18], [0, 0.24, -0.18], c),
      deco("beak", "head", [0.08, 0.06, 0.1], [0, -0.01, -0.13], BEAK),
      ...(young ? [] : cock
        ? [deco("comb", "head", [0.05, 0.18, 0.2], [0, 0.19, -0.01], COMB), deco("wattle", "head", [0.07, 0.11, 0.04], [0, -0.11, -0.1], COMB)]
        : [deco("comb", "head", [0.03, 0.05, 0.1], [0, 0.135, -0.01], COMB)]),
      ...flatEyes("head", 0.092, 0.04, -0.06, 0.035),
    ];
  },
  ai(a) {
    const {m, dt} = a, b = m.body;
    if (m.bst.fleeT > 0 && b.onGround && Math.random() < dt * FLUTTER.rate) { b.vy = FLUTTER.up; b.onGround = false; say(a, "bst_chicken_squawk", 0.6); }
    if (m.needs?.sitting && m.bst.fleeT <= 0 && !(m.provoked > 0)) { m.state = "idle"; steer(a, m.dir, 0, {face: false}); return drive(a, {step: 0.6}); } // a hen sits on her eggs (farm/flock.js) until she is scared off
    return grazer(a, {shy: 5, roam: 6, stroll: 0.9, run: 3.4, rest: [1, 2], zigzag: 0.9, call: 10});
  },
  anim(m, {g, set}) {
    const b = m.body, flap = !b.onGround || m.state === "flee" ? Math.sin(m.age * 22) * 0.8 + 0.8 : 0;
    const s = stride(m, 1.6, 0.6, 0.8);
    set("legL", s); set("legR", -s);
    set("wingL", 0, 0, -flap); set("wingR", 0, 0, flap);
    set("head", m.state === "graze" ? -0.6 * Math.max(0, Math.sin(m.age * 7 + m.id)) : 0); // pecking
    grow(m, g);
    if (m.variant.sex === "rooster" && !m.variant.young) g.scale.multiplyScalar(ROOSTER_SCALE);
    if (m.needs?.sitting) g.scale.y *= SIT_SQUASH; // a sitting hen is low and round
  },
});

/* ---------- llama ---------- */
const LLAMA = {c: "#e8dcc0", b: "#9a6a40", w: "#f2efe6", g: "#a8a09a"};
const BLANKET = ["#c03a3a", "#2a8a8a", "#d8a030", "#6a4ab0"];
/** Llamas: crowded within `near` blocks for `patience` s (or hit) they pin their ears and chew for `wind` s, then spit; `every` s between spits. */
const LLAMA_SPIT = {near: 3, patience: 1.5, wind: 0.9, every: 4, look: "pebble", speed: 12, damage: 1, gravity: 6, sound: "bst_llama_spit", windSound: "bst_llama_hum"};
const llama = entry("llama", {
  def: {name: "Llama", note: "Woolly hill walker. Pins its ears back, chews, then spits.", habitat: [[BIOME.PEAKS, "land", 2], [BIOME.MESA, "land", 2], [BIOME.NEEDLE, "land", 1]],
    herd: [2, 4], size: [0.7, 1.9], health: 16, speed: 1.6, cap: 8, farm: true, uses: ["shear", "carry", "ride"], drives: HERD_DRIVES, step: 1.05, blood: [0.8, 0.3, 0.3],
    drops: [["tuft", 1, 3, 1], ["hide", 1, 1, 0.5]], snd: {idle: "bst_llama_hum", ...SND_BIG}, skin: {coat: "wool", parts: {"head|snout|ear*": {coat: "fur", amount: 0.7}, blanket: {coat: "knit"}}},
    buddy: {element: "air", rarity: 2, catch: 0.5, size: "medium", moves: [move("spit", "Spit", "water", 3, "shot"), move("wool_wall", "Wool Wall", "beast", 0, "buff")]}},
  variant: hue => {
    const h = hue ?? pickLook(["c", "b", "w", "g"]);
    return {...look(h), blanket: BLANKET[h.charCodeAt(0) % BLANKET.length]};
  },
  model: ({hue, blanket}) => {
    const c = LLAMA[hue[0]] ?? LLAMA.c;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.14, 0.78, 0.14], [sx * 0.16, 0.78, sz * 0.34], c)),
      blk("body", "root", [0.48, 0.5, 0.9], [0, 1.02, 0], c),
      deco("blanket", "body", [0.52, 0.08, 0.46], [0, 0.26, -0.02], blanket, DECAL), deco("fringe", "body", [0.54, 0.16, 0.44], [0, 0.14, -0.02], blanket, DECAL),
      deco("tailL", "body", [0.12, 0.2, 0.1], [0, 0.12, 0.48], c, {rot: [0.4, 0, 0]}),
      stalk("neck", "body", [0.24, 0.7, 0.26], [0, 0.1, -0.38], c, {rot: [-0.1, 0, 0]}),
      blk("head", "neck", [0.24, 0.26, 0.36], [0, 0.74, -0.06], c),
      deco("snout", "head", [0.2, 0.18, 0.14], [0, -0.05, -0.22], c), deco("mouth", "head", [0.12, 0.03, 0.02], [0, -0.1, -0.295], "#4a3a30", DECAL),
      stalk("earL", "head", [0.06, 0.2, 0.06], [-0.08, 0.12, 0.08], c), stalk("earR", "head", [0.06, 0.2, 0.06], [0.08, 0.12, 0.08], c),
      ...flatEyes("head", 0.125, 0.05, -0.06, 0.045),
    ];
  },
  ai(a) {
    const {m, dt} = a;
    m.bst.crowd = a.dist < LLAMA_SPIT.near && !a.ctx.player.dead ? (m.bst.crowd ?? 0) + dt : 0;
    if (m.bst.crowd > LLAMA_SPIT.patience || m.provoked > 0 || m.bst.winding > 0) {
      a.face(a.toP); steer(a, a.toP, 0, {face: false});
      m.state = "alert";
      if (!volley(a, LLAMA_SPIT) && m.bst.shotT > 0 && !(m.provoked > 0)) { m.bst.crowd = 0; go(m, "walk", 2); m.dir = a.toP + Math.PI; } // spat: walks off
      return drive(a, {step: 1.05});
    }
    return grazer(a, {shy: 0, roam: 8, stroll: 1, run: 4, rest: [3, 5], call: 20, step: 1.05});
  },
  anim(m, {g, set}) {
    trot(set, stride(m, 0.9, 0.35, 0.7));
    const alert = m.state === "alert", graze = m.state === "graze";
    set("neck", graze ? 0.9 : alert ? -0.35 : -0.1);
    set("head", graze ? 0.4 : alert ? 0.25 : 0, 0, alert ? Math.sin(m.age * 14) * 0.06 : 0); // the tell: head up, chewing
    set("earL", alert ? 1.1 : 0, 0, alert ? 0 : -0.1); set("earR", alert ? 1.1 : 0, 0, alert ? 0 : 0.1); // ears pinned back
    grow(m, g);
  },
});

/* ---------- duck ---------- */
const DUCK = {m: ["#9a9a92", "#2a7a3a", "#6a4a30"], f: ["#9a7a52", "#7a5a3a", "#6a4a30"], w: ["#f4f2ec", "#f4f2ec", "#f4f2ec"]};
const BILL = "#f0a030";
/** Ducks float with their feet this far under the surface; paddle at `paddle`, flee at `run` blocks per second; a fast approach within `shy` scares them. */
const DUCK_SWIM = {float: 0.12, paddle: 0.9, run: 3.2, shy: 6, roam: 8, turn: 3};

/** Query. The height of the water surface over a body (the top of its column of water), or null when it is not in water. */
function surfaceOver(world, b) {
  let y = Math.floor(b.y + 0.3);
  if (!wet(world, b.x, y, b.z)) y--;
  if (!wet(world, b.x, y, b.z)) return null;
  while (wet(world, b.x, y + 1, b.z)) y++;
  return y + 1;
}

/**
 * Command. A duck on a pond: floats at the surface, paddles round its home, turns back at the shore; a fast approach or a hit sends it
 * paddling away with its wings flapping. On land it waddles about like a grazer.
 */
function paddle(a) {
  const {m, mobs, ctx} = a, b = m.body, w = mobs.world, top = surfaceOver(w, b);
  if (top === null) return grazer(a, {shy: DUCK_SWIM.shy, roam: 4, stroll: 0.7, run: 2.4, rest: [2, 3], call: 12});
  if (m.scatter > 0) m.scatter -= a.dt; // a loud sound (alive/reactions.js `scatter`)
  const scared = (a.dist < DUCK_SWIM.shy && ctx.playerSpeed > 1.2) || m.provoked > 0 || m.scatter > 0 || (m.fleeTimer > 0 && m.fleeFrom);
  if (scared && m.state !== "flee") { go(m, "flee", 3); m.dir = a.toP + Math.PI; say(a, "bst_duck_quack"); for (const o of mates(a)) if (o.state !== "flee") { go(o, "flee", 3); o.dir = m.dir; } }
  if (m.state !== "flee" && m.timer <= 0) {
    go(m, Math.random() < 0.3 ? "idle" : "walk", DUCK_SWIM.turn * (0.6 + Math.random() * 0.8));
    m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > DUCK_SWIM.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2;
  }
  const ahead = [b.x - Math.sin(m.dir) * (b.w + 0.5), b.z - Math.cos(m.dir) * (b.w + 0.5)];
  if (!wet(w, ahead[0], top - 0.5, ahead[1])) { m.dir += Math.PI * (0.6 + Math.random() * 0.4); m.timer = Math.min(m.timer, 1); }
  steer(a, m.dir, m.state === "flee" ? DUCK_SWIM.run : m.state === "walk" ? DUCK_SWIM.paddle : 0, {fly: true});
  hover(a, top - DUCK_SWIM.float, {gain: 2, max: 2});
  if (m.state !== "flee") a.idleSound(14);
  return drive(a, {gravity: 0, jump: 0, drag: 1});
}

const duck = entry("duck", {
  def: {name: "Duck", note: "Paddles on ponds. The drake bobs its green head.", habitat: [[BIOME.FLATS, "water", 2], [BIOME.GLADE, "water", 2], [BIOME.WOODS, "water", 2], [BIOME.WEALD, "water", 2], [BIOME.BOG, "water", 2], [BIOME.BOG, "shallow", 1], [BIOME.OASIS, "shallow", 1]],
    herd: [2, 5], size: [0.4, 0.45], health: 4, speed: 1, cap: 10, swim: true, farm: true, uses: ["eggs"], blood: [0.9, 0.4, 0.4],
    drops: [["feather", 1, 2, 1], ["chop", 1, 1, 0.5]], snd: {idle: "bst_duck_quack", ...SND_SMALL}, skin: {coat: "feather", parts: {bill: {coat: "horn", amount: 0.4}}},
    buddy: {element: "water", rarity: 1, catch: 0.75, size: "tiny", moves: [move("splash", "Splash", "water", 2, "area"), move("dive", "Dive", "water", 3, "melee")]}},
  variant: hue => ({hue: hue ?? ["m", "f", "f", "w"][Math.floor(Math.random() * 4)]}),
  model: ({hue}) => {
    const [body, head, wing] = DUCK[hue] ?? DUCK.m;
    return [
      limb("legL", "root", [0.04, 0.08, 0.04], [-0.06, 0.08, 0.02], BILL), limb("legR", "root", [0.04, 0.08, 0.04], [0.06, 0.08, 0.02], BILL),
      blk("body", "root", [0.26, 0.2, 0.4], [0, 0.17, 0], body),
      ...(hue === "m" ? [deco("breast", "body", [0.24, 0.16, 0.08], [0, 0.0, -0.19], "#6a3a2a", DECAL)] : []),
      deco("tailD", "body", [0.14, 0.08, 0.1], [0, 0.08, 0.22], hue === "m" ? "#1a1a1a" : wing, {rot: [-0.5, 0, 0]}),
      limb("wingL", "body", [0.03, 0.12, 0.28], [-0.14, 0.08, 0.02], wing), limb("wingR", "body", [0.03, 0.12, 0.28], [0.14, 0.08, 0.02], wing),
      blk("head", "body", [0.15, 0.15, 0.16], [0, 0.17, -0.17], head),
      ...(hue === "m" ? [deco("ring", "head", [0.16, 0.03, 0.17], [0, -0.09, 0], "#f4f2ec")] : []),
      deco("bill", "head", [0.1, 0.04, 0.12], [0, -0.03, -0.13], hue === "f" ? "#c08030" : BILL),
      ...flatEyes("head", 0.077, 0.03, -0.04, 0.03),
    ];
  },
  ai: paddle,
  anim(m, {g, set}) {
    const fleeing = m.state === "flee", flap = fleeing ? Math.sin(m.age * 20) * 0.7 + 0.9 : 0;
    set("wingL", 0, 0, -flap); set("wingR", 0, 0, flap);
    const s = stride(m, 1.6, 0.8, 0.8); set("legL", s); set("legR", -s);
    set("head", m.variant.hue === "m" && m.state === "idle" ? Math.max(0, Math.sin(m.age * 5 + m.id)) * -0.35 : 0); // the drake's head bob
    g.rotation.z = Math.sin(m.age * 1.3 + m.id) * 0.06; // rocking on the water
    g.position.y += clamp(Math.sin(m.age * 1.1 + m.id) * 0.02, -0.02, 0.02);
  },
});

export const FARM_KINDS = {pig, cow, ox, chicken, llama, duck};
