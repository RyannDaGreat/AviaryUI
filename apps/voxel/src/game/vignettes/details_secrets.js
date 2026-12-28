/**
 * Small details of the surface that are secrets (found by looking closely): a mitten on a post, a photograph by a chimney in a field, a signpost in
 * the desert, letters in the sand, a squirrel's store, a summit book, a letter hollow. Each has one thing to do (acts.js). Local coordinates: see
 * scene.js. Facings: 0 n, 1 e, 2 s, 3 w.
 */
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";
import {SEA} from "../constants.js";
import {hash3} from "../noise.js";
import {hillTop, groundSite, levelFacings} from "./probe.js";
import {anyShore} from "./scenes_shore.js";
import {scatter, MEADOW} from "./scenery.js";
import {writeWord} from "./secrets_human.js";
import {WOODLAND, furn} from "./details_land.js";

/** Biomes of dry sand and bare earth. */
const DESERT = [BIOME.DUNES, BIOME.MESA, BIOME.SAVANNA];
/** A summit stands at least this high above the sea (blocks), and this far above a ring of ground round it. */
const SUMMIT_HEIGHT = 22, SUMMIT_RING = 10, SUMMIT_RISE = 3;
/** The summit book holds this many of the older entries in a given place (of SUMMIT_BEFORE). */
const SUMMIT_SHOWN = 4;
/** Distance of the summit register's visitor spot in front of it (blocks): its view is [0, -6]. */
const SUMMIT_VISITOR = 6;
/** Distances of the visitor spot in front of the hearth (view [0, -8]) and of the signpost (view [0, -6]), in blocks. */
const HEARTH_VISITOR = 8, SIGNPOST_VISITOR = 6;

/** Earlier climbers' lines in the summit register. Four of them are shown in any one place. */
const SUMMIT_BEFORE = [
  "Rue: Cold. Worth it.",
  "Anselm and Dog: The dog went first.",
  "Kit, age 9: Did it without the shortcut. (There was a shortcut.)",
  "H. Voss: Forgot my sandwich. The view is the sandwich.",
  "Linnea: The wind says hello.",
  "Two strangers: We met up here. It was nice.",
];

/**
 * Pure function. A pick of `count` entries of a list by a hash, in the list's own order (a stable subset).
 *
 * @param {string[]} list @param {number} count @param {number} seed
 * @returns {string[]}
 * @example subsetOf(["a", "b", "c", "d"], 2, 1).length // 2
 */
export function subsetOf(list, count, seed) {
  const keyed = list.map((text, i) => ({text, i, h: hash3(seed, i, 0, 8410)}));
  return keyed.sort((a, b) => a.h - b.h).slice(0, count).sort((a, b) => a.i - b.i).map(k => k.text);
}

/**
 * Query. A ground site (probe.js groundSite) turned toward a facing whose visitor spot, `distance` blocks in front, is on the scene's level
 * (levelFacings): the Places menu would otherwise start the visit on a ledge above a hearth sunk in a field, or in a pit.
 *
 * @param {object} sv @param {() => number} rnd @param {object} options - for groundSite (without rot and test) @param {number} distance - blocks from the middle to the visitor
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 */
function levelGroundSite(sv, rnd, options, distance) {
  let facings = [];
  return groundSite(sv, rnd, {...options, test: (x, z, L) => (facings = levelFacings(sv, x, z, L, distance)).length > 0, rot: () => facings[Math.floor(rnd() * facings.length)]});
}

export const MITTEN_POST = {
  key: "mitten_post", name: "A red mitten on a fence post", weight: 3, reach: 4, view: [0, -5], pitch: 0.02,
  blurb: "A red mitten on a fence post, put there so its owner would see it.",
  site: (sv, rnd) => groundSite(sv, rnd, {r: 2, spread: 2}),
  draw(s) {
    s.pad(2, 3);
    s.clear(-4, -3, 4, 3, 5);
    s.fill(-3, 1, 0, 3, 1, 0, ID.fence);
    for (const u of [-3, 0, 3]) s.fill(u, 2, 0, u, 2, 0, ID.fence);
    s.set(0, 3, 0, ID.cushion_red); // the mitten (a small red cushion, not a whole block of wool), on the middle post
    scatter(s, [-4, -3, 4, 3], MEADOW, 0.12, 51);
    s.entity("", 0, 3.5, 0, {act: "take", blockAt: [0, 3, 0], secret: "A red mitten on a fence post", hint: "Right click to take the mitten", give: [["fluff_red", 1]],
      say: "It is wool, a little damp. It is now your lost mitten."});
  },
};

export const HEARTH_PHOTO = {
  key: "hearth_photo", name: "A hearth in a field", weight: 3, reach: 6, view: [0, -8], pitch: 0.12,
  blurb: "A chimney and a fireplace in the middle of a field, with an armchair still facing it.",
  site: (sv, rnd) => levelGroundSite(sv, rnd, {r: 3, spread: 1}, HEARTH_VISITOR),
  draw(s) {
    s.pad(4, 3);
    s.clear(-5, -5, 5, 5, 12);
    s.fill(-3, 1, 2, 3, 3, 2, ID.stone_brick); // the wall the house had
    s.fill(-1, 4, 2, 1, 8, 2, ID.stone_brick); // the chimney stands on, taller than the rest
    s.set(0, 1, 1, furn(s, "fireplace", 0));
    s.fill(0, 1, 2, 0, 1, 2, ID.stone_brick); // behind the fire: solid
    s.set(0, 1, -2, furn(s, "armchair_green", 2));
    s.set(-2, 1, 0, furn(s, "table_side_oak", 0)); s.set(-2, 2, 0, furn(s, "picture_portrait", 0)); // the family photograph on a little table
    s.fill(-2, 0, -4, 2, 0, 1, ID.turf_lush, id => id !== 0);
    scatter(s, [-5, -5, 5, 5], MEADOW, 0.1, 52);
    s.entity("", -2, 2.3, 0, {act: "read", hit: [0.6, 0.7, 0.6, 0.4], secret: "A hearth in a field", note: {key: "hearth_photo_back", title: "On the back of the photograph",
      text: "The whole family, the day the stove came. Everybody is looking at the camera.\nNobody blinked.\nExcept Pim."}});
    s.entity("", 0, 1.3, -2, {act: "sit", hit: [0.7, 0.7, 0.7, 0.4], say: "The fire is out, and the chair is warm anyway."});
  },
};

export const SIGNPOST = {
  key: "signpost", name: "A signpost in the desert", weight: 3, reach: 4, view: [0, -6], pitch: 0.05,
  blurb: "A signpost in the sand with three boards. All three have a distance on them, and one of them is sorry.",
  site: (sv, rnd) => levelGroundSite(sv, rnd, {r: 2, spread: 2, biomes: DESERT}, SIGNPOST_VISITOR),
  draw(s) {
    s.pad(2, 3);
    s.clear(-3, -3, 3, 3, 6);
    s.fill(0, 1, 0, 0, 5, 0, ID.oak_log);
    s.fill(0, 5, 0, 2, 5, 0, ID.oak_planks); s.set(3, 5, 0, ID.oak_planks_slab);
    s.fill(-2, 4, 0, 0, 4, 0, ID.oak_planks); s.set(-3, 4, 0, ID.oak_planks_slab);
    s.fill(0, 3, 0, 1, 3, 0, ID.oak_planks);
    s.set(2, 1, -1, ID.rubble); s.set(-2, 1, -1, ID.cactus_flower);
    s.entity("", 0, 4.5, -0.3, {act: "read", hit: [1.6, 1.4, 0.6, 0.3], secret: "A signpost in the desert", note: {key: "desert_signpost", title: "Painted on the boards",
      text: "SHADE, 12 miles ->\n<- ALSO SHADE, 12 miles\nYOU ARE HERE (v)\n\nSorry."}});
  },
};

export const SAND_LETTERS = {
  key: "sand_letters", name: "Letters in the sand", weight: 3, reach: 8, view: [-1, 9], pitch: -0.2,
  blurb: "Three big letters laid out on a beach. A towel and a lemonade sit beside them.",
  site: (sv, rnd) => anyShore(sv, rnd, 5, 3),
  draw(s) {
    s.pad(6, 3, (u, v) => v >= -4);
    s.clear(-8, -4, 8, 8, 8);
    s.fill(-6, 0, -3, 6, 0, 3, ID.sand, id => id !== 0);
    writeWord(s, "SOS", -5, -2, 0, ID.rubble, true); // read from the land side
    s.fill(6, 0, 4, 7, 0, 5, ID.fluff_blue); // the towel
    s.set(7, 1, 3, ID.goods_mugs);
    s.set(5, 1, 5, ID.beach_shells);
    s.entity("", 0, 0.5, 0, {act: "inspect", hit: [6, 0.5, 3, 0.2], secret: "Letters in the sand",
      say: "S, O, S, in stones taller than you. Beside them a towel, a cup of lemonade and a note: \"Only a little. I have snacks. - Mo\""});
  },
};

export const SQUIRREL_STASH = {
  key: "squirrel_stash", name: "A squirrel's store", weight: 3, reach: 5, view: [0, -6], pitch: 0.08,
  blurb: "Acorns in a neat row at the foot of an oak, under a small sign.",
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2, biomes: WOODLAND}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-5, -4, 5, 4, 10);
    s.tree({u: 0, v: 2, h: 6, trunk: 1, rx: 3.5, ry: 3, salt: 53});
    s.fill(-3, 0, -1, 3, 0, 0, ID.humus, id => id !== 0);
    const lines = ["Just one. He will not notice.", "He will notice.", "All right, that is rude.", "Somewhere up there, Gerald is writing this down.", "You monster."];
    [-2, -1, 0, 1, 2].forEach((u, i) => {
      s.set(u, 1, -1, ID.fruit_acorn);
      s.entity("", u, 1.4, -1, {act: "take", blockAt: [u, 1, -1], secret: i === 0 ? "A squirrel's store" : undefined, hint: "Right click to take an acorn", give: [["acorn", 1]], say: lines[i]});
    });
    s.set(3, 1, -1, ID.fence); s.set(3, 2, -1, ID.oak_planks_slab);
    s.entity("", 3, 2.5, -1, {act: "read", hit: [0.6, 0.6, 0.6, 0.2], note: {key: "gerald_sign", title: "Scratched into a plank", text: "Property of Gerald.\nI know how many."}});
    scatter(s, [-5, -4, 5, 4], MEADOW, 0.1, 54);
  },
};

export const SUMMIT_REGISTER = {
  key: "summit_register", name: "A summit register", weight: 3, reach: 4, view: [0, -6], pitch: 0.1,
  blurb: "A tin box under a cairn on a high point. A book is inside. You can add your name.",
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    if (!sv.dry(x, z) || sv.y(x, z) < SEA + SUMMIT_HEIGHT) return null;
    const top = hillTop(sv, x, z, SUMMIT_RING, SUMMIT_RISE), facings = top ? levelFacings(sv, x, z, top.L, SUMMIT_VISITOR) : []; // the visitor stands in front: on the summit's level, not in a pit
    return facings.length ? {x, z, L: top.L, rot: facings[Math.floor(rnd() * facings.length)]} : null;
  }),
  draw(s) {
    s.pad(3, 3);
    s.clear(-4, -4, 4, 4, 8);
    s.fill(-1, 1, -1, 1, 1, 1, ID.rubble); s.fill(0, 2, 0, 0, 2, 0, ID.rubble);
    s.set(-2, 1, 1, ID.rubble); s.set(2, 1, -1, ID.rubble);
    s.set(0, 3, 0, ID.crate);
    s.entity("", 0, 3.5, 0, {act: "sign", hit: [0.75, 0.75, 0.75, 0], secret: "A summit register", title: "The summit register", before: subsetOf(SUMMIT_BEFORE, SUMMIT_SHOWN, s.seed)});
  },
};

export const PENPAL_HOLLOW = {
  key: "penpal_hollow", name: "A letter hollow in a tree", weight: 3, reach: 4, view: [0, -5], pitch: 0.05,
  blurb: "A hollow in an old tree with a folded letter in it, from someone who wants a stranger to write back.",
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2, biomes: WOODLAND}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-4, -3, 4, 5, 10);
    s.tree({u: 0, v: 1, h: 7, trunk: 2, rx: 4.5, ry: 3.5, salt: 55});
    s.set(0, 2, 1, 0); // the hollow: one cell of the trunk's front face is missing
    s.set(0, 1, -1, ID.mossstone);
    scatter(s, [-4, -3, 4, 3], MEADOW, 0.1, 56);
    s.entity("vg_note", 0, 2.1, 1, {act: "post", hit: [0.8, 0.8, 0.8, 0.5], secret: "A letter hollow in a tree", title: "A letter folded in the hollow",
      letter: "To whoever finds this,\n\nI leave letters in this tree for a stranger. Put something small in the hollow: a button, an apple, a good stone. Hold it and use the hollow.\nCome back tomorrow. I will have written.\n\n- a neighbour",
      replyTitle: "Folded in the hollow, in new ink",
      reply: "Dear stranger,\n\nYour gift is on the shelf now, between a button and a pebble. Thank you. I left you two apples. Do not mind the worms, they were polite.\nWrite again.\n\n- the neighbour",
      gift: ["apple", 2]});
  },
};

export const LAND_SECRETS = [MITTEN_POST, HEARTH_PHOTO, SIGNPOST, SAND_LETTERS, SQUIRREL_STASH, SUMMIT_REGISTER, PENPAL_HOLLOW];
