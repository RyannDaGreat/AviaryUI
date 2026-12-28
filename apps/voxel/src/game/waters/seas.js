/**
 * Water kinds. Water is not one blue: the sea, a lake, a river, a pond, a swamp and a cave pool look and behave differently. This file holds the table of kinds
 * (SEAS: the ocean looks first, kept in their old order, then the fresh waters, pools and other worlds' liquids) and the sea basins of the home world.
 * The ocean is cut into sea basins about a kilometre across (a jittered grid, the nearest anchor owns a point, the border wobbles a little), and each basin takes
 * one look from its climate: a cold basin is grey or milky, a warm one is a clear lagoon or a brown tea water, a mild one is open blue, deep indigo or green with kelp.
 * Which kind a small water takes (spring, pond, swamp...) is decided in waters/kinds.js from the biome, the height, the cave and the flow.
 *
 * A kind is a deep colour, a shallow colour, a visibility (blocks you see through before the water hides what is behind it), a wave height, a swell, a temperature,
 * and whether you can drink it. How the water looks at a point comes from the kind and the depth under the surface, Beer-Lambert style: the shallow edge is clear and
 * light, the deep middle is dark and tinted, and the amount of each is the depth over the kind's visibility (shaders/chunk.js).
 *
 * The mesher writes the kind and the depth into the water faces: the `ed` byte x of a water face is `kind * 8 + depth code (0..7)` (`seaCode`). The chunk shader
 * reads it back (a constant table made by `glslSeaTable`). Kind 0 is the classic open sea, so a world that never asks (an assembly) looks as before.
 *
 * Plain data and pure functions only (no DOM, no three.js): the world worker, the shader source, the game and the node tests import it.
 */
import {hash3, rand01} from "../noise.js";

/** Pure function. One sRGB channel (0..1) in linear light, which is the space the shader reads the tile in (render.js: the GPU converts when sampling). @example toLinear(1) // 1 */
const toLinear = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
/** The colour of the water tile (textures/palette.js `water`) in linear light: a kind's colour is told as a multiplier of it, so the tile's own wave pattern survives the tint. */
const TILE_RGB = [0x4a, 0x82, 0xd0].map(v => toLinear(v / 255));
/** Underwater fog density of the open sea (render.js used 0.07 before the kinds): a kind scales it by OPEN_VIS / its visibility. */
export const OPEN_FOG_DENSITY = 0.07;
/** The visibility (blocks) of the classic open sea: the underwater fog of a kind is the classic fog times OPEN_VIS / its own visibility. */
export const OPEN_VIS = 14;

/** How much of the colour ratio the tint takes (1 = the full ratio, which turns blue to red with a factor of 4 or more in linear light; the water also has its sky, foam and bed to show). */
const TINT_STRENGTH = 0.7;

/** The `ed` byte x holds the kind and a depth code: DEPTH_LEVELS depth codes per kind. The byte is 255 at most and 255 means "no data", so 31 kinds fit (a hard limit of the u8 vertex attribute). */
export const DEPTH_LEVELS = 8;
export const MAX_KINDS = 31;
/** The deepest water the depth code can tell apart (blocks): deeper water is this deep. A 3 bit code is all the vertex byte has room for; light is gone by then in every kind but a spring. */
export const MAX_DEPTH = 32;

/**
 * The kinds. Fields: key; name; color (the deep body of the water, sRGB hex); shallow (the colour of the thin edge, sRGB hex); fog (the underwater fog colour at noon, linear light:
 * the open sea's is the colour the game always had); vis (blocks you see through: the water hides 95 percent of what lies behind it at this thickness; the classic water is OPEN_VIS);
 * wave (1 = the classic swell; scales the slope of the swell and the white caps); swell (0 a pond that only ripples, 1 open sea with swell and surf);
 * temp (degrees Celsius of the surface); drink ("safe"; "boil": makes you sick until it is boiled or filtered; "salt": sea water; "no": poison or minerals, boiling does not help);
 * note (the line of the look-at text and the Field Guide).
 */
export const SEAS = [
  {key: "open", name: "Open Sea", color: "#4a82d0", shallow: "#7fc0d8", fog: [0.03, 0.2, 0.36], vis: 14, wave: 1, swell: 1, temp: 15, drink: "salt", note: "Plain blue water. It looks the way water does in a picture of water."},
  {key: "lagoon", name: "Lagoon Water", color: "#30cdb0", shallow: "#b8f0dc", fog: [0.02, 0.3, 0.28], vis: 20, wave: 0.4, swell: 1, temp: 27, drink: "salt", note: "Warm, clear turquoise over pale sand. You can count the shells from a boat."},
  {key: "grey", name: "Grey Sea", color: "#6c838e", shallow: "#8fa6a8", fog: [0.09, 0.14, 0.17], vis: 12, wave: 1.7, swell: 1, temp: 5, drink: "salt", note: "Cold slate water under a low sky. The swell is big and it does not care about your boat."},
  {key: "kelp", name: "Kelp Sea", color: "#4c9860", shallow: "#a4c878", fog: [0.04, 0.2, 0.08], vis: 11, wave: 0.9, swell: 1, temp: 11, drink: "salt", note: "Green water, thick with kelp and drifting leaf. You see about a body length down."},
  {key: "deep", name: "Indigo Deep", color: "#2a46b0", shallow: "#5aa0d0", fog: [0.01, 0.06, 0.28], vis: 16, wave: 1.35, swell: 1, temp: 13, drink: "salt", note: "Dark blue and very clear. The floor is far below and the swell rolls in long and heavy."},
  {key: "milk", name: "Milk Sea", color: "#b4d2d8", shallow: "#d8ecec", fog: [0.18, 0.28, 0.3], vis: 9, wave: 0.7, swell: 1, temp: 1, drink: "salt", note: "Pale, cloudy water that comes off the ice. It is so cold your teeth know about it, and you cannot see the bottom."},
  {key: "tea", name: "Tea Water", color: "#98683a", shallow: "#c8a468", fog: [0.15, 0.09, 0.03], vis: 9.3, wave: 0.35, swell: 1, temp: 23, drink: "boil", note: "Warm, brown and flat as a table. The water is stained by the bog trees, and it hides what swims in it."},
  {key: "spring", name: "Spring Water", color: "#4fa6d8", shallow: "#c8eef0", fog: [0.03, 0.22, 0.34], vis: 40, wave: 0.3, swell: 0.15, temp: 6, drink: "safe", note: "Cold, clear water, light blue and clean. You see every stone on the bottom."},
  {key: "lake", name: "Lake Water", color: "#3f8fb8", shallow: "#a4d8cc", fog: [0.04, 0.2, 0.3], vis: 16, wave: 0.6, swell: 0.5, temp: 14, drink: "safe", note: "Fresh water, blue-green and still. The bottom shows near the edge and fades to dark in the middle."},
  {key: "river", name: "River Water", color: "#3f94b8", shallow: "#b0dcd4", fog: [0.04, 0.2, 0.3], vis: 18, wave: 0.3, swell: 0, temp: 10, drink: "safe", note: "Running fresh water. It is clear and moves along."},
  {key: "pond", name: "Pond Water", color: "#4a9a80", shallow: "#b8d89a", fog: [0.06, 0.2, 0.15], vis: 7, wave: 0.2, swell: 0.05, temp: 17, drink: "boil", note: "Green, still and a little cloudy. You see the first block or two down."},
  {key: "murky", name: "Murky Pond", color: "#6a7a46", shallow: "#a6a468", fog: [0.1, 0.14, 0.06], vis: 2.8, wave: 0.15, swell: 0, temp: 18, drink: "boil", note: "Brown-green water full of silt. You cannot see your own feet."},
  {key: "swamp", name: "Swamp Water", color: "#4a5a30", shallow: "#8a7a4a", fog: [0.08, 0.1, 0.04], vis: 1.6, wave: 0.15, swell: 0, temp: 21, drink: "boil", note: "Dark, thick and brown-green. Leaves rot in it."},
  {key: "tidepool", name: "Tide Pool", color: "#3f98b0", shallow: "#a0dcd0", fog: [0.04, 0.22, 0.26], vis: 24, wave: 0.2, swell: 0.1, temp: 18, drink: "salt", note: "A small pool the sea leaves in the rocks. It is clear and salty."},
  {key: "cave", name: "Cave Pool", color: "#1f5878", shallow: "#5a9aa8", fog: [0.01, 0.1, 0.16], vis: 30, wave: 0.1, swell: 0, temp: 8, drink: "safe", note: "Dark, cold and very clear. It drips from the rock."},
  {key: "glacial", name: "Glacial Melt", color: "#54c8c0", shallow: "#b6e8e4", fog: [0.1, 0.3, 0.3], vis: 5, wave: 0.2, swell: 0.1, temp: 1, drink: "safe", note: "Milky turquoise water from melting ice. It is full of rock flour and cold enough to hurt."},
  {key: "hotspring", name: "Hot Spring", color: "#58b0a8", shallow: "#d8e8c8", fog: [0.1, 0.24, 0.2], vis: 9, wave: 0.1, swell: 0, temp: 42, drink: "no", note: "Hot, mineral water with a green-white tint. It smells of eggs."},
  {key: "tainted", name: "Tainted Water", color: "#7a8a28", shallow: "#b0b040", fog: [0.14, 0.16, 0.03], vis: 3, wave: 0.1, swell: 0, temp: 16, drink: "no", note: "Sickly yellow-green water near sick ground."},
  {key: "oasis", name: "Oasis Water", color: "#38b0a8", shallow: "#b8e8d0", fog: [0.03, 0.26, 0.26], vis: 26, wave: 0.2, swell: 0.1, temp: 22, drink: "safe", note: "Clear turquoise water in the middle of the sand."},
  {key: "brine", name: "Brine", color: "#5a8a8a", shallow: "#a0c0b0", fog: [0.06, 0.16, 0.16], vis: 10, wave: 0.4, swell: 0.6, temp: 20, drink: "salt", note: "Salty tide water, grey-green."},
  {key: "glow", name: "Glow Water", color: "#6a48d0", shallow: "#b090f0", fog: [0.1, 0.06, 0.3], vis: 12, wave: 0.5, swell: 0.6, temp: 12, drink: "no", note: "Violet water that glows a little in the dark."},
  {key: "amber", name: "Amber Liquid", color: "#8a5a28", shallow: "#c08a48", fog: [0.22, 0.12, 0.03], vis: 6, wave: 0.5, swell: 0.6, temp: -90, drink: "no", note: "A thick, dark orange liquid that is not water. It is very cold."},
];
if (SEAS.length > MAX_KINDS) throw new Error(`waters/seas.js: ${SEAS.length} kinds do not fit the ${MAX_KINDS} the vertex byte holds`);
/** Index of each look by key. @example SEA.tea // 6 */
export const SEA = Object.fromEntries(SEAS.map((s, i) => [s.key, i]));

/** Sea basin grid: cell size (blocks), the share of a cell an anchor may sit in, and the wobble of a border (amplitude, wavelength). */
const BASIN = {cell: 1400, jitterLo: 0.15, jitterHi: 0.85, wobble: 140, wavelength: 260, salt: 9301};
/** Climate (the terrain's temp and humid fields) where a basin is cold or warm: below and above these temps. */
const COLD_BELOW = -0.18, WARM_ABOVE = 0.14, WET_ABOVE = 0.12;
/** Weights of the looks of a cold, a mild and a warm basin; tea water is favoured in a wet warm one. */
const COLD_PICK = [[SEA.grey, 3], [SEA.milk, 2], [SEA.open, 1]];
const MILD_PICK = [[SEA.open, 3], [SEA.deep, 2], [SEA.kelp, 2]];
const WARM_PICK = [[SEA.lagoon, 3], [SEA.open, 1]];
const WARM_WET_PICK = [[SEA.tea, 3], [SEA.lagoon, 2], [SEA.open, 1]];

/**
 * Pure function. The sea look of a basin from its climate and a random roll.
 *
 * @param {number} temp - the climate temperature field at the basin's anchor (about -0.5 cold .. 0.5 hot)
 * @param {number} humid - the humidity field there
 * @param {number} roll - 0..1
 * @returns {number} index into SEAS
 * @example pickSea(-0.4, 0, 0) // SEA.grey
 * @example pickSea(0.3, 0.3, 0.1) // SEA.tea
 * @example pickSea(0.3, 0, 0.1) // SEA.lagoon
 * @example pickSea(0, 0, 0.99) // SEA.kelp
 */
export function pickSea(temp, humid, roll) {
  const table = temp < COLD_BELOW ? COLD_PICK : temp > WARM_ABOVE ? (humid > WET_ABOVE ? WARM_WET_PICK : WARM_PICK) : MILD_PICK;
  let t = roll * table.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of table) { t -= w; if (t < 0) return id; }
  return table[table.length - 1][0];
}

/**
 * Query. The sea look at a point of the home world (a pure function of the seed and the climate field): the nearest basin anchor of a jittered grid, with the border wobbled by two sines.
 *
 * @param {number} seed - the world's integer seed
 * @param {(x: number, z: number) => {temp: number, humid: number}} climateAt - the terrain's climate fields (terrain.js)
 * @param {number} x @param {number} z - world position
 * @returns {number} index into SEAS (0 = open sea)
 * @example seaIdAt(1, () => ({temp: -0.4, humid: 0}), 0, 0) // a cold sea: SEA.grey, SEA.milk or SEA.open
 */
export function seaIdAt(seed, climateAt, x, z) {
  const wx = x + BASIN.wobble * Math.sin(z / BASIN.wavelength + 1.3), wz = z + BASIN.wobble * Math.sin(x / (BASIN.wavelength * 0.8) + 0.4);
  const cx = Math.floor(wx / BASIN.cell), cz = Math.floor(wz / BASIN.cell);
  let best = 0, bestD = Infinity, bx = 0, bz = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const ix = cx + dx, iz = cz + dz;
    const ax = (ix + BASIN.jitterLo + (BASIN.jitterHi - BASIN.jitterLo) * rand01(hash3(seed, ix, iz, BASIN.salt))) * BASIN.cell;
    const az = (iz + BASIN.jitterLo + (BASIN.jitterHi - BASIN.jitterLo) * rand01(hash3(seed, ix, iz, BASIN.salt + 1))) * BASIN.cell;
    const d = Math.hypot(wx - ax, wz - az);
    if (d < bestD) { bestD = d; best = hash3(seed, ix, iz, BASIN.salt + 2); bx = ax; bz = az; }
  }
  const {temp, humid} = climateAt(bx, bz);
  return pickSea(temp, humid, rand01(best));
}

/**
 * Query. The sea look at a point for a terrain generator (terrain.js): the open sea (0) where the generator has no climate (a linked world, ages/).
 *
 * @param {{seed: number, climateAt?: Function}} terrain
 * @example seaOf({seed: 1}, 0, 0) // 0
 */
export const seaOf = (terrain, x, z) => terrain?.climateAt ? seaIdAt(terrain.seed, terrain.climateAt, x, z) : SEA.open;

/**
 * Pure function. The depth code (0..DEPTH_LEVELS - 1) of a water depth in blocks. The code runs on the square root of the depth, so the shallow edge (where the colour changes fastest) has the fine steps.
 *
 * @param {number} depth - blocks of water under the surface
 * @returns {number}
 * @example depthCode(0) // 0
 * @example depthCode(2.6) // 2
 * @example depthCode(100) // 7 (deeper than MAX_DEPTH is MAX_DEPTH)
 */
export const depthCode = depth => Math.round(Math.sqrt(Math.min(Math.max(depth, 0), MAX_DEPTH) / MAX_DEPTH) * (DEPTH_LEVELS - 1));

/**
 * Pure function. The depth in blocks a depth code stands for (the shader has the same formula).
 *
 * @example depthOfCode(2) // about 2.6
 * @example depthOfCode(7) // 32
 */
export const depthOfCode = code => MAX_DEPTH * (code / (DEPTH_LEVELS - 1)) ** 2;

/**
 * Pure function. The byte a water face carries for a kind and a depth (the mesher's `ed` x; 255 means no data).
 *
 * @param {number} style - index into SEAS
 * @param {number} depth - blocks of water under the surface
 * @returns {number}
 * @example seaCode(0, 0) // 0
 * @example seaCode(2, 32) // 23
 */
export const seaCode = (style, depth) => style * DEPTH_LEVELS + depthCode(depth);

/**
 * Pure function. The kind and the depth in a code made by `seaCode`.
 *
 * @example decodeSea(23) // {style: 2, depth: 32}
 */
export const decodeSea = code => ({style: Math.floor(code / DEPTH_LEVELS), depth: depthOfCode(code % DEPTH_LEVELS)});

/**
 * Pure function. The multiplier of the water tile's colour (per channel) that turns it into a colour.
 *
 * @example tintOf("#4a82d0") // [1, 1, 1]
 */
const tintOf = hex => [1, 3, 5].map((i, c) => (toLinear(parseInt(hex.slice(i, i + 2), 16) / 255) / TILE_RGB[c]) ** TINT_STRENGTH);
/** The tile colour multiplier of the deep body of each kind, and of its shallow edge. */
export const SEAS_TINT = SEAS.map(s => tintOf(s.color).map(v => +v.toFixed(3)));
export const SEAS_SHALLOW_TINT = SEAS.map(s => tintOf(s.shallow).map(v => +v.toFixed(3)));

/**
 * Pure function. The constant tables of the chunk shader: `SEA_DEEP[i]` and `SEA_SHALLOW[i]` (tile colour multipliers) and `SEA_OPT[i]` = (visibility, wave gain, swell, 0).
 *
 * @returns {string} GLSL source
 * @example glslSeaTable().includes("SEA_OPT[" + SEAS.length + "]") // true
 */
export function glslSeaTable() {
  const f = v => v.toFixed(3), n = SEAS.length;
  const table = (name, rows) => `const ${rows[0].length === 3 ? "vec3" : "vec4"} ${name}[${n}] = ${rows[0].length === 3 ? "vec3" : "vec4"}[${n}](${rows.map(r => `${r.length === 3 ? "vec3" : "vec4"}(${r.map(f).join(", ")})`).join(", ")});`;
  return [table("SEA_DEEP", SEAS_TINT), table("SEA_SHALLOW", SEAS_SHALLOW_TINT), table("SEA_OPT", SEAS.map(s => [s.vis, s.wave, s.swell, 0]))].join("\n");
}

/**
 * Pure function. The underwater fog of a look: its own colour, and the open sea's density scaled by how much less you see than in the open sea.
 *
 * @param {number} style
 * @returns {{color: number[], density: number}}
 * @example underwaterFog(0) // {color: [0.03, 0.2, 0.36], density: 0.07}
 * @example underwaterFog(11).density > underwaterFog(0).density // true (the murky pond)
 */
export function underwaterFog(style) {
  const s = SEAS[style];
  return {color: s.fog, density: OPEN_FOG_DENSITY * OPEN_VIS / s.vis};
}

/**
 * Pure function. Whether you can drink a kind of water as it is.
 *
 * @example potable(SEA.spring) // true
 * @example potable(SEA.swamp) // false
 */
export const potable = style => SEAS[style].drink === "safe";
