/**
 * Walls and floors that go with the doors: half-timber, adobe, log, panelled, glass curtain wall, concrete, sandstone, parquet, tile, terrazzo, dark
 * marble, flagstone and pavers. `MATERIALS` is the one table (block key, name, tile, colour, painter, texture family, region palettes, text);
 * `registerMaterialBlocks(def)` makes the blocks, `materialTileRecipes()` the painters, `familyOfMaterials(name)` the texture family each tile is
 * held to (textures/families.js), `MAT_BLEND` the blended tiles.
 *
 * Palette discipline: a material belongs to one or two region palettes (doors/palettes.js) and generators take blocks only from the palette of
 * the place they build, so a village is half-timber and oak, a desert town adobe and pale doors, a city concrete and glass.
 */
import {N, OCT_FINE, ROWS_BLOCK, ROWS_SQUARE, cells, clamp, emboss, fbm, grain, ri, shade, specks, tones} from "../textures/core.js";
import {hex, lum, mix} from "../textures/color.js";
import {bricks} from "../textures/ground.js";
import * as P from "../furniture/paint.js";

/** Beam and trim colours. */
const BEAM = hex("#8a6a48"), GROUT_LIGHT = hex("#c8c4b8");
/** Grout of pale tiles (a light grout vanishes on white tile), and how far the grout moves from the tile colour toward it (0 none, 1 all). */
const GROUT_DARK = hex("#7c7a74"), GROUT_BLEND = 0.5;
/** Shade steps of a floor tile's speckle and their strength: small, so a tile reads as glazed and the checker reads as a checker, not noise. */
const TILE_TONES = [-0.18, 0, 0.18], TILE_TONE_SPREAD = 0.8;
/** The dark squares of the checker tile: dark enough to read against the pale ones from across a room, light enough to stay inside the "prop" texture family spread (textures/families.js). */
const CHECKER_DARK = "#8c8e96";
/** How much of the plaster colour the timber frame of a half-timber tile takes (0 none, 1 all). */
const BEAM_BLEND = 0.3;
/** Alpha of a curtain wall pane and of its tinted twin. */
const PANE_ALPHA = 70, TINT_ALPHA = 120;

/** Command. Plaster with a timber frame: a beam along the top and left edge (so the blocks join into a grid) and, when `brace`, a diagonal. */
const halfTimber = brace => (t, c, r) => {
  grain(t, r, c, {std: 4.5});
  const beam = mix(BEAM, c, BEAM_BLEND), lit = shade(beam, 0.2), dark = shade(beam, -0.2); // the frame takes some of the plaster colour so the tile stays calm
  for (let i = 0; i < N; i++) { t.set(i, 0, lit); t.set(i, 1, beam); t.set(0, i, lit); t.set(1, i, beam); }
  if (brace) for (let k = 3; k < N - 1; k++) { t.set(N - k, k, beam); t.set(N - k + 1, k, dark); t.set(N - k - 1, k, lit); }
};

/** Command. Sun-dried mud brick: rough sandy grain, faint seams of big bricks. */
const adobe = (t, c, r) => {
  grain(t, r, c, {bands: [0.1, 0.3, 0.6], std: 6.5});
  const seam = shade(c, -0.25);
  for (const y of [5, 11]) for (let x = 0; x < N; x++) if ((x + y) % 5) t.set(x, y, seam);
  for (const [x, y0] of [[4, 0], [12, 0], [8, 6], [0, 6], [4, 12], [12, 12]]) for (let y = y0; y < y0 + 5; y++) if (y % 3) t.set(x, y, seam);
};

/** Command. Rounded cobbles: lumps in a dark gap, lit from the top left. */
const cobble = (t, c, r) => {
  const cl = cells(r, 4), sh = tones(c, [-0.8, -0.35, 0, 0.35, 0.6], 0.8), tone = Array.from({length: 16}, () => 1 + ri(r, 3));
  emboss(t, cl.id, sh, Uint8Array.from(cl.id, id => tone[id]));
  t.each((x, y) => (cl.d2[y * N + x] - cl.d1[y * N + x] < 0.9 ? sh[0] : null));
};

/** Command. Big irregular flagstones with a dark joint. */
const flagstone = (t, c, r) => {
  const cl = cells(r, 3), sh = tones(c, [-0.8, -0.3, 0.05, 0.35, 0.55], 0.8), tone = Array.from({length: 9}, () => 1 + ri(r, 3));
  emboss(t, cl.id, sh, Uint8Array.from(cl.id, id => tone[id]));
  t.each((x, y) => (cl.d2[y * N + x] - cl.d1[y * N + x] < 1.0 ? sh[0] : null));
};

/** Command. Horizontal round logs stacked: light top, dark underside, a knot now and then. */
const logWall = (t, c, r) => {
  const sh = tones(c, [-0.7, -0.35, 0, 0.3, 0.55]), g = fbm(r, OCT_FINE), rowTone = [0, 1, -1, 0];
  t.each((x, y) => {
    const row = y >> 2, k = y & 3, n = g[y * N + x];
    if (k === 3) return sh[0];
    return sh[clamp((k === 0 ? 3 : 2) + rowTone[row] + (n > 0.72 ? 1 : n < 0.28 ? -1 : 0), 1, 4)];
  });
  const ky = 1 + 4 * ri(r, 4), kx = 3 + ri(r, 9);
  t.set(kx, ky, sh[0]); t.set(kx + 1, ky, sh[1]); t.set(kx, ky + 1, sh[1]);
};

/** Command. Panelled wall: a frame of rails and stiles round one raised panel. */
const panelled = (t, c, r) => {
  const s = grain(t, r, c, {std: 5, dir: 0.8});
  const lo = shade(c, -0.5), hi = shade(c, 0.45); // strong rails so the panel reads
  for (let i = 0; i < N; i++) { t.set(i, 0, hi); t.set(0, i, hi); t.set(i, N - 1, lo); t.set(N - 1, i, lo); }
  for (let i = 3; i < N - 3; i++) { t.set(i, 3, lo); t.set(3, i, lo); t.set(i, N - 4, hi); t.set(N - 4, i, hi); }
};

/** Command. Curtain wall pane: clear glass, a metal mullion on the top and left edge, a glint. `tint` is the glass colour. */
const curtain = (tint, alpha) => t => {
  t.each(() => [...tint, alpha]);
  const metal = [150, 158, 168];
  for (let i = 0; i < N; i++) { t.set(i, 0, shade(metal, 0.3)); t.set(0, i, shade(metal, 0.3)); t.set(i, 1, metal); t.set(1, i, metal); }
  for (let k = 0; k < 4; k++) t.set(4 + k * 2, 11 - k * 2, [...shade(tint, 0.4), 160]);
};

/** Command. Poured concrete: very fine grain. */
const concrete = (t, c, r) => { grain(t, r, c, {std: 4}); specks(t, r, 5, shade(c, -0.4)); };

/** Command. Concrete in panels: a joint along the top and left edge and four tie holes. */
const concretePanel = (t, c, r) => {
  concrete(t, c, r);
  const seam = shade(c, -0.55);
  for (let i = 0; i < N; i++) { t.set(i, 0, seam); t.set(0, i, seam); }
  for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11]]) t.set(x, y, shade(c, -0.6));
};

/** Command. Sandstone in layers: soft horizontal streaks. */
const sandstone = (t, c, r) => { grain(t, r, c, {bands: [0.06, 0.26, 0.68], std: 6, dir: -0.5}); };

/** Command. Herringbone parquet: short boards two pixels wide, turned a quarter between neighbours. */
const parquet = (t, c, r) => {
  const sh = tones(c, [-0.6, -0.25, 0, 0.3, 0.5]), g = fbm(r, OCT_FINE);
  t.each((x, y) => {
    const bx = x >> 3, by = y >> 3, flip = (bx + by) & 1, along = flip ? x : y, across = flip ? y : x;
    const board = (across >> 1) + 4 * (bx + by), n = g[y * N + x];
    if ((across & 1) === 1 && (along & 7) === 7) return sh[0];
    if ((along & 7) === 7) return sh[1];
    return sh[clamp(2 + (board % 3 === 0 ? 1 : board % 3 === 1 ? -1 : 0) + (n > 0.78 ? 1 : 0) + ((across & 1) === 0 ? 0 : -1) * (n < 0.35 ? 1 : 0), 1, 4)];
  });
};

/** Command. Square floor tiles with grout; `second` makes a checkerboard. */
const floorTile = second => (t, c, r) => {
  const grout = mix(c, lum(c) > lum(GROUT_LIGHT) ? GROUT_DARK : GROUT_LIGHT, GROUT_BLEND), g = fbm(r, OCT_FINE);
  const sh = tones(c, TILE_TONES, TILE_TONE_SPREAD), sh2 = second ? tones(second, TILE_TONES, TILE_TONE_SPREAD) : sh;
  t.each((x, y) => {
    if ((x & 7) === 7 || (y & 7) === 7) return grout;
    const checker = ((x >> 3) + (y >> 3)) & 1, set = checker ? sh2 : sh, n = g[y * N + x];
    return set[n > 0.7 ? 2 : n < 0.3 ? 0 : 1];
  });
};

/** Terrazzo chips per tile and how far a chip colour moves from the cement (0 none, 1 all). */
const CHIPS = 16, CHIP_BLEND = 0.35;
/** Command. Terrazzo: pale cement with chips of three colours. */
const terrazzo = (t, c, r) => {
  grain(t, r, c, {std: 3});
  const chip = [mix(c, hex("#a8a4a0"), CHIP_BLEND), mix(c, hex("#c8b8a0"), CHIP_BLEND), mix(c, hex("#8a9098"), CHIP_BLEND), shade(c, 0.12)];
  for (let i = 0; i < CHIPS; i++) t.set(ri(r, N), ri(r, N), chip[ri(r, chip.length)]);
};

/** Command. Square pavers: 8 pixel stones with gaps, each its own tone. */
const pavers = tone => (t, c, r) => bricks(t, c, r, {rows: ROWS_SQUARE, rough: 0.6, tone});
/** Command. Sandstone blocks. */
const sandBricks = (t, c, r) => bricks(t, c, r, {rows: ROWS_BLOCK, amp: 0.35, rough: 0.5});

/** A material: key (block key), name, colour, painter, family ("prop" is the loose family for tiles made of lines), blend, palettes, hardness, tool, sound, desc. */
const M = [];
const mat = (key, name, color, paint, o) => M.push({key, name, color, paint, family: "prop", blend: false, hardness: 1.2, tool: "pick", sound: "stone", ...o});

mat("halftimber_cream", "Cream Half-Timber", "#e4d6b8", halfTimber(false), {tool: "axe", sound: "wood", palettes: ["lowland", "hamlet"], desc: "Cream plaster in a dark oak frame."});
mat("halftimber_white", "White Half-Timber", "#dfdacd", halfTimber(false), {tool: "axe", sound: "wood", palettes: ["lowland"], desc: "White plaster in a dark oak frame."});
mat("halftimber_ochre", "Ochre Half-Timber", "#d2aa62", halfTimber(false), {tool: "axe", sound: "wood", palettes: ["lowland", "hamlet"], desc: "Ochre plaster in a dark oak frame."});
mat("halftimber_brace", "Braced Half-Timber", "#e4d6b8", halfTimber(true), {tool: "axe", sound: "wood", palettes: ["lowland", "hamlet"], desc: "Cream plaster in a frame with a diagonal brace."});
mat("adobe", "Adobe", "#c9a574", adobe, {family: "grain", palettes: ["desert"], desc: "Sun-dried mud brick in sand colour."});
mat("adobe_white", "Whitewashed Adobe", "#e6dcc8", adobe, {family: "grain", palettes: ["desert"], desc: "Adobe painted with lime."});
mat("cobble", "Cobblestone", "#85837f", cobble, {family: "shapes", palettes: ["highland", "castle", "hamlet"], desc: "Round stones in a dark gap."});
for (const [w, name, c] of [["oak", "Oak", "#8c6a44"], ["pine", "Pine", "#6a4e34"], ["cloud", "Cloudbark", "#bfb296"], ["bog", "Bogwood", "#6a5c48"]]) {
  mat(`logwall_${w}`, `${name} Log Wall`, c, logWall, {tool: "axe", sound: "wood", palettes: [w === "oak" ? "hamlet" : w === "pine" ? "highland" : w === "bog" ? "wetland" : "lowland"], desc: `Horizontal ${name.toLowerCase()} logs.`});
  mat(`panelled_${w}`, `${name} Panelling`, c, panelled, {tool: "axe", sound: "wood", palettes: [w === "oak" ? "lowland" : w === "pine" ? "highland" : w === "bog" ? "wetland" : "city"], desc: `A ${name.toLowerCase()} wall with raised panels, for rooms.`});
}
mat("curtain_glass", "Curtain Wall Glass", "#c4dee8", curtain([196, 222, 232], PANE_ALPHA), {blend: true, opaque: false, tool: "any", sound: "glass", palettes: ["city"], desc: "A pane in a thin metal frame. Stack them up."});
mat("curtain_glass_dark", "Tinted Curtain Glass", "#8aa6ba", curtain([120, 150, 172], TINT_ALPHA), {blend: true, opaque: false, tool: "any", sound: "glass", palettes: ["city"], desc: "Dark blue glass in a metal frame."});
mat("concrete", "Concrete", "#b4b2ac", concrete, {family: "grain", palettes: ["city"], desc: "Smooth poured concrete."});
mat("concrete_dark", "Dark Concrete", "#6e7078", concrete, {family: "grain", palettes: ["city"], desc: "Charcoal concrete."});
mat("concrete_panel", "Concrete Panels", "#a8a6a0", concretePanel, {palettes: ["city"], desc: "Concrete cast in slabs with tie holes."});
mat("sandstone_brick", "Sandstone Bricks", "#d2b684", sandBricks, {family: "shapes", palettes: ["desert"], desc: "Blocks of layered sandstone."});
mat("sandstone", "Sandstone", "#d6bc8c", sandstone, {family: "grain", palettes: ["desert"], desc: "Smooth sandstone with soft layers."});
mat("parquet_oak", "Oak Parquet", "#b08650", parquet, {tool: "axe", sound: "wood", palettes: ["lowland", "city"], desc: "A herringbone wood floor."});
mat("parquet_dark", "Dark Parquet", "#5e4630", parquet, {tool: "axe", sound: "wood", palettes: ["castle", "city"], desc: "A herringbone floor in dark wood."});
mat("tile_white", "White Floor Tile", "#dedcd4", floorTile(null), {palettes: ["lowland", "city"], desc: "Square white tiles with grout."});
mat("tile_checker", "Checker Tile", "#dedcd4", floorTile(hex(CHECKER_DARK)), {palettes: ["castle", "city"], desc: "Light and dark grey floor tiles."});
mat("tile_terracotta", "Terracotta Tile", "#b96a48", floorTile(null), {palettes: ["desert", "lowland"], desc: "Warm clay floor tiles."});
mat("tile_blue", "Blue Floor Tile", "#6f93b4", floorTile(null), {palettes: ["desert", "city"], desc: "Blue glazed floor tiles."});
mat("terrazzo", "Terrazzo", "#d8d2c6", terrazzo, {family: "grain", palettes: ["city"], desc: "Cement with chips of stone, polished."});
mat("marble_dark", "Black Marble", "#3c3e46", (t, c, r) => P.marble(t, c, r), {palettes: ["city", "castle"], desc: "Polished black marble with pale veins."});
mat("flagstone", "Flagstone", "#8c8a84", flagstone, {family: "shapes", palettes: ["highland", "castle", "hamlet", "lowland"], desc: "Big flat stones for paths and halls."});
mat("pavers", "Stone Pavers", "#9a9690", pavers(0.35), {family: "shapes", palettes: ["lowland", "castle", "city"], desc: "Square grey pavers."});
mat("pavers_sand", "Sand Pavers", "#cdb98e", pavers(0.2), {family: "shapes", palettes: ["desert"], desc: "Square pavers in the colour of sand."});

/** Query. Every material row. */
export const MATERIALS = M;
const BY_TILE = Object.fromEntries(M.map(m => [`mat_${m.key}`, m]));

/** Command. Registers a block per material (full cube; glass ones blend). Items come from the late block-item loop. */
export function registerMaterialBlocks(def) {
  for (const m of M) {
    def(m.key, m.name, `mat_${m.key}`, {
      hardness: m.hardness, tool: m.tool, sound: m.sound, color: m.color, cat: "build", desc: m.desc, late: true,
      ...(m.blend ? {opaque: false, alpha: "blend", lightBlock: 0, drop: null, shiny: true} : {}),
    });
  }
}

/** Query. Tile name to painter for textures/recipes.js. */
export const materialTileRecipes = () => Object.fromEntries(M.map(m => [`mat_${m.key}`, (t, c, r) => m.paint(t, hex(m.color), r)]));
/** Query. Blended tile names (textures.js adds them to its set). */
export const MAT_BLEND = new Set(M.filter(m => m.blend).map(m => `mat_${m.key}`));

/**
 * Pure function. The texture family of a material tile, or null when the tile is not one.
 *
 * @example familyOfMaterials("mat_adobe") // "grain"
 * @example familyOfMaterials("stone") // null
 */
export const familyOfMaterials = name => BY_TILE[name]?.family ?? null;

/** Query. Region palette name to the material keys that belong to it. @example palettesOf().desert.includes("adobe") // true */
export function palettesOf() {
  const out = {};
  for (const m of M) for (const p of m.palettes) (out[p] ??= []).push(m.key);
  return out;
}
