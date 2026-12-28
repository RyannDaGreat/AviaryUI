/**
 * Savanna, zoo and cold animals of the bestiary (agents/plans/bestiary.md, kinds 1-9): giraffe, elephant, zebra, lion, hippo, rhino,
 * flamingo, meerkat and penguin. Real animals with their real names, built as box models in the game's style. Each has one habit you
 * notice: the giraffe browses tree crowns, the elephant flares its ears before a charge, the zebra herd bolts in a zigzag, the lion rests
 * by day and growls before it pounces, the hippo yawns before it bites, the rhino charges in a line it cannot steer, the flamingo flock
 * lifts off together, the meerkat sentry squeaks and the colony drops out of sight, the penguin belly-slides.
 */
import {clamp} from "../noise.js";
import {limb, deco, blk, stalk, entry, grazer, guardian, swimmer, go, steer, drive, say, hover, groundY, mates, warn, touching, hurtPlayer, power, pair, eyes, legs4, trot, pace, stride} from "./kit.js";
import {move} from "./schema.js";
import {BIOME} from "../biomes.js";

/* ---------- shared pieces ---------- */

/** Size multiplier of a young animal (calf, cub, chick): its model and its body. */
export const YOUNG_SCALE = 0.55;
/** Pure function. A look with `young` when the hue key ends in "y". @example youngLook("y").young // true */
const youngLook = hue => ({hue, young: hue.endsWith("y")});
/** Command. Scales a young animal's model (the enemies/index.js wrapper resets the scale each frame). */
const grow = (m, g) => { if (m.variant.young) g.scale.multiplyScalar(YOUNG_SCALE); };

/** Generic voices: small and big hurt / die (bestiary/sounds.js). */
const SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"}, SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};

/* ---------- 1. giraffe ---------- */
const GIRAFFE_HIDE = "#ddb05a", GIRAFFE_PATCH = "#8a5426", GIRAFFE_DARK = "#4a2e18";
const giraffe = entry("giraffe", {
  def: {name: "Giraffe", note: "Browses the tops of savanna trees. Gentle, and shy of you.", habitat: [[BIOME.SAVANNA, "land", 3]], herd: [2, 4], size: [1.0, 3.6], health: 22, speed: 1.6, cap: 7, blood: [0.8, 0.6, 0.4], jump: 7.4,
    drops: [["chop", 2, 3, 1], ["hide", 1, 2, 0.8]], snd: {idle: "bst_giraffe_hum", ...SND_BIG},
    buddy: {element: "grass", rarity: 2, catch: 0.45, size: "huge", moves: [move("neck_swing", "Neck Swing", "beast", 5, "melee"), move("treetop", "Treetop Snack", "grass", 0, "buff")]}},
  variant: hue => youngLook(hue ?? (Math.random() < 0.25 ? "y" : "a")),
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.16, 1.35, 0.16], [sx * 0.2, 1.35, sz * 0.42], GIRAFFE_HIDE)),
    ...legs4((n, sx, sz) => deco(`hoof${n}`, n, [0.19, 0.12, 0.19], [0, -1.29, 0], GIRAFFE_DARK)),
    ...legs4((n, sx, sz) => deco(`knee${n}`, n, [0.18, 0.1, 0.18], [0, -0.7, 0], GIRAFFE_PATCH)),
    blk("body", "root", [0.62, 0.6, 1.15], [0, 1.6, 0], GIRAFFE_HIDE, {rot: [-0.12, 0, 0]}),
    ...[[-0.36, 0.1], [0.05, -0.05], [0.38, 0.12], [-0.12, -0.2], [0.24, -0.22]].flatMap(([z, y], i) => [deco(`patch${i}`, "body", [0.64, 0.2, 0.22], [0, y, z], GIRAFFE_PATCH)]),
    deco("patchTop", "body", [0.28, 0.62, 0.3], [0.1, 0.01, -0.1], GIRAFFE_PATCH),
    stalk("neck", "body", [0.26, 1.55, 0.3], [0, 0.18, -0.46], GIRAFFE_HIDE, {rot: [-0.32, 0, 0]}),
    ...[0.25, 0.7, 1.15].map((y, i) => deco(`npatch${i}`, "neck", [0.28, 0.18, 0.24], [0, y, 0], GIRAFFE_PATCH)),
    deco("mane", "neck", [0.07, 1.4, 0.08], [0, 0.78, 0.18], GIRAFFE_DARK),
    blk("head", "neck", [0.28, 0.28, 0.32], [0, 1.6, -0.02], GIRAFFE_HIDE, {rot: [0.32, 0, 0]}),
    deco("muzzle", "head", [0.22, 0.2, 0.28], [0, -0.03, -0.27], "#c89a56"),
    deco("nose", "head", [0.16, 0.06, 0.06], [0, 0.04, -0.42], GIRAFFE_DARK),
    ...pair("horn", "head", [0.06, 0.17, 0.06], [0.07, 0.22, 0.08], GIRAFFE_PATCH), ...pair("knob", "head", [0.08, 0.06, 0.08], [0.07, 0.32, 0.08], GIRAFFE_DARK),
    ...pair("ear", "head", [0.14, 0.05, 0.07], [0.2, 0.1, 0.1], GIRAFFE_HIDE),
    ...eyes("head", 0.145, 0.06, -0.04),
    limb("tail", "body", [0.06, 0.7, 0.06], [0, 0.18, 0.58], GIRAFFE_HIDE, {rot: [-0.15, 0, 0]}), deco("tuft", "tail", [0.11, 0.18, 0.11], [0, -0.7, 0], GIRAFFE_DARK),
  ],
  ai: a => grazer(a, {shy: 9, roam: 10, stroll: 1.3, run: 6.5, rest: [3, 5], zigzag: 0.15, call: 30}),
  anim(m, {g, set}) {
    const s = stride(m, 0.55, 0.16);
    pace(set, s);
    const run = m.state === "flee";
    set("neck", -0.32 + (run ? Math.sin(m.phase * 0.55) * 0.18 : Math.sin(m.age * 0.7 + m.id) * 0.04));
    set("head", 0.32 + (m.state === "graze" ? Math.sin(m.age * 3.4) * 0.12 + 0.2 : 0)); // nibbling at the crowns while it stands
    set("tail", -0.15, 0, Math.sin(m.age * 2.5 + m.id) * 0.35);
    grow(m, g);
  },
});

/* ---------- 2. elephant ---------- */
const ELE = "#8d8c92", ELE_DARK = "#6f6e75", TUSK = "#efe8d6";
const ELEPHANT = {warn: 7, strike: 9, warnTime: 1.4, charge: {speed: 6, time: 1.6}, damage: 6, knock: 10, rest: 2.4, roam: 12, stroll: 1.1, warnSound: "bst_elephant_trumpet"};
const elephant = entry("elephant", {
  def: {name: "Elephant", neutral: true, note: "Herds walk to the water. Ears flare before a charge.", habitat: [[BIOME.SAVANNA, "land", 2]], herd: [2, 4], size: [2.0, 2.7], health: 60, speed: 1.2, cap: 6, weight: 0.15, step: 1.05, jump: 8, blood: [0.6, 0.55, 0.55],
    drops: [["chop", 3, 5, 1], ["hide", 2, 3, 1]], snd: {idle: "bst_elephant_rumble", ...SND_BIG},
    buddy: {element: "stone", rarity: 3, catch: 0.3, size: "huge", moves: [move("trample", "Trample", "stone", 8, "melee"), move("trunk_spray", "Trunk Spray", "water", 4, "shot")]}},
  variant: hue => youngLook(hue ?? (Math.random() < 0.3 ? "y" : "a")),
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.5, 1.25, 0.5], [sx * 0.52, 1.25, sz * 0.72], ELE)),
    ...legs4((n) => deco(`toe${n}`, n, [0.52, 0.1, 0.1], [0, -1.18, -0.21], TUSK)),
    blk("body", "root", [1.55, 1.35, 2.3], [0, 1.85, 0], ELE),
    deco("back", "body", [1.2, 0.2, 1.7], [0, 0.72, 0.1], ELE_DARK), deco("rump", "body", [1.4, 1.1, 0.2], [0, -0.05, 1.18], ELE_DARK),
    blk("head", "body", [1.0, 1.05, 0.75], [0, 0.32, -1.45], ELE),
    deco("brow", "head", [1.02, 0.25, 0.4], [0, 0.42, 0.05], ELE_DARK),
    ...eyes("head", 0.42, 0.1, -0.3, 0.07),
    ...pair("tusk", "head", [0.11, 0.11, 0.6], [0.3, -0.42, -0.55], TUSK, {rot: [0.45, 0, 0]}),
    limb("earL", "head", [0.12, 1.05, 0.95], [-0.5, 0.42, 0.05], ELE_DARK, {rot: [0, 0.35, 0]}),
    limb("earR", "head", [0.12, 1.05, 0.95], [0.5, 0.42, 0.05], ELE_DARK, {rot: [0, -0.35, 0]}),
    limb("trunk1", "head", [0.36, 0.6, 0.36], [0, -0.15, -0.36], ELE, {rot: [0.25, 0, 0]}),
    limb("trunk2", "trunk1", [0.29, 0.55, 0.29], [0, -0.58, 0], ELE),
    limb("trunk3", "trunk2", [0.23, 0.45, 0.23], [0, -0.53, 0], ELE), deco("trunkTip", "trunk3", [0.26, 0.08, 0.26], [0, -0.44, 0], ELE_DARK),
    limb("tail", "body", [0.08, 0.8, 0.08], [0, 0.4, 1.17], ELE_DARK, {rot: [-0.12, 0, 0]}), deco("tailTuft", "tail", [0.13, 0.16, 0.13], [0, -0.8, 0], "#3a3a3e"),
  ],
  ai(a) {
    const {m} = a;
    // a mother defends a calf: the warning starts farther out when a young mate is near
    const calfNear = !m.variant.young && mates(a).some(o => o.variant.young);
    if (m.variant.young) return grazer(a, {shy: 6, roam: 4, stroll: 1.3, run: 4, rest: [2, 3]});
    return guardian(a, {...ELEPHANT, warn: calfNear ? ELEPHANT.warn + 3 : ELEPHANT.warn, hitSound: "bst_elephant_trumpet"});
  },
  anim(m, {g, P, set}) {
    trot(set, stride(m, 0.6, 0.22, 0.55));
    const alert = m.state === "alert", charge = m.state === "charge";
    const flare = alert || charge ? 1.35 : 0.35 + Math.sin(m.age * 1.3 + m.id) * 0.12; // the tell: ears spread wide
    set("earL", 0, flare); set("earR", 0, -flare);
    if (alert) { set("trunk1", -1.6 + Math.sin(m.age * 9) * 0.1); set("trunk2", -0.6); set("trunk3", -0.4); set("head", -0.25); }
    else if (charge) { set("trunk1", 0.6); set("trunk2", 0.2); set("trunk3", 0.1); set("head", 0.15); }
    else { const k = Math.sin(m.age * 1.1 + m.id); set("trunk1", 0.25 + k * 0.15); set("trunk2", 0.2 + k * 0.2); set("trunk3", 0.3 + k * 0.25); set("head", 0); }
    set("tail", -0.12, 0, Math.sin(m.age * 2 + m.id) * 0.3);
    P.body.position.y = 1.85 + (m.state === "recover" ? -0.1 : 0);
    grow(m, g);
  },
});

/* ---------- 3. zebra ---------- */
const ZW = "#f1efe8", ZB = "#1c1c20";
const zebra = entry("zebra", {
  def: {name: "Zebra", note: "Grazes in herds and bolts in a zigzag when scared.", habitat: [[BIOME.SAVANNA, "land", 5]], herd: [3, 6], size: [0.9, 1.7], health: 14, speed: 2, cap: 12, blood: [0.8, 0.3, 0.3],
    drops: [["chop", 1, 2, 1], ["hide", 1, 1, 0.6]], snd: {idle: "bst_zebra_bark", ...SND_BIG},
    buddy: {element: "air", rarity: 1, catch: 0.55, size: "medium", moves: [move("buck", "Buck Kick", "beast", 4, "melee"), move("dazzle", "Dazzle Stripes", "air", 0, "buff")]}},
  variant: hue => youngLook(hue ?? (Math.random() < 0.2 ? "y" : "a")),
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.14, 0.78, 0.14], [sx * 0.18, 0.78, sz * 0.42], ZW)),
    ...legs4(n => [deco(`ls1${n}`, n, [0.16, 0.08, 0.16], [0, -0.25, 0], ZB), deco(`ls2${n}`, n, [0.16, 0.08, 0.16], [0, -0.45, 0], ZB), deco(`hf${n}`, n, [0.16, 0.1, 0.16], [0, -0.73, 0], ZB)]).flat(),
    blk("body", "root", [0.56, 0.56, 1.18], [0, 1.08, 0], ZW),
    ...[-0.48, -0.26, -0.04, 0.18, 0.38].map((z, i) => deco(`st${i}`, "body", [0.58, 0.58, 0.09], [0, 0, z], ZB)),
    deco("rumpStripe", "body", [0.58, 0.09, 0.3], [0, 0.12, 0.5], ZB),
    stalk("neck", "body", [0.22, 0.7, 0.32], [0, 0.12, -0.5], ZW, {rot: [-0.55, 0, 0]}),
    ...[0.2, 0.42].map((y, i) => deco(`ns${i}`, "neck", [0.24, 0.08, 0.34], [0, y, 0], ZB)),
    deco("mane", "neck", [0.06, 0.72, 0.1], [0, 0.36, 0.19], ZB), deco("maneTop", "neck", [0.08, 0.06, 0.14], [0, 0.72, 0.12], ZB),
    blk("head", "neck", [0.24, 0.26, 0.3], [0, 0.72, -0.04], ZW, {rot: [0.85, 0, 0]}),
    deco("snout", "head", [0.2, 0.2, 0.3], [0, -0.05, -0.27], ZW), deco("noseTip", "head", [0.21, 0.16, 0.1], [0, -0.06, -0.44], ZB),
    deco("hs1", "head", [0.26, 0.05, 0.32], [0, 0.06, 0], ZB),
    ...pair("ear", "head", [0.07, 0.15, 0.06], [0.08, 0.18, 0.08], ZW), ...eyes("head", 0.125, 0.05, -0.05),
    limb("tail", "body", [0.05, 0.55, 0.05], [0, 0.2, 0.6], ZW, {rot: [-0.25, 0, 0]}), deco("ttuft", "tail", [0.09, 0.16, 0.09], [0, -0.55, 0], ZB),
  ],
  ai: a => grazer(a, {shy: 10, roam: 9, stroll: 1.4, run: 7.2, rest: [2, 4], zigzag: 0.9, call: 18}),
  anim(m, {g, set}) {
    trot(set, stride(m, 0.8, 0.3, 0.8));
    const graze = m.state === "graze";
    set("neck", graze ? 0.35 + Math.sin(m.age * 2 + m.id) * 0.05 : -0.55 + (m.state === "flee" ? Math.sin(m.phase * 0.8) * 0.08 : 0));
    set("head", graze ? 0.7 : 0.85);
    set("tail", -0.25 - (m.state === "flee" ? 0.6 : 0), 0, Math.sin(m.age * 3 + m.id) * 0.4);
    g.position.y += m.state === "flee" ? Math.abs(Math.sin(m.phase * 0.8)) * 0.08 : 0;
    grow(m, g);
  },
});

/* ---------- 4. lion ---------- */
const LION = "#c99a4c", LION_BELLY = "#e2c48a", MANE = "#6a3a1a";
const LION_FIGHT = {warn: 10, strike: 7, warnTime: 1.3, charge: {speed: 8, time: 1}, pounce: {up: 6.5, speed: 8.5}, damage: 5, knock: 6, rest: 2.2, roam: 10, stroll: 1.2, warnSound: "bst_lion_growl", hitSound: "bst_lion_roar", lie: true};
const lion = entry("lion", {
  def: {name: "Lion", neutral: true, note: "Dozes in the shade by day. Growls and lashes before pouncing.", habitat: [[BIOME.SAVANNA, "land", 2]], herd: [2, 3], size: [1.0, 1.25], health: 30, speed: 2.2, cap: 5, danger: 2, blood: [0.75, 0.2, 0.2],
    drops: [["chop", 2, 3, 1], ["hide", 1, 2, 1]], snd: {idle: "bst_lion_rumble", ...SND_BIG},
    buddy: {element: "fire", rarity: 3, catch: 0.3, size: "medium", moves: [move("pounce", "Pounce", "beast", 7, "melee"), move("roar", "Roar", "fire", 0, "area")]}},
  variant: hue => {
    const h = hue ?? (Math.random() < 0.3 ? "m" : Math.random() < 0.3 ? "fy" : "f");
    return {hue: h, mane: h.startsWith("m"), young: h.endsWith("y")};
  },
  model: ({mane}) => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.2, 0.62, 0.2], [sx * 0.2, 0.62, sz * 0.48], LION)),
    ...legs4(n => deco(`paw${n}`, n, [0.23, 0.1, 0.26], [0, -0.57, -0.03], LION_BELLY)),
    blk("body", "root", [0.58, 0.52, 1.3], [0, 0.86, 0], LION), deco("belly", "body", [0.5, 0.08, 1.1], [0, -0.26, 0], LION_BELLY),
    blk("head", "body", [0.44, 0.42, 0.42], [0, 0.18, -0.78], LION),
    deco("muzzle", "head", [0.28, 0.2, 0.18], [0, -0.08, -0.26], LION_BELLY), deco("nose", "head", [0.12, 0.07, 0.04], [0, 0.0, -0.36], "#4a2a20"),
    ...pair("ear", "head", [0.1, 0.1, 0.06], [0.16, 0.24, 0.02], mane ? MANE : LION), ...eyes("head", 0.12, 0.08, -0.2, 0.055),
    ...(mane ? [deco("mane", "head", [0.74, 0.72, 0.36], [0, 0.0, 0.16], MANE), deco("maneChin", "head", [0.4, 0.2, 0.2], [0, -0.3, -0.12], MANE), deco("maneNeck", "body", [0.62, 0.56, 0.3], [0, 0.08, -0.5], MANE)] : []),
    limb("tail", "body", [0.07, 0.7, 0.07], [0, 0.16, 0.64], LION, {rot: [-0.9, 0, 0]}), deco("ttuft", "tail", [0.13, 0.17, 0.13], [0, -0.7, 0], MANE),
  ],
  ai(a) {
    if (a.m.variant.young) return grazer(a, {shy: 5, roam: 5, stroll: 1.3, run: 4.5, rest: [2, 3]});
    return guardian(a, LION_FIGHT);
  },
  anim(m, {g, P, set}) {
    const lying = m.state === "rest", crouch = m.state === "alert", air = m.state === "pounce";
    if (lying) { // flat on its belly, front legs forward, head up and looking round
      P.body.position.y = 0.36; for (const n of ["legFL", "legFR"]) set(n, -1.45); for (const n of ["legBL", "legBR"]) set(n, 1.45);
      set("head", 0, Math.sin(m.age * 0.4 + m.id) * 0.5); set("tail", -1.35, 0, Math.sin(m.age * 1.2) * 0.2);
    } else {
      P.body.position.y = crouch ? 0.7 : 0.86;
      trot(set, air ? 0.9 : stride(m, 0.9, 0.3, 0.85));
      if (air) { set("legFL", -1.2); set("legFR", -1.2); set("legBL", 1); set("legBR", 1); }
      set("head", crouch ? 0.15 : 0, crouch ? 0 : Math.sin(m.age * 0.6 + m.id) * 0.15);
      set("tail", crouch ? -0.4 : -0.9, 0, crouch ? Math.sin(m.age * 14) * 0.7 : Math.sin(m.age * 2) * 0.25); // the tell: the tail lashes
    }
    grow(m, g);
  },
});

/* ---------- 5. hippo ---------- */
const HIPPO = "#7d6c7c", HIPPO_PINK = "#d8909a", HIPPO_DARK = "#5f5160";
const HIPPO_FIGHT = {warn: 6, strike: 5, warnTime: 1.5, charge: {speed: 5.5, time: 1.1}, damage: 6, knock: 7, rest: 2.5, roam: 8, stroll: 0.9, warnSound: "bst_hippo_bellow", hitSound: "bst_hippo_grunt"};
const hippo = entry("hippo", {
  def: {name: "Hippo", neutral: true, note: "Wallows in the shallows. A wide yawn means keep away.", habitat: [[BIOME.SAVANNA, "shallow", 2], [BIOME.OASIS, "shallow", 1]], herd: [1, 3], size: [1.6, 1.35], health: 48, speed: 1.1, cap: 5, danger: 2, weight: 0.25, blood: [0.75, 0.25, 0.3],
    drops: [["chop", 3, 4, 1], ["hide", 1, 2, 0.8]], snd: {idle: "bst_hippo_grunt", ...SND_BIG},
    buddy: {element: "water", rarity: 2, catch: 0.35, size: "large", moves: [move("chomp", "Chomp", "beast", 7, "melee"), move("mud_wallow", "Mud Wallow", "water", 0, "buff")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.36, 0.42, 0.36], [sx * 0.45, 0.42, sz * 0.62], HIPPO)),
    blk("body", "root", [1.35, 1.0, 1.9], [0, 0.88, 0], HIPPO), deco("belly", "body", [1.2, 0.15, 1.6], [0, -0.48, 0], HIPPO_PINK),
    deco("back", "body", [1.0, 0.15, 1.4], [0, 0.55, 0.1], HIPPO_DARK),
    part3("jawTop", "body", [0.95, 0.4, 0.8], [0, 0.1, -0.95], [0, 0.1, -0.35], HIPPO),
    ...pair("eyebump", "jawTop", [0.2, 0.18, 0.18], [0.3, 0.38, 0.1], HIPPO), ...eyes("jawTop", 0.3, 0.42, 0.0, 0.07),
    ...pair("ear", "jawTop", [0.09, 0.12, 0.07], [0.36, 0.5, 0.25], HIPPO_DARK), ...pair("nostril", "jawTop", [0.12, 0.07, 0.1], [0.22, 0.31, -0.66], HIPPO_DARK),
    deco("mouthTop", "jawTop", [0.85, 0.06, 0.7], [0, -0.13, -0.32], HIPPO_PINK), ...pair("fangTop", "jawTop", [0.09, 0.16, 0.09], [0.33, -0.2, -0.6], TUSK),
    part3("jawLow", "body", [0.9, 0.24, 0.78], [0, -0.12, -0.95], [0, -0.1, -0.35], HIPPO),
    deco("mouthLow", "jawLow", [0.8, 0.05, 0.68], [0, 0.03, -0.34], HIPPO_PINK), ...pair("fangLow", "jawLow", [0.11, 0.22, 0.11], [0.32, 0.12, -0.62], TUSK),
    limb("tail", "body", [0.12, 0.3, 0.06], [0, 0.2, 0.96], HIPPO_DARK, {rot: [-0.3, 0, 0]}),
  ],
  ai(a) {
    const {m} = a;
    if (a.water) { // wallowing: floats with the eyes over the surface; the yawn is the warning
      if (a.dist < HIPPO_FIGHT.warn && m.state !== "charge" && m.state !== "recover" && m.state !== "alert") { go(m, "alert", HIPPO_FIGHT.warnTime); warn(m, HIPPO_FIGHT.warnTime); say(a, "bst_hippo_bellow"); }
      if (m.state === "alert" && m.timer <= 0) { go(m, a.dist < HIPPO_FIGHT.strike ? "charge" : "idle", HIPPO_FIGHT.charge.time); m.dir = a.toP; m.bst.landed = false; }
      if (m.state === "charge") { steer(a, m.dir, HIPPO_FIGHT.charge.speed); if (!m.bst.landed && touching(a, 1.8, 2)) { m.bst.landed = true; hurtPlayer(a, HIPPO_FIGHT.damage * power(m), HIPPO_FIGHT.knock, "hippo"); } if (m.timer <= 0) go(m, "recover", 2); }
      else if (m.state === "alert") a.face(a.toP);
      else steer(a, m.dir + Math.sin(m.age * 0.2) * 0.5, m.state === "recover" ? 0 : 0.5);
      const b = m.body; b.vy += (0.2 - b.vy) * Math.min(1, a.dt * 3); // floats low: buoyancy just under the body's height
      return drive(a, {gravity: 3, drag: 1});
    }
    return guardian(a, HIPPO_FIGHT);
  },
  anim(m, {set}) {
    trot(set, stride(m, 0.9, 0.3, 0.6));
    const yawn = m.state === "alert" ? clamp(1.5 - m.timer, 0, 1) : m.state === "idle" && Math.sin(m.age * 0.3 + m.id) > 0.97 ? 0.5 : 0;
    set("jawTop", -yawn * 1.0); set("jawLow", yawn * 0.35); // the tell: the jaws open wide
    set("tail", -0.3, 0, Math.sin(m.age * 6) * 0.4);
  },
});

/** Pure function. A part with its own pivot and box offset (a jaw hinged at the back). */
function part3(name, parent, size, pivot, offset, hex) { return {name, parent, size, pivot, offset, hex}; }

/* ---------- 6. rhino ---------- */
const RHINO = "#8a8478", RHINO_DARK = "#6a6458", HORN = "#d8ccb0";
const RHINO_FIGHT = {warn: 9, strike: 12, warnTime: 1.6, charge: {speed: 9, time: 1.8}, damage: 7, knock: 11, rest: 3, roam: 10, stroll: 1, warnSound: "bst_rhino_snort", hitSound: "bst_rhino_snort"};
const rhino = entry("rhino", {
  def: {name: "Rhino", neutral: true, note: "Snorts and paws the ground, then charges in a straight line.", habitat: [[BIOME.SAVANNA, "land", 1]], herd: [1, 2], size: [1.3, 1.45], health: 50, speed: 1.1, cap: 4, danger: 2, weight: 0.2, step: 1.05, blood: [0.7, 0.25, 0.25],
    drops: [["chop", 2, 4, 1], ["hide", 2, 3, 1]], snd: {idle: "bst_rhino_snort", ...SND_BIG},
    buddy: {element: "stone", rarity: 3, catch: 0.3, size: "large", moves: [move("horn_charge", "Horn Charge", "stone", 9, "melee"), move("thick_skin", "Thick Skin", "stone", 0, "buff")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.34, 0.6, 0.34], [sx * 0.38, 0.6, sz * 0.62], RHINO)),
    blk("body", "root", [1.1, 1.0, 1.95], [0, 1.05, 0], RHINO),
    ...[-0.45, 0.25].map((z, i) => deco(`plate${i}`, "body", [1.14, 1.04, 0.1], [0, 0, z], RHINO_DARK)), deco("hump", "body", [0.8, 0.22, 0.6], [0, 0.55, -0.55], RHINO),
    blk("head", "body", [0.58, 0.55, 0.85], [0, -0.05, -1.25], RHINO, {rot: [0.25, 0, 0]}),
    stalk("horn", "head", [0.16, 0.48, 0.16], [0, 0.18, -0.36], HORN, {rot: [-0.35, 0, 0]}),
    deco("horn2", "head", [0.12, 0.2, 0.12], [0, 0.34, -0.12], HORN),
    ...pair("ear", "head", [0.1, 0.18, 0.08], [0.2, 0.34, 0.3], RHINO_DARK), ...eyes("head", 0.3, 0.06, -0.05, 0.05),
    limb("tail", "body", [0.06, 0.35, 0.06], [0, 0.3, 0.98], RHINO_DARK),
  ],
  ai: a => guardian(a, RHINO_FIGHT),
  anim(m, {P, set}) {
    trot(set, stride(m, 0.9, 0.3, 0.6));
    const alert = m.state === "alert";
    if (alert) set("legFR", Math.sin(m.age * 10) * 0.45 - 0.2); // the tell: it paws the ground
    set("head", alert ? 0.45 + Math.sin(m.age * 6) * 0.06 : m.state === "charge" ? 0.5 : 0.25);
    set("tail", -0.2, 0, Math.sin(m.age * 4) * 0.3);
    P.body.position.y = 1.05;
  },
});

/* ---------- 7. flamingo ---------- */
const PINK = "#f08aa2", PINK_DARK = "#d0607a";
const FLAMINGO = {lift: 7, glide: 2.6, shy: 8};
const flamingo = entry("flamingo", {
  def: {name: "Flamingo", note: "Pink waders of the shallows. The flock lifts off together.", habitat: [[BIOME.SAVANNA, "shallow", 3], [BIOME.OASIS, "shallow", 4], [BIOME.BAY, "shallow", 1]], herd: [4, 8], size: [0.45, 1.45], health: 5, speed: 1.2, cap: 14, blood: [1, 0.5, 0.6],
    drops: [["feather", 1, 3, 1]], snd: {idle: "bst_flamingo_honk", ...SND_SMALL},
    buddy: {element: "air", rarity: 1, catch: 0.6, size: "medium", moves: [move("peck", "Peck", "beast", 2, "melee"), move("one_leg", "One-Leg Stand", "air", 0, "buff")]}},
  model: () => [
    limb("legL", "root", [0.05, 0.95, 0.05], [-0.07, 0.95, 0.02], PINK_DARK), limb("legR", "root", [0.05, 0.95, 0.05], [0.07, 0.95, 0.02], PINK_DARK),
    blk("body", "root", [0.32, 0.3, 0.52], [0, 1.08, 0], PINK), deco("tailFeather", "body", [0.24, 0.12, 0.16], [0, 0.04, 0.3], PINK_DARK),
    limb("wingL", "body", [0.04, 0.3, 0.46], [-0.17, 0.1, 0], PINK_DARK, {rot: [0, 0, 0]}), limb("wingR", "body", [0.04, 0.3, 0.46], [0.17, 0.1, 0], PINK_DARK),
    deco("wingTipL", "wingL", [0.05, 0.1, 0.46], [0, -0.27, 0], "#2a2024"), deco("wingTipR", "wingR", [0.05, 0.1, 0.46], [0, -0.27, 0], "#2a2024"),
    stalk("neck1", "body", [0.08, 0.36, 0.08], [0, 0.1, -0.22], PINK, {rot: [0.5, 0, 0]}),
    stalk("neck2", "neck1", [0.08, 0.34, 0.08], [0, 0.34, 0], PINK, {rot: [-0.9, 0, 0]}),
    blk("head", "neck2", [0.12, 0.12, 0.16], [0, 0.36, -0.02], PINK),
    deco("beak", "head", [0.07, 0.07, 0.14], [0, -0.03, -0.13], "#f2e8e0"), deco("beakTip", "head", [0.07, 0.07, 0.07], [0, -0.07, -0.2], "#1a1418"),
    ...eyes("head", 0.062, 0.02, -0.02, 0.03),
  ],
  ai(a) {
    const {m, dt} = a, b = m.body;
    if (m.state === "fly") { // the flock is up: climbs, circles once, glides back down
      steer(a, m.dir + dt * 0.6, FLAMINGO.glide * 2, {fly: true}); m.dir += dt * 0.6;
      hover(a, groundY(a) + (m.timer > 3 ? FLAMINGO.lift : 0), {gain: 1, max: 2.5});
      if (m.timer <= 0 && b.onGround) go(m, "graze", 2);
      return drive(a, {gravity: m.timer > 0 ? 0 : 4, jump: 0});
    }
    const scared = (a.dist < FLAMINGO.shy && a.ctx.playerSpeed > 1.2) || m.provoked > 0;
    if (scared) { for (const o of [m, ...mates(a)]) if (o.state !== "fly") { go(o, "fly", 6 + Math.random()); o.dir = a.toP + Math.PI; } say(a, "bst_flamingo_honk"); return drive(a, {gravity: 0}); }
    return grazer(a, {shy: 0, roam: 6, stroll: 0.8, run: 3, rest: [3, 6], call: 16});
  },
  anim(m, {set}) {
    const fly = m.state === "fly", oneLeg = m.state === "graze" && (m.id % 2 === 0);
    const flap = fly ? Math.sin(m.age * 14) * 1.2 : 0;
    set("wingL", 0, 0, fly ? -1.4 - flap : 0); set("wingR", 0, 0, fly ? 1.4 + flap : 0);
    if (fly) { set("legL", 1.3); set("legR", 1.3); set("neck1", 1.2); set("neck2", 0.1); }
    else {
      const s = stride(m, 0.8, 0.4, 0.6);
      set("legL", oneLeg ? 0 : s); set("legR", oneLeg ? -1.2 : -s); // one leg tucked up while it rests
      const dip = m.state === "graze" && !oneLeg ? 0.5 + Math.sin(m.age * 2 + m.id) * 0.2 : 0; // feeding: the head goes down to the water
      set("neck1", 0.5 + dip * 1.6); set("neck2", -0.9 + dip * 1.4);
    }
  },
});

/* ---------- 8. meerkat ---------- */
const MEERKAT = "#c8a878", MEERKAT_DARK = "#7a5a3a";
const MEER = {spot: 14, hide: 5, peek: 3};
const meerkat = entry("meerkat", {
  def: {name: "Meerkat", note: "A sentry squeaks and the whole colony drops out of sight.", habitat: [[BIOME.SAVANNA, "land", 3], [BIOME.DUNES, "land", 2]], herd: [3, 5], size: [0.3, 0.6], health: 3, speed: 2.4, cap: 10, blood: [0.8, 0.5, 0.4],
    drops: [["hide", 1, 1, 0.3]], snd: {idle: "bst_meerkat_chirp", ...SND_SMALL},
    buddy: {element: "beast", rarity: 1, catch: 0.7, size: "tiny", moves: [move("dig", "Dig", "stone", 2, "melee"), move("lookout", "Lookout", "beast", 0, "buff")]}},
  model: () => [
    limb("legBL", "root", [0.07, 0.16, 0.07], [-0.07, 0.16, 0.05], MEERKAT), limb("legBR", "root", [0.07, 0.16, 0.07], [0.07, 0.16, 0.05], MEERKAT),
    part3("body", "root", [0.18, 0.36, 0.18], [0, 0.14, 0.04], [0, 0.18, 0], MEERKAT), deco("bellyM", "body", [0.12, 0.28, 0.02], [0, 0.18, -0.09], "#e2cca0"),
    limb("armL", "body", [0.05, 0.14, 0.05], [-0.08, 0.3, -0.06], MEERKAT), limb("armR", "body", [0.05, 0.14, 0.05], [0.08, 0.3, -0.06], MEERKAT),
    blk("head", "body", [0.15, 0.14, 0.16], [0, 0.42, -0.02], MEERKAT), deco("snoutM", "head", [0.07, 0.07, 0.08], [0, -0.02, -0.1], MEERKAT_DARK),
    ...pair("mask", "head", [0.05, 0.05, 0.02], [0.04, 0.02, -0.08], MEERKAT_DARK), ...pair("eyeM", "head", [0.025, 0.025, 0.02], [0.04, 0.025, -0.09], "#0a0808"),
    limb("tail", "body", [0.04, 0.3, 0.04], [0, 0.02, 0.1], MEERKAT_DARK, {rot: [-1.2, 0, 0]}),
  ],
  ai(a) {
    const {m, dt} = a;
    const sentry = m.id % 4 === 0;
    if (m.state === "hide") { steer(a, 0, 0, {face: false}); if (m.timer <= 0 && a.dist > MEER.hide) go(m, "idle", 1); return drive(a); }
    if ((sentry && a.dist < MEER.spot && !a.ctx.player.dead) || m.provoked > 0 || (m.bst.alarm ?? 0) > 0) {
      if (sentry && m.state !== "alarm") { go(m, "alarm", 0.8); warn(m, 0.8); say(a, "bst_meerkat_chirp"); for (const o of mates(a)) (o.bst ??= {}).alarm = 0.8 + Math.random() * 0.4; }
      else if (m.state !== "alarm" || m.timer <= 0) { go(m, "hide", MEER.peek + Math.random() * 2); m.bst.alarm = 0; }
      m.bst.alarm = Math.max(0, (m.bst.alarm ?? 0) - dt);
      steer(a, 0, 0, {face: false}); if (sentry) a.face(a.toP);
      return drive(a);
    }
    if (sentry && a.dist < MEER.spot * 1.5) { go(m, "watch", 1); a.face(a.toP); steer(a, 0, 0, {face: false}); return drive(a); }
    return grazer(a, {shy: 0, roam: 4, stroll: 1.6, run: 3, rest: [1, 2], call: 12});
  },
  anim(m, {g, P, set}) {
    const up = m.state === "watch" || m.state === "alarm" || (m.state === "graze" && m.id % 4 === 0);
    set("body", up ? 0 : 1.2); P.body.position.y = up ? 0.14 : 0.12;
    set("legBL", up ? 0 : -1.1 + Math.sin(m.phase) * 0.4); set("legBR", up ? 0 : -1.1 - Math.sin(m.phase) * 0.4);
    set("armL", up ? 0.3 : 0); set("armR", up ? 0.3 : 0);
    set("head", up ? 0 : -1.2, up ? Math.sin(m.age * 1.5 + m.id) * 0.6 : 0);
    const sink = m.state === "hide" ? clamp((m.age - (m.bst.hideAt ??= m.age)) * 3, 0, 1) : 0;
    if (m.state !== "hide") m.bst.hideAt = undefined;
    g.position.y -= sink * 0.7; g.visible = sink < 1; // into the burrow
  },
});

/* ---------- 9. penguin ---------- */
const PEN_BACK = "#1e222c", PEN_FRONT = "#f4f4ef", PEN_GOLD = "#f0b030", CHICK = "#9aa0a8";
const penguin = entry("penguin", {
  def: {name: "Penguin", note: "Waddles on frozen shores and belly-slides down to the sea.", habitat: [[BIOME.FROST, "land", 3], [BIOME.FROST, "water", 2]], herd: [4, 8], size: [0.6, 1.15], health: 8, speed: 1.3, cap: 14, swim: true, blood: [0.8, 0.3, 0.3],
    drops: [["feather", 1, 2, 1]], snd: {idle: "bst_penguin_bray", ...SND_SMALL},
    buddy: {element: "ice", rarity: 1, catch: 0.6, size: "small", moves: [move("belly_slide", "Belly Slide", "ice", 3, "melee"), move("huddle", "Huddle", "ice", 0, "buff")]}},
  variant: hue => youngLook(hue ?? (Math.random() < 0.25 ? "y" : "a")),
  model: ({young}) => [
    blk("footL", "root", [0.16, 0.06, 0.22], [-0.11, 0.03, -0.05], "#3a3030", {solid: "swings with the walk (set footL)"}), blk("footR", "root", [0.16, 0.06, 0.22], [0.11, 0.03, -0.05], "#3a3030", {solid: "swings with the walk (set footR)"}),
    part3("body", "root", [0.5, 0.75, 0.42], [0, 0.06, 0], [0, 0.37, 0], young ? CHICK : PEN_BACK),
    deco("front", "body", [0.4, 0.62, 0.04], [0, 0.32, -0.21], young ? "#d8dce0" : PEN_FRONT),
    ...(young ? [] : [deco("chestGold", "body", [0.3, 0.1, 0.04], [0, 0.62, -0.215], "#f8e0a0")]),
    limb("flipL", "body", [0.07, 0.42, 0.22], [-0.27, 0.62, 0], PEN_BACK), limb("flipR", "body", [0.07, 0.42, 0.22], [0.27, 0.62, 0], PEN_BACK),
    blk("head", "body", [0.36, 0.32, 0.34], [0, 0.9, 0], young ? CHICK : PEN_BACK),
    ...(young ? [deco("face", "head", [0.28, 0.2, 0.04], [0, -0.02, -0.17], "#f4f4ef")] : [...pair("earPatch", "head", [0.05, 0.16, 0.14], [0.17, 0, -0.02], PEN_GOLD)]),
    deco("beak", "head", [0.08, 0.06, 0.16], [0, -0.03, -0.24], "#30303a"), deco("beakStripe", "head", [0.085, 0.025, 0.1], [0, -0.06, -0.22], "#e87a30"),
    ...eyes("head", 0.1, 0.05, -0.17, 0.045),
  ],
  ai(a) {
    const {m} = a, b = m.body;
    if (a.water) return swimmer(a, {speed: 4, roam: 18, depth: [0.5, 3], turn: 2});
    const under = a.mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y - 0.1), Math.floor(b.z));
    m.bst.slide = m.state === "flee" && under > 0; // slides on its belly when it hurries
    return grazer(a, {shy: 6, roam: 6, stroll: 0.9, run: m.bst.slide ? 5 : 2.6, rest: [2, 4], zigzag: 0.1, call: 12});
  },
  anim(m, {g, set}) {
    if (m.bst.slide || m.body && !m.body.onGround && m.state === "walk" && m.speedNow > 2.5) { g.rotation.x = -1.35; g.position.y += 0.3; set("flipL", 0, 0, 1.3); set("flipR", 0, 0, -1.3); }
    else {
      const s = stride(m, 1.2, 0.6, 0.5);
      g.rotation.z = Math.sin(m.phase * 1.2) * 0.12 * clamp(m.speedNow, 0, 1); // the waddle
      set("footL", s); set("footR", -s);
      set("flipL", 0, 0, 0.25 + Math.abs(s) * 0.6); set("flipR", 0, 0, -0.25 - Math.abs(s) * 0.6);
      set("head", m.state === "graze" ? Math.sin(m.age * 1.4 + m.id) * 0.15 : 0, Math.sin(m.age * 0.8 + m.id) * 0.3);
    }
    grow(m, g);
  },
});

/** The kinds of this file, for bestiary/index.js. */
export const SAVANNA_KINDS = {giraffe, elephant, zebra, lion, hippo, rhino, flamingo, meerkat, penguin};
