/**
 * The wild cats of the bestiary (owner msg 293: "no cat"): the ocelot of the lush woods, the lynx of the cold pine country and the leopard of
 * the plains and the sinkhole gardens. Ocelot and lynx are shy: they slip away from you, and a fish in your hand draws them close; feed one
 * fish after fish and it may become your friend (animals.js COMPANION), then it acts like every tame cat (cats/index.js friendCat). The
 * leopard is a big cat: it warns with a growl and a low crouch before it pounces, and it cannot be tamed (a Buddyball catches it, as any creature).
 */
import {limb, deco, blk, stalk, tail, entry, grazer, guardian, steer, drive, pair, eyes, legs4, trot, stride} from "../bestiary/kit.js";
import {move} from "../bestiary/schema.js";
import {BIOME} from "../biomes.js";
import {friendCat} from "./index.js";
import {isFishFood} from "./rules.js";
import {poseCat} from "./model.js";
import {isPresent} from "../targeting.js";

const SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"}, SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"};
/** How far (blocks) a fish in your hand draws a wild cat, how near it stops and sits, and its speed as a multiple of its walk when it comes. */
const LURE_RANGE = 10, LURE_STOP = 2.4, LURE_PACE = 1.5;
/** Collar shown on a friend. */
const COLLAR = "#d8402a";

/**
 * Command. A shy wild cat (ocelot, lynx): a friend acts as a friend; a fed cat stands calm and watches; a fish in your hand draws it near;
 * otherwise it wanders and slips away from a fast approach.
 *
 * @param {object} a - the AI context
 * @param {{shy: number, roam: number, run: number}} o - distance a fast approach scares from, blocks it roams, flee speed
 * @returns {boolean} true when the step moved the body itself (kit `drive`), false for a friend (mobs.js carries out its walk)
 */
function shyCat(a, o) {
  const {m, dt, ctx} = a;
  if (m.friend) { friendCat(a); return false; }
  m.sitting = false;
  if (m.fleeTimer > 0) return grazer(a, {shy: o.shy, roam: o.roam, stroll: 1.2, run: o.run, rest: [2, 4], zigzag: 0.3});
  if (m.soothed > 0) { m.soothed -= dt; m.provoked = 0; a.face(a.toP); steer(a, a.toP, 0, {face: false}); return drive(a); }
  if (isFishFood(ctx.heldKey) && a.dist < LURE_RANGE && isPresent(ctx.player)) {
    m.sitting = a.dist <= LURE_STOP; m.state = "idle"; a.face(a.toP);
    steer(a, a.toP, m.sitting ? 0 : m.def.speed * LURE_PACE, {face: false});
    return drive(a);
  }
  return grazer(a, {shy: o.shy, roam: o.roam, stroll: 1.2, run: o.run, rest: [2, 4], zigzag: 0.3, call: 26});
}

/** The poses of a small cat of the bestiary: poseCat, and the collar of a friend. */
const smallCatAnim = shape => (m, {g, P, set, swing}) => { P.collar.visible = !!m.friend; poseCat(m, {g, P, set, swing}, shape); };

/* ---------- ocelot ---------- */
const OCELOT = {c: "#d6a45a", belly: "#f0e2c0"}, OCELOT_SPOT = "#3a2616";
const OCELOT_SHAPE = {stand: 0.36, hip: 0.26, sit: 0.3, sitHip: 0.15, curl: 0.15, curlHip: 0.08};
const ocelot = entry("ocelot", {
  def: {name: "Ocelot", note: "Shy spotted cat of the lush woods. Fish win it.", tame: "a fish",
    habitat: [[BIOME.SINKHOLE, "land", 3], [BIOME.WEALD, "land", 2], [BIOME.WOODS, "land", 1], [BIOME.GLADE, "land", 1], [BIOME.BOG, "land", 1]],
    herd: [1, 1], size: [0.4, 0.55], health: 9, speed: 3.4, cap: 3, blood: [0.8, 0.3, 0.3],
    drops: [["hide", 1, 1, 0.6]], snd: {idle: "mob_cat_meow", ...SND_SMALL},
    skin: {coat: "fur", parts: {"body|leg*": {marks: [{spots: OCELOT_SPOT, chance: 0.3, size: 2}]}, head: {marks: [{spots: OCELOT_SPOT, chance: 0.2, size: 1}]}, tail: {marks: [{stripes: OCELOT_SPOT, period: 3, width: 1, axis: "z"}]}}},
    buddy: {element: "grass", rarity: 2, catch: 0.5, size: "small", moves: [move("claw", "Claw", "beast", 3, "melee"), move("sneak", "Sneak", "shadow", 0, "buff")]}},
  variant: hue => ({hue: hue ?? "o"}),
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.07, 0.26, 0.07], [sx * 0.07, 0.26, sz * 0.2], OCELOT.c)),
    blk("body", "root", [0.2, 0.22, 0.56], [0, 0.36, 0], OCELOT.c), deco("bellyO", "body", [0.16, 0.04, 0.46], [0, -0.1, 0], OCELOT.belly),
    blk("head", "body", [0.2, 0.18, 0.19], [0, 0.07, -0.34], OCELOT.c),
    deco("muzzleO", "head", [0.1, 0.07, 0.07], [0, -0.04, -0.12], OCELOT.belly), deco("noseO", "head", [0.04, 0.03, 0.02], [0, -0.01, -0.105], "#c07a78"),
    stalk("earL", "head", [0.06, 0.07, 0.03], [-0.06, 0.09, 0.02], OCELOT.c), stalk("earR", "head", [0.06, 0.07, 0.03], [0.06, 0.09, 0.02], OCELOT.c),
    ...eyes("head", 0.05, 0.03, -0.095, 0.035, "#c8a030"),
    tail("tail", "body", [0.06, 0.06, 0.5], [0, 0.05, 0.28], OCELOT.c, {rot: [0.5, 0, 0]}),
    blk("collar", "body", [0.24, 0.06, 0.06], [0, 0.04, -0.24], COLLAR, {hidden: true}),
  ],
  ai: a => shyCat(a, {shy: 8, roam: 12, run: 5.5}),
  anim: smallCatAnim(OCELOT_SHAPE),
});

/* ---------- lynx ---------- */
const LYNX = {n: "#b89a70", w: "#d8d4cc"}, LYNX_RUFF = "#ece4d4", LYNX_TIP = "#2a2420";
const LYNX_SHAPE = {stand: 0.47, hip: 0.34, sit: 0.4, sitHip: 0.2, curl: 0.2, curlHip: 0.1};
const lynx = entry("lynx", {
  def: {name: "Lynx", note: "Tufted ears, big paws. Hunts the pines. Fish win it.", tame: "a fish",
    habitat: [[BIOME.TAIGA, "land", 3], [BIOME.NEEDLE, "land", 2], [BIOME.FROST, "land", 1]],
    hues: {[BIOME.FROST]: "w"}, herd: [1, 1], size: [0.5, 0.7], health: 14, speed: 3.2, cap: 3, danger: 1, blood: [0.8, 0.3, 0.3],
    drops: [["hide", 1, 2, 0.8]], snd: {idle: "mob_lynx_yowl", ...SND_SMALL},
    skin: {coat: "fur", parts: {body: {marks: [{spots: "#6a5238", chance: 0.18, size: 2}]}, "leg*": {marks: [{band: "bottom", rows: 2, c: "#e8e0d0"}]}}},
    buddy: {element: "ice", rarity: 3, catch: 0.4, size: "medium", moves: [move("swipe", "Swipe", "beast", 4, "melee"), move("hush", "Hush", "ice", 0, "area")]}},
  variant: hue => ({hue: hue ?? "n"}),
  model: ({hue}) => {
    const c = LYNX[hue] ?? LYNX.n;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.1, 0.34, 0.1], [sx * 0.09, 0.34, sz * 0.24], c)),
      ...legs4(n => deco(`paw${n}`, n, [0.13, 0.08, 0.15], [0, -0.3, -0.02], LYNX_RUFF)),
      blk("body", "root", [0.26, 0.26, 0.64], [0, 0.47, 0], c), deco("bellyL", "body", [0.2, 0.05, 0.54], [0, -0.13, 0], LYNX_RUFF),
      blk("head", "body", [0.26, 0.23, 0.22], [0, 0.09, -0.4], c),
      deco("ruffL", "head", [0.34, 0.14, 0.14], [0, -0.1, 0.01], LYNX_RUFF), deco("muzzleL", "head", [0.13, 0.09, 0.08], [0, -0.05, -0.14], LYNX_RUFF), deco("noseL", "head", [0.05, 0.04, 0.02], [0, -0.02, -0.18], "#7a5050"),
      stalk("earL", "head", [0.08, 0.13, 0.04], [-0.08, 0.11, 0.02], c), stalk("earR", "head", [0.08, 0.13, 0.04], [0.08, 0.11, 0.02], c),
      deco("tuftL", "earL", [0.05, 0.08, 0.03], [0, 0.1, 0], LYNX_TIP), deco("tuftR", "earR", [0.05, 0.08, 0.03], [0, 0.1, 0], LYNX_TIP),
      ...eyes("head", 0.065, 0.03, -0.108, 0.04, "#d0b838"),
      tail("tail", "body", [0.09, 0.09, 0.2], [0, 0.08, 0.32], c, {rot: [0.3, 0, 0]}), deco("tailTip", "tail", [0.1, 0.1, 0.08], [0, 0, 0.17], LYNX_TIP),
      blk("collar", "body", [0.3, 0.08, 0.08], [0, 0.05, -0.3], COLLAR, {hidden: true}),
    ];
  },
  ai: a => shyCat(a, {shy: 9, roam: 14, run: 5.5}),
  anim: smallCatAnim(LYNX_SHAPE),
});

/* ---------- leopard ---------- */
const LEOPARD = {s: "#d6b254", b: "#2a2830"}, LEOPARD_BELLY = "#efe0b8";
const LEOPARD_FIGHT = {warn: 8, strike: 6, warnTime: 1.2, charge: {speed: 8, time: 1}, pounce: {up: 6, speed: 8.5}, damage: 4, knock: 5, rest: 2.2, roam: 12, stroll: 1.2, restIdle: [2, 4], warnSound: "mob_bigcat_growl", hitSound: "mob_bigcat_roar"};
const leopard = entry("leopard", {
  def: {name: "Leopard", neutral: true, note: "Spotted big cat. Growls and crouches before it pounces.",
    habitat: [[BIOME.SAVANNA, "land", 1], [BIOME.SINKHOLE, "land", 1]],
    herd: [1, 1], size: [0.7, 0.9], health: 24, speed: 2.6, cap: 2, danger: 2, blood: [0.75, 0.2, 0.2],
    drops: [["hide", 1, 2, 1], ["chop", 1, 2, 0.8]], snd: {idle: "mob_bigcat_growl", ...SND_BIG},
    skin: {coat: "fur", parts: {"body|leg*|head": {marks: [{spots: "#2e2418", chance: 0.3, size: 2}]}, tail: {marks: [{stripes: "#2e2418", period: 3, width: 1, axis: "z"}]}}},
    buddy: {element: "shadow", rarity: 3, catch: 0.3, size: "medium", moves: [move("pounce", "Pounce", "beast", 6, "melee"), move("prowl", "Prowl", "shadow", 0, "buff")]}},
  variant: hue => ({hue: hue ?? (Math.random() < 0.15 ? "b" : "s")}),
  model: ({hue}) => {
    const c = LEOPARD[hue] ?? LEOPARD.s;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.14, 0.44, 0.14], [sx * 0.14, 0.44, sz * 0.36], c)),
      blk("body", "root", [0.4, 0.36, 0.98], [0, 0.62, 0], c), deco("bellyP", "body", [0.34, 0.06, 0.84], [0, -0.18, 0], LEOPARD_BELLY),
      blk("head", "body", [0.32, 0.3, 0.3], [0, 0.13, -0.6], c),
      deco("muzzleP", "head", [0.2, 0.14, 0.12], [0, -0.06, -0.2], LEOPARD_BELLY), deco("noseP", "head", [0.08, 0.05, 0.03], [0, 0, -0.26], "#3a2420"),
      ...pair("ear", "head", [0.08, 0.08, 0.05], [0.12, 0.18, 0.02], c), ...eyes("head", 0.09, 0.05, -0.15, 0.045, "#d8c040"),
      tail("tail", "body", [0.08, 0.08, 0.8], [0, 0.1, 0.46], c, {rot: [0.9, 0, 0]}),
    ];
  },
  ai: a => guardian(a, LEOPARD_FIGHT),
  anim(m, {P, set}) {
    const crouch = m.state === "alert", air = m.state === "pounce" && !m.body.onGround;
    P.body.position.y = crouch ? 0.5 : 0.62;
    trot(set, air ? 0 : stride(m, 1, 0.3, 0.85));
    if (air) { set("legFL", -1.2); set("legFR", -1.2); set("legBL", 1); set("legBR", 1); }
    set("head", crouch ? 0.15 : 0, crouch ? 0 : Math.sin(m.age * 0.6 + m.id) * 0.15);
    set("tail", crouch ? 0.4 : 0.9, 0, crouch ? Math.sin(m.age * 12) * 0.6 : Math.sin(m.age * 2) * 0.25);
  },
});

export const CAT_KINDS = {ocelot, lynx, leopard};
