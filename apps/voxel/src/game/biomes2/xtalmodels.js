/**
 * Crystal formation models. A crystal is a pointed prism with a hexagon-like (octagon) section, drawn as stacked boxes so every step is
 * one pixel-stepped facet: no cubes. Each of the six crystal colours has the same set of blocks, `xtal_<hue>_<shape>`, all translucent
 * (blend pass) with one tile, `xtal_<hue>` (facets, and bright veins that are the only texels that glow).
 *
 * Shapes (all built here from layer lists, see `layerBoxes`):
 *   shaftL / shaftN / shaftM / shaftS   full height prism, 12 / 10 / 8 / 6 px wide: the body of a spire (stack them, thick ones below)
 *   tipL / tipN / tipM / tipS           the same prism narrowing to a point: the top of a spire
 *   dtipL / dtipN / dtipM / dtipS       the point at the bottom: the lower end of a hanging spire (stack shafts above it, against the ceiling)
 *   bud / dbud                   three small shards in one block, on the floor / hanging from the ceiling
 *   lean_<n|e|s|w>               one shard leaning toward that side, on the floor (lean2a_* and lean2b_* are a two block lean: body, then point)
 *   dlean_<n|e|s|w>              the same hanging from the ceiling
 *   wallM_<f> / wallS_<f>        a shard pointing out of a wall toward facing f (n e s w), tilted up a little
 *
 * Boxes are in 16ths of a block, [x0, y0, z0, x1, y1, z1], the format of the mesher's `boxes`.
 */
import {ICE_SHINE} from "../formations/blockdefs.js";

/** Crystal colours: [key, display name, colour]. The colour tints the tile and is the colour of the light the block gives. */
export const XTAL_HUES = [["amber", "Amber", "#ecb24e"], ["teal", "Teal", "#52cdb9"], ["rose", "Rose", "#e283ad"], ["violet", "Violet", "#9a5cf0"], ["azure", "Azure", "#4a8cff"], ["jade", "Jade", "#5ae08a"]];
export const HUES = XTAL_HUES.map(([k]) => k);
/** Width (blocks) of the zones that share a crystal colour scheme, and the share of crystals in a zone that wear the accent colour. */
export const HUE_ZONE = 24;
const ACCENT_SHARE = 0.22;

/** Pure function. Main and accent hue index of a zone from a hash. @example zoneHues(7) // [1, 3] */
export const zoneHues = h => { const main = h % HUES.length; return [main, (main + 1 + Math.floor(h / HUES.length) % (HUES.length - 1)) % HUES.length]; };

/** Pure function. A hue index for one crystal: the zone's main colour, or its accent now and then. @example pickHue([1, 3], 0.1) // 3 */
export const pickHue = ([main, accent], r) => r < ACCENT_SHARE ? accent : main;

/**
 * Pure function. The crystal hue of a block key (`crystal_<hue>`, `spike_<hue>`, `xtal_<hue>_<shape>`), or null for any other block.
 *
 * @example hueOfKey("xtal_violet_tipL") // "violet"
 * @example hueOfKey("spike_azure") // "azure"
 * @example hueOfKey("stone") // null
 */
export const hueOfKey = key => {
  const hue = /^(?:(?:crystal|spike)_([a-z]+)|xtal_([a-z]+)_\w+)$/.exec(key)?.slice(1).find(Boolean);
  return HUES.includes(hue) ? hue : null;
};

/* ---------- section of one layer ---------- */

/**
 * Pure function. The rectangles [l0, m0, l1, m1] of one prism section: a square of half width `hw` about (lc, mc) with its four corners cut
 * off by `ch` px (an octagon, three rectangles that do not overlap), or the plain square when `ch` is 0.
 *
 * @example section(8, 8, 4, 1) // [[4, 5, 12, 11], [5, 4, 11, 5], [5, 11, 11, 12]]
 * @example section(8, 8, 1, 0) // [[7, 7, 9, 9]]
 */
export function section(lc, mc, hw, ch) {
  const l0 = lc - hw, l1 = lc + hw, m0 = mc - hw, m1 = mc + hw;
  return ch ? [[l0, m0 + ch, l1, m1 - ch], [l0 + ch, m0, l1 - ch, m0 + ch], [l0 + ch, m1 - ch, l1 - ch, m1]] : [[l0, m0, l1, m1]];
}

/** Pure function. Corner cut (px) of a section of half width hw: wide ones get the biggest cut, thin ones are square. @example chamfer(6) // 2 */
export const chamfer = hw => hw >= 5 ? 2 : hw >= 3 ? 1 : 0;

/**
 * Pure function. Boxes of a stack of layers grown from one face of the block.
 *
 * @param {{g: [number, number], l: [number, number]}} orient - growth axis and the lateral axis, each [axis 0 x / 1 y / 2 z, sign]; the base sits on the face where growth starts
 * @param {number[][]} layers - [g0, g1, hw, lc]: from g0 to g1 px along the growth, half width hw, lateral centre lc
 * @returns {number[][]} boxes
 *
 * @example layerBoxes({g: [1, 1], l: [0, 1]}, [[0, 16, 2, 8]]) // [[6, 0, 6, 10, 16, 10]]
 * @example layerBoxes({g: [1, -1], l: [0, 1]}, [[0, 4, 1, 8]]) // [[7, 12, 7, 9, 16, 9]]
 */
export function layerBoxes({g: [gAx, gSign], l: [lAx, lSign]}, layers) {
  const mAx = 3 - gAx - lAx, boxes = [];
  for (const [g0, g1, hw, lc] of layers) {
    for (const [l0, m0, l1, m1] of section(lc, 8, hw, chamfer(hw))) {
      const lo = [0, 0, 0], hi = [0, 0, 0];
      [lo[gAx], hi[gAx]] = gSign > 0 ? [g0, g1] : [16 - g1, 16 - g0];
      [lo[lAx], hi[lAx]] = lSign > 0 ? [l0, l1] : [16 - l1, 16 - l0];
      [lo[mAx], hi[mAx]] = [m0, m1];
      boxes.push([...lo, ...hi]);
    }
  }
  return boxes;
}

/* ---------- the layer lists ---------- */

/** Prism sizes: half width of a body in px. L is 12 px wide, N 10 px, M 8 px, S 6 px. */
export const SIZES = {L: 6, N: 5, M: 4, S: 3};
/** Tip layers [g0, g1, hw] by size: the prism steps in until a 2 px point (the last layer, 3 to 5 px long). */
const TIP = {
  L: [[0, 3, 6], [3, 6, 5], [6, 9, 4], [9, 11, 3], [11, 13, 2], [13, 16, 1]],
  N: [[0, 3, 5], [3, 6, 4], [6, 9, 3], [9, 12, 2], [12, 16, 1]],
  M: [[0, 4, 4], [4, 8, 3], [8, 11, 2], [11, 16, 1]],
  S: [[0, 6, 3], [6, 11, 2], [11, 16, 1]],
};
const FULL = 16, LAYER_PX = 4;
/** Pure function. Integer interpolation from a to b at t in [0, 1]. @example mix(5, 11, 0.5) // 8 */
const mix = (a, b, t) => Math.round(a + (b - a) * t);
/** Pure function. The tip layers of a size with their lateral centre `lc(g)` (g = the layer's middle in px). */
const taper = (size, lc = () => 8) => TIP[size].map(([g0, g1, hw]) => [g0, g1, hw, lc((g0 + g1) / 2)]);
/** Pure function. A full height prism of 4 px layers whose lateral centre moves from a to b. */
const body = (hw, a, b) => Array.from({length: FULL / LAYER_PX}, (_, i) => [i * LAYER_PX, (i + 1) * LAYER_PX, hw, mix(a, b, i / (FULL / LAYER_PX - 1))]);

const UP = {g: [1, 1], l: [0, 1]}, DOWN = {g: [1, -1], l: [0, 1]};
/** The four sides, by facing index (n e s w): [axis, sign] of the side the shard leans to or points toward. */
const SIDE = [[2, -1], [0, 1], [2, 1], [0, -1]];
export const SIDE_NAMES = ["n", "e", "s", "w"];
/** Lean: lateral centre of the base and of the tip (px) of a one block shard, and of the two block lean. */
const LEAN = [5, 11], LEAN2_LOW = [4, 7], LEAN2_HIGH = [8, 12];
const WALL_TILT = [5, 11];

/** Pure function. A box list turned upside down (y mirrored). @example flipY([[1, 0, 1, 3, 5, 3]]) // [[1, 11, 1, 3, 16, 3]] */
export const flipY = boxes => boxes.map(([x0, y0, z0, x1, y1, z1]) => [x0, FULL - y1, z0, x1, FULL - y0, z1]);

/** Three small shards of one block: [x0, z0, size, height] (the point is the top two thirds' step). */
const BUD = [[3, 3, 4, 7], [9, 7, 4, 5], [4, 10, 3, 3]];
/** Pure function. Boxes of a bud: each shard is a square prism with a narrower 2 px point on top. */
const budBoxes = () => BUD.flatMap(([x, z, w, h]) => [[x, 0, z, x + w, h - 2, z + w], [x + 1, h - 2, z + 1, x + w - 1, h, z + w - 1]]);

/**
 * Pure function. Every shape of a crystal colour: name, boxes, and block options.
 *
 * @returns {{name: string, label: string, boxes: number[][], size: string, o: object}[]} `o` has solid, attached, facing (wall shards), light, hardness
 * @example crystalShapes().find(s => s.name === "tipS").boxes.length // 5
 */
export function crystalShapes() {
  const out = [], add = (name, label, boxes, o) => out.push({name, label, boxes, o});
  for (const [size, hw] of Object.entries(SIZES)) {
    const light = {L: 12, N: 12, M: 11, S: 10}[size], hardness = {L: 1.4, N: 1.2, M: 1, S: 0.7}[size], join = `${size}`;
    add(`shaft${size}`, "Crystal", layerBoxes(UP, [[0, FULL, hw, 8]]), {solid: true, attached: "floor", light, hardness, join});
    add(`tip${size}`, "Crystal Point", layerBoxes(UP, taper(size)), {solid: true, attached: "floor", light: light + 1, hardness, join});
    add(`dtip${size}`, "Hanging Crystal Point", layerBoxes(DOWN, taper(size)), {solid: true, attached: "ceiling", light: light + 1, hardness, join});
  }
  add("bud", "Crystal Shards", budBoxes(), {solid: false, attached: "floor", light: 9, hardness: 0.4});
  add("dbud", "Hanging Crystal Shards", flipY(budBoxes()), {solid: false, attached: "ceiling", light: 9, hardness: 0.4});
  SIDE.forEach(([axis, sign], f) => {
    const dir = {g: [1, 1], l: [axis, sign]}, dirDown = {g: [1, -1], l: [axis, sign]}, n = SIDE_NAMES[f];
    add(`lean_${n}`, "Leaning Crystal", layerBoxes(dir, taper("S", g => mix(...LEAN, g / FULL))), {solid: false, attached: "floor", light: 10, hardness: 0.6});
    add(`lean2a_${n}`, "Leaning Crystal", layerBoxes(dir, body(SIZES.M, ...LEAN2_LOW)), {solid: true, attached: "floor", light: 11, hardness: 1});
    add(`lean2b_${n}`, "Leaning Crystal Point", layerBoxes(dir, taper("M", g => mix(...LEAN2_HIGH, g / FULL))), {solid: true, attached: "floor", light: 12, hardness: 1});
    add(`dlean_${n}`, "Hanging Leaning Crystal", layerBoxes(dirDown, taper("S", g => mix(...LEAN, g / FULL))), {solid: false, attached: "ceiling", light: 10, hardness: 0.6});
    for (const size of ["M", "S"]) {
      add(`wall${size}_${n}`, "Wall Crystal", layerBoxes({g: [axis, sign], l: [1, 1]}, taper(size, g => mix(...WALL_TILT, g / FULL))), {solid: false, attached: "wall", facing: f, light: 10, hardness: 0.7});
    }
  });
  return out;
}

/** Pure function. Tile name of a crystal colour (painted in biomes2/tiles.js, `xtalFacets`). @example xtalTile("jade") // "xtal_jade" */
export const xtalTile = hue => `xtal_${hue}`;

/**
 * Command. Registers every crystal formation block of every colour (appends to the registry). They have no item of their own:
 * breaking one gives shards of its colour.
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerCrystalBlocks(def) {
  const shapes = crystalShapes();
  for (const [hue, name, color] of XTAL_HUES) {
    for (const {name: shape, label, boxes, o} of shapes) {
      def(`xtal_${hue}_${shape}`, `${name} ${label}`, xtalTile(hue), {
        shape: "box", boxes, opaque: false, alpha: "blend", shiny: ICE_SHINE, sound: "crystal", color, cat: "light", noItem: true,
        drop: `shard_${hue}`, dropMin: 1, dropMax: shape.startsWith("shaft") || shape.startsWith("tip") ? 3 : 2, ...o, ...(o.join ? {join: `xtal_${hue}_${o.join}`} : {}),
      });
    }
  }
}
