/**
 * The creatures of Dinosaur Valley (dinosaurs/site.js): four plant eaters (long-neck, three-horn, plate-back, duck-bill), the big biped and the
 * raptor pack that hunt, a flyer and a swimmer. Real animal names, built as box models in the game's style, like the savanna's (bestiary/savanna.js).
 * They are placed by the valley (a site resident), never spawned wild, so no kind has a `habitat`. Every kind carries a Buddy record, so any of them
 * goes into a capture orb (buddies/) and shows in the Buddy Dex like every other creature.
 *
 * Behaviour is the bestiary's own kit and nothing more per creature (cheap): plant eaters are `grazer`s (the long-neck and the duck-bill run from a fast
 * approach), the three-horn, the plate-back and every hunter are `guardian`s (they warn first, then charge or pounce along a fixed line), the flyer is a
 * `flier` and the swimmer a `swimmer`.
 */
import {limb, deco, blk, stalk, tail, entry, grazer, guardian, flier, swimmer, legs4, pair, eyes, pace, trot, stride} from "../bestiary/kit.js";
import {move} from "../bestiary/schema.js";
import {MORE_KINDS} from "./more.js";
import {EGG_KINDS} from "./egg.js";

/** Generic voices of the bestiary (bestiary/sounds.js): big and small hurt and die. */
const SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"}, SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};
/** Hide colours: [main, belly or pale, dark detail]. */
const SKIN = {
  longneck: ["#7d8f55", "#c4c58c", "#4f5f35"], threehorn: ["#8f7a58", "#cfbf94", "#5b4a34"], plateback: ["#6f8a5e", "#b8c48e", "#8a4a2a"],
  duckbill: ["#5f8c8a", "#c6d6b0", "#d27a34"], tyrant: ["#7a5238", "#d8b88a", "#3a2418"], raptor: ["#9a5a2e", "#e0c88a", "#2e2a24"],
  flyer: ["#9a7a5a", "#d8c6a0", "#c44a3a"], swimmer: ["#4f7f9a", "#bcd4c8", "#2f4a5e"],
};
/** Bone-white of horns, claws and teeth. */
const BONE = "#efe7d0";

/** Pure function. The look colours of a kind. @example skin("raptor")[0] // "#9a5a2e" */
const skin = kind => SKIN[kind];

/* ---------- the long-neck ---------- */
const LONGNECK = entry("longneck", {
  def: {name: "Brachiosaurus", note: "A tower-tall long-neck. It eats treetops and ignores you.", size: [2.2, 6.4], health: 70, speed: 1.3, cap: 3, leash: 40, drives: {shelter: "cover", dusk: "drink"},
    blood: [0.7, 0.2, 0.2], drops: [["chop", 4, 6, 1], ["hide", 2, 3, 1]], snd: {idle: "bst_elephant_rumble", ...SND_BIG},
    buddy: {element: "grass", rarity: 4, catch: 0.18, size: "huge", moves: [move("stomp", "Stomp", "stone", 9, "area"), move("treetop_snack", "Treetop Snack", "grass", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = skin("longneck");
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.62, 2.1, 0.62], [sx * 0.7, 2.1, sz * 1.15], main)),
      ...legs4(n => deco(`foot${n}`, n, [0.74, 0.18, 0.84], [0, -1.0, -0.06], dark)),
      blk("body", "root", [1.9, 1.5, 3.6], [0, 2.9, 0], main), deco("belly", "body", [1.7, 0.3, 3.3], [0, -0.62, 0], pale),
      deco("hump", "body", [1.3, 0.5, 1.5], [0, 0.9, -0.5], dark),
      stalk("neck", "body", [0.62, 3.6, 0.7], [0, 0.4, -1.55], main, {rot: [-0.22, 0, 0]}),
      deco("neckpale", "neck", [0.5, 3.3, 0.3], [0, 1.8, -0.3], pale),
      blk("head", "neck", [0.5, 0.46, 0.9], [0, 3.75, -0.15], main, {rot: [0.3, 0, 0]}),
      deco("snout", "head", [0.4, 0.34, 0.3], [0, -0.04, -0.52], pale), ...eyes("head", 0.26, 0.1, -0.2, 0.07),
      tail("tail", "body", [0.9, 0.8, 3.4], [0, -0.1, 1.8], main), deco("tailtip", "tail", [0.4, 0.4, 1.8], [0, -0.1, 2.5], dark),
    ];
  },
  ai: a => grazer(a, {shy: 8, roam: 14, stroll: 1.2, run: 3.4, rest: [3, 5], zigzag: 0.05, call: 40, jump: 0}),
  anim(m, {set}) {
    pace(set, stride(m, 0.4, 0.2, 0.4));
    set("neck", -0.22 + (m.state === "graze" ? 0.2 : 0) + Math.sin(m.age * 0.5 + m.id) * 0.04);
    set("head", 0.3 + (m.state === "graze" ? Math.sin(m.age * 2.6) * 0.1 : 0));
    set("tail", 0, Math.sin(m.age * 0.9 + m.id) * 0.25);
  },
});

/* ---------- the three-horn ---------- */
const THREEHORN_FIGHT = {warn: 8, strike: 6, warnTime: 1.4, charge: {speed: 7, time: 1.2}, damage: 6, knock: 7, rest: 2.5, roam: 10, stroll: 1.1, restIdle: [3, 4], warnSound: "bst_rhino_snort", hitSound: "bst_hippo_bellow"};
const THREEHORN = entry("threehorn", {
  def: {name: "Triceratops", neutral: true, note: "Three horns and a bony frill. It paws, then charges.", size: [1.7, 2.1], health: 50, speed: 1.9, cap: 4, danger: 1, leash: 36, drives: {shelter: "cover", dusk: "drink"},
    blood: [0.7, 0.2, 0.2], drops: [["chop", 3, 4, 1], ["hide", 2, 2, 1]], snd: {idle: "bst_hippo_grunt", ...SND_BIG},
    buddy: {element: "stone", rarity: 3, catch: 0.25, size: "large", moves: [move("horn_charge", "Horn Charge", "stone", 8, "melee"), move("bellow", "Bellow", "beast", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = skin("threehorn");
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.42, 0.95, 0.42], [sx * 0.5, 0.95, sz * 0.72], main)),
      ...legs4(n => deco(`foot${n}`, n, [0.5, 0.12, 0.6], [0, -0.45, -0.04], dark)),
      blk("body", "root", [1.35, 1.1, 2.3], [0, 1.4, 0.15], main), deco("belly", "body", [1.2, 0.22, 2.1], [0, -0.46, 0], pale),
      blk("head", "body", [0.8, 0.75, 0.95], [0, 0.0, -1.5], main),
      deco("frill", "head", [1.55, 1.3, 0.16], [0, 0.55, 0.45], dark), deco("frillrim", "head", [1.7, 0.2, 0.2], [0, 1.2, 0.45], pale),
      deco("beak", "head", [0.4, 0.3, 0.4], [0, -0.22, -0.62], pale),
      deco("hornc", "head", [0.14, 0.14, 0.55], [0, 0.0, -0.72], BONE), ...pair("horn", "head", [0.13, 0.13, 0.7], [0.3, 0.45, -0.38], BONE, {rot: [0.5, 0, 0]}),
      ...eyes("head", 0.41, 0.2, -0.3, 0.08),
      tail("tail", "body", [0.4, 0.4, 1.3], [0, 0.1, 1.2], main),
    ];
  },
  ai: a => guardian(a, THREEHORN_FIGHT),
  anim(m, {set}) {
    const charge = m.state === "charge", alert = m.state === "alert";
    trot(set, charge ? 0.8 * Math.sin(m.age * 14) : stride(m, 0.8, 0.3, 0.6));
    set("head", alert ? 0.35 + Math.sin(m.age * 9) * 0.25 : charge ? 0.25 : Math.sin(m.age * 0.6 + m.id) * 0.1); // paws the ground, head down to charge
    set("tail", 0, Math.sin(m.age * 1.4 + m.id) * 0.2);
  },
});

/* ---------- the plate-back ---------- */
const PLATEBACK_FIGHT = {warn: 6, strike: 5, warnTime: 1.2, charge: {speed: 5.5, time: 1}, damage: 5, knock: 8, rest: 2.4, roam: 9, stroll: 1.0, restIdle: [3, 4], warnSound: "bst_rhino_snort", hitSound: "bst_hippo_grunt"};
const PLATEBACK = entry("plateback", {
  def: {name: "Stegosaurus", neutral: true, note: "Back plates and a spiked tail. It lashes if you come close.", size: [1.5, 2.3], health: 45, speed: 1.6, cap: 4, danger: 1, leash: 34, drives: {shelter: "cover", dusk: "drink"},
    blood: [0.7, 0.2, 0.2], drops: [["chop", 3, 4, 1], ["hide", 1, 2, 1]], snd: {idle: "bst_hippo_grunt", ...SND_BIG},
    buddy: {element: "stone", rarity: 3, catch: 0.25, size: "large", moves: [move("tail_spikes", "Tail Spikes", "metal", 8, "melee"), move("plate_shield", "Plate Shield", "stone", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = skin("plateback");
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.38, sz < 0 ? 0.7 : 1.1, 0.38], [sx * 0.5, sz < 0 ? 0.7 : 1.1, sz * 0.8], main)),
      blk("body", "root", [1.2, 1.1, 2.6], [0, 1.55, 0.1], main, {rot: [0.1, 0, 0]}), deco("belly", "body", [1.05, 0.22, 2.3], [0, -0.46, 0], pale),
      blk("head", "body", [0.42, 0.4, 0.8], [0, -0.4, -1.55], main), deco("beak", "head", [0.3, 0.22, 0.3], [0, -0.06, -0.5], pale), ...eyes("head", 0.22, 0.08, -0.22, 0.06),
      ...[-1.0, -0.5, 0, 0.5, 1.0].map((z, i) => deco(`plate${i}`, "body", [0.12, 0.95 - Math.abs(z) * 0.35, 0.8], [0, 0.95 + (0.12 - Math.abs(z) * 0.1), z], i % 2 ? dark : "#b0603a")),
      tail("tail", "body", [0.5, 0.5, 1.7], [0, 0.05, 1.9], main),
      ...pair("spike", "tail", [0.1, 0.1, 0.7], [0.26, 0.0, 1.0], BONE, {rot: [0, 0.5, 0]}), ...pair("spikeb", "tail", [0.1, 0.1, 0.55], [0.22, 0.15, 0.55], BONE, {rot: [0, 0.4, 0]}),
    ];
  },
  ai: a => guardian(a, PLATEBACK_FIGHT),
  anim(m, {set}) {
    pace(set, stride(m, 0.7, 0.25, 0.5));
    const lash = m.state === "alert" || m.state === "charge";
    set("tail", 0, lash ? Math.sin(m.age * 10) * 0.55 : Math.sin(m.age * 1.2 + m.id) * 0.18);
    set("head", Math.sin(m.age * 0.8 + m.id) * 0.1 + (m.state === "idle" ? 0.2 : 0));
  },
});

/* ---------- the duck-bill ---------- */
const DUCKBILL = entry("duckbill", {
  def: {name: "Parasaurolophus", note: "A duck-billed herd animal. Its hollow crest honks a warning.", size: [1.1, 2.9], health: 30, speed: 1.8, cap: 7, herd: [3, 5], leash: 40, drives: {shelter: "cover", dusk: "drink"},
    blood: [0.7, 0.2, 0.2], drops: [["chop", 2, 3, 1], ["hide", 1, 1, 0.8]], snd: {idle: "bst_zebra_bark", ...SND_BIG},
    buddy: {element: "air", rarity: 2, catch: 0.4, size: "large", moves: [move("crest_honk", "Crest Honk", "air", 4, "area"), move("tail_kick", "Kick", "beast", 4, "melee")]}},
  model: () => {
    const [main, pale, dark] = skin("duckbill");
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.4, 1.4, 0.42], [sx * 0.34, 1.4, 0.1], main)),
      ...[-1, 1].map(sx => deco(sx < 0 ? "footL" : "footR", sx < 0 ? "legL" : "legR", [0.46, 0.12, 0.7], [0, -0.66, -0.12], dark)),
      blk("body", "root", [0.95, 0.95, 1.9], [0, 1.75, 0.1], main, {rot: [-0.18, 0, 0]}), deco("belly", "body", [0.8, 0.2, 1.7], [0, -0.4, 0], pale),
      limb("armL", "body", [0.18, 0.7, 0.2], [-0.5, 0.0, -0.75], main, {rot: [0.3, 0, 0]}), limb("armR", "body", [0.18, 0.7, 0.2], [0.5, 0.0, -0.75], main, {rot: [0.3, 0, 0]}),
      stalk("neck", "body", [0.45, 1.0, 0.45], [0, 0.3, -0.85], main, {rot: [-0.5, 0, 0]}),
      blk("head", "neck", [0.42, 0.42, 0.7], [0, 1.1, -0.1], main), deco("bill", "head", [0.46, 0.14, 0.45], [0, -0.1, -0.55], pale),
      deco("crest", "head", [0.14, 0.14, 1.2], [0, 0.3, 0.5], dark, {rot: [-0.3, 0, 0]}), deco("crestcap", "crest", [0.18, 0.18, 0.2], [0, 0, 0.6], "#e8a85a"),
      ...eyes("head", 0.22, 0.08, -0.15, 0.06),
      tail("tail", "body", [0.5, 0.5, 1.9], [0, 0.0, 1.0], main, {rot: [0.2, 0, 0]}),
    ];
  },
  ai: a => grazer(a, {shy: 11, roam: 12, stroll: 1.4, run: 6.5, rest: [3, 5], zigzag: 0.2, call: 22}),
  anim(m, {set}) {
    const s = stride(m, 0.8, 0.3, 0.7);
    set("legL", s); set("legR", -s); set("armL", 0.3 - s * 0.4); set("armR", 0.3 + s * 0.4);
    set("neck", -0.5 + (m.state === "graze" ? 0.35 : 0)); set("head", m.state === "graze" ? 0.4 + Math.sin(m.age * 3) * 0.1 : 0);
    set("tail", 0.2 + Math.sin(m.age * 1.1 + m.id) * 0.05, Math.sin(m.age * 1.3 + m.id) * 0.2);
  },
});

/* ---------- the big biped ---------- */
const TYRANT_FIGHT = {warn: 17, strike: 12, warnTime: 1.4, charge: {speed: 8, time: 1.6}, damage: 10, knock: 9, rest: 2.4, roam: 16, stroll: 1.5, restIdle: [3, 5], warnSound: "bst_lion_growl", hitSound: "bst_lion_roar"};
const TYRANT = entry("tyrant", {
  def: {name: "Tyrannosaurus", neutral: true, note: "The big biped. It roars first, then comes fast.", size: [1.9, 3.6], health: 110, speed: 2.4, cap: 2, danger: 2, leash: 50,
    blood: [0.75, 0.2, 0.2], drops: [["chop", 4, 6, 1], ["hide", 2, 3, 1], ["bone", 1, 3, 0.7]], snd: {idle: "bst_lion_rumble", ...SND_BIG},
    buddy: {element: "beast", rarity: 5, catch: 0.06, size: "huge", moves: [move("crushing_bite", "Crushing Bite", "beast", 13, "melee"), move("roar", "Roar", "shadow", 0, "area")]}},
  model: () => {
    const [main, pale, dark] = skin("tyrant");
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.66, 1.9, 0.7], [sx * 0.55, 1.9, 0.2], main)),
      ...[-1, 1].map(sx => deco(sx < 0 ? "footL" : "footR", sx < 0 ? "legL" : "legR", [0.74, 0.16, 1.0], [0, -0.9, -0.2], dark)),
      blk("body", "root", [1.4, 1.5, 2.6], [0, 2.5, 0.2], main, {rot: [-0.12, 0, 0]}), deco("belly", "body", [1.2, 0.3, 2.3], [0, -0.62, 0], pale),
      limb("armL", "body", [0.16, 0.6, 0.18], [-0.6, -0.2, -1.1], main, {rot: [0.5, 0, 0]}), limb("armR", "body", [0.16, 0.6, 0.18], [0.6, -0.2, -1.1], main, {rot: [0.5, 0, 0]}),
      blk("neck", "body", [0.9, 1.0, 0.9], [0, 0.55, -1.4], main, {rot: [0.5, 0, 0]}),
      blk("head", "neck", [1.0, 0.95, 1.5], [0, 0.45, -0.85], main, {rot: [0.1, 0, 0]}), deco("brow", "head", [1.06, 0.14, 0.5], [0, 0.46, -0.3], dark),
      limb("jaw", "head", [0.82, 0.22, 1.3], [0, -0.38, -0.05], pale), deco("teeth", "head", [0.84, 0.1, 1.2], [0, -0.4, -0.1], BONE),
      deco("nostril", "head", [0.5, 0.12, 0.12], [0, 0.18, -0.78], dark), ...eyes("head", 0.52, 0.25, -0.3, 0.09, "#f2c04a"),
      tail("tail", "body", [0.95, 0.9, 2.2], [0, 0.1, 2.0], main, {rot: [0.1, 0, 0]}), deco("tailtip", "tail", [0.5, 0.5, 1.4], [0, -0.05, 1.7], dark),
    ];
  },
  ai: a => guardian(a, TYRANT_FIGHT),
  anim(m, {set}) {
    const alert = m.state === "alert", charge = m.state === "charge", s = charge ? Math.sin(m.age * 13) * 0.8 : stride(m, 0.6, 0.3, 0.6);
    set("legL", s); set("legR", -s); set("armL", 0.5 + Math.sin(m.age * 4) * 0.1); set("armR", 0.5 - Math.sin(m.age * 4) * 0.1);
    set("head", 0.1 + (alert ? -0.2 : 0)); set("jaw", alert || charge ? 0.55 + Math.sin(m.age * 18) * (alert ? 0.1 : 0) : Math.sin(m.age * 0.7 + m.id) * 0.05); // the jaw opens for the roar
    set("tail", 0.1, Math.sin(m.age * (charge ? 8 : 1.1) + m.id) * 0.25);
  },
});

/* ---------- the raptor ---------- */
const RAPTOR_FIGHT = {warn: 13, strike: 9, warnTime: 0.9, charge: {speed: 8, time: 1}, pounce: {up: 5, speed: 9}, damage: 3.5, knock: 4, rest: 1.6, roam: 12, stroll: 1.8, restIdle: [1, 3], warnSound: "bst_drake_chirr", hitSound: "bst_drake_hiss"};
const RAPTOR = entry("raptor", {
  def: {name: "Velociraptor", neutral: true, note: "A fast feathered hunter in packs of three or four.", size: [0.7, 1.35], health: 22, speed: 2.8, cap: 6, herd: [3, 4], danger: 1, leash: 40,
    blood: [0.75, 0.2, 0.2], drops: [["chop", 1, 2, 1], ["feather", 1, 3, 0.8]], snd: {idle: "bst_meerkat_chirp", ...SND_SMALL},
    buddy: {element: "beast", rarity: 3, catch: 0.3, size: "medium", moves: [move("sickle_claw", "Sickle Claw", "beast", 6, "melee"), move("pack_call", "Pack Call", "beast", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = skin("raptor");
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.2, 0.8, 0.24], [sx * 0.2, 0.8, 0.1], main)),
      ...[-1, 1].map(sx => deco(sx < 0 ? "clawL" : "clawR", sx < 0 ? "legL" : "legR", [0.08, 0.08, 0.3], [0, -0.34, -0.22], BONE)),
      blk("body", "root", [0.5, 0.5, 1.0], [0, 0.95, 0], main), deco("belly", "body", [0.4, 0.1, 0.9], [0, -0.22, 0], pale),
      limb("armL", "body", [0.08, 0.35, 0.1], [-0.26, -0.1, -0.35], main, {rot: [0.7, 0, 0]}), limb("armR", "body", [0.08, 0.35, 0.1], [0.26, -0.1, -0.35], main, {rot: [0.7, 0, 0]}),
      blk("neck", "body", [0.28, 0.5, 0.28], [0, 0.35, -0.5], main, {rot: [0.45, 0, 0]}),
      blk("head", "neck", [0.3, 0.28, 0.55], [0, 0.3, -0.2], main), deco("snout", "head", [0.22, 0.16, 0.3], [0, -0.04, -0.38], pale), deco("crown", "head", [0.1, 0.06, 0.4], [0, 0.17, 0.0], dark),
      ...eyes("head", 0.16, 0.06, -0.15, 0.05, "#f2c04a"),
      tail("tail", "body", [0.18, 0.18, 1.3], [0, 0.1, 0.55], main), deco("tailstripe", "tail", [0.2, 0.06, 1.0], [0, 0.1, 0.0], dark),
    ];
  },
  ai: a => guardian(a, RAPTOR_FIGHT),
  anim(m, {set}) {
    const air = m.state === "pounce", s = air ? 0.9 : stride(m, 1.1, 0.35, 0.9);
    set("legL", air ? -1 : s); set("legR", air ? -1 : -s); set("armL", air ? -0.8 : 0.7); set("armR", air ? -0.8 : 0.7);
    set("neck", 0.45 + (m.state === "alert" ? -0.2 : 0)); set("head", Math.sin(m.age * (m.state === "alert" ? 14 : 1.6) + m.id) * 0.2);
    set("tail", 0, Math.sin(m.age * 2 + m.id) * 0.18);
  },
});

/* ---------- the flyer ---------- */
const FLYER = entry("pteranodon", {
  def: {name: "Pteranodon", note: "A flying reptile with a bony crest. It circles the valley.", size: [1.4, 0.7], health: 14, speed: 2.4, cap: 6, herd: [1, 2], fly: true, leash: 70,
    blood: [0.75, 0.2, 0.2], drops: [["feather", 1, 2, 0.7]], snd: {idle: "bst_ash_cry", ...SND_SMALL},
    buddy: {element: "air", rarity: 3, catch: 0.35, size: "small", moves: [move("sky_dive", "Sky Dive", "air", 5, "melee"), move("gust", "Wing Gust", "air", 3, "shot")]}},
  model: () => {
    const [main, pale, dark] = skin("flyer");
    return [
      blk("body", "root", [0.4, 0.34, 0.9], [0, 0.4, 0], main), deco("belly", "body", [0.3, 0.1, 0.8], [0, -0.15, 0], pale),
      blk("head", "body", [0.28, 0.26, 0.4], [0, 0.1, -0.62], main), deco("beak", "head", [0.14, 0.12, 0.95], [0, -0.04, -0.62], pale), deco("crest", "head", [0.1, 0.1, 0.8], [0, 0.12, 0.5], dark),
      ...eyes("head", 0.15, 0.06, -0.1, 0.05),
      limb("wingL", "body", [0.06, 1.7, 0.7], [-0.2, 0.1, -0.05], dark, {rot: [0, 0, -1.4]}), limb("wingR", "body", [0.06, 1.7, 0.7], [0.2, 0.1, -0.05], dark, {rot: [0, 0, 1.4]}),
      tail("tail", "body", [0.1, 0.1, 0.45], [0, 0.05, 0.45], main),
    ];
  },
  ai: a => flier(a, {height: [10, 8], roam: 45, speed: 3, turn: 6}),
  anim(m, {set}) {
    const flap = Math.sin(m.age * 4 + m.id) * 0.55;
    set("wingL", 0, 0, -1.2 - flap); set("wingR", 0, 0, 1.2 + flap);
  },
});

/* ---------- the swimmer ---------- */
const SWIMMER = entry("plesiosaur", {
  def: {name: "Plesiosaurus", note: "A long-necked swimmer with four flippers. It glides through the swamp.", size: [1.5, 1.1], health: 40, speed: 1.6, cap: 3, swim: true, leash: 30,
    blood: [0.6, 0.2, 0.2], drops: [["chop", 2, 3, 1]], snd: {idle: "bst_turtle_huff", ...SND_BIG},
    buddy: {element: "water", rarity: 4, catch: 0.2, size: "large", moves: [move("water_jet", "Water Jet", "water", 6, "shot"), move("neck_whip", "Neck Whip", "beast", 5, "melee")]}},
  model: () => {
    const [main, pale, dark] = skin("swimmer");
    return [
      blk("body", "root", [1.1, 0.7, 2.0], [0, 0.55, 0], main), deco("belly", "body", [1.0, 0.2, 1.8], [0, -0.28, 0], pale), deco("back", "body", [0.7, 0.16, 1.4], [0, 0.36, 0.1], dark),
      stalk("neck", "body", [0.34, 1.7, 0.34], [0, 0.2, -0.95], main, {rot: [-0.7, 0, 0]}),
      blk("head", "neck", [0.34, 0.3, 0.55], [0, 1.75, -0.1], main), deco("snout", "head", [0.2, 0.14, 0.3], [0, -0.04, -0.4], pale), ...eyes("head", 0.18, 0.07, -0.12, 0.06),
      limb("flipFL", "body", [0.9, 0.08, 0.38], [-0.55, -0.15, -0.6], dark, {rot: [0, 0, 0.3]}), limb("flipFR", "body", [0.9, 0.08, 0.38], [0.55, -0.15, -0.6], dark, {rot: [0, 0, -0.3]}),
      limb("flipBL", "body", [0.9, 0.08, 0.38], [-0.55, -0.15, 0.6], dark, {rot: [0, 0, 0.3]}), limb("flipBR", "body", [0.9, 0.08, 0.38], [0.55, -0.15, 0.6], dark, {rot: [0, 0, -0.3]}),
      tail("tail", "body", [0.4, 0.3, 1.2], [0, 0.0, 1.0], main),
    ];
  },
  ai: a => swimmer(a, {speed: 1.7, roam: 24, depth: [0.4, 2.5], turn: 4, surface: true}),
  anim(m, {set}) {
    const t = m.age * 2 + m.id;
    set("flipFL", 0, 0, 0.3 + Math.sin(t) * 0.35); set("flipFR", 0, 0, -0.3 - Math.sin(t) * 0.35); set("flipBL", 0, 0, 0.3 - Math.sin(t) * 0.35); set("flipBR", 0, 0, -0.3 + Math.sin(t) * 0.35);
    set("neck", -0.7 + Math.sin(t * 0.5) * 0.08); set("tail", 0, Math.sin(t) * 0.3);
  },
});

/** The kinds of the valley for bestiary/index.js, by creature key. */
export const DINO_KINDS = {longneck: LONGNECK, threehorn: THREEHORN, plateback: PLATEBACK, duckbill: DUCKBILL, tyrant: TYRANT, raptor: RAPTOR, pteranodon: FLYER, plesiosaur: SWIMMER, ...MORE_KINDS, ...EGG_KINDS};
/** Every creature key of the valley, for the World Profile and the site. */
export const DINO_NAMES = Object.keys(DINO_KINDS);
