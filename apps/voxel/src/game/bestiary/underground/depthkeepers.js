/**
 * More keepers (round 3 of the underground): one for each nook that has a lair and had none (the Root Caverns keeper is the Heartwood Warden: heartwood.js), and the deep boss of the deepest nook. They run the same AI as the first three
 * (lairs.js `keeperAi`, with its own numbers in `DEEP_KEEPER`); the two with a `quake` also send a shock ring along the floor that only hurts a player who stands on it (jump it).
 *
 *  - prism golem (Crystal Geode Hall): a body of violet crystal. A charge in a line, and a slam.
 *  - drowned bishop (Flooded Cathedral): a tall figure in a sodden mitre and robe with a crozier. A slam, and a toll that shakes the floor; at half health it calls bats from the vault.
 *  - drowned archivist (Sunken Library): a tall robed thing, quick, with a lunge and a slam. Its eyes are the only light it has.
 *  - frost hulk (Rime Hollows): a bulk of blue ice with spikes on its back. A slam, and a quake of cold.
 *  - cinder colossus (Magma Chamber, in the deepest part): a giant of black slag, twice the size of the others, with a slam and a big quake. At half health it quickens and calls mites.
 */
import {blk, deco, pair, limb, entry} from "../kit.js";
import {keeperAi} from "./lairs.js";

/** Numbers of the keepers, in the same form as lairs.js `KEEPER` (plus `quake: {radius, tell, damage, every}` for the two that have one). */
export const DEEP_KEEPER = {
  prism_golem: {sight: 16, leash: 22, speed: 2.0, slamReach: 2.8, slamRadius: 3.2, tell: 0.9, damage: 7, knock: 8, lungeMin: 5, lungeMax: 12, lungeTell: 0.8, lungeSpeed: 10, lungeTime: 0.6, leapUp: 0, lungeDamage: 9,
    rest: 1.8, angry: 0.5, rage: 0.65, adds: ["cave_crawler", 2]},
  drowned_archivist: {sight: 18, leash: 22, speed: 2.7, slamReach: 2.6, slamRadius: 3.0, tell: 0.7, damage: 6, knock: 7, lungeMin: 4, lungeMax: 10, lungeTell: 0.6, lungeSpeed: 9, lungeTime: 0.6, leapUp: 0, lungeDamage: 7,
    rest: 1.5, angry: 0.5, rage: 0.6, adds: ["gloombat", 3]},
  drowned_bishop: {sight: 20, leash: 26, speed: 2.3, slamReach: 3.0, slamRadius: 3.4, tell: 0.9, damage: 7, knock: 8, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0, lungeDamage: 0,
    quake: {radius: 9, tell: 1.4, damage: 6, every: 6}, rest: 1.7, angry: 0.5, rage: 0.6, adds: ["gloombat", 4], call: "ug_bishop_toll"},
  frost_hulk: {sight: 16, leash: 22, speed: 1.8, slamReach: 3.2, slamRadius: 4.0, tell: 1.1, damage: 8, knock: 9, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0, lungeDamage: 0,
    quake: {radius: 7, tell: 1.2, damage: 6, every: 7}, rest: 2.0, angry: 0.5, rage: 0.65, adds: ["dripfang", 2]},
  cinder_colossus: {sight: 22, leash: 30, speed: 1.6, slamReach: 4.6, slamRadius: 5.6, tell: 1.4, damage: 14, knock: 12, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0, lungeDamage: 0,
    quake: {radius: 11, tell: 1.6, damage: 10, every: 6}, rest: 2.4, angry: 0.5, rage: 0.6, adds: ["mite", 4]},
};

/**
 * Pure function. The parts of a giant: pelvis, chest, head with two glowing eyes, two arms and two legs, every size and position scaled by `k` (1 is a man and a half tall).
 *
 * @param {{body: string, plate: string, head: string, eye: string}} c - the colours (hex)
 * @param {number} k - the scale
 * @returns {object[]}
 * @example giant({body: "#000", plate: "#111", head: "#222", eye: "#fff"}, 1).map(p => p.name).includes("armL") // true
 */
const giant = (c, k = 1) => {
  const S = v => v.map(n => n * k);
  return [
    blk("pelvis", "root", S([0.8, 0.4, 0.5]), S([0, 1.25, 0]), c.body),
    blk("chest", "pelvis", S([1.2, 0.9, 0.7]), S([0, 0.65, 0]), c.plate),
    blk("head", "chest", S([0.55, 0.5, 0.52]), S([0, 0.72, -0.05]), c.head),
    ...pair("eye", "head", S([0.12, 0.08, 0.06]), S([0.14, 0.04, -0.27]), c.eye, {glow: true}),
    limb("armL", "chest", S([0.34, 1.3, 0.34]), S([-0.78, 0.35, 0]), c.plate), limb("armR", "chest", S([0.34, 1.3, 0.34]), S([0.78, 0.35, 0]), c.plate),
    limb("legL", "root", S([0.36, 1.25, 0.36]), S([-0.3, 1.25, 0]), c.body), limb("legR", "root", S([0.36, 1.25, 0.36]), S([0.3, 1.25, 0]), c.body),
  ];
};

/**
 * Command. The walk of a giant: the legs swing, and both fists go up in a slam's tell (or a quake's) and down in the slam. Shared by the keepers here.
 *
 * @param {object} m - the creature @param {{set: Function}} pose
 */
function giantPose(m, {set}) {
  const s = Math.sin(m.phase * 0.9) * Math.min(0.65, m.speedNow * 0.3), up = m.state === "tell" || m.state === "qtell", down = m.state === "slam" || m.state === "quake";
  set("legL", s); set("legR", -s);
  set("armL", up ? -2.9 : down ? 0.7 : -s * 0.4); set("armR", up ? -2.9 : down ? 0.7 : m.state === "ltell" ? -1.2 : s * 0.4);
}

const keeper = (kind, T, {name, note, size, health, blood, drops, model, snd = {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}, anim = giantPose}) => entry(kind, {
  def: {name, note, size, health, speed: T.speed, hostile: true, danger: 4, cap: 1, weight: 0.1, leash: T.leash, blood, drops, snd},
  model, ai: a => keeperAi(a, T, kind), anim,
});

/* ---------- prism golem ---------- */

const CRYSTAL = "#6a4aa0", CRYSTAL_PLATE = "#8a6ad0", CRYSTAL_GLOW = "#e8d8ff";
const prism_golem = keeper("prism_golem", DEEP_KEEPER.prism_golem, {
  name: "Prism Golem", note: "A body of violet crystal. It charges, and it guards a hoard.", size: [1.4, 2.7], health: 105, blood: [0.7, 0.55, 0.9],
  drops: [["frostgem", 2, 4, 1], ["gnome_coin", 8, 16, 1], ["shard_violet", 2, 4, 1], ["agate_chip", 4, 8, 0.8]],
  model: () => [
    ...giant({body: CRYSTAL, plate: CRYSTAL_PLATE, head: CRYSTAL_PLATE, eye: CRYSTAL_GLOW}),
    ...pair("spike", "chest", [0.2, 0.8, 0.2], [0.5, 0.85, 0.1], CRYSTAL_GLOW, {glow: true}), deco("core", "chest", [0.4, 0.4, 0.1], [0, 0, -0.38], CRYSTAL_GLOW, {glow: true}),
    deco("spikeBack", "chest", [0.3, 1.0, 0.3], [0, 0.7, 0.4], CRYSTAL, {glow: true}),
  ],
});

/* ---------- drowned archivist ---------- */

const ROBE = "#2a3a4a", ROBE_DARK = "#1c2834", PAGE = "#d8d0b0", TEAL_EYE = "#7fe0d0";
const drowned_archivist = keeper("drowned_archivist", DEEP_KEEPER.drowned_archivist, {
  name: "Drowned Archivist", note: "A tall robed thing, wet and quick. It guards a hoard.", size: [1.0, 2.7], health: 95, blood: [0.2, 0.4, 0.45],
  drops: [["paper", 6, 12, 1], ["ink", 1, 2, 0.8], ["gnome_coin", 8, 16, 1]],
  snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"},
  model: () => [
    ...giant({body: ROBE_DARK, plate: ROBE, head: "#9ab0a8", eye: TEAL_EYE}, 0.9),
    deco("hood", "head", [0.66, 0.6, 0.62], [0, 0.04, 0.04], ROBE), deco("robe", "pelvis", [0.86, 1.3, 0.56], [0, -0.7, 0], ROBE),
    deco("tome", "armR", [0.4, 0.14, 0.5], [0, -1.2, -0.3], PAGE),
  ],
});

/* ---------- drowned bishop ---------- */

const VESTMENT = "#5a2f3c", VESTMENT_DARK = "#2e1a22", MITRE = "#c8b26a", SKIN = "#8aa49c", BISHOP_EYE = "#9fe8ff", CROZIER = "#b8923a";
const drowned_bishop = keeper("drowned_bishop", DEEP_KEEPER.drowned_bishop, {
  name: "Drowned Bishop", note: "A tall figure in a sodden mitre. Its toll shakes the floor.", size: [1.1, 2.9], health: 120, blood: [0.2, 0.35, 0.4],
  drops: [["gnome_coin", 10, 18, 1], ["paper", 4, 8, 0.8], ["tide_pearl", 1, 3, 0.7]],
  snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"},
  model: () => [
    ...giant({body: VESTMENT_DARK, plate: VESTMENT, head: SKIN, eye: BISHOP_EYE}, 0.95),
    deco("mitre", "head", [0.5, 0.7, 0.4], [0, 0.55, 0], MITRE), deco("robe", "pelvis", [0.9, 1.4, 0.58], [0, -0.75, 0], VESTMENT),
    deco("stole", "chest", [0.3, 1.0, 0.76], [0, -0.05, 0], MITRE),
    deco("crozier", "armR", [0.12, 2.6, 0.12], [0, -1.3, -0.3], CROZIER),
  ],
});

/* ---------- frost hulk ---------- */

const ICE = "#9cc4dc", ICE_PLATE = "#cfe6f2", ICE_EYE = "#7fe0ff";
const frost_hulk = keeper("frost_hulk", DEEP_KEEPER.frost_hulk, {
  name: "Frost Hulk", note: "A bulk of blue ice. Its stomp sends a ring of cold.", size: [1.7, 2.8], health: 135, blood: [0.7, 0.85, 0.95],
  drops: [["frostgem", 3, 6, 1], ["gnome_coin", 8, 16, 1], ["frost_fang", 2, 4, 0.6]],
  model: () => [
    ...giant({body: ICE, plate: ICE_PLATE, head: ICE_PLATE, eye: ICE_EYE}, 1.1),
    deco("spikeA", "chest", [0.2, 0.9, 0.2], [-0.35, 0.8, 0.45], ICE_PLATE), deco("spikeB", "chest", [0.24, 1.1, 0.24], [0.2, 0.85, 0.5], ICE_PLATE), deco("spikeC", "chest", [0.18, 0.7, 0.18], [0.55, 0.7, 0.35], ICE_PLATE),
  ],
});

/* ---------- cinder colossus ---------- */

const COAL = "#241818", COAL_PLATE = "#4a2a22", LAVA = "#ff7a1a";
const COLOSSUS_SCALE = 1.6;
const cinder_colossus = keeper("cinder_colossus", DEEP_KEEPER.cinder_colossus, {
  name: "Cinder Colossus", note: "A giant of black slag. The deep floor shakes when it stomps.", size: [2.6, 4.4], health: 340, blood: [1, 0.5, 0.15],
  drops: [["slag_chunk", 8, 14, 1], ["gnome_coin", 24, 40, 1], ["sunstone", 3, 5, 1], ["iron_ingot", 4, 8, 0.8]],
  model: () => [
    ...giant({body: COAL, plate: COAL_PLATE, head: COAL, eye: LAVA}, COLOSSUS_SCALE),
    blk("heart", "chest", [0.7, 0.7, 0.12], [0, 0.0, -0.6], LAVA, {glow: true}),
    deco("crackL", "chest", [0.16, 1.4, 1.2], [-0.4, 0.0, 0], LAVA, {glow: true}), deco("crackR", "chest", [0.16, 1.2, 1.2], [0.5, 0.0, 0], LAVA, {glow: true}),
    ...pair("horn", "head", [0.16, 0.7, 0.16], [0.42, 0.55, 0], COAL_PLATE),
  ],
  /** Command. The giant pose, and the heart beats faster in a tell. */
  anim(m, pose) {
    giantPose(m, pose);
    const tell = m.state === "tell" || m.state === "qtell";
    if (pose.P.heart) pose.P.heart.scale.setScalar(1 + Math.sin(m.age * (tell ? 14 : 4)) * 0.15);
  },
});

export const DEEP_KEEPER_KINDS = {prism_golem, drowned_archivist, drowned_bishop, frost_hulk, cinder_colossus};
