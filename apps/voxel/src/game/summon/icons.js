/**
 * The icon of a spawn egg (16 x 16 pixel art, icon kind `spawn_egg`): an egg with a small picture of the thing on it. A creature's picture is its own box model seen from the side,
 * rasterised from the model's parts (its real colours); the shell takes a colour that stands out from the creature. A vehicle, aircraft, ship or boat has a small hand-drawn glyph of its type
 * (tracked, wheeled, walker, plane, helicopter, airship, glider, ship, submarine, boat). One painter makes every egg: the eggs share it, no egg has a tile of its own.
 */
import {hex, mix, lighten, darken, lum} from "../textures/color.js";
import {hashString, makeRng} from "../textures/core.js";
import {MODELS} from "../mobs.js";
import {makeAppearance} from "../people/index.js";
import {designParts} from "../people/designer.js";
import {ANIMAL_KINDS, animalVariant} from "../animals.js";
import {enemyVariant} from "../enemies/index.js";
import {VEHICLES} from "../vehicles/models.js";
import {PLANES} from "../fleet/plane.js";

/** The egg's rows: [first x, width] for y = 1 ... 14. */
const EGG_ROWS = [[6, 4], [5, 6], [4, 8], [3, 10], [3, 10], [2, 12], [2, 12], [2, 12], [2, 12], [2, 12], [3, 10], [3, 10], [4, 8], [5, 6]], EGG_TOP = 1;
/** The picture's square on the egg: top left corner and side (pixels). It sits where the egg is wide. */
const PIC = {x: 3, y: 4, size: 9};
/** Luminance (0..255) above which a creature is "light" and gets a dark shell. */
const LIGHT_CREATURE = 130;
/** A shell is the creature's average colour pushed this far toward cream (dark creature) or toward a deep blue (light creature). */
const SHELL_PUSH = 0.72, CREAM = [246, 240, 222], DEEP = [44, 52, 86];
/** How much lighter the egg's lit side is and how much darker its spots are. */
const SHELL_LIT = 0.22, SPOT_DARK = 0.18;

/** The colours a glyph letter stands for besides the hull colour: l light hull, d dark hull, k black, w window, r red mark, y yellow mark. */
const MARKS = {k: [34, 34, 40], w: [190, 226, 240], r: [200, 70, 58], y: [236, 200, 70]};
/**
 * Glyphs, 9 x 9, '.' empty. h hull colour, l lighter, d darker, and the MARKS. Drawn facing right.
 * The glyph of a kind is chosen by `glyphOf`.
 */
const GLYPHS = {
  tracked: ["...ddd...", "..dhhhdd=", "..hhhhh==", ".hhhhhhh.", "hhhhhhhhh", "kkkkkkkkk", "kwkwkwkwk", ".kkkkkkk.", "........."],
  wheeled: [".........", "...ddd...", "..dwwwd..", ".hhhhhhh.", "hhhhhhhhh", "hhhhhhhhh", ".kk...kk.", ".kk...kk.", "........."],
  walker: ["...hhh...", "..hwwwh..", "..hhhhh=.", "..hhhhh..", ".hhhhhhh.", ".dh...hd.", ".dh...hd.", ".dd...dd.", "kkk...kkk"],
  plane: ["....d....", "....h....", "....h....", "dddhhhddd", "hhhhwhhhh", "....h....", "....h....", "...ddd...", "....d...."],
  heli: ["kkkkkkkkk", "....k....", "..hhhhh..", ".hwwhhhhd", ".hwwhhhhd", "..hhhhh.d", ".k.k.k.k.", "kkkkkkkkk", "........."],
  airship: ["..ddhhd..", ".dhhhhhd.", "dhhhhhhhd", "dhhhhhhhd", "dhhhhhhhd", ".dhhhhhd.", "..ddddd..", "...kwk...", "...kkk..."],
  glider: ["........d", "......dd.", "....dd...", "dddddddhh", "....dd...", "......dd.", "........d", ".........", "........."],
  ship: ["....k....", "...hwh...", "...hhh.=.", "..hhhhh..", "hhhhhhhhh", ".dhhhhhd.", "..ddddd..", ".........", "........."],
  sub: [".....k...", "....hk...", "..hhhhhh.", ".hwhhhhhh", "hhhhhhhhh", ".dddddddd", ".........", ".........", "........."],
  boat: [".........", ".........", ".........", "..k......", "hhhhhhhhh", ".hhhhhhh.", "..ddddd..", ".........", "........."],
};
/** The hull colour of each category's eggs (before a small tint by the kind's name), and the shell colour behind the glyph. */
const CATEGORY_LOOK = {vehicle: {hull: "#6f7d3f", shell: "#d9d2b0"}, aircraft: {hull: "#7a98b8", shell: "#243a5c"}, ship: {hull: "#6a7886", shell: "#cfe0ee"}, boat: {hull: "#8a6038", shell: "#cfe0ee"}};

/** Pure function. The glyph name of a vehicle, aircraft or ship kind. @example glyphOf("vehicle", "tank") // "tracked" */
export function glyphOf(category, kind) {
  if (category === "boat") return "boat";
  if (category === "vehicle") return VEHICLES[kind].walker ? "walker" : VEHICLES[kind].tracked ? "tracked" : "wheeled";
  if (category === "aircraft") return PLANES[kind].glider ? "glider" : kind === "blimp" ? "airship" : PLANES[kind].rotor ? "heli" : "plane";
  return kind === "submarine" ? "sub" : "ship";
}

/**
 * Pure function. The picture of a glyph as a 9 x 9 grid of colours (null where empty).
 *
 * @param {string[]} rows - GLYPHS rows
 * @param {number[]} hull - [r, g, b]
 * @returns {(number[]|null)[][]} [row][column]
 *
 * @example glyphGrid(["h.", ".k"], [100, 100, 100])[0][0] // [100, 100, 100]
 */
export function glyphGrid(rows, hull) {
  const colour = {h: hull, l: lighten(hull, 0.3), d: darken(hull, 0.3), "=": darken(hull, 0.45), ...MARKS};
  return rows.map(row => [...row].map(ch => ch === "." ? null : colour[ch]));
}

/**
 * Pure function. Side view of a creature's box model as a 9 x 9 grid of colours (null where empty), facing right. Each part's box is placed by its pivots and offsets (resting rotations are
 * ignored: the picture is a small sketch), drawn far side first, scaled to fit the square.
 *
 * @param {{name: string, parent: string, size: number[], pivot: number[], offset: number[], hex: string, hidden?: boolean}[]} parts - a model's parts, parents before children
 * @param {number} cells - side of the grid
 * @returns {(number[]|null)[][]}
 *
 * @example sideView([{name: "body", parent: "root", size: [1, 1, 2], pivot: [0, 0, 0], offset: [0, 0.5, 0], hex: "#ff0000"}], 4)[1][0] // [255, 0, 0]
 */
export function sideView(parts, cells) {
  const at = {root: [0, 0, 0]}, boxes = [];
  for (const p of parts) {
    const base = at[p.parent] ?? at.root, node = [base[0] + p.pivot[0], base[1] + p.pivot[1], base[2] + p.pivot[2]];
    at[p.name] = node;
    if (!p.hidden) boxes.push({c: [node[0] + p.offset[0], node[1] + p.offset[1], node[2] + p.offset[2]], s: p.size, rgb: hex(p.hex)});
  }
  const zMin = Math.min(...boxes.map(b => b.c[2] - b.s[2] / 2)), zMax = Math.max(...boxes.map(b => b.c[2] + b.s[2] / 2));
  const yMin = Math.min(...boxes.map(b => b.c[1] - b.s[1] / 2)), yMax = Math.max(...boxes.map(b => b.c[1] + b.s[1] / 2));
  const scale = cells / Math.max(zMax - zMin, yMax - yMin), left = (cells - (zMax - zMin) * scale) / 2, top = (cells - (yMax - yMin) * scale) / 2;
  const grid = Array.from({length: cells}, () => Array(cells).fill(null));
  for (const b of [...boxes].sort((a, c) => a.c[0] - c.c[0])) { // far side (smaller x) first, the near side paints over it
    const x0 = Math.floor(left + (zMax - (b.c[2] + b.s[2] / 2)) * scale), x1 = Math.max(x0 + 1, Math.ceil(left + (zMax - (b.c[2] - b.s[2] / 2)) * scale));
    const y0 = Math.floor(top + (yMax - (b.c[1] + b.s[1] / 2)) * scale), y1 = Math.max(y0 + 1, Math.ceil(top + (yMax - (b.c[1] - b.s[1] / 2)) * scale));
    for (let y = Math.max(0, y0); y < Math.min(cells, y1); y++) for (let x = Math.max(0, x0); x < Math.min(cells, x1); x++) grid[y][x] = b.rgb;
  }
  return grid;
}

/** Pure function. The mean colour of the filled cells of a picture. @example meanColour([[[10, 20, 30], null]]) // [10, 20, 30] */
export function meanColour(grid) {
  const cells = grid.flat().filter(Boolean);
  return [0, 1, 2].map(i => cells.reduce((s, c) => s + c[i], 0) / (cells.length || 1));
}

/**
 * Command (borrows Math.random while it runs: a creature's look is chosen at random when its model is built, and an icon must look the same every time). The side view of a creature kind.
 *
 * @param {string} kind - a key of mobs.js KINDS
 * @returns {(number[]|null)[][]}
 */
function creaturePicture(kind) {
  const random = Math.random;
  Math.random = makeRng(hashString(kind));
  try { return sideView(kind === "gnome" ? designParts(makeAppearance({seed: "spawn egg", role: "villager"})) : MODELS[kind](creatureVariant(kind)), PIC.size); } finally { Math.random = random; } // the gnome is a designer person (people/): its boxes before they are merged
}
/** Command (reads Math.random: call it with the seeded one in place). The look arguments a model function takes: the same as the creature's own variant (mobs.js `Mob`) with a plain tunic. */
const creatureVariant = kind => ({tunic: "#3a6fc4", ...(ANIMAL_KINDS[kind] ? animalVariant(kind) : enemyVariant(kind))});

/**
 * Command. Paints one spawn egg: the shell (colour from the picture), two spots, a lit side, then the picture.
 *
 * @param {object} p - Pixmap @param {{id: string, category: string, kindKey: string}} ic - the item's icon hint
 */
function spawnEgg(p, ic) {
  let picture, shell;
  if (ic.category === "creature") {
    picture = creaturePicture(ic.kindKey);
    const mean = meanColour(picture);
    shell = lum(mean) > LIGHT_CREATURE ? mix(mean, DEEP, SHELL_PUSH) : mix(mean, CREAM, SHELL_PUSH);
  } else {
    const look = CATEGORY_LOOK[ic.category], tint = (hashString(ic.id) % 7 - 3) * 0.06; // each kind a little lighter or darker than its category
    picture = glyphGrid(GLYPHS[glyphOf(ic.category, ic.kindKey)], tint < 0 ? darken(hex(look.hull), -tint) : lighten(hex(look.hull), tint));
    shell = hex(look.shell);
  }
  EGG_ROWS.forEach(([x0, w], i) => {
    const y = EGG_TOP + i;
    p.rect(x0, y, w, 1, shell);
    p.set(x0, y, lighten(shell, SHELL_LIT)); p.set(x0 + w - 1, y, darken(shell, SPOT_DARK));
  });
  p.rect(5, 2, 2, 1, lighten(shell, SHELL_LIT * 2)); // the shine
  picture.forEach((row, j) => row.forEach((c, i) => { if (c) p.set(PIC.x + i, PIC.y + j, c); }));
}

export const SPAWN_ICON_PAINTERS = {spawn_egg: spawnEgg};
