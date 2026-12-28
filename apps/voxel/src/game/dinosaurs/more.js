/**
 * More creatures of Dinosaur Valley (dinosaurs/site.js), after the first eight (dinosaurs/creatures.js): an armoured club-tail, the sail-backed fish eater,
 * a frilled small hunter, a swarm of tiny hunters, a giant dragonfly, an ammonite, and the two ice-age animals of the valley's cold corner (mammoth and
 * sabre-tooth). Same rules as the first eight: bestiary kit behaviours only (cheap), no `habitat` (the valley places them), a Buddy record each, so every one
 * goes in a Buddyball and into the Buddy Dex.
 */
import {limb, deco, blk, stalk, tail, entry, grazer, guardian, flier, swimmer, legs4, pair, eyes, pace, trot, stride} from "../bestiary/kit.js";
import {move} from "../bestiary/schema.js";

const SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"}, SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};
/** Colours: [main, pale, dark]. */
const SKIN = {
  ankylosaur: ["#7a7258", "#c4b88e", "#4a4232"], spinosaur: ["#4f7a6a", "#d0d8b0", "#a8452a"], dilophosaur: ["#6f8f4a", "#d8d49a", "#e0702a"],
  compsognathus: ["#9a9a52", "#e6e0a8", "#5a5a2a"], mammoth: ["#6a4a34", "#a8826a", "#3a2618"], sabretooth: ["#c4965a", "#ecd9ac", "#6a4426"],
  dragonfly: ["#3a9a8a", "#a8e0d0", "#7ad0e8"], ammonite: ["#c49a5a", "#ecd4a0", "#7a4a2a"],
  pachycephalosaur: ["#8a6a4a", "#d8c49a", "#b0603a"], carnotaurus: ["#a4422a", "#e0b890", "#2e1a12"], quetzalcoatlus: ["#c8c0b0", "#eee8dc", "#7a2e2a"], mosasaur: ["#3f6a5a", "#b8cdb0", "#24382f"],
};
const BONE = "#efe7d0";

/* ---------- the club-tail ---------- */
const ANKYLOSAUR_FIGHT = {warn: 7, strike: 5, warnTime: 1.3, charge: {speed: 4.5, time: 0.9}, damage: 6, knock: 9, rest: 2.6, roam: 8, stroll: 0.9, restIdle: [3, 5], warnSound: "bst_rhino_snort", hitSound: "bst_hippo_bellow"};
const ANKYLOSAUR = entry("ankylosaur", {
  def: {name: "Ankylosaurus", neutral: true, note: "Bony armour and a tail club. It swings at anything behind.", size: [1.7, 1.4], health: 55, speed: 1.3, cap: 3, danger: 1, leash: 30, drives: {shelter: "cover", dusk: "drink"},
    blood: [0.7, 0.2, 0.2], drops: [["chop", 3, 4, 1], ["hide", 2, 3, 1]], snd: {idle: "bst_hippo_grunt", ...SND_BIG},
    buddy: {element: "stone", rarity: 3, catch: 0.22, size: "large", moves: [move("club_swing", "Club Swing", "stone", 9, "melee"), move("armour_up", "Armour Up", "metal", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = SKIN.ankylosaur;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.4, 0.6, 0.4], [sx * 0.6, 0.6, sz * 0.8], main)),
      blk("body", "root", [1.6, 0.8, 2.6], [0, 1.0, 0.1], main), deco("armour", "body", [1.7, 0.25, 2.5], [0, 0.45, 0], dark),
      ...[-0.9, -0.3, 0.3, 0.9].flatMap((z, i) => pair(`knob${i}`, "body", [0.2, 0.2, 0.2], [0.55, 0.65, z], BONE)),
      blk("head", "body", [0.6, 0.4, 0.7], [0, -0.1, -1.6], main), deco("beak", "head", [0.4, 0.2, 0.3], [0, -0.08, -0.42], pale), ...pair("hornA", "head", [0.14, 0.14, 0.3], [0.3, 0.12, 0.2], BONE),
      ...eyes("head", 0.31, 0.12, -0.2, 0.07),
      tail("tail", "body", [0.5, 0.4, 1.8], [0, 0.0, 2.0], main), deco("club", "tail", [1.0, 0.7, 0.8], [0, 0, 1.0], dark), ...pair("clubspike", "club", [0.14, 0.14, 0.3], [0.52, 0.2, 0], BONE),
    ];
  },
  ai: a => guardian(a, ANKYLOSAUR_FIGHT),
  anim(m, {set}) {
    pace(set, stride(m, 0.7, 0.25, 0.5));
    const lash = m.state === "alert" || m.state === "charge";
    set("tail", 0, lash ? Math.sin(m.age * 9) * 0.7 : Math.sin(m.age * 1.1 + m.id) * 0.15);
    set("head", Math.sin(m.age * 0.7 + m.id) * 0.1 + (m.state === "idle" ? 0.2 : 0));
  },
});

/* ---------- the sail-back ---------- */
const SPINOSAUR_FIGHT = {warn: 14, strike: 10, warnTime: 1.4, charge: {speed: 7.5, time: 1.5}, damage: 8, knock: 8, rest: 2.4, roam: 14, stroll: 1.4, restIdle: [3, 5], warnSound: "bst_lion_growl", hitSound: "bst_lion_roar"};
const SPINOSAUR = entry("spinosaur", {
  def: {name: "Spinosaurus", neutral: true, note: "A fish eater with a crocodile snout and a tall back sail.", size: [1.7, 3.0], health: 90, speed: 2.2, cap: 2, danger: 2, leash: 40,
    blood: [0.75, 0.2, 0.2], drops: [["chop", 3, 5, 1], ["hide", 2, 3, 1], ["bone", 1, 2, 0.6]], snd: {idle: "bst_lion_rumble", ...SND_BIG},
    buddy: {element: "water", rarity: 5, catch: 0.07, size: "huge", moves: [move("snap", "Crocodile Snap", "beast", 12, "melee"), move("sail_flare", "Sail Flare", "fire", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = SKIN.spinosaur;
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.55, 1.7, 0.6], [sx * 0.5, 1.7, 0.2], main)),
      ...[-1, 1].map(sx => deco(sx < 0 ? "footL" : "footR", sx < 0 ? "legL" : "legR", [0.64, 0.14, 0.9], [0, -0.8, -0.2], dark)),
      blk("body", "root", [1.2, 1.3, 2.4], [0, 2.2, 0.2], main, {rot: [-0.1, 0, 0]}), deco("belly", "body", [1.0, 0.26, 2.1], [0, -0.55, 0], pale),
      deco("sail", "body", [0.14, 1.5, 1.8], [0, 1.3, 0.1], dark), deco("sailtop", "sail", [0.16, 0.3, 1.4], [0, 0.8, 0], "#e8a040"),
      limb("armL", "body", [0.2, 0.7, 0.22], [-0.55, -0.2, -1.0], main, {rot: [0.5, 0, 0]}), limb("armR", "body", [0.2, 0.7, 0.22], [0.55, -0.2, -1.0], main, {rot: [0.5, 0, 0]}),
      blk("neck", "body", [0.7, 0.8, 0.8], [0, 0.45, -1.3], main, {rot: [0.5, 0, 0]}),
      blk("head", "neck", [0.6, 0.5, 1.6], [0, 0.4, -0.9], main), limb("jaw", "head", [0.5, 0.14, 1.4], [0, -0.26, -0.05], pale), deco("crest", "head", [0.1, 0.16, 0.4], [0, 0.32, -0.1], dark),
      ...eyes("head", 0.31, 0.15, -0.5, 0.08, "#f2c04a"),
      tail("tail", "body", [0.7, 0.8, 2.2], [0, 0.0, 1.9], main), deco("tailfin", "tail", [0.1, 0.9, 1.6], [0, 0.4, 0.2], dark),
    ];
  },
  ai: a => guardian(a, SPINOSAUR_FIGHT),
  anim(m, {set}) {
    const alert = m.state === "alert", charge = m.state === "charge", s = charge ? Math.sin(m.age * 12) * 0.8 : stride(m, 0.6, 0.3, 0.6);
    set("legL", s); set("legR", -s); set("armL", 0.5); set("armR", 0.5); set("jaw", alert || charge ? 0.5 + Math.sin(m.age * 16) * 0.08 : 0);
    set("tail", 0.1, Math.sin(m.age * (charge ? 8 : 1.1) + m.id) * 0.3);
  },
});

/* ---------- the frilled hunter ---------- */
const DILOPHOSAUR_FIGHT = {warn: 10, strike: 8, warnTime: 1.0, charge: {speed: 7, time: 1}, pounce: {up: 4, speed: 8}, damage: 3, knock: 3, rest: 1.8, roam: 10, stroll: 1.5, restIdle: [2, 3], warnSound: "bst_drake_chirr", hitSound: "bst_drake_hiss"};
const DILOPHOSAUR = entry("dilophosaur", {
  def: {name: "Dilophosaurus", neutral: true, note: "A hunter with two head crests. It flares its frill, then leaps.", size: [0.8, 1.7], health: 28, speed: 2.5, cap: 4, herd: [1, 2], danger: 1, leash: 36,
    blood: [0.75, 0.2, 0.2], drops: [["chop", 1, 2, 1]], snd: {idle: "bst_meerkat_chirp", ...SND_SMALL},
    buddy: {element: "poison", rarity: 3, catch: 0.28, size: "medium", moves: [move("frill_flare", "Frill Flare", "beast", 0, "buff"), move("venom_spit", "Venom Spit", "poison", 5, "shot")]}},
  model: () => {
    const [main, pale, dark] = SKIN.dilophosaur;
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.24, 1.0, 0.28], [sx * 0.24, 1.0, 0.1], main)),
      blk("body", "root", [0.62, 0.6, 1.3], [0, 1.2, 0], main), deco("belly", "body", [0.5, 0.12, 1.1], [0, -0.26, 0], pale),
      limb("armL", "body", [0.1, 0.45, 0.12], [-0.34, -0.1, -0.45], main, {rot: [0.6, 0, 0]}), limb("armR", "body", [0.1, 0.45, 0.12], [0.34, -0.1, -0.45], main, {rot: [0.6, 0, 0]}),
      blk("neck", "body", [0.3, 0.7, 0.3], [0, 0.4, -0.6], main, {rot: [0.4, 0, 0]}),
      blk("head", "neck", [0.34, 0.32, 0.62], [0, 0.4, -0.2], main), deco("snout", "head", [0.26, 0.2, 0.3], [0, -0.04, -0.4], pale), ...pair("crest", "head", [0.06, 0.3, 0.5], [0.1, 0.26, -0.05], dark),
      deco("frill", "neck", [0.8, 0.5, 0.08], [0, 0.4, 0.12], dark), ...eyes("head", 0.18, 0.07, -0.2, 0.06, "#f2c04a"),
      tail("tail", "body", [0.22, 0.22, 1.5], [0, 0.1, 0.65], main),
    ];
  },
  ai: a => guardian(a, DILOPHOSAUR_FIGHT),
  anim(m, {set}) {
    const air = m.state === "pounce", s = air ? 0.9 : stride(m, 1.0, 0.35, 0.8);
    set("legL", air ? -1 : s); set("legR", air ? -1 : -s); set("armL", 0.6); set("armR", 0.6);
    set("neck", 0.4 + (m.state === "alert" ? -0.25 : 0)); set("tail", 0, Math.sin(m.age * 2 + m.id) * 0.2);
  },
});

/* ---------- the swarm ---------- */
const COMPSOGNATHUS_FIGHT = {warn: 8, strike: 5, warnTime: 0.5, charge: {speed: 6.5, time: 0.8}, pounce: {up: 3, speed: 6}, damage: 1.2, knock: 1.5, rest: 1.0, roam: 9, stroll: 2.0, restIdle: [1, 2], warnSound: "bst_drake_chirr", hitSound: "bst_drake_hiss"};
const COMPSOGNATHUS = entry("compsognathus", {
  def: {name: "Compsognathus", neutral: true, note: "A chicken-sized hunter in swarms of six to nine.", size: [0.4, 0.55], health: 6, speed: 2.9, cap: 12, herd: [6, 9], danger: 1, leash: 30,
    blood: [0.75, 0.2, 0.2], drops: [["feather", 1, 1, 0.6]], snd: {idle: "bst_meerkat_chirp", ...SND_SMALL},
    buddy: {element: "beast", rarity: 1, catch: 0.55, size: "tiny", moves: [move("nip", "Nip", "beast", 2, "melee"), move("swarm_rush", "Swarm Rush", "beast", 3, "area")]}},
  model: () => {
    const [main, pale, dark] = SKIN.compsognathus;
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.1, 0.34, 0.12], [sx * 0.1, 0.34, 0.04], main)),
      blk("body", "root", [0.24, 0.22, 0.5], [0, 0.42, 0], main), deco("belly", "body", [0.18, 0.06, 0.44], [0, -0.1, 0], pale),
      blk("neck", "body", [0.12, 0.26, 0.12], [0, 0.16, -0.24], main, {rot: [0.4, 0, 0]}),
      blk("head", "neck", [0.14, 0.13, 0.26], [0, 0.18, -0.08], main), deco("snout", "head", [0.09, 0.07, 0.14], [0, -0.02, -0.18], pale), ...eyes("head", 0.08, 0.04, -0.08, 0.035),
      tail("tail", "body", [0.08, 0.08, 0.6], [0, 0.04, 0.3], main), deco("stripe", "tail", [0.09, 0.03, 0.5], [0, 0.05, 0], dark),
    ];
  },
  ai: a => guardian(a, COMPSOGNATHUS_FIGHT),
  anim(m, {set}) {
    const air = m.state === "pounce", s = air ? 0.9 : stride(m, 1.6, 0.4, 1.0);
    set("legL", air ? -1 : s); set("legR", air ? -1 : -s); set("neck", 0.4 + Math.sin(m.age * 6 + m.id) * 0.15); set("tail", 0, Math.sin(m.age * 3 + m.id) * 0.2);
  },
});

/* ---------- the mammoth ---------- */
const MAMMOTH = entry("mammoth", {
  def: {name: "Woolly Mammoth", note: "A shaggy giant with curved tusks. It browses with its herd.", size: [2.0, 3.6], health: 85, speed: 1.4, cap: 3, herd: [2, 3], leash: 36,
    blood: [0.7, 0.2, 0.2], drops: [["chop", 5, 7, 1], ["hide", 3, 4, 1], ["bone", 1, 2, 0.5]], snd: {idle: "bst_elephant_rumble", ...SND_BIG},
    buddy: {element: "ice", rarity: 4, catch: 0.15, size: "huge", moves: [move("tusk_sweep", "Tusk Sweep", "ice", 10, "melee"), move("trumpet", "Trumpet", "air", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = SKIN.mammoth;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.6, 1.5, 0.6], [sx * 0.65, 1.5, sz * 0.95], main)),
      ...legs4(n => deco(`foot${n}`, n, [0.7, 0.14, 0.76], [0, -0.7, 0], dark)),
      blk("body", "root", [1.9, 1.7, 2.9], [0, 2.3, 0.1], main), deco("hump", "body", [1.5, 0.5, 1.4], [0, 1.0, -0.5], main), deco("shag", "body", [2.0, 0.5, 2.6], [0, -0.7, 0.1], dark),
      blk("head", "body", [1.2, 1.3, 1.1], [0, 0.1, -1.9], main), deco("topknot", "head", [1.0, 0.4, 0.8], [0, 0.8, 0.1], dark),
      stalk("trunk", "head", [0.4, 1.7, 0.4], [0, 0.1, -0.7], pale, {rot: [0.15, 0, 0]}),
      ...pair("tusk", "head", [0.18, 0.18, 1.8], [0.45, -0.35, -0.8], BONE, {rot: [-0.25, 0, 0]}), ...pair("ear", "head", [0.1, 0.8, 0.6], [0.66, 0.1, 0.1], pale),
      ...eyes("head", 0.62, 0.2, -0.55, 0.09),
      tail("tail", "body", [0.2, 0.2, 0.9], [0, 0.4, 1.5], dark),
    ];
  },
  ai: a => grazer(a, {shy: 9, roam: 12, stroll: 1.1, run: 3.2, rest: [3, 5], zigzag: 0.03, call: 34, jump: 0}),
  anim(m, {set}) {
    pace(set, stride(m, 0.45, 0.2, 0.4));
    set("trunk", 0.15 + Math.sin(m.age * 0.9 + m.id) * 0.2 + (m.state === "graze" ? 0.6 : 0)); set("tail", 0, Math.sin(m.age * 1.1 + m.id) * 0.3);
  },
});

/* ---------- the sabre-tooth ---------- */
const SABRETOOTH_FIGHT = {warn: 12, strike: 8, warnTime: 1.1, charge: {speed: 8, time: 1.2}, pounce: {up: 5, speed: 8.5}, damage: 6, knock: 5, rest: 2, roam: 12, stroll: 1.6, restIdle: [2, 4], warnSound: "bst_lion_growl", hitSound: "bst_lion_roar"};
const SABRETOOTH = entry("sabretooth", {
  def: {name: "Sabre-tooth Cat", neutral: true, note: "A stocky cat with two long fangs. It stalks and pounces.", size: [1.0, 1.9], health: 45, speed: 2.5, cap: 3, danger: 2, leash: 40,
    blood: [0.75, 0.2, 0.2], drops: [["chop", 2, 3, 1], ["hide", 2, 2, 1], ["bone", 1, 1, 0.5]], snd: {idle: "bst_lion_rumble", ...SND_BIG},
    buddy: {element: "ice", rarity: 4, catch: 0.14, size: "large", moves: [move("fang_bite", "Fang Bite", "beast", 10, "melee"), move("pounce", "Pounce", "beast", 7, "melee")]}},
  model: () => {
    const [main, pale, dark] = SKIN.sabretooth;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.28, 0.8, 0.3], [sx * 0.38, 0.8, sz * 0.75], main)),
      blk("body", "root", [0.9, 0.8, 1.9], [0, 1.1, 0.1], main), deco("belly", "body", [0.7, 0.16, 1.6], [0, -0.34, 0], pale), deco("stripes", "body", [0.95, 0.08, 1.4], [0, 0.4, 0], dark),
      blk("head", "body", [0.7, 0.62, 0.7], [0, 0.18, -1.2], main), deco("muzzle", "head", [0.42, 0.3, 0.3], [0, -0.14, -0.45], pale), ...pair("ear", "head", [0.16, 0.2, 0.1], [0.28, 0.38, 0.1], dark),
      ...pair("fang", "head", [0.07, 0.5, 0.07], [0.15, -0.5, -0.5], BONE), ...eyes("head", 0.36, 0.12, -0.28, 0.07, "#e8c040"),
      tail("tail", "body", [0.22, 0.22, 0.7], [0, 0.1, 1.2], main),
    ];
  },
  ai: a => guardian(a, SABRETOOTH_FIGHT),
  anim(m, {set}) {
    const air = m.state === "pounce", charge = m.state === "charge";
    trot(set, air ? 0.9 : charge ? 0.9 * Math.sin(m.age * 14) : stride(m, 0.9, 0.35, 0.8));
    set("head", m.state === "alert" ? -0.15 : 0); set("tail", 0, Math.sin(m.age * (charge ? 9 : 1.3) + m.id) * 0.3);
  },
});

/* ---------- the giant dragonfly ---------- */
const DRAGONFLY = entry("dragonfly", {
  def: {name: "Giant Dragonfly", note: "A dragonfly with a wingspan wider than your arms.", size: [0.9, 0.35], health: 5, speed: 3.0, cap: 8, herd: [2, 3], fly: true, leash: 30,
    blood: [0.4, 0.7, 0.3], drops: [["feather", 1, 1, 0.5]], snd: {idle: "bst_ash_cry", ...SND_SMALL},
    buddy: {element: "air", rarity: 1, catch: 0.5, size: "tiny", moves: [move("wing_buzz", "Wing Buzz", "air", 2, "melee"), move("dart", "Dart", "air", 2, "shot")]}},
  model: () => {
    const [main, pale, dark] = SKIN.dragonfly;
    return [
      blk("body", "root", [0.14, 0.14, 0.9], [0, 0.3, 0], main), deco("stripe", "body", [0.16, 0.05, 0.7], [0, 0.04, 0.1], dark),
      blk("head", "body", [0.2, 0.2, 0.2], [0, 0.0, -0.52], main), ...eyes("head", 0.1, 0.04, -0.08, 0.09, "#4ad0e8"),
      limb("wingFL", "body", [0.7, 0.03, 0.22], [-0.08, 0.08, -0.15], pale, {rot: [0, 0, 0]}), limb("wingFR", "body", [0.7, 0.03, 0.22], [0.08, 0.08, -0.15], pale, {rot: [0, 0, 0]}),
      limb("wingBL", "body", [0.7, 0.03, 0.22], [-0.08, 0.08, 0.1], pale, {rot: [0, 0, 0]}), limb("wingBR", "body", [0.7, 0.03, 0.22], [0.08, 0.08, 0.1], pale, {rot: [0, 0, 0]}),
      tail("tail", "body", [0.07, 0.07, 0.7], [0, 0, 0.75], main),
    ];
  },
  ai: a => flier(a, {height: [3, 4], roam: 20, speed: 3.2, turn: 8}),
  anim(m, {set}) {
    const flap = Math.sin(m.age * 40 + m.id) * 0.5;
    set("wingFL", 0, 0, -0.2 - flap); set("wingFR", 0, 0, 0.2 + flap); set("wingBL", 0, 0, -0.2 + flap); set("wingBR", 0, 0, 0.2 - flap);
  },
});

/* ---------- the ammonite ---------- */
const AMMONITE = entry("ammonite", {
  def: {name: "Ammonite", note: "A coiled-shell swimmer with tentacles. It drifts in the swamp lake.", size: [0.6, 0.6], health: 8, speed: 1.0, cap: 8, herd: [2, 4], swim: true, leash: 20,
    blood: [0.5, 0.3, 0.3], drops: [["chop", 1, 1, 0.8]], snd: {idle: "bst_turtle_huff", ...SND_SMALL},
    buddy: {element: "water", rarity: 2, catch: 0.45, size: "small", moves: [move("shell_slam", "Shell Slam", "stone", 3, "melee"), move("ink_cloud", "Ink Cloud", "shadow", 3, "area")]}},
  model: () => {
    const [main, pale, dark] = SKIN.ammonite;
    return [
      blk("shell", "root", [0.5, 0.5, 0.26], [0, 0.4, 0.1], main, {rot: [0, 0, 0]}), deco("coil", "shell", [0.34, 0.34, 0.3], [0, 0, 0], pale), deco("core", "shell", [0.16, 0.16, 0.34], [0, 0, 0], dark),
      blk("head", "shell", [0.3, 0.26, 0.3], [0, -0.1, -0.3], pale), ...eyes("head", 0.16, 0.06, -0.12, 0.05),
      ...[-1, 0, 1].map(k => limb(`tent${k + 1}`, "head", [0.07, 0.34, 0.07], [k * 0.1, -0.12, -0.14], dark, {rot: [0.2, 0, 0]})),
    ];
  },
  ai: a => swimmer(a, {speed: 1.0, roam: 12, depth: [0.4, 2.5], turn: 3, surface: false}),
  anim(m, {set}) {
    const t = m.age * 3 + m.id;
    for (let k = 0; k < 3; k++) set(`tent${k}`, 0.2 + Math.sin(t + k) * 0.35);
  },
});


/* ---------- the dome-head ---------- */
const DOME_FIGHT = {warn: 7, strike: 5, warnTime: 1.0, charge: {speed: 7, time: 1.0}, damage: 4, knock: 8, rest: 2, roam: 10, stroll: 1.4, restIdle: [2, 4], warnSound: "bst_rhino_snort", hitSound: "bst_hippo_bellow"};
const PACHYCEPHALOSAUR = entry("pachycephalosaur", {
  def: {name: "Pachycephalosaurus", neutral: true, note: "A herd biped with a thick bony dome. It headbutts when crowded.", size: [0.8, 1.7], health: 32, speed: 2.2, cap: 6, herd: [3, 5], danger: 1, leash: 34, drives: {shelter: "cover", dusk: "drink"},
    blood: [0.7, 0.2, 0.2], drops: [["chop", 2, 3, 1], ["hide", 1, 1, 0.7]], snd: {idle: "bst_zebra_bark", ...SND_BIG},
    buddy: {element: "stone", rarity: 2, catch: 0.38, size: "medium", moves: [move("dome_bash", "Dome Bash", "stone", 6, "melee"), move("herd_stomp", "Herd Stomp", "beast", 3, "area")]}},
  model: () => {
    const [main, pale, dark] = SKIN.pachycephalosaur;
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.26, 1.0, 0.3], [sx * 0.28, 1.0, 0.1], main)),
      blk("body", "root", [0.7, 0.7, 1.4], [0, 1.25, 0.1], main), deco("belly", "body", [0.55, 0.14, 1.2], [0, -0.3, 0], pale),
      limb("armL", "body", [0.1, 0.4, 0.12], [-0.38, -0.1, -0.5], main, {rot: [0.6, 0, 0]}), limb("armR", "body", [0.1, 0.4, 0.12], [0.38, -0.1, -0.5], main, {rot: [0.6, 0, 0]}),
      blk("neck", "body", [0.34, 0.6, 0.34], [0, 0.4, -0.65], main, {rot: [0.4, 0, 0]}),
      blk("head", "neck", [0.4, 0.34, 0.5], [0, 0.35, -0.15], main), deco("dome", "head", [0.36, 0.26, 0.36], [0, 0.26, 0.04], pale), ...pair("knob", "head", [0.1, 0.1, 0.1], [0.18, 0.1, -0.22], dark),
      ...eyes("head", 0.2, 0.08, -0.2, 0.06), tail("tail", "body", [0.3, 0.3, 1.4], [0, 0.1, 0.8], main),
    ];
  },
  ai: a => guardian(a, DOME_FIGHT),
  anim(m, {set}) {
    const s = stride(m, 1.0, 0.35, 0.8), charge = m.state === "charge";
    set("legL", s); set("legR", -s); set("armL", 0.6); set("armR", 0.6); set("neck", 0.4 + (charge ? 0.4 : 0)); set("tail", 0, Math.sin(m.age * 1.6 + m.id) * 0.2);
  },
});

/* ---------- the horned biped ---------- */
const CARNOTAURUS_FIGHT = {warn: 15, strike: 11, warnTime: 1.2, charge: {speed: 9, time: 1.5}, damage: 9, knock: 8, rest: 2.2, roam: 15, stroll: 1.6, restIdle: [3, 4], warnSound: "bst_lion_growl", hitSound: "bst_lion_roar"};
const CARNOTAURUS = entry("carnotaurus", {
  def: {name: "Carnotaurus", neutral: true, note: "A fast hunter with brow horns and tiny arms.", size: [1.5, 2.8], health: 80, speed: 2.7, cap: 2, danger: 2, leash: 46,
    blood: [0.75, 0.2, 0.2], drops: [["chop", 3, 5, 1], ["hide", 2, 3, 1], ["bone", 1, 2, 0.6]], snd: {idle: "bst_lion_rumble", ...SND_BIG},
    buddy: {element: "beast", rarity: 5, catch: 0.08, size: "huge", moves: [move("horn_ram", "Horn Ram", "beast", 12, "melee"), move("sprint", "Sprint", "air", 0, "buff")]}},
  model: () => {
    const [main, pale, dark] = SKIN.carnotaurus;
    return [
      ...[-1, 1].map(sx => limb(sx < 0 ? "legL" : "legR", "root", [0.5, 1.7, 0.55], [sx * 0.45, 1.7, 0.2], main)),
      ...[-1, 1].map(sx => deco(sx < 0 ? "footL" : "footR", sx < 0 ? "legL" : "legR", [0.58, 0.14, 0.85], [0, -0.8, -0.2], dark)),
      blk("body", "root", [1.15, 1.2, 2.2], [0, 2.2, 0.2], main, {rot: [-0.1, 0, 0]}), deco("belly", "body", [0.95, 0.24, 1.9], [0, -0.5, 0], pale), deco("stripe", "body", [0.5, 0.08, 1.8], [0, 0.62, 0], dark),
      limb("armL", "body", [0.1, 0.32, 0.12], [-0.5, -0.2, -0.9], main, {rot: [0.5, 0, 0]}), limb("armR", "body", [0.1, 0.32, 0.12], [0.5, -0.2, -0.9], main, {rot: [0.5, 0, 0]}),
      blk("neck", "body", [0.7, 0.8, 0.8], [0, 0.45, -1.15], main, {rot: [0.5, 0, 0]}),
      blk("head", "neck", [0.8, 0.7, 1.1], [0, 0.4, -0.7], main), limb("jaw", "head", [0.62, 0.16, 0.95], [0, -0.28, -0.05], pale), ...pair("horn", "head", [0.14, 0.4, 0.14], [0.3, 0.5, -0.2], BONE, {rot: [-0.3, 0, 0]}),
      ...eyes("head", 0.4, 0.15, -0.35, 0.08, "#f2c04a"), tail("tail", "body", [0.75, 0.75, 2.2], [0, 0.1, 1.9], main), deco("tailtip", "tail", [0.4, 0.4, 1.2], [0, 0, 1.6], dark),
    ];
  },
  ai: a => guardian(a, CARNOTAURUS_FIGHT),
  anim(m, {set}) {
    const alert = m.state === "alert", charge = m.state === "charge", s = charge ? Math.sin(m.age * 14) * 0.85 : stride(m, 0.7, 0.3, 0.7);
    set("legL", s); set("legR", -s); set("armL", 0.5); set("armR", 0.5); set("jaw", alert || charge ? 0.45 : 0); set("tail", 0.1, Math.sin(m.age * (charge ? 9 : 1.2) + m.id) * 0.25);
  },
});

/* ---------- the giant flyer ---------- */
const QUETZALCOATLUS = entry("quetzalcoatlus", {
  def: {name: "Quetzalcoatlus", note: "The largest flyer ever, with a spear beak. It soars very high.", size: [2.6, 1.4], health: 30, speed: 2.2, cap: 3, fly: true, leash: 90,
    blood: [0.75, 0.2, 0.2], drops: [["feather", 2, 3, 0.8]], snd: {idle: "bst_ash_cry", ...SND_BIG},
    buddy: {element: "air", rarity: 4, catch: 0.2, size: "large", moves: [move("spear_dive", "Spear Dive", "air", 9, "melee"), move("downdraft", "Downdraft", "air", 4, "area")]}},
  model: () => {
    const [main, pale, dark] = SKIN.quetzalcoatlus;
    return [
      blk("body", "root", [0.6, 0.5, 1.3], [0, 0.6, 0], main), deco("belly", "body", [0.45, 0.14, 1.1], [0, -0.22, 0], pale),
      blk("neck", "body", [0.28, 0.28, 0.9], [0, 0.15, -1.0], main), blk("head", "neck", [0.3, 0.28, 0.4], [0, 0.05, -0.6], main), deco("beak", "head", [0.14, 0.12, 1.5], [0, -0.04, -0.9], pale), deco("crest", "head", [0.1, 0.18, 0.5], [0, 0.2, 0.3], dark),
      ...eyes("head", 0.16, 0.06, -0.12, 0.05),
      limb("wingL", "body", [0.08, 2.7, 0.9], [-0.3, 0.2, -0.05], dark, {rot: [0, 0, -1.4]}), limb("wingR", "body", [0.08, 2.7, 0.9], [0.3, 0.2, -0.05], dark, {rot: [0, 0, 1.4]}),
      tail("tail", "body", [0.12, 0.12, 0.6], [0, 0.05, 0.8], main),
    ];
  },
  ai: a => flier(a, {height: [16, 10], roam: 70, speed: 3, turn: 5}),
  anim(m, {set}) { const flap = Math.sin(m.age * 2.6 + m.id) * 0.5; set("wingL", 0, 0, -1.2 - flap); set("wingR", 0, 0, 1.2 + flap); },
});

/* ---------- the sea lizard ---------- */
const MOSASAUR = entry("mosasaur", {
  def: {name: "Mosasaurus", neutral: true, note: "A huge swimming lizard with a toothy jaw.", size: [1.8, 1.2], health: 100, speed: 2.4, cap: 1, swim: true, leash: 30,
    blood: [0.6, 0.2, 0.2], drops: [["chop", 4, 6, 1], ["bone", 1, 2, 0.6]], snd: {idle: "bst_turtle_huff", ...SND_BIG},
    buddy: {element: "water", rarity: 5, catch: 0.07, size: "huge", moves: [move("tide_bite", "Tide Bite", "water", 13, "melee"), move("wave_crash", "Wave Crash", "water", 6, "area")]}},
  model: () => {
    const [main, pale, dark] = SKIN.mosasaur;
    return [
      blk("body", "root", [1.0, 0.9, 2.4], [0, 0.6, 0], main), deco("belly", "body", [0.8, 0.22, 2.1], [0, -0.38, 0], pale), deco("fin", "body", [0.1, 0.4, 1.4], [0, 0.6, 0.1], dark),
      blk("head", "body", [0.7, 0.55, 1.3], [0, 0.1, -1.75], main), limb("jaw", "head", [0.55, 0.14, 1.2], [0, -0.26, -0.05], pale), deco("teeth", "head", [0.56, 0.06, 1.1], [0, -0.28, -0.1], BONE), ...eyes("head", 0.36, 0.16, -0.45, 0.08, "#f2c04a"),
      limb("flipL", "body", [0.8, 0.08, 0.4], [-0.5, -0.3, -0.6], dark, {rot: [0, 0, 0.3]}), limb("flipR", "body", [0.8, 0.08, 0.4], [0.5, -0.3, -0.6], dark, {rot: [0, 0, -0.3]}),
      tail("tail", "body", [0.5, 0.7, 2.2], [0, 0.0, 1.8], main), deco("tailfin", "tail", [0.1, 1.0, 1.0], [0, 0, 1.2], dark),
    ];
  },
  ai: a => swimmer(a, {speed: 2.4, roam: 26, depth: [0.6, 2.5], turn: 3, surface: false}),
  anim(m, {set}) { const t = m.age * 1.6 + m.id; set("flipL", 0, 0, 0.3 + Math.sin(t) * 0.3); set("flipR", 0, 0, -0.3 - Math.sin(t) * 0.3); set("tail", 0, Math.sin(t * 1.5) * 0.35); set("jaw", Math.max(0, Math.sin(t * 0.5)) * 0.3); },
});

/** The kinds of this file for bestiary/index.js, by creature key. */
export const MORE_KINDS = {ankylosaur: ANKYLOSAUR, spinosaur: SPINOSAUR, dilophosaur: DILOPHOSAUR, compsognathus: COMPSOGNATHUS, mammoth: MAMMOTH, sabretooth: SABRETOOTH, dragonfly: DRAGONFLY, ammonite: AMMONITE, pachycephalosaur: PACHYCEPHALOSAUR, carnotaurus: CARNOTAURUS, quetzalcoatlus: QUETZALCOATLUS, mosasaur: MOSASAUR};
