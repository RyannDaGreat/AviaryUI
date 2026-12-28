/**
 * Secrets made by people: a cat asleep on a shed roof, a buried time capsule, a dog's grave, a living room in a meadow, a door to nowhere,
 * an X on the ground, letters that tell you to look up, a little library on a post. Palette: weathered wood, one red, warm lamp light.
 */
import {ID} from "../blocks.js";
import {groundSite} from "./probe.js";
import {scatter, MEADOW} from "./scenery.js";

/** Letters in a 3 x 5 pixel font, rows from the top. `#` is a filled cell. */
export const FONT = {
  L: ["#..", "#..", "#..", "#..", "###"], O: ["###", "#.#", "#.#", "#.#", "###"], K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  U: ["#.#", "#.#", "#.#", "#.#", "###"], P: ["###", "#.#", "###", "#..", "#.."], S: ["###", "#..", "###", "..#", "###"],
};
/** Cells between letters, and the height of a letter. */
const LETTER_GAP = 1, LETTER_ROWS = 5;

/**
 * Command. Writes a word in flat blocks on the ground, readable from the front (-v): the top of the letters is at the back and the text
 * runs toward the visitor's right (decreasing u).
 *
 * @param {object} s - scene @param {string} text - letters of FONT and spaces
 * @param {number} u0 - u of the first column (the visitor's left end) @param {number} v0 - v of the bottom row (the front)
 * @param {number} y - height of the letters @param {number} id - block id
 * @param {boolean} [fromBack] - written for a reader at the back (+v): the top of the letters is at the front and the text runs toward increasing u
 */
export function writeWord(s, text, u0, v0, y, id, fromBack = false) {
  let col = 0;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (glyph) glyph.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === "#") s.set(fromBack ? u0 + col + c : u0 - (col + c), y, fromBack ? v0 + r : v0 + (LETTER_ROWS - 1 - r), id); });
    col += (glyph ? glyph[0].length : 2) + LETTER_GAP;
  }
}

export const CAT_SHED = {
  key: "cat_shed", name: "Cat asleep on a shed roof", weight: 5, reach: 7, view: [3, -8], pitch: 0.12,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2}),
  draw(s) {
    s.pad(5, 3);
    s.clear(-7, -6, 7, 6, 8);
    s.fill(-2, 1, -1, 2, 2, 2, ID.oak_planks);
    s.fill(-1, 1, 0, 1, 2, 1, 0); // hollow
    s.fill(0, 1, -1, 0, 2, -1, 0); // the doorway
    s.set(-2, 2, 0, ID.glass_amber); s.set(2, 2, 1, ID.glass_amber);
    s.fill(-3, 3, -2, 2, 3, 3, ID.shingle_red_slab);
    s.fill(-2, 3, -1, 2, 3, 2, ID.shingle_red);
    s.set(0, 1, 1, ID.lantern);
    s.fill(4, 1, 0, 4, 1, 0, ID.hay_bale); s.fill(3, 1, 0, 3, 2, 0, ID.hay_bale); // steps up to the roof
    s.set(-3, 1, -2, ID.barrel);
    s.entity("vg_cat", 0, 4, 1, {coat: "#d08a48", act: "inspect", hit: [0.7, 0.5, 0.7, 0.3], secret: "Cat asleep on a shed roof",
      say: "It opens one eye. Then closes it. You have been allowed."});
    scatter(s, [-6, -5, 6, 5], MEADOW, 0.1, 40);
  },
};

export const TIME_CAPSULE = {
  key: "time_capsule", name: "Buried time capsule", weight: 3, reach: 5, view: [0, -6], pitch: 0.25,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 1}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-4, -4, 4, 4, 6);
    // four stones in a careful square and a flat marker; the grass inside is the wrong green
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.set(u, 1, v, ID.rubble);
    s.set(0, 0, 0, ID.turf_lush); s.set(0, 1, 0, ID.mossstone);
    s.set(0, -2, 0, ID.barrel);
    s.entity("", 0, 1.3, 0, {act: "inspect", hit: [1.4, 0.6, 1.4, 0.3], say: "Stones set in a square, with care. The earth in the middle was turned a long time ago."});
    s.entity("", 0, -1.7, 0, {act: "take", blockAt: [0, -2, 0], secret: "Buried time capsule", hint: "Right click to open the barrel", give: [["gnome_coin", 3]],
      say: "A tin box inside the barrel. A marble, a drawing of a dog, and three coins.",
      note: {key: "capsule_note", title: "Folded on top of the drawing",
        text: "Dear whoever digs this up,\nWe buried it so you would have something to dig up. That is all.\nInside: a marble, three coins (sorry about the coins), and a drawing of our dog.\nHis name was Biscuit. He was very good.\nOpen it when you are ready."}});
  },
};

export const DOG_GRAVE = {
  key: "dog_grave", name: "A dog's memorial", weight: 4, reach: 5, view: [0, -6], pitch: 0.1,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-5, -5, 5, 5, 10);
    s.tree({u: 3, v: 2, h: 6, trunk: 1, rx: 3.6, ry: 3, salt: 41});
    s.fill(0, 1, 0, 0, 1, 0, ID.stone_brick); s.set(0, 2, 0, ID.stone_brick_slab);
    s.fill(-1, 0, -1, 1, 0, -1, ID.turf_lush, id => id !== 0);
    for (const u of [-1, 0, 1]) s.set(u, 1, -1, [ID.flower_daisy, ID.flower_bluebell, ID.flower_marigold][u + 1]);
    s.set(1, 1, -2, ID.fluff_yellow); // a tennis ball, faded
    s.entity("", 0, 1.5, 0, {act: "inspect", hit: [0.7, 0.7, 0.6, 0.5], secret: "A dog's memorial",
      say: "BISCUIT. Good dog. Best dog. A faded ball sits at the foot of the stone, and the flowers are not old."});
  },
};

export const LIVING_ROOM = {
  key: "living_room", name: "A living room in a meadow", weight: 3, reach: 6, view: [0, -7], pitch: 0.08,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 1}),
  draw(s) {
    s.pad(5, 3);
    s.clear(-6, -6, 6, 6, 8);
    s.fill(-3, 0, -2, 3, 0, 2, ID.turf_lush, id => id !== 0);
    s.fill(-2, 1, -1, 2, 1, 1, ID.rug_persian);
    s.set(0, 1, 2, ID.sofa_cream);
    s.set(-3, 1, 0, ID.armchair_green); s.set(3, 1, 0, ID.armchair_green);
    s.set(0, 1, -1, ID.table_coffee_oak);
    s.set(-3, 1, 2, ID.lamp_floor_brass); s.set(3, 1, 2, ID.plant_fern);
    s.entity("", 0, 1.35, 2, {act: "sit", hit: [1.2, 0.6, 0.7, 0.4], secret: "A living room in a meadow",
      say: "Somebody carried all of this out here, or it has always been here. Either way, the sofa is excellent."});
    scatter(s, [-6, -5, 6, 5], [ID.grass_short, ID.grass_tall, ID.flower_daisy], 0.12, 42);
  },
};

export const DOOR_TO_NOWHERE = {
  key: "door_to_nowhere", name: "A door in the middle of a field", weight: 4, reach: 5, view: [0, -6], pitch: 0.05,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 1}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-4, -4, 4, 4, 8);
    for (const u of [-1, 1]) s.fill(u, 1, 0, u, 3, 0, ID.stone_brick);
    s.set(0, 3, 0, ID.oak_planks); s.mb("door_oak", 0, 1, 0, 0);
    s.fill(0, 0, -3, 0, 0, -1, ID.gravel);
    s.entity("", 0, 3.5, -0.2, {act: "inspect", hit: [0.6, 0.5, 0.6, 0], secret: "A door in the middle of a field",
      say: "Cut into the lintel, in small letters: you are allowed. Behind the door there is only the field, and it is lovely."});
    scatter(s, [-3, -3, 3, 3], MEADOW, 0.14, 43);
  },
};

export const X_MARKS = {
  key: "x_marks", name: "A red X on the ground", weight: 3, reach: 5, view: [0, -7], pitch: -0.3,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 1}),
  draw(s) {
    s.pad(4, 3);
    s.clear(-5, -5, 5, 5, 6);
    for (let i = -3; i <= 3; i++) { s.set(i, 0, i, ID.fluff_red); s.set(i, 0, -i, ID.fluff_red); }
    s.set(0, -2, 0, ID.barrel);
    s.entity("", 0, 1.1, 0, {act: "take", blockAt: [0, -2, 0], secret: "A red X on the ground", hint: "Right click to open the barrel", give: [["gnome_coin", 5], ["lens_fragment", 1]],
      say: "Five coins, and a glass fragment wrapped in a sock.",
      note: {key: "x_note", title: "Inside the sock",
        text: "You followed an X. That is all a map ever asks of anyone.\nThe coins are for being curious. Spend them somewhere kind."}});
  },
};

export const LOOK_UP = {
  key: "look_up", name: "Letters on the ground", weight: 3, reach: 9, view: [-1, -9], pitch: 0.05,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 5, spread: 1}),
  draw(s) {
    s.pad(8, 3);
    s.clear(-10, -6, 10, 8, 18);
    s.fill(-8, 0, -3, 8, 0, 4, ID.turf_lush, id => id !== 0);
    writeWord(s, "LOOK UP", 6, -2, 0, ID.chalk);
    s.tree({u: 0, v: 7, h: 10, trunk: 1, rx: 3, ry: 3, salt: 44});
    s.set(0, 10, 6, ID.hang_lantern); // lit in the middle of the day, in the crown
    s.entity("", 0, 0.5, 0, {act: "inspect", hit: [6.5, 0.5, 3, 0.3], secret: "Letters on the ground",
      say: "It says LOOK UP. You do. A lantern hangs in the top of the tree, lit in the middle of the day. You wonder who climbs up to light it."});
  },
};

export const LITTLE_LIBRARY = {
  key: "little_library", name: "A little library on a post", weight: 4, reach: 4, view: [0, -5], pitch: 0.05,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 2, spread: 1}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-3, -3, 3, 3, 6);
    s.fill(0, 1, 0, 0, 1, 0, ID.fence);
    s.set(0, 2, 0, ID.bookshelf); s.set(0, 3, 0, ID.oak_planks_slab); s.set(0, 2, -1, ID.glass);
    s.fill(-1, 0, -2, 1, 0, -1, ID.gravel);
    s.entity("vg_note", 0, 2.5, -1.2, {act: "read", hit: [0.7, 0.8, 0.6, 0], secret: "A little library on a post", note: {key: "library_card", title: "Taped inside the door",
      text: "Take a book. Leave a book.\nIf you do not have one, leave a good afternoon.\nFold down the corner of one page to say you were here."}});
    scatter(s, [-3, -3, 3, 3], MEADOW, 0.14, 45);
  },
};

export const HUMAN_SECRETS = [CAT_SHED, TIME_CAPSULE, DOG_GRAVE, LIVING_ROOM, DOOR_TO_NOWHERE, X_MARKS, LOOK_UP, LITTLE_LIBRARY];
