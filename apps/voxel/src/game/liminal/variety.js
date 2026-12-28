/**
 * Variety for the Backrooms levels (owner R257: "super repetitive, I don't feel like I'm seeing new things"). A level generated at ERA_BACKROOMS or later is
 * wrapped by `withVariety`, which changes each finished column and nothing else (the plan, the portals and the arrival are the level's own):
 *
 *   mood zones   the level is cut into big irregular zones (a nearest-site map). Each zone has a colour mood (the wallpaper, carpet and tile families change)
 *                and, independently, a light mood (the tubes dim or die), so you walk out of one kind of place into another.
 *   props        now and then a piece of furniture stands alone in open floor: out of place, never in a doorway (a 3 x 3 free patch is required, so it cannot block anything).
 *   landmarks    one scheduled set piece per LANDMARK_CELL x LANDMARK_CELL blocks (a waiting corner, a lone desk, a dinner for nobody, a red armchair, a room whose
 *                furniture hangs from the ceiling), in a free 5 x 5 patch, with its ring left open.
 *
 * Only blocks that already exist are used (no new tile layers), and a colour mood only swaps full opaque cubes for full opaque cubes, so no wall moves.
 * Everything is a pure function of (seed, level, column).
 */
import {B} from "./frame.js";
import {blocks} from "../blocks.js";
import {CS, colIndex} from "../constants.js";
import {hash3, rand01} from "../noise.js";
import {flipKey} from "./blocks.js";
import {LIMINAL_AGES} from "./catalog.js";
import {planSites, stampSite, noteOfSite, TABLE_OF} from "./survey/sites.js";

/** Mood zones: the distance between zone sites in blocks, and how far a site may sit from its cell's centre (0..1 of the cell): zones are irregular, never a grid. */
export const ZONE_SIZE = 48, ZONE_JITTER = 0.8;
/** Salts that keep the hashes apart. */
const SALT = {colour: 8101, light: 8102, prop: 8103, propY: 8104, landmark: 8105, landmarkKind: 8106, landmarkSpot: 8107, zoneX: 8108, zoneZ: 8109};
/** The chasm's plateau is the biggest stretch of one thing in any level (a gravel plain, more than half of the first 200 patches): its props are twice as likely. */
export const PROP_CHANCE_BY_LEVEL = {chasm: 0.6};
/** Props: tries per column, the chance each try places one, and how many cells a landmark's free patch spans (5: the 3 x 3 pieces keep a ring of one open cell). */
export const PROP_TRIES = 4, PROP_CHANCE = 0.3, LANDMARK_PATCH = 5, LANDMARK_TRIES = 4;
/** Landmarks: one per cell of this many blocks, and the chance a cell has one at all (the rest are plain: a landmark is a find, not wallpaper). */
export const LANDMARK_CELL = 64, LANDMARK_SHARE = 0.7;
/** Rows of free air above a prop's floor (a player is 1.8 high: two rows are enough to stand). */
const FREE_ROWS = 2;
/** Rows above a landmark's floor in which to look for the ceiling of an upside-down room. */
const CEILING_REACH = 8;

/** Pure function. Hash of (seed, a, b, salt) in [0, 1). @example h(1, 2, 3, 4) === h(1, 2, 3, 4) // true */
const h = (seed, a, b, salt) => rand01(hash3(seed ^ salt, a, salt, b));

/**
 * Pure function. The zone holding (x, z): the nearest of the jittered sites of the zone grid, and a number in [0, 1) that belongs to that zone.
 *
 * @param {number} seed @param {number} salt @param {number} x @param {number} z
 * @returns {number} the zone's value: the same for every cell of the zone
 * @example zoneValue(7, 8101, 10, 10) === zoneValue(7, 8101, 12, 11) // true (same zone)
 * @example zoneValue(7, 8101, 0, 0) !== zoneValue(7, 8101, 5000, 0) // true (far apart: different zones)
 */
export function zoneValue(seed, salt, x, z) {
  const gx = Math.floor(x / ZONE_SIZE), gz = Math.floor(z / ZONE_SIZE);
  let best = Infinity, value = 0;
  for (let j = gz - 1; j <= gz + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
    const sx = (i + 0.5 + (h(seed, i, j, SALT.zoneX + salt) - 0.5) * ZONE_JITTER) * ZONE_SIZE, sz = (j + 0.5 + (h(seed, i, j, SALT.zoneZ + salt) - 0.5) * ZONE_JITTER) * ZONE_SIZE;
    const d = (x - sx) ** 2 + (z - sz) ** 2;
    if (d < best) { best = d; value = h(seed, i, j, salt); }
  }
  return value;
}

/** Pure function. The index of the entry a value in [0, 1) lands on, entries having weights. @example pickWeighted([1, 1, 2], 0.9) // 2 @example pickWeighted([1, 1, 2], 0.1) // 0 */
export function pickWeighted(weights, v) {
  let r = v * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
  return weights.length - 1;
}

/**
 * The moods of each level. A colour mood is {name, weight, swap: [[from key, to key], ...]}; the first entry of each list is "as generated" (no swaps).
 * A light mood is the same with swaps of the light tubes. Every swap is full opaque cube to full opaque cube (tests/backrooms_variety.mjs checks it).
 */
const PLAIN = {name: "as generated", weight: 0, swap: []};
const wall = (to, ...from) => from.map(f => [f, to]);
const MOODS = {
  yellowrooms: {
    colour: [
      {...PLAIN, weight: 34},
      {name: "mint", weight: 10, swap: [...wall("plaster_green", "lim_wallpaper", "lim_wallpaper_damp", "lim_wallpaper_peel"), ...wall("parquet_dark", "lim_carpet", "lim_carpet_damp")]},
      {name: "rose", weight: 10, swap: [...wall("plaster_pink", "lim_wallpaper", "lim_wallpaper_damp", "lim_wallpaper_peel"), ...wall("parquet_oak", "lim_carpet", "lim_carpet_damp")]},
      {name: "bleach", weight: 10, swap: [...wall("plaster_white", "lim_wallpaper", "lim_wallpaper_damp", "lim_wallpaper_peel"), ...wall("tile_white", "lim_carpet", "lim_carpet_damp")]},
      {name: "slate", weight: 10, swap: [...wall("plaster_gray", "lim_wallpaper", "lim_wallpaper_damp", "lim_wallpaper_peel"), ...wall("concrete_panel", "lim_carpet", "lim_carpet_damp")]},
      {name: "rust", weight: 10, swap: [...wall("plaster_orange", "lim_wallpaper", "lim_wallpaper_damp", "lim_wallpaper_peel"), ...wall("tile_terracotta", "lim_carpet", "lim_carpet_damp")]},
      {name: "nursery", weight: 10, swap: [...wall("plaster_blue", "lim_wallpaper", "lim_wallpaper_damp", "lim_wallpaper_peel"), ...wall("tile_blue", "lim_carpet", "lim_carpet_damp")]},
    ],
    light: [{...PLAIN, weight: 60}, {name: "dim", weight: 28, swap: wall("lim_fluoro_dim", "lim_fluoro")}, {name: "dead", weight: 12, swap: wall("lim_fluoro_dead", "lim_fluoro", "lim_fluoro_dim")}],
  },
  chasm: {
    colour: [
      {...PLAIN, weight: 40},
      {name: "sea green", weight: 15, swap: [...wall("plaster_teal", "plaster_white"), ...wall("parquet_dark", "parquet_oak"), ...wall("gravel", "lvl_grit")]},
      {name: "dust", weight: 15, swap: [...wall("plaster_gray", "plaster_white"), ...wall("tile_checker", "parquet_oak", "parquet_dark"), ...wall("concrete", "lvl_grit")]},
      {name: "peach", weight: 15, swap: [...wall("plaster_orange", "plaster_white"), ...wall("parquet_oak", "parquet_dark"), ...wall("terrazzo", "lvl_grit")]},
      {name: "slate floor", weight: 15, swap: [...wall("concrete_dark", "lvl_grit"), ...wall("plaster_blue", "plaster_white")]},
    ],
    light: [{...PLAIN, weight: 70}, {name: "dim", weight: 30, swap: wall("lim_fluoro_dim", "lim_fluoro")}],
  },
  hotel: {
    colour: [
      {...PLAIN, weight: 40},
      {name: "turned", weight: 30, swap: [["lvl_damask_red", "lvl_damask_green"], ["lvl_damask_green", "lvl_damask_plum"], ["lvl_damask_plum", "lvl_damask_blue"], ["lvl_damask_blue", "lvl_damask_red"],
        ["lvl_carpet_red", "lvl_carpet_green"], ["lvl_carpet_green", "lvl_carpet_plum"], ["lvl_carpet_plum", "lvl_carpet_blue"], ["lvl_carpet_blue", "lvl_carpet_red"]]},
      {name: "marble hall", weight: 30, swap: [["lvl_mahogany", "marble_dark"], ["parquet_dark", "marble"], ["lvl_carpet_red", "slate_tile"], ["lvl_carpet_blue", "slate_tile"], ["lvl_carpet_green", "slate_tile"], ["lvl_carpet_plum", "slate_tile"]]},
    ],
    light: [{...PLAIN, weight: 70}, {name: "dim", weight: 30, swap: wall("lim_fluoro_dim", "lim_fluoro")}],
  },
  utility: {
    colour: [
      {...PLAIN, weight: 40},
      {name: "pale", weight: 30, swap: [["lvl_conc_dark", "concrete_panel"], ["lvl_conc", "plaster_white"]]},
      {name: "brick", weight: 30, swap: [["lvl_conc_dark", "red_brick"], ["lvl_conc", "plaster_gray"]]},
    ],
    light: [{...PLAIN, weight: 55}, {name: "dim", weight: 30, swap: wall("lim_fluoro_dim", "lim_fluoro")}, {name: "dead", weight: 15, swap: wall("lim_fluoro_dead", "lim_fluoro", "lim_fluoro_dim")}],
  },
  stacks: {
    colour: [
      {...PLAIN, weight: 40},
      {name: "teal", weight: 15, swap: [...wall("plaster_teal", "lim_wallpaper", "plaster_purple", "plaster_gray"), ...wall("parquet_dark", "tile_white")]},
      {name: "marble", weight: 15, swap: [...wall("marble", "plaster_red", "plaster_black", "concrete"), ...wall("terrazzo", "tile_white")]},
      {name: "ochre", weight: 15, swap: [...wall("plaster_orange", "plaster_blue", "plaster_teal", "plaster_gray", "concrete"), ...wall("parquet_oak", "tile_white")]},
      {name: "brick", weight: 15, swap: [...wall("red_brick", "concrete", "plaster_gray", "lim_pool_tile"), ...wall("tile_checker", "tile_white")]},
    ],
    light: [{...PLAIN, weight: 70}, {name: "dim", weight: 30, swap: wall("lim_fluoro_dim", "lim_fluoro")}],
  },
};

/**
 * The furniture of each level's out-of-place props and landmarks. Landmark pieces are lists of [dx, dz, block key] inside the 3 x 3 core of a free 5 x 5 patch
 * (the ring of cells round it stays open); `hang: true` pieces hang from the ceiling (the upside-down twins of liminal/blocks.js FLIPPED).
 */
export const LANDMARKS = [
  {id: "waiting corner", cells: [[-1, -1, "sofa_gray"], [0, -1, "sofa_gray"], [1, -1, "sofa_gray"], [1, 1, "lamp_floor_white"], [-1, 1, "trash_bin"]]},
  {id: "lone desk", cells: [[0, 0, "desk_pc_white"], [0, 1, "chair_office_black"], [1, 0, "trash_bin"], [-1, 0, "lamp_floor_white"]]},
  {id: "dinner for nobody", cells: [[0, 0, "table_dining_oak"], [-1, 0, "chair_office_black"], [1, 0, "chair_office_black"], [0, -1, "chair_office_black"], [0, 1, "chair_office_black"]]},
  {id: "red armchair", cells: [[0, 0, "armchair_red"], [1, 0, "lamp_floor_white"]]},
  {id: "ceiling lounge", hang: true, cells: [[0, 0, `${flipKey("sofa_gray")}`], [-1, 0, `${flipKey("chair_office_black")}`], [1, 0, `${flipKey("chair_office_black")}`]]},
];
/** Single props that stand alone in open floor. */
export const PROPS = ["chair_office_black", "trash_bin", "lamp_floor_white", "armchair_red", "sofa_gray", "table_dining_oak"];

/**
 * Query. The id-to-id remap table of a mood: identity except for the swaps. Cached per (mood object).
 *
 * @param {{swap: string[][]}} mood
 * @returns {Uint16Array} indexed by block id
 */
const tables = new WeakMap();
export function remapOf(mood) {
  if (!tables.has(mood)) {
    const t = new Uint16Array(blocks.length);
    for (let i = 0; i < t.length; i++) t[i] = i;
    for (const [from, to] of mood.swap) t[B(from)] = B(to);
    tables.set(mood, t);
  }
  return tables.get(mood);
}

/** Query. The moods at a cell: {colour, light} (mood objects of MOODS[levelId]). */
export function moodsAt(levelId, seed, x, z) {
  const m = MOODS[levelId];
  return {colour: m.colour[pickWeighted(m.colour.map(e => e.weight), zoneValue(seed, SALT.colour, x, z))], light: m.light[pickWeighted(m.light.map(e => e.weight), zoneValue(seed, SALT.light, x, z))]};
}

/** Command. Swaps the blocks of each cell of the column by its zone's moods (a zone is constant over most of a column, so each run of cells with the same moods shares a table). */
function recolour(levelId, seed, col) {
  const out = col.blocks, H = out.length / (CS * CS), x0 = col.x0, z0 = col.z0;
  for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
    const {colour, light} = moodsAt(levelId, seed, x0 + lx, z0 + lz);
    if (!colour.swap.length && !light.swap.length) continue;
    const a = colour.swap.length ? remapOf(colour) : null, b = light.swap.length ? remapOf(light) : null;
    for (let y = 0, k = colIndex(lx, 0, lz); y < H; y++, k += CS * CS) { const v = out[k]; if (v) out[k] = b ? b[a ? a[v] : v] : a[v]; }
  }
}

/** Pure function. Whether every cell of the (2r+1)-square round (lx, lz) at rows y .. y + rows - 1 is air. */
function freePatch(out, H, lx, lz, y, r, rows) {
  if (lx - r < 0 || lx + r >= CS || lz - r < 0 || lz + r >= CS || y + rows >= H) return false;
  for (let yy = y; yy < y + rows; yy++) for (let z = lz - r; z <= lz + r; z++) for (let x = lx - r; x <= lx + r; x++) if (out[colIndex(x, yy, z)] !== 0) return false;
  return true;
}

/** Query. The floor rows (y of a solid cell with a free patch above it) at (lx, lz) for a patch of radius r. */
function floorsAt(out, H, lx, lz, r) {
  const rows = [];
  for (let y = 1; y < H - FREE_ROWS - 1; y++) if (out[colIndex(lx, y, lz)] !== 0 && blocks[out[colIndex(lx, y, lz)]].solid && freePatch(out, H, lx, lz, y + 1, r, FREE_ROWS)) rows.push(y);
  return rows;
}

/** Command. Single out-of-place props in open floor. */
function scatterProps(levelId, seed, col) {
  const out = col.blocks, H = out.length / (CS * CS);
  for (let t = 0; t < PROP_TRIES; t++) {
    if (h(seed, col.cx * 31 + t, col.cz, SALT.prop) >= (PROP_CHANCE_BY_LEVEL[levelId] ?? PROP_CHANCE)) continue;
    const lx = 1 + Math.floor(h(seed, col.cx, col.cz * 31 + t, SALT.propY) * (CS - 2)), lz = 1 + Math.floor(h(seed, col.cx * 17 + t, col.cz + 5, SALT.propY + 1) * (CS - 2));
    const floors = floorsAt(out, H, lx, lz, 1);
    if (!floors.length) continue;
    const y = floors[Math.floor(h(seed, col.cx + t, col.cz, SALT.propY + 2) * floors.length)];
    out[colIndex(lx, y + 1, lz)] = B(PROPS[Math.floor(h(seed, col.cx, col.cz + t, SALT.propY + 3) * PROPS.length)]);
  }
}

/**
 * Pure function. The column of the landmark of a landmark cell: {cx, cz, share}, where the landmark of cell (gi, gj) stands.
 * @example landmarkColumn(7, 0, 0).cx >= 0 // true
 */
export function landmarkColumn(seed, gi, gj) {
  const per = LANDMARK_CELL / CS;
  return {cx: gi * per + Math.floor(h(seed, gi, gj, SALT.landmark) * per), cz: gj * per + Math.floor(h(seed, gi, gj, SALT.landmark + 1) * per), share: h(seed, gi, gj, SALT.landmark + 2)};
}

/** Command. The landmark whose column this is (at most one per landmark cell), in the first free 5 x 5 patch of a few tries. */
function placeLandmark(seed, col) {
  const per = LANDMARK_CELL / CS, gi = Math.floor(col.cx / per), gj = Math.floor(col.cz / per), site = landmarkColumn(seed, gi, gj);
  if (site.cx !== col.cx || site.cz !== col.cz || site.share >= LANDMARK_SHARE) return null;
  const out = col.blocks, H = out.length / (CS * CS), r = (LANDMARK_PATCH - 1) / 2, piece = LANDMARKS[Math.floor(h(seed, gi, gj, SALT.landmarkKind) * LANDMARKS.length)];
  for (let t = 0; t < LANDMARK_TRIES; t++) {
    const lx = r + Math.floor(h(seed, gi + t, gj, SALT.landmarkSpot) * (CS - 2 * r)), lz = r + Math.floor(h(seed, gi, gj + t, SALT.landmarkSpot + 1) * (CS - 2 * r));
    const floors = floorsAt(out, H, lx, lz, r);
    for (const y of floors) {
      let at = y + 1;
      if (piece.hang) { // the ceiling is the first solid cell above the patch; the pieces hang in the free row under it
        let c = y + 1 + FREE_ROWS;
        while (c < Math.min(H, y + CEILING_REACH) && out[colIndex(lx, c, lz)] === 0) c++;
        if (c >= H || out[colIndex(lx, c, lz)] === 0) continue;
        at = c - 1;
      }
      for (const [dx, dz, key] of piece.cells) out[colIndex(lx + dx, at, lz + dz)] = B(key);
      return {piece: piece.id, x: col.x0 + lx, y: at, z: col.z0 + lz};
    }
  }
  return null;
}

/**
 * Query. A generator with the variety of an ERA_BACKROOMS world: the same generator, whose columns are recoloured by zone and carry props and landmarks.
 *
 * @param {string} levelId - a key of MOODS
 * @param {object} gen - the level's generator ({column, ...})
 * @param {number} seed - integer seed of the home world
 * @returns {object} gen with `column` replaced (the other members are the level's own), and `landmarkAt(cx, cz)`: {piece, x, y, z} of the landmark a generated column drew
 */
export function withVariety(levelId, gen, seed) {
  if (!MOODS[levelId]) throw new Error(`liminal variety: no moods for level "${levelId}"`);
  const landmarks = new Map(), age = LIMINAL_AGES.find(a => a.id === levelId);
  let planned = null;
  /** Query (memoized, lazy: the first column pays for it). The Survey's sites of the level (survey/sites.js). */
  const sites = () => planned ??= planSites(levelId, gen.column, seed, age.spawn);
  const column = (cx, cz) => {
    const col = gen.column(cx, cz), at = {blocks: col.blocks, cx, cz, x0: cx * CS, z0: cz * CS};
    recolour(levelId, seed, at);
    scatterProps(levelId, seed, at);
    const lm = placeLandmark(seed, at);
    if (lm) landmarks.set(`${cx},${cz}`, lm);
    for (const s of sites()) if (Math.abs(s.x - at.x0 - CS / 2) <= CS / 2 + 1 && Math.abs(s.z - at.z0 - CS / 2) <= CS / 2 + 1) stampSite(at, s);
    return col;
  };
  /** Query. The landmark drawn in a column that has been generated, or undefined. */
  const landmarkAt = (cx, cz) => landmarks.get(`${cx},${cz}`);
  /** Query. The note of the story block at a cell, or null. */
  const noteAt = (x, y, z) => { for (const s of sites()) { const n = noteOfSite(s, levelId, x, y, z); if (n) return n; } return null; };
  /** Query. The loot table of the chest at (x, z), or null. */
  const tableAt = (x, z) => { const s = sites().find(s => TABLE_OF[s.kind] && s.x === x && s.z === z); return s ? TABLE_OF[s.kind] : null; };
  /** Query. The Way Out door's lower block, or null (only the Yellow Rooms have one). */
  const doorAt = () => sites().find(s => s.kind === "door") ?? null;
  return {...gen, column, landmarkAt, sites, finds: {noteAt, tableAt, doorAt}};
}

export {MOODS};
